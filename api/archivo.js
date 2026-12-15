/* POST /api/archivo { curso, ruta } -> { url }
   Enlace temporal a un video o material, solo si quien lo pide compró el curso (o es Daniela). */
import { leerUna, usuarioDe, esAdmin, enlaceArchivo } from './_lib/supabase.js';
import { json, error, cuerpo } from './_lib/util.js';

const HORAS = 4;

export async function POST(request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return error('Inicia sesión.' + (new URL(request.url).hostname.endsWith('.pages.dev') && request.motivoRechazo ? ` [${request.motivoRechazo}]` : ''), 401); // TEMPORAL
  const { curso, ruta } = await cuerpo(request);
  if (typeof curso !== 'string' || typeof ruta !== 'string') return error('Datos inválidos.');

  const [acceso, admin, fila] = await Promise.all([
    leerUna('accesos', { uid: usuario.uid, curso }, 'curso'),
    esAdmin(usuario.uid),
    leerUna('cursos', { id: curso }, 'datos')
  ]);
  if (!admin && !acceso) return error('No tienes acceso a este curso.', 403);
  if (!fila) return error('El curso no existe.', 404);

  // La ruta tiene que ser un video o material de ese mismo curso.
  const c = fila.datos;
  const valida = (c.lecciones || []).some(l => l.video === ruta) || (c.materiales || []).some(m => m.ruta === ruta);
  if (!valida || !ruta.startsWith(`cursos/${curso}/`)) return error('Archivo no encontrado.', 404);

  try {
    return json({ url: await enlaceArchivo(ruta, HORAS * 3600) });
  } catch (e) {
    console.error('archivo', ruta, e);
    return error('No se pudo abrir el archivo.', 502);
  }
}
