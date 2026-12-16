/* Arma dist/ con solo lo público del sitio, para Cloudflare Pages.  Uso: npm run build:cloudflare
   Así no se publican api/, scripts/, reglas de Firebase, README ni package.json.
   También extrae las clases presenciales originales de assets/js/datos.js para las funciones
   (en Cloudflare no se puede evaluar ese archivo; ver functions/api/_middleware.js). */
import fs from 'node:fs/promises';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(RAIZ, 'dist');
const SUELTOS = ['robots.txt', 'sitemap.xml', '_headers'];

// Se vacía dist/ sin borrar la carpeta, para que npm run dev (wrangler) la siga viendo.
await fs.mkdir(DIST, { recursive: true });
for (const a of await fs.readdir(DIST)) await fs.rm(path.join(DIST, a), { recursive: true, force: true });
const archivos = (await fs.readdir(RAIZ)).filter(a => a.endsWith('.html') || SUELTOS.includes(a));
for (const a of archivos) await fs.copyFile(path.join(RAIZ, a), path.join(DIST, a));
await fs.cp(path.join(RAIZ, 'assets'), path.join(DIST, 'assets'), { recursive: true });

const datos = await fs.readFile(path.join(RAIZ, 'assets/js/datos.js'), 'utf8');
const presenciales = vm.runInNewContext(datos + '\nNM', {}).PRESENCIALES;
if (!Array.isArray(presenciales) || !presenciales.length) throw new Error('No se encontró NM.PRESENCIALES en assets/js/datos.js');
await fs.mkdir(path.join(RAIZ, 'functions/_generado'), { recursive: true });
await fs.writeFile(path.join(RAIZ, 'functions/_generado/presenciales-originales.json'), JSON.stringify(presenciales));

console.log(`${presenciales.length} clases presenciales para las funciones`);
console.log(`dist/ listo: ${archivos.length} archivos y assets/`);
