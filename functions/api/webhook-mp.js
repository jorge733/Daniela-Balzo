/* POST /api/webhook-mp en Cloudflare Pages: usa la misma función de api/webhook-mp.js (que también corre en Vercel). */
import { POST } from '../../api/webhook-mp.js';

export const onRequestPost = ({ request }) => POST(request);
