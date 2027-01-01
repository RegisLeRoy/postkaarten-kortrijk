// De openbare viewer: alleen kijken en vergelijken. Kaarten met `verborgen` staan klaar in het beheer en blijven hier weg. De notitie blijft voorlopig weg (zie ook `past` in kern.js); ze staat wel in het beheer.
import { $, start, zetKaarten, laadKaarten, render, openLink } from './kern.js';
import { telBezoek } from './teller.js';

start({ toon(c) { $('i-title').textContent = c.title || 'Zonder titel'; $('i-year').textContent = c.year; $('i-src').textContent = c.src; } });
try { zetKaarten((await laadKaarten()).kaarten.filter(c => !c.verborgen)); render(); openLink(); }
catch { $('count').textContent = 'De postkaarten laden niet. Vernieuw de pagina.'; }
telBezoek();
