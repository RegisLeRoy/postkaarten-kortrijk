// Publiceren: alle wijzigingen gaan in één keer (één commit) naar het project op GitHub.
const b64 = async tekst => { const u = new TextEncoder().encode(tekst); let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
export class Fout extends Error { constructor(status, tekst) { super(tekst); this.status = status; } }

export function github(repo, sleutel) {
  const api = async (pad, body, method = body ? 'POST' : 'GET', accept = 'application/vnd.github+json') => {
    let r;
    try {
      r = await fetch(`https://api.github.com/repos/${repo}${pad}`, { method, cache: 'no-store', body: body && JSON.stringify(body),
        headers: { Authorization: 'Bearer ' + sleutel, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' } });
    } catch { throw new Fout(0, 'GitHub is niet bereikbaar. Controleer je internetverbinding.'); }
    if (!r.ok) throw new Fout(r.status, { 401: 'Deze sleutel is niet geldig of is verlopen.', 403: 'Deze sleutel mag niet schrijven in dit project. Geef ze “Contents: Read and write”.', 404: 'Dit project is niet gevonden met deze sleutel.' }[r.status] || `GitHub gaf een fout (${r.status}).`);
    return accept.includes('raw') ? r.text() : r.json();
  };
  let tak;
  const lees = async ref => JSON.parse(await api(`/contents/data/kaarten.json?ref=${encodeURIComponent(ref)}`, null, 'GET', 'application/vnd.github.raw+json'));

  return {
    async meldAan() {
      const r = await api('');
      if (r.permissions && !r.permissions.push) throw new Fout(403, 'Met deze sleutel kun je niet schrijven in dit project.');
      tak = r.default_branch; return tak;
    },
    lees: () => lees(tak),
    /* `maak(data)` past de wijzigingen toe op de nieuwste gegevens en geeft { data, fotos: Map(pad → base64), weg: [pad] } terug.
       Zo blijven wijzigingen van een ander toestel bewaard. */
    async publiceer(maak, melding) {
      const klaar = new Map();
      for (let poging = 1; ; poging++) {
        const kop = (await api(`/git/ref/heads/${tak}`)).object.sha, basis = (await api(`/git/commits/${kop}`)).tree.sha;
        const { data, fotos, weg } = maak(await lees(kop)), tree = [];
        for (const [path, content] of fotos) {
          if (!klaar.has(path)) klaar.set(path, (await api('/git/blobs', { content, encoding: 'base64' })).sha);
          tree.push({ path, mode: '100644', type: 'blob', sha: klaar.get(path) });
        }
        for (const path of weg) tree.push({ path, mode: '100644', type: 'blob', sha: null });
        const json = await api('/git/blobs', { content: await b64(JSON.stringify(data, null, 1) + '\n'), encoding: 'base64' });
        tree.push({ path: 'data/kaarten.json', mode: '100644', type: 'blob', sha: json.sha });
        const t = await api('/git/trees', { base_tree: basis, tree }), c = await api('/git/commits', { message: melding, tree: t.sha, parents: [kop] });
        try { await api(`/git/refs/heads/${tak}`, { sha: c.sha, force: false }, 'PATCH'); return data; }
        catch (e) { if (e.status !== 422 || poging === 3) throw e; } // Intussen publiceerde iemand anders: opnieuw, op de nieuwste versie.
      }
    }
  };
}
