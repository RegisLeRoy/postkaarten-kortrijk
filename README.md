# Postkaarten van Kortrijk

Oude postkaarten van Kortrijk op de kaart, met de fotograaf op zijn plek en de vergelijking met nu.

- **Viewer** (`index.html`): voor iedereen. Kaart, lijst, zoeken en vergelijken met Street View, luchtfoto of een foto van nu.
- **Beheer** (`admin/`): kaarten toevoegen, plaatsen, wijzigen, wissen en publiceren. Een kaart zonder vinkje bij “Zichtbaar voor bezoekers” staat klaar in het beheer en blijft weg uit de viewer. Dit is geen geheimhouding: de gegevens en foto's staan wel in het openbare project.

## Online zetten met GitHub Pages

1. Het project moet openbaar zijn (bij een gratis account): *Settings > General > Change visibility*.
2. Kies in *Settings > Pages* bij *Branch* voor `main` en `/ (root)`, en klik op *Save*.
3. Na enkele minuten staat de viewer op `https://<naam>.github.io/<project>/` en het beheer op `https://<naam>.github.io/<project>/admin/`.

## Aanmelden in het beheer

Publiceren kan alleen met een GitHub-sleutel (fine-grained personal access token). Via de link in het aanmeldvenster staat het meeste al ingevuld.

1. Kies bij *Repository access* voor *Only select repositories* en duid alleen dit project aan.
2. Zorg dat bij *Permissions* staat: *Contents: Read and write*.
3. Maak de sleutel en plak ze in het aanmeldvenster.

De sleutel blijft in je browser en gaat alleen naar GitHub. Deel ze met niemand. Kwijt of gelekt? Trek ze in op GitHub en maak een nieuwe. De beheerpagina zelf kan iedereen openen, maar zonder sleutel verandert er niets op de site.

## Hoe het werkt

| Map | Inhoud |
| --- | --- |
| `data/kaarten.json` | alle postkaarten: titel, jaar, notitie, plaats, kijkrichting |
| `fotos/`, `fotos/klein/`, `fotos/nu/` | de foto's, de verkleinde versies en foto's van nu |
| `js/kern.js` | alles wat viewer en beheer delen |
| `js/admin.js`, `js/github.js` | het beheer en het publiceren |
| `js/teller.js` | bezoekersteller via GoatCounter, alleen te zien in het beheer na aanmelden |
| `lib/leaflet/` | de kaartbibliotheek Leaflet 1.9.4 |

Wijzigingen staan eerst als concept in de browser. *Publiceren* zet ze samen in één commit. Kaarten zonder plaats blijven een concept.

Zelf bekijken op je computer: `python3 -m http.server` in deze map en dan `http://localhost:8000/` openen. Rechtstreeks dubbelklikken op `index.html` werkt niet.

Kaartgegevens: OpenStreetMap-bijdragers en Digitaal Vlaanderen.
