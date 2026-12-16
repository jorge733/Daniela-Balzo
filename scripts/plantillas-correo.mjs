/* Arma las plantillas de los correos de cuentas (Supabase Auth) con el mismo diseño de los avisos de venta.
   Uso: npm run plantillas  → supabase/plantillas/*.html
   Después se copian a mano en Supabase: Authentication > Emails > Templates (asunto y cuerpo de cada una).
   {{ .ConfirmationURL }} y {{ .Data.nombre }} los completa Supabase al enviar. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.SITE_URL = 'https://www.negramora.cl'; // logo y pie
const { marco, boton, parrafo, C } = await import('../api/_lib/aviso.js');

const SALIDA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../supabase/plantillas');
const hola = 'Hola{{ if .Data.nombre }} {{ .Data.nombre }}{{ end }},';
const letraChica = (texto) => parrafo(texto, `font-size: 13px; color: ${C.gris}`);

const plantillas = {
  'confirmar-cuenta': {
    asunto: 'Confirma tu cuenta en Negra Mora',
    html: marco({
      previa: 'Confirma tu correo para terminar de crear tu cuenta.',
      etiqueta: 'Tu cuenta',
      titulo: 'Confirma tu correo',
      cuerpo: `${parrafo(hola)}
${parrafo('Gracias por crear tu cuenta en Negra Mora. Para terminar, confirma que este correo es tuyo:')}
${boton('{{ .ConfirmationURL }}', 'Confirmar mi correo')}
${letraChica('Al confirmar vuelves al sitio con tu sesión iniciada. Si no creaste una cuenta, puedes ignorar este correo.')}`
    })
  },
  'recuperar-clave': {
    asunto: 'Cambia tu contraseña de Negra Mora',
    html: marco({
      previa: 'Elige una contraseña nueva para tu cuenta.',
      etiqueta: 'Tu cuenta',
      titulo: 'Elige una contraseña nueva',
      cuerpo: `${parrafo(hola)}
${parrafo('Pediste cambiar la contraseña de tu cuenta en Negra Mora. Haz clic en el botón para elegir una nueva:')}
${boton('{{ .ConfirmationURL }}', 'Elegir contraseña nueva')}
${letraChica('El enlace sirve una sola vez y vence en una hora. Si no lo pediste tú, ignora este correo: tu contraseña sigue igual.')}`
    })
  },
  'cambiar-correo': {
    asunto: 'Confirma tu nuevo correo en Negra Mora',
    html: marco({
      previa: 'Confirma el cambio de correo de tu cuenta.',
      etiqueta: 'Tu cuenta',
      titulo: 'Confirma tu nuevo correo',
      cuerpo: `${parrafo(hola)}
${parrafo('Pediste cambiar el correo de tu cuenta en Negra Mora de <strong>{{ .Email }}</strong> a <strong>{{ .NewEmail }}</strong>. Confírmalo aquí:')}
${boton('{{ .ConfirmationURL }}', 'Confirmar el cambio')}
${letraChica('Si no lo pediste tú, ignora este correo: tu cuenta sigue con el correo de siempre.')}`
    })
  }
};

fs.mkdirSync(SALIDA, { recursive: true });
for (const [nombre, { asunto, html }] of Object.entries(plantillas)) {
  fs.writeFileSync(path.join(SALIDA, `${nombre}.html`), `<!-- Asunto: ${asunto} -->\n${html}\n`);
  console.log(`supabase/plantillas/${nombre}.html  (asunto: ${asunto})`);
}
