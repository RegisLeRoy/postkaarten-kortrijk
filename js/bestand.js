// Foto's verkleinen, zip-bestanden en het bestand voor Google Earth.
import { adres, el, rad } from './kern.js';

export async function toJpeg(url, max, kwaliteit = .82) {
  const im = new Image(); im.src = url; await im.decode();
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas');
  cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', kwaliteit);
}
export const bytes = d => Uint8Array.from(atob(d.split(',')[1]), x => x.charCodeAt(0));
export const download = (blob, name) => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
export const day = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
export const xml = s => String(s || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(files, type = 'application/zip') {
  const out = [], dir = []; let at = 0, dl = 0;
  for (const [name, data] of files) {
    const n = new TextEncoder().encode(name), sum = crc(data), mk = central => {
      const v = new DataView(new ArrayBuffer(central ? 46 : 30)); let p = 0; const w2 = x => { v.setUint16(p, x, true); p += 2; }, w4 = x => { v.setUint32(p, x, true); p += 4; };
      w4(central ? 0x02014b50 : 0x04034b50); if (central) w2(20); w2(20); w2(0x800); w2(0); w2(0); w2(33); w4(sum); w4(data.length); w4(data.length); w2(n.length); w2(0);
      if (central) { w2(0); w2(0); w2(0); w4(0); w4(at); } return v.buffer;
    };
    dir.push(mk(true), n); dl += 46 + n.length; out.push(mk(false), n, data); at += 30 + n.length + data.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dl, true); e.setUint32(16, at, true);
  return new Blob([...out, ...dir, e.buffer], { type });
}
export async function maakKmz(list) {
  const files = []; let body = '';
  for (const [i, c] of list.entries()) {
    const jpg = await toJpeg(adres(c.foto), 1600), im = new Image(); im.src = jpg; await im.decode();
    const f = `files/kaart${i + 1}.jpg`, v = Math.atan(Math.tan(rad(25)) * im.naturalHeight / im.naturalWidth) * 180 / Math.PI, pt = `<Point><coordinates>${c.lng},${c.lat},0</coordinates></Point>`;
    files.push([f, bytes(jpg)]);
    const cam = `<Camera><longitude>${c.lng}</longitude><latitude>${c.lat}</latitude><altitude>2</altitude><heading>${c.head}</heading><tilt>90</tilt><roll>0</roll><altitudeMode>relativeToGround</altitudeMode></Camera>`;
    const desc = xml(`<img src="${f}" width="480"><p>${xml(c.year)}</p><p>${xml(c.src)}</p><p>${xml(c.note)}</p>`);
    body += `<Folder><name>${xml(c.title || 'Zonder titel')}</name><Placemark><name>${xml(c.title || 'Zonder titel')}</name>${cam}<description>${desc}</description>${pt}</Placemark><PhotoOverlay><name>Postkaart in het landschap</name>${cam}<color>ccffffff</color><Icon><href>${f}</href></Icon><ViewVolume><leftFov>-25</leftFov><rightFov>25</rightFov><bottomFov>${-v}</bottomFov><topFov>${v}</topFov><near>40</near></ViewVolume><Point><altitudeMode>relativeToGround</altitudeMode><coordinates>${c.lng},${c.lat},2</coordinates></Point></PhotoOverlay></Folder>`;
  }
  files.unshift(['doc.kml', new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Postkaarten van Kortrijk</name>${body}</Document></kml>`)]);
  return zip(files, 'application/vnd.google-earth.kmz');
}
