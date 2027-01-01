// Teller via Abacus (https://v2.jasoncameron.dev/abacus), zonder account of cookies. De viewer telt elke keer dat de pagina opent; alleen het beheer toont het aantal.
// Wordt de pagina zes maanden niet geopend, dan wist Abacus de stand.
const ABACUS = 'https://abacus.jasoncameron.dev/', SLEUTEL = 'postkaarten-kortrijk/viewer';

/* Wie op dit toestel al eens in het beheer aanmeldde, telt niet mee. Lokaal testen ook niet. */
export function telBezoek() {
  if (!location.hostname.endsWith('.github.io')) return;
  try { if (localStorage.getItem('pb-repo')) return; } catch { /* geen opslag */ }
  fetch(`${ABACUS}hit/${SLEUTEL}`, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => {});
}

/* Geeft het aantal, of null als de teller niet antwoordt. Zolang er niets geteld is, geeft Abacus 404. */
export async function aantalBezoeken() {
  try {
    const r = await fetch(`${ABACUS}get/${SLEUTEL}`, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    const n = r.ok ? (await r.json()).value : r.status === 404 ? 0 : null;
    return Number.isInteger(n) ? n : null;
  } catch { return null; }
}
