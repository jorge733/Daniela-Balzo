/* Lectura de datos públicos (cursos y patrones publicados) con la API REST de Supabase.
   Evita cargar la librería de Supabase en las páginas que solo muestran el catálogo. */
import { leerPublico } from './config.js';

// Cursos y patrones viven en la misma tabla; los patrones llevan tipo "patron".
export const cursosPublicados = async () => (await publicados()).filter(c => !NM.esPatron(c));
export const patronesPublicados = async () => (await publicados()).filter(NM.esPatron);

async function publicados() {
  try {
    const filas = await leerPublico('cursos?publicado=eq.true&select=id,datos');
    return NM.ordenarCursos(filas.map(f => ({ id: f.id, lecciones: [], materiales: [], ...f.datos })));
  } catch (e) { return []; }
}
