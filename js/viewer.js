// De openbare viewer: alleen kijken en vergelijken.
import { $, start, zetKaarten, laadKaarten, render, openLink } from './kern.js';

start({ toon(c) { $('i-title').textContent = c.title || 'Zonder titel'; $('i-year').textContent = c.year; $('i-src').textContent = c.src; $('i-note').textContent = c.note; } });
try { zetKaarten((await laadKaarten()).kaarten); render(); openLink(); }
catch { $('count').textContent = 'De postkaarten laden niet. Vernieuw de pagina.'; }
