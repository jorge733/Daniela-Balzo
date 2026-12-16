# Daniela Balzo · Negra Mora

Prototipo del nuevo sitio web de **Daniela Balzo** (Negra Mora Diseños): clases de costura, portafolio y venta de cursos online. Reemplaza el sitio de Wix ([danibalzog.wixsite.com/misitio](https://danibalzog.wixsite.com/misitio)) manteniendo su diseño, textos y fotos.

## Qué incluye

| Sección | Páginas |
| --- | --- |
| Sitio actual (migrado desde Wix) | `index.html`, `quien-soy.html`, `talleres.html`, `cursos.html`, `clases-online.html`, `clases-grupales.html`, `clases-domicilio.html`, `vestuario.html`, `accesorios.html`, `ilustracion-textil.html`, `arte-terapia.html`, `contacto.html` |
| Clases presenciales agregadas desde el panel | `clase.html?id=…` |
| Pago de clases presenciales | Botón "Pagar e inscribirme" en cada clase con precio; vuelta de Mercado Pago en `inscripcion.html` |
| Venta de cursos online | `cursos-online.html` (catálogo), `curso.html?id=…` (ficha, cuenta y pago con Mercado Pago) |
| Venta de patrones en PDF | `patrones.html` (patrones por categoría), `patron.html?id=…` (fotos, precio, detalles, cuenta y pago). El PDF queda en Mis cursos |
| Catálogo de productos | `catalogo.html` (bananos, alforjas, estuches, billeteras, bolsos, tops y monederos del Catálogo 2026; se compran por WhatsApp con el botón "Lo quiero") |
| Aula de alumnas | `aula.html` (inicio de sesión, mis cursos, videos, materiales, avance y descarga de patrones) |
| Panel de Daniela | `panel.html` (cursos online con videos y materiales, patrones con fotos y PDF, clases presenciales, talleres realizados, catálogo de productos, textos y fotos de cada página, galerías del portafolio, datos de contacto, ventas) |
| Legal y errores | `terminos.html`, `privacidad.html` (borradores), `404.html` |

## Cómo funciona

- **Sitio estático** (HTML, CSS y JS sin compilar) publicado en Vercel.
- **Firebase Authentication**: cuentas de alumnas y de Daniela (correo y contraseña, recuperación por correo).
- **Firestore**: cursos y patrones (los patrones van en `cursos` con `tipo: "patron"`, varias `fotos` y su PDF en `materiales`; así comparten compra, acceso, aula y enlaces de descarga), textos y fotos editables de cada página (`sitio/textos`: en el HTML van marcados con `data-texto` y el panel lee de ahí el valor original), galerías del portafolio (`sitio/galerias`), clases presenciales y talleres (`sitio/presenciales`, `sitio/talleres`), catálogo de productos (`sitio/catalogo`; los valores originales, sacados del PDF, están en `assets/js/catalogo.js` y las fotos en `assets/img/catalogo/`), accesos, avance y ventas. Las reglas están en `firestore.rules`.
- **Firebase Storage**: videos y materiales. Solo Daniela sube; las alumnas los ven con un enlace temporal (4 horas) que entrega `/api/archivo` después de revisar que compraron el curso. Reglas en `storage.rules`.
- **Pagos**: los cursos online se compran con cuenta (dan acceso al aula). Las clases presenciales se pagan sin cuenta: quien se inscribe deja nombre, correo y WhatsApp, queda en `inscripciones/` y la venta aparece en el panel con un botón para coordinar el horario. El precio lo pone siempre el servidor (lo guardado en el panel o los valores de `assets/js/datos.js`).
- **Funciones del servidor** (`/api`, en Cloudflare Pages Functions y, mientras dure la migración, también en Vercel): crean el pago en Mercado Pago, reciben la notificación (webhook), confirman el pago al volver y firman los enlaces de los videos. Las compras solo las escribe el servidor.
- **Correos de cada venta**: cada venta nueva (curso online o inscripción a clase) le llega a Daniela por correo con los datos de quien pagó, y quien pagó recibe un correo de confirmación (si lo responde, le llega a Daniela). Se envían con Resend (`api/_lib/aviso.js`). Sin `RESEND_API_KEY` solo quedan en el registro de la función.

## Probarlo en local

Necesita Node 24, Java 21 (para los emuladores) y `firebase-tools`.

```bash
npm install
npm run emuladores   # terminal 1: Auth, Firestore y Storage en local (UI en http://localhost:4000)
npm run sembrar      # una vez: cursos de ejemplo y cuentas de prueba
npm run dev          # terminal 2: sitio y /api con Cloudflare (wrangler) en http://localhost:5173
```

`npm run dev` arma `dist/` (lo mismo que se publica en Cloudflare Pages) y lo vuelve a armar al guardar cambios en las páginas o en `assets/`. Para probar con credenciales reales (por ejemplo, las de prueba de Mercado Pago), ponerlas en un archivo `.dev.vars` con el formato de `.env.example` (no se sube al repositorio). Mientras el sitio siga en Vercel, `npm run dev:vercel` levanta el servidor anterior, que imita a Vercel con Node.

Cuentas de prueba (solo existen en los emuladores): `panel@prueba.test` y `alumna@prueba.test`, contraseña `prueba123`.
Sin credenciales de Mercado Pago, el pago se simula con `/api/simular-pago` (solo funciona con emuladores).

## Para publicar

1. Crear el proyecto en Firebase y activar Authentication (correo/contraseña), Firestore y Storage (Storage requiere el plan Blaze; poner una alerta de presupuesto).
2. Pegar la configuración web en `assets/js/config.js` y publicar las reglas: `firebase deploy --only firestore:rules,storage --project <id>`.
3. En Cloudflare (*Workers & Pages > Create > Pages > Connect to Git*), conectar este repositorio: rama de producción `main`, sin framework, comando de compilación `npm run build:cloudflare` y carpeta de salida `dist`. En *Settings > Variables and Secrets*, cargar las variables de `.env.example` como *Secret* (cuenta de servicio, credenciales de Mercado Pago, clave del webhook, clave de Resend para los avisos y, solo en *Production*, `SITE_URL`). Mientras dure la migración, Vercel sigue publicando `main` con las mismas variables.
   Cada rama que se sube a GitHub queda publicada como vista previa en `https://<rama>.negramora.pages.dev` (no la indexa Google; ver `_headers`). Las vistas previas usan el mismo Firebase y Mercado Pago que el sitio real: un pago completado ahí es un pago real. Sin `RESEND_API_KEY` las ventas se registran igual, solo no salen los correos.
4. En Mercado Pago, configurar el webhook a `https://www.negramora.cl/api/webhook-mp` (evento "Pagos").
5. Crear la cuenta de Daniela en Authentication y darle acceso al panel con `scripts/crear-admin.mjs`.
6. Con el dominio ya conectado, actualizar la vista previa al compartir, las direcciones canónicas y `sitemap.xml`: `node scripts/vista-previa.mjs https://<dominio>` (por defecto usa `https://www.negramora.cl`). Al agregar o quitar páginas públicas, volver a correrlo (necesita Chrome y ffmpeg para regenerar la imagen; con `--sin-imagen` solo cambia las direcciones).
7. Completar lo marcado como pendiente en `terminos.html` y `privacidad.html` y conectar el dominio.
8. Verificar `negramora.cl` en Resend para que los avisos de venta salgan desde el dominio y no caigan en spam: en Resend, *Domains > Add Domain* con `negramora.cl`. Copiar los registros DNS que muestra (TXT de DKIM, y MX y TXT de SPF en `send`) en la zona DNS de DonWeb (los DNS del dominio están ahí), y esperar a que queden en *Verified*. El dominio no tiene otros registros de correo, así que no se pisa nada. Después, en Vercel, poner `AVISO_REMITENTE=Negra Mora <avisos@negramora.cl>` y volver a publicar. Sin el dominio verificado, Resend no deja enviar la confirmación a quienes compran (solo el aviso a Daniela). No hace falta crear una casilla de correo: `avisos@` solo envía; las respuestas al aviso le llegan a quien compró y las respuestas a la confirmación, a Daniela. Daniela sigue usando su Gmail.

## Estructura

```
api/                   Funciones del servidor (Mercado Pago y enlaces de archivos)
  _lib/                Firebase por REST (sirve en Cloudflare), Mercado Pago y utilidades
functions/api/         Rutas de Cloudflare Pages: llaman a las funciones de api/
assets/
  css/styles.css       Estilos (paleta y tipografía del sitio original)
  img/                 Fotos del sitio de Wix, optimizadas para web
  js/config.js         Configuración de Firebase (emuladores en localhost)
  js/datos.js          Contacto, textos por defecto y utilidades
  js/nube.js           Conexión con Firebase (cuentas, cursos, archivos, /api)
  js/publico.js        Catálogo público vía API REST (sin cargar Firebase)
  js/contenido.js       Clases presenciales y talleres (valores originales y lectura de lo editado)
  js/layout.js         Encabezado, menú, pie, botón de WhatsApp y textos editables
  js/catalogo.js       Catálogo de productos (valores originales y lectura de lo editado)
  js/galerias.js       Galerías con visor de fotos
  js/tienda.js         Ficha de curso o patrón y compra
  js/aula.js           Aula virtual
  js/panel.js          Panel de administración
scripts/               Compilación para Cloudflare, servidor local, datos de prueba y alta de administradoras
firestore.rules        Reglas de la base de datos
storage.rules          Reglas de los archivos
```

Desarrollado por [BenedettoWebs](https://benedettowebs.vercel.app) · Santiago Benedetto.
