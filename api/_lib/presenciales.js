/* Clases presenciales para cobrarlas: lo guardado en el panel (sitio/presenciales)
   o, si Daniela nunca lo cambió, los valores originales de assets/js/datos.js. */
import { db } from './firebase.js';

let originales;

/** En Cloudflare, functions/api/_middleware.js entrega la lista ya extraída de datos.js. */
export function usarOriginales(lista) { originales = lista; }

async function presencialesOriginales() {
  if (originales) return originales;
  // En Node (Vercel y npm run dev): datos.js es un script del navegador, se evalúa aparte y se toma solo NM.PRESENCIALES.
  const [fs, vm] = await Promise.all([import('node:fs'), import('node:vm')]);
  originales = vm.runInNewContext(fs.readFileSync(new URL('../../assets/js/datos.js', import.meta.url), 'utf8') + '\nNM', {}).PRESENCIALES;
  return originales;
}

/** Clase visible por id, o null. */
export async function clasePresencial(id) {
  const d = await db.doc('sitio/presenciales').get();
  const lista = (d.exists && d.data().lista) || await presencialesOriginales();
  return lista.find(c => c.id === id && c.visible !== false) || null;
}

/** Página pública de la clase (las originales tienen la suya). */
export const enlaceClase = (c) => c.pagina || 'clase?id=' + encodeURIComponent(c.id);
