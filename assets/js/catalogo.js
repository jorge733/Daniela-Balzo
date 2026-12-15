/* Catálogo de productos (bananos, alforjas, estuches, billeteras…), editable desde el panel.
   Los valores originales son los del Catálogo 2026 en PDF; lo que Daniela guarda vive en Firestore
   (sitio/catalogo) y se lee con la API REST, igual que las clases presenciales.
   Se compra por WhatsApp: cada producto tiene su botón con el mensaje ya escrito. */

const NMK = (() => {
  const { esc, clp } = NM;
  const f = (n) => 'catalogo/' + n + '.jpg';
  const item = (nombre, fotos, precio = 0, detalle = '') => ({ nombre, precio, detalle, fotos: fotos.map(f), vendido: false });
  const CINTA = 'Cinta de mochila y broches tip-top negro\nCosturas reforzadas con sesgo';

  // Cada categoría: título, precio (texto libre), lo principal (en negrita), detalles (uno por línea),
  // foto de portada (opcional) y sus productos. Un producto sin precio muestra el de su categoría.
  const CATALOGO = [
    { id: 'banano-m-horizontal', titulo: 'Banano M horizontal', precio: '$15.000', visible: true, portada: '',
      destacado: 'Fuelle y 2 bolsillos con cierre.\nAmplio y compacto.\nCintura ajustable.',
      detalles: 'Hecho con textil reutilizado\nMedidas: ancho 21 cm x alto 14 cm y 2 cm de profundidad\n' + CINTA,
      items: [item('Banano M 1', ['banano-m-1']), item('Banano M 2', ['banano-m-2']), item('Banano M 3', ['banano-m-3']),
        item('Banano M 5', ['banano-m-5']), item('Banano M 11', ['banano-m-11']), item('Banano M 13', ['banano-m-13'])] },
    { id: 'banano-m-redondo', titulo: 'Banano M redondo', precio: '$12.500', visible: true, portada: '',
      destacado: '2 bolsillos con cierre.\nFirme, amplio y compacto.\nCintura ajustable.',
      detalles: 'Duratex 600 y estampados de tela reutilizada\nMedidas: ancho 30 cm x alto 14 cm y 8 cm de profundidad\n' + CINTA,
      items: [item('Banano redondo M 1', ['banano-redondo-m-1']), item('Banano redondo M 2', ['banano-redondo-m-2']),
        item('Banano redondo M 3', ['banano-redondo-m-3']), item('Banano redondo M 14', ['banano-redondo-m-14', 'banano-redondo-m-14-detalle'])] },
    { id: 'banano-xl-redondo', titulo: 'Banano XL redondo', precio: '$15.000', visible: true, portada: f('banano-xl-redondo'),
      destacado: '2 bolsillos con cierre.\nFirme, amplio y compacto.',
      detalles: 'Duratex 600 y estampados de tela reutilizada\nMedidas: ancho 34 cm x alto 16,5 cm y 12 cm de profundidad\n' + CINTA,
      items: [item('Banano redondo XL 1', ['banano-redondo-xl-1'])] },
    { id: 'alforjas', titulo: 'Alforjas', precio: '$15.000', visible: true, portada: f('alforjas'),
      destacado: 'Fuelle y 2 bolsillos.\nCintura ajustable.',
      detalles: 'Hechas con un minucioso trabajo de reciclaje textil\nMedidas: ancho 16 cm x alto 20,5 cm y 4 cm de profundidad\n' + CINTA,
      items: [item('Alforja 1', ['alforja-1']), item('Alforja 2', ['alforja-2', 'alforja-2-reverso']),
        item('Alforja 3', ['alforja-3']), item('Alforja 5', ['alforja-5'])] },
    { id: 'banano-xl', titulo: 'Banano XL', precio: '$20.000', visible: true, portada: f('banano-xl'),
      destacado: 'Fuelle grande y 3 bolsillos.\nFirme, amplio y compacto.\nCintura ajustable.',
      detalles: 'Duratex 600 y estampados de telas reutilizadas\n' + CINTA,
      items: [item('Banano XL 1', ['banano-xl-1']), item('Banano XL 2', ['banano-xl-2', 'banano-xl-2-reverso'])] },
    { id: 'estuches', titulo: 'Estuches', precio: '$10.000 - $12.000', visible: true, portada: f('estuches'),
      destacado: 'Para guardar objetos personales: lentes, documentos, tabaco, maquillaje, toallas menstruales, etc.\nTienen 2 bolsillos interiores.',
      detalles: 'Tela reutilizada\nMedidas: ancho 9,5 cm x alto 11 cm cerrado; ancho 19,5 cm x alto 18,5 cm abierto\nBroche o amarras para cerrar',
      items: [['1', 10000], ['2', 10000], ['3', 10000], ['5', 10000], ['6', 12000], ['8', 10000], ['9', 12000], ['11', 0]]
        .map(([n, p]) => item('Estuche modelo ' + n, ['estuche-' + n + 'a', 'estuche-' + n + 'b'], p)) },
    { id: 'billeteras', titulo: 'Billeteras', precio: '$7.000', visible: true, portada: f('billeteras'),
      destacado: 'Con billetero, monedero con cierre y tarjetero.',
      detalles: 'Medidas: ancho 11 cm x alto 11 cm cerrada; ancho 27,5 cm x alto 11 cm abierta',
      items: ['2', '3', '4', '5', '6', '7', '8', '9', '11', '12']
        .map(n => item('Billetera ' + n, ['3', '4', '6'].includes(n) ? ['a', 'b', 'c'].map(l => 'billetera-' + n + l) : ['billetera-' + n])) },
    { id: 'bolsos', titulo: 'Bolsos con fuelle y amarras', precio: '$20.000', visible: true, portada: f('bolsos'),
      destacado: 'Bolsos forrados.\nCada modelo es único.',
      detalles: 'Hechos con material textil reciclado\nMedidas: 32 x 20 cm\nAmarras para cerrar\nBolsillos exteriores',
      items: [item('Bolso 1', ['bolso-1'], 20000), item('Bolso 2', ['bolso-2'], 20000)] },
    { id: 'tops', titulo: 'Top lycra fría', precio: '$7.000, 2 x $10.000', visible: true, portada: '',
      destacado: 'Con escote reversible.',
      detalles: 'Puedes ponerlo con escote en V o escote redondo\nLa lycra fría es una tela elasticada, respirable y resistente al lavado\nIdeal para un outfit formal o semi formal\nTiene forro en la parte del busto',
      items: [item('Top 1 rosa', ['top-1'], 7000, 'Talla M'), item('Top 3 rosa claro', ['top-3'], 8000, 'Talla M')] },
    { id: 'monederos', titulo: 'Monederos', precio: '$5.000', visible: true, portada: f('monederos'),
      destacado: '100% upcycling.\nCada lado del monedero es de un diseño diferente.',
      detalles: 'Forrados y hechos con materiales textiles recuperados\nMedidas: 10 x 7 cm aprox.\nCaben tarjetas de todo tipo y monedas',
      items: ['5', '6', '7', '11', '12', '13', '14', '15'].map(n => item('Monedero ' + n, ['monedero-' + n])) }
  ];

  // ---------- Datos guardados ----------
  let catalogo = (() => { try { return JSON.parse(sessionStorage.getItem('nm_catalogo') || 'null'); } catch (e) { return null; } })() || CATALOGO;

  const foto = (x) => NM.foto(x || 'accesorios-08.jpg');
  const lineas = (s) => String(s || '').split('\n').map(l => l.trim()).filter(Boolean);
  const visibles = () => catalogo.filter(c => c.visible !== false && (c.items || []).length);
  const precioItem = (c, p) => p.precio ? clp(p.precio) : c.precio;
  const whatsapp = (c, p) => `https://wa.me/${NM.CONTACTO.whatsapp}?text=${encodeURIComponent(
    `Hola Daniela, quiero comprar ${p.nombre} (${c.titulo}, ${precioItem(c, p)}) del catálogo. ¿Está disponible?`)}`;

  // ---------- Pintar ----------
  const producto = (c, p) => {
    const fotos = (p.fotos || []).length ? p.fotos : [c.portada];
    return `
    <article class="tarjeta producto${p.vendido ? ' vendido' : ''}">
      <div class="img fotos-producto" data-galeria="propia">${fotos.map((x, i) =>
        `<button type="button" data-src="${esc(foto(x))}"${i ? ' hidden' : ''}><img src="${esc(foto(x))}" alt="${esc(p.nombre)}, foto ${i + 1}" loading="lazy"></button>`).join('')}
        ${p.vendido ? '<span class="chip">Vendido</span>' : fotos.length > 1 ? `<span class="chip">${fotos.length} fotos</span>` : ''}
      </div>
      <div class="cuerpo">
        <h3>${esc(p.nombre)}</h3>
        ${p.detalle ? `<p>${esc(p.detalle)}</p>` : ''}
        <div class="pie-tarjeta">
          <span class="precio">${esc(precioItem(c, p))}</span>
          ${p.vendido ? '<span class="estado-vendido">Ya se vendió</span>'
            : `<a class="btn btn-chico" href="${esc(whatsapp(c, p))}" target="_blank" rel="noopener">Lo quiero</a>`}
        </div>
      </div>
    </article>`;
  };

  // Por categoría: a la izquierda su foto, precio y descripción (fija al bajar); a la derecha sus productos.
  const categoria = (c, k) => `
    <section class="banda${k % 2 ? ' banda-suave' : ''}" id="${esc(c.id)}">
      <div class="wrap catalogo-cat">
        <div class="catalogo-intro">
          ${c.portada ? `<img src="${esc(foto(c.portada))}" alt="${esc(c.titulo)}" loading="lazy">` : ''}
          <h2 class="hilo">${esc(c.titulo)}</h2>
          ${c.precio ? `<p class="precio-grande">${esc(c.precio)}</p>` : ''}
          ${lineas(c.destacado).map(l => `<p class="destacado">${NM.fmt(l)}</p>`).join('')}
          ${lineas(c.detalles).length ? `<ul class="lista-check">${lineas(c.detalles).map(l => `<li>${NM.fmt(l)}</li>`).join('')}</ul>` : ''}
        </div>
        <div class="tarjetas productos">${c.items.map(p => producto(c, p)).join('')}</div>
      </div>
    </section>`;

  const poner = (el, html) => { if (el.dataset.pintado !== html) { el.innerHTML = html; el.dataset.pintado = html; } };

  function pintar() {
    const lista = visibles();
    document.querySelectorAll('[data-catalogo-nav]').forEach(el =>
      poner(el, lista.map(c => `<a href="#${esc(c.id)}">${esc(c.titulo)}</a>`).join('')));
    document.querySelectorAll('[data-catalogo]').forEach(el =>
      poner(el, lista.length ? lista.map(categoria).join('')
        : '<section class="banda"><div class="wrap"><p class="vacio">Pronto habrá productos en el catálogo.</p></div></section>'));
  }

  // ---------- Lectura desde Firestore (API REST, sin cargar Firebase) ----------
  function valor(v) {
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return v.doubleValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(valor);
    if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, valor(x)]));
    return null;
  }
  const script = document.currentScript;
  async function cargar() {
    const { FIREBASE, EMULADORES } = await import(new URL('config.js', script.src));
    const r = await fetch((EMULADORES ? 'http://127.0.0.1:8080' : 'https://firestore.googleapis.com') +
      `/v1/projects/${FIREBASE.projectId}/databases/(default)/documents/sitio/catalogo`);
    const lista = r.ok ? (await r.json()).fields?.lista : null;
    if (lista) {
      catalogo = valor(lista);
      try { sessionStorage.setItem('nm_catalogo', JSON.stringify(catalogo)); } catch (e) {}
    }
    pintar();
    // Con #estuches en la dirección, se baja a esa categoría cuando ya está dibujada
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  }

  if (document.querySelector('[data-catalogo]')) {
    pintar();
    cargar().catch(() => {});
  }

  return { CATALOGO, foto };
})();
