/* Conexión con Supabase (base de datos, cuentas y archivos).
   La clave publicable es pública a propósito: va en el navegador y lo que cada visitante puede
   leer o escribir lo deciden las reglas de supabase/migrations/. La clave secreta solo va en el servidor. */

export const SUPABASE = {
  url: 'https://kszelcuianhmwmnglbow.supabase.co',
  clave: 'sb_publishable_RhM-mFKDJi9XlC7BnI-Yow_1SAJ1mL2'
};

/** Lectura pública con la API REST, sin cargar la librería de Supabase (para las páginas del sitio). */
export async function leerPublico(ruta) {
  const r = await fetch(`${SUPABASE.url}/rest/v1/${ruta}`, { headers: { apikey: SUPABASE.clave } });
  if (!r.ok) throw new Error('Supabase respondió ' + r.status);
  return r.json();
}

/** Datos de un documento del sitio (textos, galerias, presenciales, talleres) o null. */
export async function leerSitio(id) {
  const [fila] = await leerPublico(`sitio?id=eq.${encodeURIComponent(id)}&select=datos`);
  return fila ? fila.datos : null;
}
