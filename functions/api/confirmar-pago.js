/* POST /api/confirmar-pago en Cloudflare Pages: usa la misma función de api/confirmar-pago.js (que también corre en Vercel). */
import { POST } from '../../api/confirmar-pago.js';

export const onRequestPost = ({ request }) => POST(request);
