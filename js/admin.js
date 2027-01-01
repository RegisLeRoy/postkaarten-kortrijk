// Het beheer: kaarten toevoegen, wijzigen, wissen en publiceren.
// Wijzigingen staan eerst als concept in deze browser (IndexedDB) en gaan pas na “Publiceren” naar de site.
import { $, ROOT, el, start, kaarten, zetKaarten, cur, placed, wind, select, render, openLink, setPlacing, draaiStraatbeeld, drawCompare, toonVergelijk, helpBox, embedSrc, streetUrl, toast, laadKaarten } from './kern.js';
import { aantalBezoeken } from './teller.js';
import { toJpeg, bytes, download, day, zip, maakKmz } from './bestand.js';
import { github } from './github.js';

/* ---------- Concepten: { id, kaart } of { id, wis: true } ---------- */
let idb = null, site = { versie: 1, kaarten: [], gewist: [] }, gh = null, bezig = false;
const concept = new Map();
const openDb = () => new Promise(res => {
  try {
    const r = indexedDB.open('postkaarten-beheer', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('concept', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => res(null);
  } catch { res(null); }
});
const store = (mode, fn) => new Promise((res, rej) => {
  if (!idb) return res();
  const t = idb.transaction('concept', mode), q = fn(t.objectStore('concept'));
  t.oncomplete = () => res(q.result); t.onerror = t.onabort = () => rej(t.error);
});
const mislukt = () => toast('Bewaren in deze browser is niet gelukt. Publiceer of download je wijzigingen voor je afsluit.');
const zet = r => { concept.set(r.id, r); toonStatus(); return store('readwrite', s => s.put(r)).catch(mislukt); };
const laatVallen = id => { concept.delete(id); toonStatus(); return store('readwrite', s => s.delete(id)).catch(mislukt); };
const wijzig = c => zet({ id: c.id, kaart: c });
const opSite = id => site.kaarten.find(c => c.id === id);

/* De site met de concepten erover. */
function samen() {
  const l = site.kaarten.filter(c => !concept.has(c.id)).map(c => ({ ...c }));
  for (const r of concept.values()) if (!r.wis) l.push(r.kaart);
  zetKaarten(l); toonStatus();
}
const klaar = () => [...concept.values()].filter(r => r.wis ? opSite(r.id) : placed(r.kaart));
function toonStatus() {
  const n = klaar().length, weg = kaarten().filter(c => c.verborgen).length, wacht = [...concept.values()].filter(r => !r.wis && !placed(r.kaart)).length;
  $('s-tekst').textContent = [n ? `${n === 1 ? '1 wijziging is' : n + ' wijzigingen zijn'} nog niet gepubliceerd.` : wacht ? '' : 'Alles is gepubliceerd.', wacht ? `${wacht === 1 ? '1 kaart moet' : wacht + ' kaarten moeten'} nog een plek krijgen.` : '', weg ? `${weg === 1 ? '1 kaart is' : weg + ' kaarten zijn'} verborgen voor bezoekers.` : ''].filter(Boolean).join(' ');
  $('publiceer').hidden = !n; $('publiceer').disabled = bezig; $('publiceer').textContent = bezig ? 'Bezig met publiceren…' : 'Publiceren'; $('herstel').hidden = !concept.size; $('herstel').disabled = bezig;
}

/* ---------- Detail ---------- */
const VELD = ['title', 'year', 'src', 'note'];
start({
  beheer: true, wijzig, straathulp: streetHelp, fotohulp: photoHelp,
  label: c => !placed(c) ? { textContent: 'Nog te plaatsen', className: 'todo' } : concept.has(c.id) ? { textContent: opSite(c.id) ? 'Gewijzigd, nog niet gepubliceerd' : 'Nieuw, nog niet gepubliceerd', className: 'gewijzigd' } : c.verborgen ? { textContent: 'Verborgen voor bezoekers', className: 'todo' } : { textContent: c.year || 'Jaar onbekend' },
  toon(c) {
    $('f-zichtbaar').checked = !c.verborgen; $('f-panorama').checked = !!c.panorama;
    for (const k of VELD) if ($('f-' + k).value !== (c[k] || '')) $('f-' + k).value = c[k] || '';
    $('dir').textContent = wind(c.head); $('f-head').value = Math.round(c.head) % 360; $('f-head').disabled = !placed(c);
    $('compare').textContent = placed(c) ? 'Vergelijk met nu' : 'Duid eerst de plek aan op de kaart';
  }
});
for (const k of VELD) $('f-' + k).oninput = e => { const c = cur(); c[k] = e.target.value; wijzig(c); };
$('f-zichtbaar').onchange = e => { const c = cur(); if (e.target.checked) delete c.verborgen; else c.verborgen = true; wijzig(c); };
$('f-panorama').onchange = e => { const c = cur(); if (e.target.checked) c.panorama = true; else delete c.panorama; toonVergelijk(c); wijzig(c); };
$('f-head').oninput = e => { const c = cur(); c.head = +e.target.value; draaiStraatbeeld(c); wijzig(c); render(); };
$('move').onclick = () => setPlacing(true);
$('del').onclick = () => {
  const c = cur(), vorig = concept.get(c.id);
  if (opSite(c.id)) zet({ id: c.id, wis: true }); else laatVallen(c.id);
  samen(); select(null);
  toast('Postkaart verwijderd.', () => { if (vorig) zet(vorig); else laatVallen(c.id); samen(); render(); });
};
$('herstel').onclick = () => {
  const oud = [...concept.values()]; oud.forEach(r => laatVallen(r.id)); samen(); select(null);
  toast('Wijzigingen weggegooid.', () => { oud.forEach(zet); samen(); render(); });
};

/* ---------- Toevoegen ---------- */
const lees = async (file, max) => { const u = URL.createObjectURL(file); try { return await toJpeg(u, max); } finally { URL.revokeObjectURL(u); } };
const nieuw = async (velden, foto) => ({ title: '', year: '', src: '', note: '', lat: null, lng: null, head: 0, embed: '', added: Date.now(), ...velden, foto, klein: await toJpeg(foto, 300, .8) });
async function voegToe(files) {
  let last = null, bad = 0;
  for (const f of files) {
    try {
      const c = await nieuw({ id: 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), title: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') }, await lees(f, 1600));
      await wijzig(c); last = c;
    } catch { bad++; }
  }
  if (last) { samen(); select(last.id); }
  if (bad) toast('Dit bestand kan niet als afbeelding geopend worden. Gebruik een JPG of PNG.');
}
$('add').onclick = () => $('file').click();
$('file').onchange = e => { voegToe([...e.target.files]); e.target.value = ''; };
addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('drop'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); if (!document.querySelector('dialog[open]')) voegToe([...e.dataTransfer.files]); });

/* ---------- Vergelijken: foto van nu en Street View ---------- */
function photoHelp() { return helpBox('Nog geen foto van nu', el('p', { textContent: 'Maak op dezelfde plek een foto en kies ze hier. Daarna kun je de postkaart er doorschijnend overheen leggen.' }), el('button', { className: 'main', textContent: 'Foto van nu kiezen', onclick: () => $('pfile').click() })); }
function streetHelp(c) {
  const ol = el('ol'); const first = el('li'); first.append(el('a', { href: streetUrl(c), target: '_blank', rel: 'noopener', textContent: 'Open deze plek in Street View' }), ' en draai tot het beeld klopt.');
  ol.append(first, el('li', { textContent: 'Klik rechtsboven op “Delen” en dan op “Een kaart insluiten”.' }), el('li', { textContent: 'Klik op “HTML kopiëren”.' }), el('li', { textContent: 'Plak de code hieronder.' }));
  const inp = el('input', { id: 'embed', placeholder: '<iframe src="https://www.google.com/maps/embed…', autocomplete: 'off' }), err = el('p', { className: 'soft' }), lab = el('label', { textContent: 'Code van Google Maps' });
  inp.setAttribute('aria-describedby', 'embed-err'); err.id = 'embed-err'; lab.append(inp);
  inp.oninput = () => { const s = embedSrc(inp.value); if (s) { c.embed = s; wijzig(c); drawCompare(); } else err.textContent = inp.value ? 'Dit is geen insluitcode van Google Maps. Kopieer de code onder “Een kaart insluiten”.' : ''; };
  return helpBox('Street View hier tonen', el('p', { textContent: 'Je doet dit één keer per postkaart. Je hebt er geen account voor nodig.' }), ol, lab, err);
}
$('c-photo').onclick = () => $('pfile').click();
$('pfile').onchange = async e => { const f = e.target.files[0], c = cur(); e.target.value = ''; if (!f) return; try { c.nu = await lees(f, 1600); wijzig(c); drawCompare(); } catch { toast('Deze foto kan niet geopend worden. Gebruik een JPG of PNG.'); } };

/* ---------- Publiceren ---------- */
const BEELD = { foto: 'fotos/', klein: 'fotos/klein/', nu: 'fotos/nu/' };
/* Past de concepten toe op `data` en zegt welke foto's erbij komen of weg moeten. */
function verwerk(rijen) {
  return data => {
    const fotos = new Map(), weg = [], lijst = new Map(data.kaarten.map(c => [c.id, c])), gewist = new Set(data.gewist || []);
    for (const r of rijen) {
      const oud = lijst.get(r.id);
      if (r.wis) { if (oud) { lijst.delete(r.id); gewist.add(r.id); for (const k in BEELD) if (oud[k]) weg.push(oud[k]); } continue; }
      const c = { ...r.kaart };
      for (const [k, map] of Object.entries(BEELD)) if (c[k]?.startsWith('data:')) { const pad = `${map}${c.id}.jpg`; fotos.set(pad, c[k].split(',')[1]); c[k] = pad; }
      lijst.set(c.id, c); gewist.delete(c.id);
    }
    return { data: { versie: 1, kaarten: [...lijst.values()], gewist: [...gewist] }, fotos, weg };
  };
}
$('publiceer').onclick = async () => {
  if (!gh) return vraagAanmelden();
  const rijen = structuredClone(klaar()), n = rijen.length; bezig = true; toonStatus();
  try {
    site = await gh.publiceer(verwerk(rijen), n === 1 ? '1 postkaart bijgewerkt' : n + ' postkaarten bijgewerkt');
    /* Wat tijdens het publiceren nog gewijzigd is, blijft als concept staan. */
    for (const r of rijen) if (JSON.stringify(concept.get(r.id)) === JSON.stringify(r)) await laatVallen(r.id);
    samen(); render(); toast('Gepubliceerd. Bezoekers zien het binnen enkele minuten.');
  } catch (e) { if (e.status === 401) afmelden(); toast('Publiceren is niet gelukt. ' + (e.message || '') + ' Je wijzigingen staan nog hier.'); }
  bezig = false; toonStatus();
};

/* ---------- Aanmelden ---------- */
const bewaar = { lees: k => { try { return sessionStorage.getItem('pb-' + k) ?? localStorage.getItem('pb-' + k); } catch { return null; } }, zet(k, v, lang) { try { (lang ? localStorage : sessionStorage).setItem('pb-' + k, v); } catch { /* geen opslag */ } }, wis(k) { try { sessionStorage.removeItem('pb-' + k); localStorage.removeItem('pb-' + k); } catch { /* geen opslag */ } } };
/* Op naam.github.io/project/ is het project af te leiden uit het adres. */
const gok = () => { const naam = /^([\w-]+)\.github\.io$/.exec(location.hostname)?.[1], map = new URL(ROOT).pathname.split('/')[1]; return naam ? `${naam}/${map || naam + '.github.io'}` : ''; };
let repo = '', tak = '';
function toonAccount() { $('account').textContent = gh ? 'Afmelden' : 'Aanmelden'; toonTeller(); }
/* Het aantal bezoeken staat er alleen voor wie aangemeld is. */
async function toonTeller() {
  $('teller').hidden = !gh; if (!gh) return;
  const n = await aantalBezoeken(); $('teller').textContent = n === null ? 'Het aantal bezoeken is nu niet op te halen.' : `De site is ${n.toLocaleString('nl-BE')} keer geopend.`;
}
function afmelden() { gh = null; bewaar.wis('sleutel'); toonAccount(); }
function vraagAanmelden() {
  $('a-repo').value = bewaar.lees('repo') || gok(); $('a-sleutel').value = ''; $('a-fout').textContent = ''; maakLink(); $('aanmelden').showModal(); $(($('a-repo').value ? 'a-sleutel' : 'a-repo')).focus();
}
function maakLink() { const naam = $('a-repo').value.split('/')[0]; $('a-maak').href = `https://github.com/settings/personal-access-tokens/new?name=Postkaarten%20beheer&expires_in=366&contents=write${naam ? '&target_name=' + encodeURIComponent(naam) : ''}`; }
async function meldAan(r, sleutel) {
  const g = github(r, sleutel); tak = await g.meldAan(); site = await g.lees(); gh = g; repo = r; samen(); render(); toonAccount(); toonStatus();
}
$('a-repo').oninput = maakLink;
$('a-later').onclick = () => $('aanmelden').close();
$('account').onclick = () => { if (gh) { afmelden(); toast('Je bent afgemeld.'); } else vraagAanmelden(); };
$('aanmelden').querySelector('form').onsubmit = async e => {
  e.preventDefault(); const r = $('a-repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/*$/, ''), s = $('a-sleutel').value.trim(), lang = $('a-onthoud').checked;
  if (!/^[\w.-]+\/[\w.-]+$/.test(r)) return $('a-fout').textContent = 'Schrijf het project als naam/project.';
  if (!s) return $('a-fout').textContent = 'Plak je sleutel.';
  $('a-ok').disabled = true; $('a-fout').textContent = '';
  try { await meldAan(r, s); bewaar.zet('repo', r, true); bewaar.wis('sleutel'); bewaar.zet('sleutel', s, lang); $('a-sleutel').value = ''; $('aanmelden').close(); }
  catch (x) { $('a-fout').textContent = x.message; }
  $('a-ok').disabled = false;
};
/* Een pas gepubliceerde foto staat soms pas na enkele minuten op de site. Tot dan komt ze rechtstreeks van GitHub. */
addEventListener('error', e => {
  const i = e.target; if (i.tagName !== 'IMG' || !repo || !i.src.startsWith(ROOT + 'fotos/')) return;
  i.src = `https://raw.githubusercontent.com/${repo}/${tak}/${i.src.slice(ROOT.length)}`;
}, true);

/* ---------- Reservekopie, downloads, Google Earth ---------- */
$('more').onclick = () => $('set').showModal();
$('set-dicht').onclick = () => $('set').close();
$('load').onclick = () => $('bfile').click();
const okImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);/.test(s);
const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b ? v : null;
const tekst = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
$('bfile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let d; try { d = JSON.parse(await f.text()); if (d.app !== 'postkaarten-kortrijk' || !Array.isArray(d.cards)) throw 0; } catch { $('set').close(); return toast('Dit is geen reservekopie van deze app.'); }
  const vorige = new Map(concept), geraakt = []; let over = 0, fout = 0;
  for (const c of d.cards) {
    if (!c || typeof c.id !== 'string' || !/^[\w-]{1,64}$/.test(c.id) || !okImg(c.img)) { fout++; continue; }
    if (site.gewist?.includes(c.id)) { over++; continue; }
    const v = { title: tekst(c.title, 120), year: tekst(c.year, 60), src: tekst(c.src, 160), note: tekst(c.note, 2000), lat: num(c.lat, -90, 90), lng: num(c.lng, -180, 180), head: num(c.head, 0, 360) ?? 0, embed: typeof c.embed === 'string' ? embedSrc(c.embed) : '' };
    if (v.lat === null || v.lng === null) v.lat = v.lng = null;
    const nu = kaarten().find(x => x.id === c.id);
    try {
      if (okImg(c.photo)) v.nu = await toJpeg(c.photo, 1600);
      if (nu && !v.nu && Object.keys(v).every(k => (nu[k] ?? '') === (v[k] ?? ''))) continue;
      await wijzig(nu ? { ...nu, ...v } : await nieuw({ ...v, id: c.id, added: num(c.added, 0, 1e15) ?? Date.now() }, await toJpeg(c.img, 1600))); geraakt.push(c.id);
    } catch { fout++; }
  }
  samen(); $('set').close(); select(null);
  toast([geraakt.length ? `${geraakt.length} ${geraakt.length === 1 ? 'postkaart' : 'postkaarten'} toegevoegd of gewijzigd.` : 'Er was niets nieuws in deze reservekopie.', over ? `${over} overgeslagen: eerder van de site gewist.` : '', fout ? `${fout} niet leesbaar.` : ''].filter(Boolean).join(' '),
    geraakt.length ? () => { for (const id of geraakt) vorige.has(id) ? zet(vorige.get(id)) : laatVallen(id); samen(); render(); } : undefined);
};
$('zip').onclick = () => {
  const rijen = klaar(); $('set').close(); if (!rijen.length) return toast('Er zijn geen wijzigingen om te downloaden.');
  const { data, fotos } = verwerk(rijen)(site);
  download(zip([['data/kaarten.json', new TextEncoder().encode(JSON.stringify(data, null, 1) + '\n')], ...[...fotos].map(([p, b]) => [p, bytes(',' + b)])]), `postkaarten-wijzigingen-${day()}.zip`);
};
$('kmz').onclick = async () => {
  const l = kaarten().filter(placed); $('set').close(); if (!l.length) return toast('Er staat nog geen postkaart op de kaart.');
  toast('Het bestand voor Google Earth wordt gemaakt…');
  try { download(await maakKmz(l), `postkaarten-kortrijk-${day()}.kmz`); } catch { toast('Een foto laadt niet. Probeer het over enkele minuten opnieuw.'); }
};

/* ---------- Start ---------- */
toonAccount(); idb = await openDb();
try { for (const r of await store('readonly', s => s.getAll()) || []) concept.set(r.id, r); } catch { /* zonder concepten */ }
if (!idb) toast('Deze browser bewaart geen concepten. Publiceer voor je afsluit.');
try { site = await laadKaarten(); samen(); render(); toonStatus(); openLink(); } catch { $('count').textContent = 'De postkaarten laden niet. Vernieuw de pagina.'; }
const sleutel = bewaar.lees('sleutel'), vast = bewaar.lees('repo');
if (sleutel && vast) meldAan(vast, sleutel).catch(e => { if (e.status === 401) afmelden(); toast(e.message); }); else vraagAanmelden();
