/* Antes de cada /api en Cloudflare:
   - Copia las variables y secretos del proyecto (context.env) a process.env, que es donde los leen
     las funciones de api/ (así funcionan igual en Cloudflare, en Vercel y en local).
   - Entrega las clases presenciales originales de assets/js/datos.js. En Cloudflare no se puede leer ni
     evaluar ese archivo, así que npm run build:cloudflare lo convierte en presenciales-originales.json. */
import originales from '../_generado/presenciales-originales.json';
import { usarOriginales } from '../../api/_lib/presenciales.js';

usarOriginales(originales);

export const onRequest = ({ env, next }) => {
  for (const [k, v] of Object.entries(env || {})) {
    if (typeof v === 'string' && process.env[k] === undefined) process.env[k] = v;
  }
  return next();
};
