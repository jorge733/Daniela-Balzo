/* Servidor local con Cloudflare (wrangler pages dev): el sitio y las funciones de /api igual que en
   Cloudflare Pages.  Uso: npm run dev → http://localhost:5173
   Arma dist/ y lo vuelve a armar al guardar cambios en las páginas o en assets/.
   Usa el proyecto de Supabase de assets/js/config.js: la clave secreta va en .dev.vars (SUPABASE_SECRET_KEY,
   ver .env.example). Sin MP_ACCESS_TOKEN, los pagos se simulan (/api/simular-pago, solo en localhost).
   Ojo: es la base de datos real; lo que se compre o cambie en local queda guardado. */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = process.env.PORT || '5173';
const { SUPABASE } = await import(path.join(RAIZ, 'assets/js/config.js').replace(/^/, 'file://'));
const VARIABLES = { SUPABASE_URL: SUPABASE.url, SIMULAR_PAGOS: '1' };

const construir = () => spawnSync(process.execPath, [path.join(RAIZ, 'scripts/construir.mjs')], { stdio: 'inherit' }).status === 0;
if (!construir()) process.exit(1);

// Al guardar una página o algo de assets/, se vuelve a armar dist/ (wrangler recarga solo).
// Se vigilan las carpetas y no los archivos: así también se ven los editores que reemplazan el archivo al guardar.
let espera;
const reconstruir = () => { clearTimeout(espera); espera = setTimeout(construir, 200); };
const carpetas = (dir) => [dir, ...fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).flatMap(d => carpetas(path.join(dir, d.name)))];
fs.watch(RAIZ, (_, archivo) => {
  if (archivo && (archivo.endsWith('.html') || ['_headers', 'robots.txt', 'sitemap.xml'].includes(archivo))) reconstruir();
});
for (const dir of carpetas(path.join(RAIZ, 'assets'))) fs.watch(dir, reconstruir);

const vars = Object.entries(VARIABLES).flatMap(([k, v]) => ['--binding', `${k}=${process.env[k] || v}`]);
const wrangler = spawn(path.join(RAIZ, 'node_modules/.bin/wrangler'), ['pages', 'dev', 'dist', '--port', PUERTO, ...vars], { cwd: RAIZ, stdio: 'inherit' });
wrangler.on('exit', (codigo) => process.exit(codigo ?? 0));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => wrangler.kill(s));
