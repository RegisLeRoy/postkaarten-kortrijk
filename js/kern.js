// Gedeeld door de viewer en het beheer: kaart, lijst, detail en vergelijking met nu.
/* global L */
export const $ = i => document.getElementById(i);
export const ROOT = new URL('../', import.meta.url).href;
/* Foto's staan als pad vanaf de hoofdmap in data/kaarten.json. Een nog niet gepubliceerde foto is een data-URL. */
export const adres = p => !p ? '' : p.startsWith('data:') ? p : ROOT + p;
export const el = (tag, props) => Object.assign(document.createElement(tag), props);

/* Wat het beheer aan de viewer toevoegt. */
let haak = { beheer: false, wijzig() {}, toon() {}, label: c => ({ textContent: c.year || 'Jaar onbekend' }), straathulp: null, fotohulp: null };

$('work').insertAdjacentHTML('afterbegin', `<div id="mapbox"><div id="map"></div>
  <div id="search"><form id="sf"><input id="q" type="search" aria-label="Zoek een straat in Kortrijk" placeholder="Zoek een straat in Kortrijk" autocomplete="off"><button>Zoek</button></form><div id="hits" aria-live="polite"></div></div>
  <div id="hint" role="status" hidden></div><div id="nomap" role="alert" hidden><h2>De achtergrondkaart laadt niet</h2><p>Controleer je internetverbinding of een blokkering door je netwerk.</p><button id="retry">Opnieuw proberen</button></div></div>`);
document.body.insertAdjacentHTML('beforeend', `<dialog id="cmp" aria-labelledby="c-title"><div class="bar"><h2 id="c-title" tabindex="-1" autofocus></h2>
  <div class="seg" id="src"><button data-v="air">Luchtfoto</button><button data-v="street">Street View</button><button data-v="photo">Foto van nu</button></div>
  <div class="seg" id="mode"><button data-v="side">Naast elkaar</button><button data-v="over">Over elkaar</button></div><button id="c-close">Sluiten</button></div>
 <div id="stage"><div id="then"><img id="c-img" alt="" draggable="false"><span class="tag" id="c-then"></span></div><div id="now"></div></div>
 <div class="bar"><div class="bar" id="tools" style="padding:0"><label>Zichtbaarheid<input id="o-op" type="range" min="0" max="100"></label><label>Grootte<input id="o-size" type="range" min="10" max="150"></label><button id="o-lock" aria-pressed="false"></button></div>
  <button id="c-photo">Foto van nu kiezen</button><a class="btn" id="l-sv" target="_blank" rel="noopener">Open in Street View</a><a class="btn main" id="l-ge" target="_blank" rel="noopener">Open in Google Earth</a></div></dialog>
<dialog id="galerij" aria-labelledby="gal-title"><div class="bar"><h2 id="gal-title"></h2><button id="gal-close" autofocus>Sluiten</button></div><div id="gal-lijst"></div></dialog>
<dialog id="groot" aria-labelledby="g-title"><div class="bar"><h2 id="g-title"></h2><div class="seg" id="g-blader"><button id="g-vorige">Vorige</button><button id="g-volgende">Volgende</button></div><button id="g-kaart">Toon op de kaart</button><button id="g-zoom"></button><button id="g-close" autofocus>Sluiten</button></div><div id="g-vak"><img id="g-img" alt=""></div></dialog>
<div id="toast" role="status" hidden><span></span><button>Ongedaan maken</button></div>`);

const WMTS = 'https://geo.api.vlaanderen.be/';
const tile = (svc, layer, opt) => L.tileLayer(`${WMTS}${svc}/wmts/1.0.0/${layer}/default/GoogleMapsVL/{z}/{y}/{x}.png`, { maxZoom: 21, attribution: 'Kaart: Digitaal Vlaanderen', ...opt });


/* ---------- Toestand ---------- */
let cards = [], sel = null, placing = false, zoek = '';
export const kaarten = () => cards;
export const zetKaarten = l => { cards = l; };
export const cur = () => cards.find(c => c.id === sel);
export const placed = c => Number.isFinite(c.lat) && Number.isFinite(c.lng);
const WIND = ['noord', 'noordoost', 'oost', 'zuidoost', 'zuid', 'zuidwest', 'west', 'noordwest'];
export const wind = h => `${WIND[Math.round(h / 45) % 8]} (${Math.round(h)}°)`;
export const rad = d => d * Math.PI / 180;
export const ahead = (c, m, h = c.head) => L.latLng(c.lat + m * Math.cos(rad(h)) / 111320, c.lng + m * Math.sin(rad(h)) / (111320 * Math.cos(rad(c.lat))));
const headingTo = (c, p) => (Math.atan2((p.lng - c.lng) * Math.cos(rad(c.lat)), p.lat - c.lat) * 180 / Math.PI + 360) % 360;

/* ---------- Kaart ---------- */
const map = L.map('map', { zoomControl: false, maxZoom: 21 }).setView([50.8283, 3.2655], 16);
map.attributionControl.setPrefix('');
L.control.zoom({ zoomInTitle: 'Inzoomen', zoomOutTitle: 'Uitzoomen' }).addTo(map);
const base = { 'OpenStreetMap': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 21, maxNativeZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-bijdragers</a>' }), 'Kaart van Vlaanderen': tile('GRB', 'grb_bsk'), 'Luchtfoto van nu': tile('OMWRGBMRVL', 'omwrgbmrvl'), 'Popp-kaart (1842–1879)': tile('HISTCART', 'popp'), 'Ferrariskaart (1777)': tile('HISTCART', 'ferraris') };
L.control.layers(base, null, { position: 'bottomleft' }).addTo(map);
/* Laadt een achtergrond niet, dan neemt de andere kaart het over. Lukt geen van beide, dan volgt uitleg. */
const spare = [base['OpenStreetMap'], base['Kaart van Vlaanderen']], dead = new Set();
for (const l of Object.values(base)) {
  let bad = 0, good = 0;
  l.on('tileload', () => { good++; dead.delete(l); $('nomap').hidden = true; });
  l.on('tileerror', () => {
    if (good || ++bad < 4 || dead.has(l) || !map.hasLayer(l)) return;
    dead.add(l); bad = 0; const next = spare.find(x => !dead.has(x));
    if (next) { map.removeLayer(l); next.addTo(map); toast('Deze achtergrond laadt niet. Je ziet nu een andere kaart.'); } else { $('nomap').hidden = false; $('toast').hidden = true; }
  });
}
$('retry').onclick = () => { $('nomap').hidden = true; dead.clear(); Object.values(base).forEach(l => map.removeLayer(l)); spare[0].addTo(map); };
spare[0].addTo(map);
const layer = L.layerGroup().addTo(map);
let cone = null, aim = null;

function drawMap() {
  layer.clearLayers(); cone = aim = null;
  for (const c of cards) {
    if (!placed(c)) continue;
    if (c.id === sel) { drawSelected(c); continue; }
    const im = document.createElement('img'); im.src = adres(c.klein); im.alt = '';
    L.marker([c.lat, c.lng], { icon: L.divIcon({ className: 'pin', html: im, iconSize: [66, 46] }), title: c.title || 'Zonder titel', alt: c.title || 'Zonder titel' })
      .on('click', () => placing ? 0 : select(c.id)).addTo(layer);
  }
}
const conePts = c => [[c.lat, c.lng], ...Array.from({ length: 11 }, (_, i) => ahead(c, 60, c.head - 25 + i * 5))];
function drawSelected(c) {
  cone = L.polygon(conePts(c), { color: '#b80f2a', weight: 1, fillOpacity: .28, interactive: false }).addTo(layer);
  const spot = L.marker([c.lat, c.lng], { draggable: haak.beheer, title: 'Standplaats van de fotograaf', icon: L.divIcon({ className: 'spot', iconSize: [24, 24] }) }).addTo(layer);
  if (haak.beheer) aim = L.marker(ahead(c, 60), { draggable: true, title: 'Kijkrichting', icon: L.divIcon({ className: 'aim', iconSize: [26, 26] }) }).addTo(layer);
  if (!haak.beheer) return;
  spot.on('drag', e => { ({ lat: c.lat, lng: c.lng } = e.latlng); cone.setLatLngs(conePts(c)); aim.setLatLng(ahead(c, 60)); }).on('dragend', () => { draaiStraatbeeld(c); haak.wijzig(c); });
  aim.on('drag', e => { c.head = headingTo(c, e.latlng); cone.setLatLngs(conePts(c)); haak.toon(c); }).on('dragend', () => { aim.setLatLng(ahead(c, 60)); draaiStraatbeeld(c); haak.wijzig(c); });
}
map.on('click', e => {
  const c = cur(); if (!placing || !c) return;
  c.lat = e.latlng.lat; c.lng = e.latlng.lng; draaiStraatbeeld(c); setPlacing(false); haak.wijzig(c); render();
  if (map.getZoom() < 18) map.setView(e.latlng, 18);
});
/* Een kleine verplaatsing behoudt het beeld van Street View, een grote niet. De kijkrichting draait mee. */
export function draaiStraatbeeld(c) {
  const p = /!1d(-?[\d.]+)!2d(-?[\d.]+)!3f[\d.]+/.exec(c.embed || '');
  c.embed = p && L.latLng(c.lat, c.lng).distanceTo([+p[1], +p[2]]) < 40 ? c.embed.replace(/!3f[\d.]+/, '!3f' + Math.round(c.head) % 360) : '';
}
export function setPlacing(on) {
  placing = on; $('hint').hidden = !on; $('hint').textContent = 'Klik op de plek waar de fotograaf stond';
  $('map').style.cursor = on ? 'crosshair' : '';
}

/* ---------- Zijpaneel ---------- */
export function select(id) {
  sel = id; const c = cur(); setPlacing(haak.beheer && !!c && !placed(c)); render(); map.invalidateSize({ animate: false }); // op een gsm is de kaart kleiner bij een open postkaart
  if (c && placed(c)) map.setView(ahead(c, 30), Math.max(18, map.getZoom()));
  $('side').scrollTop = 0;
  history.replaceState(null, '', c ? '#kaart=' + encodeURIComponent(c.id) : location.pathname + location.search);
}
/* Een link met #kaart=… opent meteen die postkaart. */
export function openLink() {
  const id = new URLSearchParams(location.hash.slice(1)).get('kaart');
  if (id && id !== sel && cards.some(c => c.id === id)) select(id);
  if (location.hash === '#galerij' && !$('galerij').open) openGalerij();
}
addEventListener('hashchange', openLink);

const opVolgorde = () => [...cards].sort((a, b) => b.added - a.added);
const past = c => !zoek || [c.title, c.year, c.src, haak.beheer ? c.note : ''].join(' ').toLocaleLowerCase('nl').includes(zoek);
$('filter').oninput = e => { zoek = e.target.value.trim().toLocaleLowerCase('nl'); lijst(); };
export function render() {
  const c = cur(); $('overview').hidden = !!c; $('edit').hidden = !c; drawMap();
  if (!c) return lijst();
  $('pic').src = adres(c.foto); $('pic').alt = c.title || 'Postkaart';
  $('compare').disabled = !placed(c); toonVergelijk(c); haak.toon(c);
}
function lijst() {
  const toon = opVolgorde().filter(past);
  $('count').textContent = cards.length === 1 ? '1 postkaart' : cards.length + ' postkaarten';
  $('geen').hidden = !!toon.length || !cards.length;
  $('list').replaceChildren(...toon.map(x => {
    const b = el('button', { className: 'card', onclick: () => select(x.id) }), d = el('div');
    d.append(el('b', { textContent: x.title || 'Zonder titel' }), el('span', haak.label(x)));
    b.append(el('img', { loading: 'lazy', src: adres(x.klein), alt: '' }), d); return b;
  }));
}
$('back').onclick = () => select(null);

let toastTimer;
export function toast(msg, undo) {
  const t = $('toast'), b = t.querySelector('button'); t.querySelector('span').textContent = msg; t.hidden = false; b.hidden = !undo;
  b.onclick = () => { t.hidden = true; undo(); }; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 8000);
}

/* ---------- Foto in het groot ---------- */
const grootKnop = el('button', { id: 'pic-groot', title: 'Bekijk de foto in het groot' });
{ const pic = $('pic'); pic.replaceWith(grootKnop); grootKnop.append(pic); }
/* Klik op de foto: van passend naar dubbel zo groot rond die plek, en terug. */
function zoom(on, x = .5, y = .5) {
  const v = $('g-vak'), i = $('g-img'); if (!i.naturalWidth) return;
  i.style.width = 0; // eerst meten zonder schuifbalken
  const past = Math.floor(Math.min(v.clientWidth, v.clientHeight * i.naturalWidth / i.naturalHeight));
  v.classList.toggle('zoom', on); i.style.width = past * (on ? 2 : 1) + 'px';
  $('g-zoom').textContent = on ? 'Uitzoomen' : 'Inzoomen';
  v.scrollLeft = x * i.offsetWidth - v.clientWidth / 2; v.scrollTop = y * i.offsetHeight - v.clientHeight / 2;
}
/* Uit de galerij kun je door alle postkaarten bladeren, uit het zijpaneel zie je alleen de gekozen kaart. */
let reeks = [], plek = 0;
function toonGroot(lijst, nr) {
  reeks = lijst; plek = (nr + lijst.length) % lijst.length; const c = reeks[plek];
  $('g-blader').hidden = reeks.length < 2; $('g-kaart').hidden = !$('galerij').open;
  $('g-title').textContent = c.title || 'Zonder titel'; $('g-img').src = adres(c.foto); $('g-img').alt = c.title || 'Postkaart';
  if (!$('groot').open) $('groot').showModal();
  zoom(false);
}
grootKnop.onclick = () => toonGroot([cur()], 0);
$('g-vorige').onclick = () => toonGroot(reeks, plek - 1);
$('g-volgende').onclick = () => toonGroot(reeks, plek + 1);
$('groot').onkeydown = e => {
  if (reeks.length < 2 || $('g-vak').classList.contains('zoom') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault(); toonGroot(reeks, plek + (e.key === 'ArrowLeft' ? -1 : 1));
};
$('g-kaart').onclick = () => { const c = reeks[plek]; $('groot').close(); $('galerij').close(); select(c.id); };
$('g-img').onload = () => zoom(false);
$('g-zoom').onclick = () => zoom(!$('g-vak').classList.contains('zoom'));
$('g-img').onclick = e => { const b = e.target.getBoundingClientRect(); zoom(!$('g-vak').classList.contains('zoom'), (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); };
$('g-vak').onclick = e => { if (e.target === e.currentTarget) $('groot').close(); };
$('g-close').onclick = () => $('groot').close();
addEventListener('resize', () => { if ($('groot').open) zoom(false); });

/* ---------- Galerij ---------- */
const galerijKnop = el('button', { id: 'galerij-open', textContent: 'Galerij' });
document.querySelector('header h1').after(galerijKnop);
const adresbalk = hash => history.replaceState(null, '', hash || location.pathname + location.search);
function openGalerij() {
  const alle = opVolgorde(); $('gal-title').textContent = alle.length === 1 ? '1 postkaart' : alle.length + ' postkaarten';
  $('gal-lijst').replaceChildren(...alle.map((c, i) => {
    const b = el('button', { onclick: () => toonGroot(alle, i) });
    b.append(el('img', { loading: 'lazy', src: adres(c.klein), alt: '' }), el('b', { textContent: c.title || 'Zonder titel' }), el('span', haak.label(c))); return b;
  }));
  $('galerij').showModal(); $('gal-lijst').scrollTop = 0; adresbalk('#galerij');
}
galerijKnop.onclick = openGalerij;
$('gal-close').onclick = () => $('galerij').close();
$('galerij').onclose = () => { if (location.hash === '#galerij') adresbalk(sel && '#kaart=' + encodeURIComponent(sel)); };

/* ---------- Straat zoeken ---------- */
$('sf').onsubmit = async e => {
  e.preventDefault(); const q = $('q').value.trim(); if (q.length < 2) return;
  const say = m => { const p = document.createElement('p'); p.textContent = m; $('hits').replaceChildren(p); };
  say('Zoeken…');
  try {
    const r = await fetch(`${WMTS}geolocation/v4/Location?c=5&q=${encodeURIComponent(/kortrijk|,/i.test(q) ? q : q + ', Kortrijk')}`);
    if (!r.ok) throw 0;
    const hits = (await r.json()).LocationResult || [];
    if (!hits.length) return say('Niets gevonden. Probeer alleen de straatnaam.');
    $('hits').replaceChildren(...hits.map(h => { const b = document.createElement('button'); b.type = 'button'; b.textContent = h.FormattedAddress; b.onclick = () => { map.setView([h.Location.Lat_WGS84, h.Location.Lon_WGS84], 18); $('hits').replaceChildren(); }; return b; }));
  } catch { say('Zoeken lukt nu niet. Je kunt de kaart zelf verschuiven.'); }
};
$('q').oninput = () => $('hits').replaceChildren();

/* ---------- Vergelijken ---------- */
let src = 'air', mode = 'side', air = null;
export const streetUrl = c => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${c.lat.toFixed(6)}%2C${c.lng.toFixed(6)}&heading=${Math.round(c.head)}&pitch=0&fov=80`;
const earthUrl = c => { const p = ahead(c, 70); return `https://earth.google.com/web/@${p.lat.toFixed(6)},${p.lng.toFixed(6)},20a,110d,35y,${c.head.toFixed(1)}h,75t,0r`; };
/* Alleen de insluitcode die Google Maps zelf geeft wordt aanvaard. */
export const embedSrc = t => { const m = /https:\/\/www\.google\.com\/maps\/embed\?pb=[^\s"'<>]+/.exec(t.replace(/&amp;/g, '&')); return m ? m[0] : ''; };

/* Een panorama is van bovenaf genomen en heeft geen vergelijking. Zonder plek blijft de knop staan: het beheer toont er een aanwijzing op. */
export const toonVergelijk = c => { $('compare').hidden = !!c.panorama && placed(c); };

function openCompare() {
  const c = cur(); $('c-title').textContent = c.title || 'Zonder titel'; $('c-img').src = adres(c.foto); $('c-img').alt = c.title || 'Postkaart';
  $('c-then').textContent = c.year || 'Toen';
  $('l-sv').href = streetUrl(c); $('l-ge').href = earthUrl(c);
  src = c.embed ? 'street' : c.nu ? 'photo' : 'air'; mode = 'side';
  $('src').querySelector('[data-v=photo]').hidden = !haak.beheer && !c.nu;
  c.ov ||= innerWidth <= 760 ? { x: .05, y: .2, s: 90, o: 60 } : { x: .3, y: .25, s: 40, o: 60 }; $('o-op').value = c.ov.o; $('o-size').value = c.ov.s; lock(false);
  $('cmp').showModal(); drawCompare();
}
export function drawCompare() {
  const c = cur(), now = $('now'); air?.remove(); air = null;
  const usable = src === 'photo' ? !!c.nu : src === 'street' && !!c.embed;
  if (!usable) mode = 'side';
  for (const [id, v] of [['src', src], ['mode', mode]]) for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v);
  $('mode').hidden = !usable; $('tools').hidden = mode !== 'over'; $('c-photo').hidden = !haak.beheer || src !== 'photo';
  now.replaceChildren(el('span', { className: 'tag', textContent: src === 'air' ? 'Nu, van boven (kijkrichting omhoog)' : 'Nu' }));
  if (src === 'air') drawAir(c, now);
  else if (src === 'photo') now.append(c.nu ? el('img', { src: adres(c.nu), alt: 'Foto van dezelfde plek nu' }) : haak.fotohulp());
  else if (c.embed) now.append(el('iframe', { title: 'Street View van deze plek', allowFullscreen: true, referrerPolicy: 'strict-origin-when-cross-origin', src: c.embed }));
  else now.append(haak.straathulp ? haak.straathulp(c) : helpBox('Bekijk deze plek in Street View', el('a', { className: 'btn main', href: streetUrl(c), target: '_blank', rel: 'noopener', textContent: 'Open in Street View' })));
  $('stage').classList.toggle('over', mode === 'over'); layOver(c);
}
function drawAir(c, now) {
  const w = now.clientWidth, h = now.clientHeight, d = Math.ceil(Math.hypot(w, h)) + 20;
  const spin = el('div', { id: 'spin' }), box = el('div', { id: 'air' });
  Object.assign(spin.style, { width: d + 'px', height: d + 'px', margin: `${-d / 2}px 0 0 ${-d / 2}px`, transform: `rotate(${-c.head}deg)` }); spin.append(box); now.append(spin);
  air = L.map(box, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false, fadeAnimation: false, maxZoom: 21 }).setView(ahead(c, 40), Math.min(w, h) < 450 ? 18 : 19);
  tile('OMWRGBMRVL', 'omwrgbmrvl').addTo(air);
  L.polygon(conePts(c), { color: '#fff', weight: 2, fillColor: '#b80f2a', fillOpacity: .22 }).addTo(air);
  L.circleMarker([c.lat, c.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#b80f2a', fillOpacity: 1 }).addTo(air);
  now.append(el('span', { id: 'aircredit', textContent: 'Luchtfoto: Digitaal Vlaanderen' }));
}
export function helpBox(title, ...kids) { const d = el('div', { id: 'how' }); d.append(el('h2', { textContent: title }), ...kids); return d; }
function layOver(c) {
  const t = $('then').style, o = c.ov;
  if (mode !== 'over') { t.cssText = ''; return; }
  t.left = o.x * 100 + '%'; t.top = o.y * 100 + '%'; t.width = o.s + '%'; t.opacity = o.o / 100;
}
function lock(on) { $('stage').classList.toggle('lock', on); $('o-lock').setAttribute('aria-pressed', on); $('o-lock').textContent = on ? 'Postkaart weer verschuiven' : 'Postkaart vastzetten'; }
$('o-lock').onclick = () => lock(!$('stage').classList.contains('lock'));
$('o-op').oninput = e => { const c = cur(); c.ov.o = +e.target.value; layOver(c); haak.wijzig(c); };
$('o-size').oninput = e => { const c = cur(); c.ov.s = +e.target.value; layOver(c); haak.wijzig(c); };
$('then').onpointerdown = e => {
  if (mode !== 'over') return; e.preventDefault(); const c = cur(), s = $('stage').getBoundingClientRect(), x = e.clientX, y = e.clientY, ox = c.ov.x, oy = c.ov.y, t = $('then'); t.setPointerCapture(e.pointerId);
  t.onpointermove = m => { c.ov.x = Math.min(.9, Math.max(-.5, ox + (m.clientX - x) / s.width)); c.ov.y = Math.min(.9, Math.max(-.5, oy + (m.clientY - y) / s.height)); layOver(c); };
  t.onpointerup = t.onpointercancel = () => { t.onpointermove = null; haak.wijzig(c); };
};
$('src').onclick = e => { if (e.target.dataset.v) { src = e.target.dataset.v; drawCompare(); } };
$('mode').onclick = e => { if (e.target.dataset.v) { mode = e.target.dataset.v; drawCompare(); } };
$('compare').onclick = openCompare; $('c-close').onclick = () => $('cmp').close();
$('cmp').onclose = () => { air?.remove(); air = null; $('now').replaceChildren(); $('compare').focus(); };
let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { if ($('cmp').open && src === 'air') drawCompare(); }, 150); });

/* ---------- Start ---------- */
export async function laadKaarten() {
  const r = await fetch(ROOT + 'data/kaarten.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('De postkaarten laden niet (' + r.status + ').');
  return r.json();
}
export const start = extra => { haak = { ...haak, ...extra }; };
