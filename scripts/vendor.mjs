/* Arma las librerías del navegador en assets/js/vendor/ (se suben al repositorio; el sitio no se compila).
   Uso: npm run vendor  (después de actualizar @supabase/supabase-js o tus-js-client en package.json) */
import { build } from 'esbuild';

const comun = { bundle: true, format: 'esm', platform: 'browser', target: 'es2020', minify: true, legalComments: 'eof' };
await build({ ...comun, stdin: { contents: "export { createClient } from '@supabase/supabase-js';", resolveDir: '.' }, outfile: 'assets/js/vendor/supabase.js' });
await build({ ...comun, stdin: { contents: "export { Upload } from 'tus-js-client';", resolveDir: '.' }, outfile: 'assets/js/vendor/tus.js' });
console.log('assets/js/vendor/ listo');
