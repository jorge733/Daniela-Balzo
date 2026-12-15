/* GET /api/simular-pago en Cloudflare Pages: usa la misma función de api/simular-pago.js (solo con emuladores). */
import { GET } from '../../api/simular-pago.js';

export const onRequestGet = ({ request }) => GET(request);
