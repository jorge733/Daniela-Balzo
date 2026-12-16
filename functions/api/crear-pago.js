/* POST /api/crear-pago en Cloudflare Pages: usa la misma función de api/crear-pago.js (que también corre en Vercel). */
import { POST } from '../../api/crear-pago.js';

export const onRequestPost = ({ request }) => POST(request);
