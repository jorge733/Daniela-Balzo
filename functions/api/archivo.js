/* POST /api/archivo en Cloudflare Pages: usa la misma función de api/archivo.js (que también corre en Vercel). */
import { POST } from '../../api/archivo.js';

export const onRequestPost = ({ request }) => POST(request);
