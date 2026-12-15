/* Antes de cada /api en Cloudflare:
   - Copia las variables y secretos del proyecto (context.env) a process.env, que es donde los leen
     las funciones de api/ (así funcionan igual en Cloudflare, en Vercel y en local).
   - Entrega las clases presenciales originales de assets/js/datos.js. En Cloudflare no se puede leer ni
     evaluar ese archivo, así que npm run build:cloudflare lo convierte en presenciales-originales.json. */
import originales from '../_generado/presenciales-originales.json';
import { usarOriginales } from '../../api/_lib/presenciales.js';

usarOriginales(originales);

export const onRequest = ({ env, next, request }) => {
  const u = new URL(request.url); // TEMPORAL: diagnóstico en vistas previas (solo nombres, nunca valores)
  if (u.pathname === '/api/diagnostico' && u.hostname.endsWith('.pages.dev')) {
    const nombres = Object.keys(env || {});
    return Response.json({ nombres, tipos: Object.fromEntries(nombres.map(k => [k, typeof env[k]])),
      hayProcess: typeof process !== 'undefined', enProcessEnv: typeof process !== 'undefined' ? Object.keys(process.env || {}).filter(k => /^(SUPABASE|MP_|AVISO|FIREBASE|SITE|RESEND|SIMULAR)/.test(k)) : null });
  }
  for (const [k, v] of Object.entries(env || {})) {
    if (typeof v === 'string' && process.env[k] === undefined) process.env[k] = v;
  }
  return next();
};
