// Bezoekersteller via GoatCounter (zonder cookies). De viewer telt een bezoek, alleen het beheer toont het aantal.
// CODE is de naam van het GoatCounter-account: https://CODE.goatcounter.com. Leeg = geen teller.
const CODE = 'postkaarten-kortrijk';
const BASIS = `https://${CODE}.goatcounter.com/`;

/* Wie op dit toestel al eens in het beheer aanmeldde, telt niet mee. Lokaal testen ook niet. */
export function telBezoek() {
  if (!CODE || !location.hostname.endsWith('.github.io')) return;
  try { if (localStorage.getItem('pb-repo')) return; } catch { /* geen opslag */ }
  new Image().src = `${BASIS}count?p=%2F&t=${encodeURIComponent(document.title)}&rnd=${Date.now()}`;
}

/* Geeft het totaal als tekst, of null als de teller niet antwoordt. Zonder bezoeken geeft GoatCounter 404. */
export async function aantalBezoekers() {
  if (!CODE) return null;
  try {
    const r = await fetch(BASIS + 'counter/TOTAL.json');
    return r.ok ? String((await r.json()).count) : r.status === 404 ? '0' : null;
  } catch { return null; }
}
