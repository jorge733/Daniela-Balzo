/* Conexión con Supabase: cuentas, cursos, accesos, avance, ventas y archivos.
   Las compras solo las registra el servidor (/api) cuando Mercado Pago confirma el pago.
   Lo que cada cuenta puede leer o escribir lo deciden las reglas de supabase/migrations/. */
import { createClient } from './vendor/supabase.js';
import { Upload } from './vendor/tus.js';
import { SUPABASE } from './config.js';

const sb = createClient(SUPABASE.url, SUPABASE.clave, {
  // "implicit": el enlace del correo (confirmar cuenta, nueva contraseña) funciona aunque se abra en otro dispositivo.
  auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

// ---------- Cuenta ----------

// La cuenta con los nombres que usa el resto del sitio (uid, email, displayName).
const cuenta = (u) => u ? { uid: u.id, email: u.email, displayName: u.user_metadata?.nombre || '' } : null;

let actual = null;
let recuperando = false; // true si se entró con el enlace de "olvidé mi contraseña"
const listo = sb.auth.getSession().then(({ data }) => { actual = cuenta(data.session?.user); return actual; });
sb.auth.onAuthStateChange((evento, sesion) => {
  actual = cuenta(sesion?.user);
  if (evento === 'PASSWORD_RECOVERY') recuperando = true;
});

/** Resuelve con el usuario actual (o null) cuando Supabase termina de revisar la sesión. */
export const usuarioListo = () => listo.then(() => actual);
export const usuarioActual = () => actual;
/** Avisa cada vez que cambia la sesión (también una vez al principio). Devuelve la función para dejar de escuchar. */
export function alCambiarSesion(cb) {
  const { data } = sb.auth.onAuthStateChange((_, sesion) => cb(cuenta(sesion?.user)));
  return () => data.subscription.unsubscribe();
}
/** true si quien entró viene del enlace para crear una contraseña nueva. */
export const vieneARecuperar = () => listo.then(() => recuperando);

const errorCon = (code, message) => Object.assign(new Error(message || code), { code });
const fallo = (error) => { throw errorCon(error.code || (error.name === 'AuthRetryableFetchError' ? 'sin-conexion' : 'desconocido'), error.message); };

/**
 * Crea la cuenta. Como se pide confirmar el correo, normalmente no queda iniciada:
 * entonces falla con code "confirmar-correo" y el enlace del correo vuelve a "volver" (por defecto, esta página).
 */
export async function crearCuenta(nombre, correo, clave, volver = location.href) {
  const { data, error } = await sb.auth.signUp({ email: correo, password: clave, options: { data: { nombre }, emailRedirectTo: volver } });
  if (error) fallo(error);
  // Si el correo ya tiene cuenta, Supabase no lo dice (para no revelarlo) pero la devuelve sin identidades.
  if (data.user && !data.user.identities?.length) throw errorCon('user_already_exists');
  if (!data.session) throw errorCon('confirmar-correo');
  actual = cuenta(data.user);
  return actual;
}

export async function entrar(correo, clave) {
  const { data, error } = await sb.auth.signInWithPassword({ email: correo, password: clave });
  if (error) fallo(error);
  actual = cuenta(data.user);
  return actual;
}
export const salir = async () => { await sb.auth.signOut(); actual = null; };

/** Manda el correo para crear una contraseña nueva; el enlace vuelve al aula. */
export async function recuperarClave(correo) {
  const { error } = await sb.auth.resetPasswordForEmail(correo, { redirectTo: `${location.origin}/aula?clave=nueva` });
  if (error) fallo(error);
}
/** Cambia la contraseña de quien tiene la sesión iniciada (por ejemplo, después del enlace de recuperación). */
export async function cambiarClave(clave) {
  const { error } = await sb.auth.updateUser({ password: clave });
  if (error) fallo(error);
  recuperando = false;
}
/** Vuelve a mandar el correo de confirmación de la cuenta. */
export async function reenviarConfirmacion(correo, volver = location.href) {
  const { error } = await sb.auth.resend({ type: 'signup', email: correo, options: { emailRedirectTo: volver } });
  if (error) fallo(error);
}

export async function esAdmin(u = actual) {
  if (!u) return false;
  const { data, error } = await sb.rpc('es_admin');
  return !error && data === true;
}

const MENSAJES = {
  invalid_credentials: 'El correo o la contraseña no coinciden.',
  email_not_confirmed: 'Primero confirma tu cuenta con el enlace que te enviamos por correo.',
  user_already_exists: 'Ese correo ya tiene cuenta. Entra con tu contraseña.',
  email_exists: 'Ese correo ya tiene cuenta. Entra con tu contraseña.',
  email_address_invalid: 'Revisa que el correo esté bien escrito.',
  validation_failed: 'Revisa que el correo esté bien escrito.',
  weak_password: 'La contraseña debe tener al menos 6 caracteres.',
  same_password: 'La contraseña nueva tiene que ser distinta a la anterior.',
  over_request_rate_limit: 'Demasiados intentos. Espera unos minutos y vuelve a probar.',
  over_email_send_rate_limit: 'Ya te enviamos un correo hace poco. Espera unos minutos y vuelve a probar.',
  'sin-conexion': 'No hay conexión. Revisa tu internet.',
  'confirmar-correo': 'Te enviamos un correo para confirmar tu cuenta. Ábrelo y sigue desde el enlace.'
};
export const mensajeError = (e) => MENSAJES[e && e.code] || 'Algo salió mal. Vuelve a intentarlo.';

// ---------- Textos del sitio ----------

async function sitio(id) {
  const { data, error } = await sb.from('sitio').select('datos').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? data.datos : null;
}
const sinError = ({ error }) => { if (error) throw error; };

export async function textos() {
  try { return (await sitio('textos')) || {}; } catch (e) { return {}; }
}
/** Guarda los textos cambiados; los de "quitar" vuelven a su valor original. */
export const guardarTextos = (t, quitar = []) =>
  sb.rpc('sitio_fusionar', { p_id: 'textos', p_cambios: t, p_quitar: quitar }).then(sinError);

/** Fotos de las galerías del portafolio cambiadas desde el panel: { vestuario: [...], ... } */
export const galerias = async () => (await sitio('galerias')) || {};
/** Guarda las fotos de una galería (null la deja con sus fotos originales). */
export const guardarGaleria = (nombre, lista) =>
  sb.rpc('sitio_fusionar', { p_id: 'galerias', p_cambios: lista ? { [nombre]: lista } : {}, p_quitar: lista ? [] : [nombre] }).then(sinError);

/** Clases presenciales o talleres guardados desde el panel (null si nunca se guardaron). */
export const contenido = async (nombre) => (await sitio(nombre))?.lista || null;
export const guardarContenido = (nombre, lista) =>
  sb.from('sitio').upsert({ id: nombre, datos: { lista } }).then(sinError);

// ---------- Cursos ----------

const conId = (f) => ({ id: f.id, lecciones: [], materiales: [], ...f.datos });
const ordenar = (lista) => NM.ordenarCursos(lista);

async function listar(consulta) {
  const { data, error } = await consulta;
  if (error) throw error;
  return ordenar(data.map(conId));
}
export const cursosPublicados = () => listar(sb.from('cursos').select('id, datos').eq('publicado', true));
export const todosLosCursos = () => listar(sb.from('cursos').select('id, datos'));

/** Un curso por id. Devuelve null si no existe o no está publicado (salvo para quien lo compró y para Daniela). */
export async function curso(id) {
  const { data, error } = await sb.from('cursos').select('id, datos').eq('id', id).maybeSingle();
  return !error && data ? conId(data) : null;
}

export const guardarCurso = ({ id, ...datos }) =>
  sb.from('cursos').upsert({ id, datos: { ...datos, actualizado: new Date().toISOString() } }).then(sinError);
export const borrarCurso = (id) => sb.from('cursos').delete().eq('id', id).then(sinError);

// ---------- Estudiante: accesos y avance ----------

/** Ids de los cursos que compró quien inició sesión. */
export async function misCursos(u = actual) {
  if (!u) return [];
  const { data, error } = await sb.from('accesos').select('curso').eq('uid', u.uid);
  return error ? [] : data.map(f => f.curso);
}

export async function progreso(u = actual) {
  const { data, error } = await sb.from('progreso').select('datos').eq('uid', u.uid).maybeSingle();
  if (error) throw error;
  return data ? data.datos : {};
}
export const guardarAvance = (cursoId, hechas) =>
  sb.rpc('guardar_avance', { p_curso: cursoId, p_hechas: hechas }).then(sinError);

// ---------- Panel: ventas y estudiantes ----------

export async function ventas(max = 200) {
  const { data, error } = await sb.from('ventas').select('*').order('fecha', { ascending: false }).limit(max);
  if (error) throw error;
  return data;
}
export async function tieneVentas(cursoId) {
  const { data, error } = await sb.from('ventas').select('id').eq('curso', cursoId).limit(1);
  if (error) throw error;
  return data.length > 0;
}
export async function totalAlumnas() {
  const { count, error } = await sb.from('perfiles').select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count;
}

// ---------- Archivos ----------
// Las rutas son las mismas de antes: portadas/… y fotos/… van al bucket "publico" (se ven con un enlace fijo);
// cursos/<id>/… va al bucket "privado" (las alumnas los ven con el enlace temporal de /api/archivo).

const bucket = (ruta) => ruta.startsWith('cursos/') ? 'privado' : 'publico';

/** Sube un archivo (por partes, así sirve para videos grandes). Llama a alAvanzar(0..100) y resuelve con la ruta. */
export async function subirArchivo(ruta, archivo, alAvanzar = () => {}) {
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw errorCon('sin-sesion', 'Inicia sesión para subir archivos.');
  return new Promise((ok, mal) => {
    const subida = new Upload(archivo, {
      endpoint: `${SUPABASE.url}/storage/v1/upload/resumable`,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: { authorization: 'Bearer ' + token, apikey: SUPABASE.clave, 'x-upsert': 'true' },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024, // Supabase pide partes de exactamente 6 MB
      metadata: { bucketName: bucket(ruta), objectName: ruta, contentType: archivo.type || 'application/octet-stream', cacheControl: '3600' },
      onProgress: (subido, total) => alAvanzar(Math.round(100 * subido / total)),
      onError: mal,
      onSuccess: () => ok(ruta)
    });
    subida.findPreviousUploads().then((previas) => {
      if (previas.length) subida.resumeFromPreviousUpload(previas[0]);
      subida.start();
    });
  });
}
/** Enlace fijo de un archivo público (portadas y fotos). */
export const urlPublica = async (ruta) => sb.storage.from('publico').getPublicUrl(ruta).data.publicUrl;
/** Borra un archivo por su ruta (fotos/…, cursos/…) o por su enlace público de Supabase. Otros enlaces no se tocan. */
export function borrarArchivo(ruta) {
  const enlace = /\/storage\/v1\/object\/public\/([^/]+)\/([^?#]+)/.exec(ruta || '');
  if (/^https?:/.test(ruta || '') && !enlace) return Promise.resolve();
  const [cubo, nombre] = enlace ? [enlace[1], decodeURIComponent(enlace[2])] : [bucket(ruta), ruta];
  return sb.storage.from(cubo).remove([nombre]).catch(() => {});
}

// ---------- Servidor (/api) ----------

async function api(ruta, datos) {
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  const r = await fetch('/api/' + ruta, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(datos || {})
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(json.error || 'Error del servidor'), { status: r.status });
  return json;
}

/** Crea el pago en Mercado Pago y devuelve la URL a la que hay que ir. */
export const crearPago = (cursoId) => api('crear-pago', { curso: cursoId });
/** Revisa un pago al volver de Mercado Pago (por si la confirmación automática aún no llega). */
export const confirmarPago = (pagoId) => api('confirmar-pago', { pago: pagoId });
/** Enlace temporal para ver un video o descargar un material del curso. */
export const enlaceArchivo = (cursoId, ruta) => api('archivo', { curso: cursoId, ruta });
