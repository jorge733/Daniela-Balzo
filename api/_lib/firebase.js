/* Firebase para las funciones del servidor, solo con fetch y WebCrypto: funciona en Cloudflare
   (donde firebase-admin no corre) y en Node. Cubre lo que usan las funciones:
   - db: documentos de Firestore (get, set, set con merge, update) y transacciones, por la API REST.
   - usuarioDe: revisa el token de sesión de Firebase Authentication.
   - auth.getUser: nombre y correo de una cuenta.
   - enlaceArchivo: enlace temporal firmado (V4) a un archivo de Storage.
   En producción usa la cuenta de servicio de FIREBASE_SERVICE_ACCOUNT (JSON o JSON en base64).
   Con FIRESTORE_EMULATOR_HOST se conecta a los emuladores (npm run dev). */

const env = (k) => (typeof process !== 'undefined' && process.env?.[k]) || undefined;

// Se calcula en cada uso: en Cloudflare las variables llegan con la petición (ver functions/api/_middleware.js).
export const EMULADOR = () => !!env('FIRESTORE_EMULATOR_HOST');

// ---------- Cuenta de servicio y token de acceso ----------

let cuentaCache;
function cuenta() {
  if (cuentaCache) return cuentaCache;
  const crudo = env('FIREBASE_SERVICE_ACCOUNT');
  if (!crudo) throw new Error('Falta la variable FIREBASE_SERVICE_ACCOUNT');
  try {
    const texto = crudo.trim().startsWith('{') ? crudo : new TextDecoder().decode(Uint8Array.from(atob(crudo.trim()), c => c.charCodeAt(0)));
    return (cuentaCache = JSON.parse(texto));
  } catch (e) {
    // Sin el mensaje original: podría incluir un trozo de la clave privada.
    throw new Error('FIREBASE_SERVICE_ACCOUNT no es un JSON válido (¿se pegó incompleto?)');
  }
}

const PROYECTO = () => EMULADOR() ? (env('GCLOUD_PROJECT') || 'demo-negramora') : cuenta().project_id;
const BUCKET = () => env('FIREBASE_STORAGE_BUCKET') || (EMULADOR() ? `${PROYECTO()}.appspot.com` : `${PROYECTO()}.firebasestorage.app`);

const b64url = (datos) => {
  const bytes = typeof datos === 'string' ? new TextEncoder().encode(datos) : new Uint8Array(datos);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const desdeB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

let claveCache;
async function firmar(texto) {
  claveCache ||= crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(atob(cuenta().private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']
  );
  return crypto.subtle.sign('RSASSA-PKCS1-v1_5', await claveCache, new TextEncoder().encode(texto));
}

let tokenCache = { valor: '', vence: 0 };
async function tokenAcceso() {
  if (EMULADOR()) return 'owner'; // los emuladores aceptan "owner" como administrador
  if (tokenCache.vence > Date.now() + 60_000) return tokenCache.valor;
  const c = cuenta();
  const ahora = Math.floor(Date.now() / 1000);
  const sinFirma = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64url(JSON.stringify({
    iss: c.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600
  }));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: sinFirma + '.' + b64url(await firmar(sinFirma)) })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Google no entregó el token de acceso (${r.status} ${d.error || ''})`);
  tokenCache = { valor: d.access_token, vence: Date.now() + d.expires_in * 1000 };
  return d.access_token;
}

async function google(url, opciones = {}) {
  const r = await fetch(url, {
    ...opciones,
    headers: { Authorization: 'Bearer ' + await tokenAcceso(), 'Content-Type': 'application/json', ...opciones.headers }
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(`${new URL(url).pathname.split('/').slice(0, 3).join('/')} respondió ${r.status}: ${d.error?.message || ''}`);
    e.status = r.status; e.estado = d.error?.status || d[0]?.error?.status;
    throw e;
  }
  return d;
}

// ---------- Firestore ----------

const SERVER_TIMESTAMP = Symbol('serverTimestamp');
export const FieldValue = { serverTimestamp: () => SERVER_TIMESTAMP };

const raizFirestore = () => (EMULADOR() ? `http://${env('FIRESTORE_EMULATOR_HOST')}` : 'https://firestore.googleapis.com')
  + `/v1/projects/${PROYECTO()}/databases/(default)`;
const nombreDoc = (ruta) => `projects/${PROYECTO()}/databases/(default)/documents/${ruta}`;

function aValor(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(aValor) } };
  return { mapValue: { fields: aCampos(v) } };
}
const aCampos = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== SERVER_TIMESTAMP).map(([k, v]) => [k, aValor(v)]));

function deValor(v) {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return new Date(v.timestampValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(deValor);
  if ('mapValue' in v) return deCampos(v.mapValue.fields);
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  if ('bytesValue' in v) return v.bytesValue;
  return null;
}
const deCampos = (campos = {}) => Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, deValor(v)]));

// Rutas de campos: los nombres con guiones u otros signos van entre `comillas invertidas`.
const segmento = (k) => /^[a-zA-Z_][a-zA-Z_0-9]*$/.test(k) ? k : '`' + k.replace(/[`\\]/g, '\\$&') + '`';
const esMapa = (v) => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);

/** Rutas de los campos de serverTimestamp() y, con merge, de cada campo hoja (como firebase-admin). */
function rutas(obj, merge, prefijo = '') {
  const mascara = [], tiempos = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    const ruta = prefijo + segmento(k);
    if (v === SERVER_TIMESTAMP) tiempos.push(ruta);
    else if (merge && esMapa(v) && Object.keys(v).length) {
      const sub = rutas(v, merge, ruta + '.');
      mascara.push(...sub.mascara); tiempos.push(...sub.tiempos);
    } else mascara.push(ruta);
  }
  return { mascara, tiempos };
}

/** Escritura de la API REST para set (con o sin merge) o update. */
function escritura(ruta, datos, { merge = false, update = false } = {}) {
  const { mascara, tiempos } = rutas(datos, merge && !update);
  const w = { update: { name: nombreDoc(ruta), fields: aCampos(datos) } };
  if (merge || update) {
    // Con máscara solo se tocan esos campos; los anidados de merge se arman de nuevo como mapas.
    w.updateMask = { fieldPaths: update ? Object.keys(datos).filter(k => datos[k] !== SERVER_TIMESTAMP).map(segmento) : mascara };
  }
  if (update) w.currentDocument = { exists: true };
  if (tiempos.length) w.updateTransforms = tiempos.map(fieldPath => ({ fieldPath, setToServerValue: 'REQUEST_TIME' }));
  return w;
}

class Instantanea {
  constructor(ruta, doc) { this.ruta = ruta; this.id = ruta.split('/').pop(); this.exists = !!doc; this._d = doc ? deCampos(doc.fields) : undefined; }
  data() { return this._d; }
}

async function leer(ruta, transaction) {
  if (transaction) { // dentro de una transacción se lee con batchGet, como las librerías oficiales
    const [r] = await google(`${raizFirestore()}/documents:batchGet`, { method: 'POST', body: JSON.stringify({ documents: [nombreDoc(ruta)], transaction }) });
    return new Instantanea(ruta, r.found || null);
  }
  try {
    return new Instantanea(ruta, await google(`${raizFirestore()}/documents/${ruta}`));
  } catch (e) {
    if (e.status === 404) return new Instantanea(ruta, null);
    throw e;
  }
}

const commit = (writes, transaction) => google(`${raizFirestore()}/documents:commit`, { method: 'POST', body: JSON.stringify({ writes, ...(transaction ? { transaction } : {}) }) });

class Documento {
  constructor(ruta) { this.ruta = ruta; this.id = ruta.split('/').pop(); }
  get() { return leer(this.ruta); }
  set(datos, opciones) { return commit([escritura(this.ruta, datos, opciones)]); }
  update(datos) { return commit([escritura(this.ruta, datos, { update: true })]); }
}

const idNuevo = () => b64url(crypto.getRandomValues(new Uint8Array(15))).replace(/[-_]/g, '').padEnd(20, 'x').slice(0, 20);

export const db = {
  doc: (ruta) => new Documento(ruta),
  collection: (nombre) => ({ doc: (id = idNuevo()) => new Documento(`${nombre}/${id}`) }),

  /** Transacción: lee con tx.get y escribe con tx.set / tx.update. Se reintenta si otra la interrumpe. */
  async runTransaction(fn, intentos = 5) {
    for (let i = 1; ; i++) {
      const { transaction } = await google(`${raizFirestore()}/documents:beginTransaction`, { method: 'POST', body: '{}' });
      const writes = [];
      const tx = {
        get: (ref) => leer(ref.ruta, transaction),
        set: (ref, datos, opciones) => { writes.push(escritura(ref.ruta, datos, opciones)); },
        update: (ref, datos) => { writes.push(escritura(ref.ruta, datos, { update: true })); }
      };
      try {
        const resultado = await fn(tx);
        await commit(writes, transaction);
        return resultado;
      } catch (e) {
        // Si fallamos antes del commit, se suelta la transacción (sin esperar).
        google(`${raizFirestore()}/documents:rollback`, { method: 'POST', body: JSON.stringify({ transaction }) }).catch(() => {});
        if (e.estado === 'ABORTED' && i < intentos) continue;
        throw e;
      }
    }
  }
};

// ---------- Authentication ----------

const raizAuth = () => EMULADOR() ? `http://${env('FIREBASE_AUTH_EMULATOR_HOST')}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com';

export const auth = {
  /** Nombre y correo de una cuenta (como firebase-admin: falla si no existe). */
  async getUser(uid) {
    const d = await google(`${raizAuth()}/v1/projects/${PROYECTO()}/accounts:lookup`, { method: 'POST', body: JSON.stringify({ localId: [uid] }) });
    const u = d.users?.[0];
    if (!u) throw new Error('Cuenta no encontrada: ' + uid);
    return { uid: u.localId, email: u.email, displayName: u.displayName };
  }
};

// Llaves públicas con que Google firma los tokens de sesión (se renuevan cada pocas horas).
const LLAVES = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let llavesCache = { llaves: {}, vence: 0 };
async function llavePublica(kid) {
  if (!llavesCache.llaves[kid] || llavesCache.vence < Date.now()) {
    const r = await fetch(LLAVES);
    if (!r.ok) throw new Error('No se pudieron leer las llaves de Firebase Auth');
    const edad = Number(/max-age=(\d+)/.exec(r.headers.get('cache-control') || '')?.[1] || 3600);
    const { keys } = await r.json();
    llavesCache = { llaves: Object.fromEntries(keys.map(k => [k.kid, k])), vence: Date.now() + edad * 1000 };
  }
  const jwk = llavesCache.llaves[kid];
  return jwk && crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
}

/** Revisa un token de sesión de Firebase (firma, proyecto y vigencia) y devuelve sus datos con uid. */
export async function verificarToken(token) {
  const [h, p, firma] = String(token).split('.');
  const cabecera = JSON.parse(new TextDecoder().decode(desdeB64url(h)));
  const datos = JSON.parse(new TextDecoder().decode(desdeB64url(p)));
  const proyecto = PROYECTO();
  const ahora = Date.now() / 1000;
  if (datos.aud !== proyecto || datos.iss !== 'https://securetoken.google.com/' + proyecto) {
    throw new Error(`Token del proyecto "${datos.aud}", pero la cuenta de servicio es de "${proyecto}"`);
  }
  if (!(datos.exp > ahora) || !(datos.iat <= ahora + 300) || !(datos.auth_time <= ahora + 300)) throw new Error('Token vencido');
  if (typeof datos.sub !== 'string' || !datos.sub || datos.sub.length > 128) throw new Error('Token sin usuario');
  if (!EMULADOR()) { // el emulador de Auth entrega tokens sin firma
    if (cabecera.alg !== 'RS256') throw new Error('Token con algoritmo inválido');
    const llave = await llavePublica(cabecera.kid);
    if (!llave || !await crypto.subtle.verify('RSASSA-PKCS1-v1_5', llave, desdeB64url(firma), new TextEncoder().encode(h + '.' + p))) {
      throw new Error('Firma inválida');
    }
  }
  return { ...datos, uid: datos.sub };
}

/** Usuario de la sesión según el token "Authorization: Bearer ..." o null. */
export async function usuarioDe(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!token) return null;
  try { return await verificarToken(token); } catch (e) {
    console.warn('Sesión rechazada:', e.message); // sin el token: solo el motivo
    return null;
  }
}

// ---------- Storage ----------

const codificar = (s) => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());

/** Enlace temporal de lectura a un archivo de Storage (firma V4, como getSignedUrl de firebase-admin). */
export async function enlaceArchivo(ruta, segundos) {
  if (EMULADOR()) return enlaceEmulador(ruta);
  const c = cuenta();
  const fecha = new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''); // 20261215T180000Z
  const alcance = `${fecha.slice(0, 8)}/auto/storage/goog4_request`;
  const camino = `/${BUCKET()}/${ruta.split('/').map(codificar).join('/')}`;
  const consulta = Object.entries({
    'X-Goog-Algorithm': 'GOOG4-RSA-SHA256',
    'X-Goog-Credential': `${c.client_email}/${alcance}`,
    'X-Goog-Date': fecha,
    'X-Goog-Expires': String(Math.min(segundos, 604800)),
    'X-Goog-SignedHeaders': 'host'
  }).map(([k, v]) => `${codificar(k)}=${codificar(v)}`).sort().join('&');
  const pedido = ['GET', camino, consulta, 'host:storage.googleapis.com', '', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const resumen = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pedido)));
  const firma = hex(await firmar(['GOOG4-RSA-SHA256', fecha, alcance, resumen].join('\n')));
  return `https://storage.googleapis.com${camino}?${consulta}&X-Goog-Signature=${firma}`;
}

// El emulador no firma URLs: se usa un token de descarga.
async function enlaceEmulador(ruta) {
  const base = `http://${env('FIREBASE_STORAGE_EMULATOR_HOST')}/v0/b/${BUCKET()}/o/${encodeURIComponent(ruta)}`;
  let meta = await google(base);
  if (!meta.downloadTokens) meta = await google(base + '?create_token=true', { method: 'POST', body: '{}' });
  return `${base}?alt=media&token=${meta.downloadTokens.split(',')[0]}`;
}
