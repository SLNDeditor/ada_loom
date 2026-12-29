/* Stockage de l'épinglier : une branche du dépôt GitHub.
   Lecture publique ; écriture avec la clé que le propriétaire saisit dans la page
   (gardée dans son seul navigateur, jamais publiée).
   Le dépôt est public : tout y est chiffré (AES-GCM 256). La clé de chiffrement est elle-même
   verrouillée par le mot de passe (PBKDF2). Changer de mot de passe crée une nouvelle clé ;
   les anciennes voyagent dans le contenu chiffré, pour relire les images déjà enregistrées. */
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
  /* chiffrement */
  const S = crypto.subtle, ACCES = 'epinglier-acces', TOURS = 600000;
  const enB = u => { let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
  const deB = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const alea = n => crypto.getRandomValues(new Uint8Array(n));
  const clef = o => S.importKey('raw', o, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const colle = (...l) => { const o = new Uint8Array(l.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
  const ferme = async (o, d) => { const iv = alea(12); return colle(iv, new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, await clef(o), d))); };
  const rouvre = async (o, d) => new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12) }, await clef(o), d.subarray(12)));
  const derive = async (mdp, sel, tours) => new Uint8Array(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: tours },
    await S.importKey('raw', new TextEncoder().encode(mdp.normalize('NFC').trim()), 'PBKDF2', false, ['deriveBits']), 256));
  let coffre = null, anneau = {}; // coffre : {sel, tours, kid, cle} publiés ; anneau : kid -> clé en clair
  let demande = null, repond = null;
  const memorise = () => { try { localStorage.setItem(ACCES, JSON.stringify({ kid: coffre.kid, c: enB(anneau[coffre.kid]) })); } catch {} };
  async function lisContenu(d) {
    const dechiffre = async o => { const j = JSON.parse(new TextDecoder().decode(await rouvre(o, deB(d.contenu)))); anneau = Object.fromEntries(Object.entries(j.anneau || {}).map(([k, v]) => [k, deB(v)])); anneau[d.kid] = o; coffre = { sel: d.sel, tours: d.tours, kid: d.kid, cle: d.cle }; return j.docs || {}; };
    if (anneau[d.kid]) try { return await dechiffre(anneau[d.kid]); } catch {}
    try { const m = JSON.parse(localStorage.getItem(ACCES)); if (m?.kid === d.kid) return await dechiffre(deB(m.c)); } catch {}
    for (;;) { // attendre le bon mot de passe
      const { mdp, garder, ok, non } = await (demande = new Promise(o => { repond = o; dispatchEvent(new Event('epinglier-verrou')); }));
      try { const res = await dechiffre(await rouvre(await derive(mdp, deB(d.sel), d.tours), deB(d.cle))); if (garder) memorise(); ok(); return res; }
      catch { non(new Error('mot de passe incorrect')); }
    }
  }
  async function emballe() {
    if (!coffre) return JSON.stringify({ docs }, null, 1);
    const autres = Object.fromEntries(Object.entries(anneau).filter(([k]) => k !== coffre.kid).map(([k, v]) => [k, enB(v)]));
    return JSON.stringify({ v: 2, ...coffre, contenu: enB(await ferme(anneau[coffre.kid], new TextEncoder().encode(JSON.stringify({ docs, anneau: autres })))) });
  }
  // image : kid (8 octets) + iv + chiffré de [longueur du type, type, octets]
  async function chiffreImage(blob) {
    const type = new TextEncoder().encode(blob.type || 'image/jpeg');
    return new Blob([colle(deB(coffre.kid), await ferme(anneau[coffre.kid], colle(new Uint8Array([type.length]), type, new Uint8Array(await blob.arrayBuffer()))))]);
  }
  async function dechiffreImage(u) {
    const o = anneau[enB(u.subarray(0, 8))]; if (!o) throw erreur('cle', 'image illisible');
    const d = await rouvre(o, u.subarray(8)), n = d[0];
    return new Blob([d.subarray(1 + n)], { type: new TextDecoder().decode(d.subarray(1, 1 + n)) });
  }
  const fraiches = new Map();
  async function image(a) {
    if (fraiches.has(a)) return fraiches.get(a);
    const r = await fetch(BRUT + 'images/' + encodeURIComponent(a)); if (!r.ok) throw erreur('http_' + r.status, 'image inaccessible');
    return a.endsWith('.bin') ? dechiffreImage(new Uint8Array(await r.arrayBuffer())) : r.blob();
  }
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
    docs = d.v === 2 ? await lisContenu(d) : (coffre = null, d.docs || {}); file.forEach(applique);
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
            const r = await ecrit(DONNEES, new Blob([await emballe()]), 'Épinglier : mise à jour', sha);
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
  async function depose(blob) {
    const n = id() + '.bin', c = await chiffreImage(blob); await aLaSuite(() => ecrit('images/' + n, c, 'Épinglier : nouvelle image'));
    fraiches.set(n, blob); return n;
  }
  const jette = n => aLaSuite(async () => { const { sha: s } = await (await api('images/' + n)).json(); await api('images/' + n, { method: 'DELETE', body: JSON.stringify({ message: 'Épinglier : image supprimée', branch: BRANCHE, sha: s }) }); });
  window.STOCK = {
    proprietaire: !!cle, image, get protege() { return !!coffre; }, get attend() { return !!demande && !!repond; },
    ouvre: (mdp, garder) => new Promise((ok, non) => { if (!repond) return non(new Error('réessaie dans un instant')); const f = repond; repond = null; f({ mdp, garder, ok, non }); }),
    oublie() { localStorage.removeItem(ACCES); },
    // choisir ou changer le mot de passe ; chiffre au passage ce qui ne l'était pas
    async motDePasse(mdp, avance) {
      if (!cle) throw erreur('lecture', 'réservé au propriétaire');
      await pret();
      const neuve = alea(32), kid = enB(alea(8)), sel = alea(16), avant = coffre;
      const cleFermee = enB(await ferme(await derive(mdp, sel, TOURS), neuve));
      anneau[kid] = neuve; coffre = { sel: enB(sel), tours: TOURS, kid, cle: cleFermee };
      try {
        const clairs = Object.keys(docs).filter(k => k.startsWith('images/') && docs[k].asset && !docs[k].asset.endsWith('.bin')), vieux = [];
        for (const [i, k] of clairs.entries()) { avance?.(i + 1, clairs.length); const a = docs[k].asset, b = await image(a), n = await depose(b); docs[k] = { ...docs[k], asset: n }; vieux.push(a); }
        await op({ type: 'pose', chemin: 'reglages/acces', data: { depuis: Date.now() } }); memorise();
        for (const a of vieux) await jette(a).catch(() => {});
      } catch (e) { coffre = avant; throw e; }
    },
    db: { doc, collection },
    assets: cle ? {
      async upload(blob) { if (!coffre) throw erreur('mdp', 'choisis d’abord un mot de passe (« Gérer »)'); return { id: await depose(blob) }; }, delete: n => jette(n)
    } : null,
    async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); },
    async connecte(c) { // vérifie le droit d'écriture par une écriture sans changement
      cle = c.trim();
      try {
        const r = await (await api(DONNEES)).json(), brut = r.content ? deB(r.content.replace(/\s/g, '')) : await (await api(DONNEES, { accept: 'application/vnd.github.raw+json' })).arrayBuffer();
        await ecrit(DONNEES, new Blob([brut]), 'Épinglier : connexion', r.sha); localStorage.setItem(CLE, cle);
      } catch (e) { cle = ''; throw e; }
    },
    deconnecte() { localStorage.removeItem(CLE); }
  };
})();
