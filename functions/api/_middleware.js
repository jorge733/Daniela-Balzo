/* Antes de cada /api en Cloudflare: entrega a las funciones las clases presenciales originales de
   assets/js/datos.js. En Cloudflare no se puede leer ni evaluar ese archivo, así que
   npm run build:cloudflare lo convierte en presenciales-originales.json. */
import originales from '../_generado/presenciales-originales.json';
import { usarOriginales } from '../../api/_lib/presenciales.js';

usarOriginales(originales);

export const onRequest = ({ next }) => next();
