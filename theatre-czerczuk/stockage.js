/* Stockage de l'épinglier : une branche du dépôt GitHub.
   Lecture publique ; écriture avec la clé que le propriétaire saisit dans la page
   (gardée dans son seul navigateur, jamais publiée). */
(() => {
  const DEPOT = 'SLNDeditor/ada_loom', BRANCHE = 'theatre-czerczuk-images', DONNEES = 'donnees.json';
  const API = 'https://api.github.com/repos/' + DEPOT + '/contents/';
  const BRUT = 'https://raw.githubusercontent.com/' + DEPOT + '/' + BRANCHE + '/';
  const CLE = 'epinglier-cle';
  let cle = ''; try { cle = localStorage.getItem(CLE) || ''; } catch {}
  let docs = {}, sha = null, chargement = null, file = [], envoi = false;
  const ecoutes = new Set();
  const erreur = (code, message) => Object.assign(new Error(message), { code });

  async function api(chemin, opt = {}) {
    const r = await fetch(API + chemin + (opt.method ? '' : '?ref=' + BRANCHE), {
      cache: 'no-store', ...opt,
      headers: { Accept: opt.accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(cle ? { Authorization: 'Bearer ' + cle } : {}) }
    });
    if (!r.ok) throw erreur('http_' + r.status, r.status === 401 ? 'clé refusée ou expirée' : r.status === 403 || r.status === 404 ? 'cette clé n’a pas le droit d’écrire' : 'GitHub répond ' + r.status);
    return r;
  }
  const b64 = blob => new Promise((ok, non) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1] || ''); f.onerror = non; f.readAsDataURL(blob); });
  const ecrit = async (chemin, blob, message, s) => (await api(chemin, { method: 'PUT', body: JSON.stringify({ message, branch: BRANCHE, content: await b64(blob), ...(s ? { sha: s } : {}) }) })).json();
  // GitHub n'accepte qu'une écriture à la fois sur une branche
  let serie = Promise.resolve();
  const aLaSuite = f => { const p = serie.then(f); serie = p.catch(() => {}); return p; };

  async function charge() {
    let d;
    if (cle) {
      const r = await (await api(DONNEES)).json(); sha = r.sha;
      d = r.content ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.content.replace(/\s/g, '')), c => c.charCodeAt(0))))
        : await (await api(DONNEES, { accept: 'application/vnd.github.raw+json' })).json();
    } else {
      const r = await fetch(BRUT + DONNEES, { cache: 'no-cache' }); if (!r.ok) throw erreur('http_' + r.status, 'données inaccessibles');
      d = await r.json();
    }
    docs = d.docs || {}; file.forEach(applique);
  }
  function applique(o) {
    if (o.type === 'supprime') delete docs[o.chemin];
    else if (o.type === 'fusion') { if (docs[o.chemin]) docs[o.chemin] = { ...docs[o.chemin], ...o.data }; }
    else docs[o.chemin] = o.data;
  }
  const previens = () => ecoutes.forEach(f => f());
  function op(o) {
    if (!cle) return Promise.reject(erreur('lecture', 'page en lecture seule'));
    return new Promise((ok, non) => { file.push({ ...o, ok, non }); applique(o); queueMicrotask(previens); vide(); });
  }
  async function vide() {
    if (envoi) return; envoi = true;
    while (file.length) {
      const lot = [...file];
      try {
        await aLaSuite(async () => {
          for (let i = 0; ; i++) try {
            const r = await ecrit(DONNEES, new Blob([JSON.stringify({ docs }, null, 1)]), 'Épinglier : mise à jour', sha);
            sha = r.content.sha; return;
          } catch (e) { if (!/_(409|422)$/.test(e.code) || i > 4) throw e; await charge(); } // modifié ailleurs : on relit et on réapplique
        });
        file.splice(0, lot.length); lot.forEach(o => o.ok());
      } catch (e) {
        if (/_(401|403|404)$/.test(e.code)) { file = []; lot.forEach(o => o.non(e)); break; }
        dispatchEvent(new CustomEvent('epinglier-attente')); await new Promise(o => setTimeout(o, 8000));
      }
    }
    envoi = false;
  }
  addEventListener('beforeunload', e => { if (file.length) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && chargement && !file.length && !envoi) charge().then(previens).catch(() => {}); });

  const pret = () => chargement ||= charge();
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const vue = c => ({ id: c.split('/').pop(), exists: c in docs, data: () => docs[c] && { ...docs[c] }, metadata: { fromCache: false } });
  const doc = c => ({
    id: c.split('/').pop(), get: async () => { await pret(); return vue(c); },
    set: data => op({ type: 'pose', chemin: c, data }), update: data => op({ type: 'fusion', chemin: c, data }), delete: () => op({ type: 'supprime', chemin: c })
  });
  const collection = nom => {
    let tri = null, sens = 1;
    const q = {
      doc: i => doc(nom + '/' + (i || id())), orderBy(k, s) { tri = k; sens = s === 'desc' ? -1 : 1; return q; }, limit: () => q,
      onSnapshot(suite, rate) {
        const f = () => { const l = Object.keys(docs).filter(k => k.startsWith(nom + '/')); if (tri) l.sort((a, b) => ((docs[a][tri] || 0) - (docs[b][tri] || 0)) * sens); suite({ docs: l.map(vue), metadata: { fromCache: false } }); };
        pret().then(() => { ecoutes.add(f); f(); }, e => rate?.(e)); return () => ecoutes.delete(f);
      }
    };
    return q;
  };
  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
  window.STOCK = {
    proprietaire: !!cle, url: a => BRUT + 'images/' + encodeURIComponent(a),
    db: { doc, collection },
    assets: cle ? {
      async upload(blob) { const n = id() + '.' + (EXT[blob.type] || 'jpg'); await aLaSuite(() => ecrit('images/' + n, blob, 'Épinglier : nouvelle image')); return { id: n }; },
      async delete(n) { await aLaSuite(async () => { const { sha: s } = await (await api('images/' + n)).json(); await api('images/' + n, { method: 'DELETE', body: JSON.stringify({ message: 'Épinglier : image supprimée', branch: BRANCHE, sha: s }) }); }); }
    } : null,
    async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); },
    async connecte(c) { // vérifie le droit d'écriture par une écriture sans changement
      cle = c.trim(); try { await charge(); const r = await ecrit(DONNEES, new Blob([JSON.stringify({ docs }, null, 1)]), 'Épinglier : connexion', sha); sha = r.content.sha; localStorage.setItem(CLE, cle); } catch (e) { cle = ''; throw e; }
    },
    deconnecte() { localStorage.removeItem(CLE); }
  };
})();
