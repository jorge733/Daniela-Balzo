/* firebase-admin para los scripts de Node (sembrar.mjs y crear-admin.mjs). Las funciones de /api no lo usan:
   usan api/_lib/firebase.js, que funciona en Cloudflare.
   Con FIREBASE_SERVICE_ACCOUNT (JSON o JSON en base64) o, con FIRESTORE_EMULATOR_HOST, contra los emuladores. */
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

export const EMULADOR = !!process.env.FIRESTORE_EMULATOR_HOST;

function credenciales() {
  const crudo = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!crudo) throw new Error('Falta la variable FIREBASE_SERVICE_ACCOUNT');
  try {
    return JSON.parse(crudo.trim().startsWith('{') ? crudo : Buffer.from(crudo, 'base64').toString('utf8'));
  } catch (e) {
    // Sin el mensaje original: podría incluir un trozo de la clave privada.
    throw new Error('FIREBASE_SERVICE_ACCOUNT no es un JSON válido (¿se pegó incompleto?)');
  }
}

if (!getApps().length) {
  if (EMULADOR) {
    const projectId = process.env.GCLOUD_PROJECT || 'demo-negramora';
    initializeApp({ projectId, storageBucket: process.env.FIREBASE_STORAGE_BUCKET || `${projectId}.appspot.com` });
  } else {
    const cuenta = credenciales();
    initializeApp({
      credential: cert(cuenta),
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET || `${cuenta.project_id}.firebasestorage.app`
    });
  }
}

export const auth = getAuth();
export const db = getFirestore();
export const bucket = getStorage().bucket();

