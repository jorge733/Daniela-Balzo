/* Supabase para las funciones del servidor, solo con fetch: funciona en Cloudflare, en Vercel y en Node.
   Usa la clave secreta (SUPABASE_SECRET_KEY), que no pasa por las reglas de acceso: nunca va al navegador.
   - leer / insertar / rpc: tablas y funciones de la base de datos (API REST de Supabase).
   - usuarioDe: revisa la firma y la vigencia del token de sesión que manda el navegador.
   - cuentaPorId: nombre y correo de una cuenta.
   - enlaceArchivo: enlace temporal a un video o PDF del bucket privado. */

const env = (k) => (typeof process !== 'undefined' && process.env?.[k]?.trim()) || undefined;

function conexion() {
  const url = env('SUPABASE_URL');
  const clave = env('SUPABASE_SECRET_KEY');
  if (!url || !clave) throw new Error('Faltan las variables SUPABASE_URL o SUPABASE_SECRET_KEY');
  // Las claves nuevas (sb_secret_…) van solo en "apikey"; la antigua service_role (un JWT) también en Authorization.
  const cabeceras = clave.startsWith('sb_') ? { apikey: clave } : { apikey: clave, Authorization: 'Bearer ' + clave };
  return { url: url.replace(/\/$/, ''), cabeceras };
}

async function pedir(ruta, { method = 'GET', body, headers = {} } = {}) {
  const { url, cabeceras } = conexion();
  const r = await fetch(url + ruta, {
    method,
    headers: { ...cabeceras, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const texto = await r.text();
  let datos = null;
  try { datos = texto ? JSON.parse(texto) : null; } catch (e) { datos = texto; }
  if (!r.ok) {
    const e = new Error(`Supabase ${ruta.split('?')[0]} respondió ${r.status}: ${datos?.message || datos?.msg || datos?.error || ''}`);
    e.status = r.status;
    throw e;
  }
  return datos;
}

/** Filas de una tabla. filtros: { columna: valor } (igualdad). */
export function leer(tabla, filtros = {}, columnas = '*') {
  const q = new URLSearchParams({ select: columnas });
  for (const [k, v] of Object.entries(filtros)) q.append(k, 'eq.' + v);
  return pedir(`/rest/v1/${tabla}?${q}`);
}
/** La primera fila que cumple los filtros, o null. */
export const leerUna = async (tabla, filtros, columnas) => (await leer(tabla, filtros, columnas))[0] || null;

/** Inserta una fila y la devuelve completa. */
export async function insertar(tabla, fila) {
  const [nueva] = await pedir(`/rest/v1/${tabla}`, { method: 'POST', body: fila, headers: { Prefer: 'return=representation' } });
  return nueva;
}

/** Llama a una función de la base de datos (supabase/migrations/). */
export const rpc = (nombre, args) => pedir(`/rest/v1/rpc/${nombre}`, { method: 'POST', body: args });

/** Datos de un documento de la tabla sitio (presenciales, textos…) o null. */
export const sitio = async (id) => (await leerUna('sitio', { id }, 'datos'))?.datos || null;

// ---------- Cuentas ----------

const cuenta = (u) => ({ uid: u.id, email: u.email, nombre: u.user_metadata?.nombre || '' });

// Llaves públicas con que Supabase firma las sesiones (se renuevan solas; se piden de nuevo si aparece una desconocida).
let llavesCache = { llaves: {}, vence: 0 };
async function llavePublica(kid) {
  if (!llavesCache.llaves[kid] || llavesCache.vence < Date.now()) {
    const { url, cabeceras } = conexion();
    const r = await fetch(`${url}/auth/v1/.well-known/jwks.json`, { headers: cabeceras });
    if (!r.ok) throw new Error(`No se pudieron leer las llaves de Supabase Auth (${r.status})`);
    const { keys } = await r.json();
    llavesCache = { llaves: Object.fromEntries(keys.map(k => [k.kid, k])), vence: Date.now() + 10 * 60 * 1000 };
  }
  const jwk = llavesCache.llaves[kid];
  return jwk && crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
}

const desdeB64url = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const leerJson = (t) => JSON.parse(new TextDecoder().decode(desdeB64url(t)));

/** Revisa un token de sesión de Supabase (firma, emisor, audiencia y vigencia) y devuelve la cuenta. */
export async function verificarToken(token) {
  const [h, p, firma] = String(token).split('.');
  const cabecera = leerJson(h);
  const datos = leerJson(p);
  if (cabecera.alg !== 'ES256') throw new Error('Token con algoritmo inválido');
  const llave = await llavePublica(cabecera.kid);
  if (!llave || !await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, llave, desdeB64url(firma), new TextEncoder().encode(h + '.' + p))) {
    throw new Error('Firma inválida');
  }
  if (datos.iss !== conexion().url + '/auth/v1') throw new Error(`Token de otro proyecto (${datos.iss})`);
  if (datos.aud !== 'authenticated' || datos.role !== 'authenticated') throw new Error('Token sin sesión de cuenta');
  if (!(datos.exp > Date.now() / 1000)) throw new Error('Token vencido');
  if (typeof datos.sub !== 'string' || !datos.sub) throw new Error('Token sin usuario');
  return { uid: datos.sub, email: datos.email, nombre: datos.user_metadata?.nombre || '' };
}

/** Usuario de la sesión según el token "Authorization: Bearer ..." o null. */
export async function usuarioDe(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!token) return null;
  try { return await verificarToken(token); } catch (e) {
    console.warn('Sesión rechazada:', e.message); // sin el token: solo el motivo
    request.motivoRechazo = e.message; // TEMPORAL: diagnóstico en vistas previas
    return null;
  }
}

/** Nombre y correo de una cuenta, o null si no existe. */
export async function cuentaPorId(uid) {
  try { return cuenta(await pedir(`/auth/v1/admin/users/${encodeURIComponent(uid)}`)); } catch (e) { return null; }
}

/** true si la cuenta tiene acceso al panel. */
export const esAdmin = async (uid) => !!(await leerUna('admins', { uid }, 'uid'));

// ---------- Archivos ----------

const codificar = (ruta) => ruta.split('/').map(encodeURIComponent).join('/');

/** Enlace temporal de lectura a un archivo del bucket privado (cursos/<id>/...). */
export async function enlaceArchivo(ruta, segundos) {
  const { url } = conexion();
  const { signedURL } = await pedir(`/storage/v1/object/sign/privado/${codificar(ruta)}`, { method: 'POST', body: { expiresIn: segundos } });
  return url + '/storage/v1' + signedURL;
}
