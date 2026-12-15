/* Arma dist/ con solo lo público del sitio, para Cloudflare Pages.  Uso: npm run build:cloudflare
   Así no se publican api/, scripts/, reglas de Firebase, README ni package.json. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(RAIZ, 'dist');
const SUELTOS = ['robots.txt', 'sitemap.xml', '_headers'];

await fs.rm(DIST, { recursive: true, force: true });
await fs.mkdir(DIST);
const archivos = (await fs.readdir(RAIZ)).filter(a => a.endsWith('.html') || SUELTOS.includes(a));
for (const a of archivos) await fs.copyFile(path.join(RAIZ, a), path.join(DIST, a));
await fs.cp(path.join(RAIZ, 'assets'), path.join(DIST, 'assets'), { recursive: true });
console.log(`dist/ listo: ${archivos.length} archivos y assets/`);
