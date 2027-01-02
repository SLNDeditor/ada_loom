/* Noyau de MUSE : comptes, chiffrement et synchronisation.
   Partagé tel quel par l'application web et par l'extension.

   Les données vivent dans un dépôt GitHub public, entièrement chiffrées (AES-GCM 256).
   muse.json         une « boîte » par compte, ouverte par son mot de passe (PBKDF2) ;
                     elle contient la clé des données et, selon le rôle, la clé d'écriture
   bibliotheque.bin  fiches, collections, réglages
   tableaux/ID.bin   contenu d'un moodboard
   images/ID.bin     image ; images/ID.v.bin sa vignette
   partages/ID/…     copies chiffrées avec une clé propre à chaque lien */
export const CONF = { proprio: 'SLNDeditor', depot: 'muse-donnees', branche: 'main', site: 'https://www.adaloom.studio/muse/' };
const API = `https://api.github.com/repos/${CONF.proprio}/${CONF.depot}/contents/`;
const BRUT = `https://raw.githubusercontent.com/${CONF.proprio}/${CONF.depot}/${CONF.branche}/`;
const TOURS = 600000, S = crypto.subtle;

export const faute = (code, message) => Object.assign(new Error(message), { code });
export const enB = u => { let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
export const deB = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
export const enUrl = u => enB(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const deUrl = t => deB(t.replace(/-/g, '+').replace(/_/g, '/'));
const alea = n => crypto.getRandomValues(new Uint8Array(n));
export const nouvelId = () => Date.now().toString(36) + [...alea(5)].map(x => (x % 36).toString(36)).join('');
const octets = t => new TextEncoder().encode(t), texte = u => new TextDecoder().decode(u);
const colle = (...l) => { const o = new Uint8Array(l.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const passe = async (u, flux) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(flux)).arrayBuffer());

/* chiffrement */
const clef = o => S.importKey('raw', o, 'AES-GCM', false, ['encrypt', 'decrypt']);
const ferme = async (o, d) => { const iv = alea(12); return colle(iv, new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, await clef(o), d))); };
const rouvre = async (o, d) => new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12) }, await clef(o), d.subarray(12)));
const fermeJ = async (o, j) => enB(await ferme(o, octets(JSON.stringify(j))));
const rouvreJ = async (o, t) => JSON.parse(texte(await rouvre(o, deB(t))));
const derive = async (mdp, sel, tours) => new Uint8Array(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: tours },
  await S.importKey('raw', octets(mdp.normalize('NFC').trim()), 'PBKDF2', false, ['deriveBits']), 256));
// document : JSON compressé puis chiffré
const fermeDoc = async (o, j) => ferme(o, await passe(octets(JSON.stringify(j)), new CompressionStream('gzip')));
const rouvreDoc = async (o, u) => JSON.parse(texte(await passe(await rouvre(o, u), new DecompressionStream('gzip'))));
// image : [longueur du type, type, octets]
const fermeImg = async (o, blob) => { const t = octets(blob.type || 'image/jpeg'); return ferme(o, colle(new Uint8Array([t.length]), t, new Uint8Array(await blob.arrayBuffer()))); };
const rouvreImg = async (o, u) => { const d = await rouvre(o, u), n = d[0]; return new Blob([d.subarray(1 + n)], { type: texte(d.subarray(1, 1 + n)) }); };

/* GitHub */
let jeton = '';
const explique = s => s === 401 ? 'la clé GitHub est refusée ou expirée' : s === 403 || s === 404 ? 'la clé GitHub n’a pas le droit d’écrire dans « ' + CONF.depot + ' »' : 'GitHub répond ' + s;
async function api(chemin, opt = {}, avec = jeton) {
  let r;
  try {
    r = await fetch(API + chemin + (opt.method ? '' : (chemin.includes('?') ? '&' : '?') + 'ref=' + CONF.branche), {
      cache: 'no-cache', ...opt,
      headers: { Accept: opt.brut === false ? 'application/vnd.github+json' : 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28', ...(avec ? { Authorization: 'Bearer ' + avec } : {}) }
    });
  } catch { throw faute('reseau', 'connexion impossible, vérifie le réseau'); }
  if (!r.ok) throw faute('http_' + r.status, explique(r.status));
  return r;
}
const shaGit = async u => [...new Uint8Array(await S.digest('SHA-1', colle(octets('blob ' + u.length + '\0'), u)))].map(x => x.toString(16).padStart(2, '0')).join('');
// une seule écriture à la fois : la branche ne supporte pas les écritures simultanées
let serie = Promise.resolve();
const aLaSuite = f => { const p = serie.then(f); serie = p.catch(() => {}); return p; };
const pause = ms => new Promise(o => setTimeout(o, ms));
async function pose(chemin, u, sha, avec) {
  const corps = JSON.stringify({ message: 'MUSE', branch: CONF.branche, content: enB(u), ...(sha ? { sha } : {}) });
  return (await (await api(chemin, { method: 'PUT', body: corps }, avec)).json()).content.sha;
}
// fichiers neufs, au nom unique : si une autre écriture passe au même instant, on recommence
async function poseNeuf(chemin, u) {
  for (let i = 0; ; i++) try { return await pose(chemin, u); } catch (e) {
    if (e.code === 'http_422' && i) return; // la tentative précédente était passée
    if (!/409|422|reseau|http_5/.test(e.code) || i > 5) throw e; await pause(400 * (i + 1) + Math.random() * 400);
  }
}
async function retire(chemin) {
  for (let i = 0; ; i++) try {
    const u = new Uint8Array(await (await api(chemin)).arrayBuffer());
    await api(chemin, { method: 'DELETE', body: JSON.stringify({ message: 'MUSE', branch: CONF.branche, sha: await shaGit(u) }) }); return;
  } catch (e) { if (e.code === 'http_404') return; if (!/409|422|reseau/.test(e.code) || i > 4) throw e; await pause(500 * (i + 1)); }
}
async function lis(chemin, publicSeul) {
  if (jeton && !publicSeul) return new Uint8Array(await (await api(chemin)).arrayBuffer());
  let r; try { r = await fetch(BRUT + chemin, { cache: 'no-cache' }); } catch { throw faute('reseau', 'connexion impossible, vérifie le réseau'); }
  if (r.ok) return new Uint8Array(await r.arrayBuffer());
  if (r.status === 404 || r.status === 429) return new Uint8Array(await (await api(chemin)).arrayBuffer()); // le miroir a jusqu'à 5 min de retard
  throw faute('http_' + r.status, explique(r.status));
}
// les fichiers d'images ne changent jamais : gardés chiffrés sur l'appareil
async function lisFige(chemin) {
  const c = await globalThis.caches?.open('muse-images').catch(() => null), u = BRUT + chemin;
  const v = await c?.match(u).catch(() => null); if (v) return new Uint8Array(await v.arrayBuffer());
  const o = await lis(chemin, true); c?.put(u, new Response(o)).catch(() => {}); return o;
}

/* session */
let s = null, memoire = null;
export const session = () => s && { id: s.id, nom: s.nom, role: s.role, ecrit: s.role !== 'visiteur' && !!jeton };
export const utiliseMemoire = m => { memoire = m; };
const range = async garder => memoire?.pose(JSON.stringify({ id: s.id, nom: s.nom, role: s.role, kid: s.kid, cle: enB(s.cle), e: s.e && enB(s.e), r: s.r && enB(s.r), avant: s.avant, jeton }), garder);
const ouvreSession = (b, j) => { s = { id: b.id, nom: b.nom, role: b.role, kid: b.kid, cle: deB(b.cle), e: b.e && deB(b.e), r: b.r && deB(b.r), avant: b.avant }; jeton = j || ''; anneau = { ...(b.avant ? { [b.avant.kid]: deB(b.avant.cle) } : {}), [s.kid]: s.cle }; };
export async function reprend() {
  const m = await memoire?.lis(); if (!m) return false;
  try { const b = JSON.parse(m); ouvreSession(b, b.jeton); return true; } catch { return false; }
}
const portail = async frais => JSON.parse(texte(frais ? new Uint8Array(await (await api('muse.json')).arrayBuffer()) : await lis('muse.json', true)));
export async function installee() {
  try { await portail(); return true; } catch (e) { if (e.code === 'http_404') return false; throw e; }
}
async function essaie(p, mdp) {
  const k = await derive(mdp, deB(p.sel), p.tours);
  for (const { b } of p.boites) try { const c = await rouvreJ(k, b); ouvreSession(c, c.e ? await rouvreJ(deB(c.e), p.jeton) : ''); return true; } catch {}
  return false;
}
export async function connecte(mdp, garder = true) {
  jeton = '';
  if (!await essaie(await portail(), mdp)) {
    const p = await portail(true).catch(() => null); // le miroir public peut avoir quelques minutes de retard
    if (!p || !await essaie(p, mdp)) throw faute('mdp', 'Mot de passe incorrect');
  }
  await range(garder);
}
export async function deconnecte() { s = null; jeton = ''; docs = {}; shaBib = null; prete = null; await memoire?.efface(); }

/* comptes */
const boite = async (k, c, cles) => ({ id: c.id, b: await fermeJ(k, { id: c.id, nom: c.nom, role: c.role, kid: cles.kid, cle: enB(cles.cle), ...(cles.avant ? { avant: cles.avant } : {}), ...(c.role !== 'visiteur' ? { e: enB(cles.e) } : {}), ...(c.role === 'proprietaire' ? { r: enB(cles.r) } : {}) }) });
async function ecritPortail(sel, comptes, cles, sha) {
  const p = { v: 1, sel: enB(sel), tours: TOURS, boites: await Promise.all(comptes.map(c => boite(deB(c.k), c, cles))), jeton: await fermeJ(cles.e, jeton), registre: await fermeJ(cles.r, comptes) };
  return aLaSuite(() => pose('muse.json', octets(JSON.stringify(p)), sha));
}
const lisPortail = async () => { const u = new Uint8Array(await (await api('muse.json')).arrayBuffer()); return { p: JSON.parse(texte(u)), sha: await shaGit(u) }; };
const proprio = () => { if (s?.role !== 'proprietaire') throw faute('droit', 'réservé au propriétaire'); };
export async function installe({ cle, nom, mdp, garder = true, depart = {} }) {
  const essai = jeton = cle.trim();
  const e404 = async f => { try { return await f(); } catch (e) { if (e.code === 'http_404') return null; throw e; } };
  const r = await fetch(API.replace(/contents\/$/, ''), { headers: { Authorization: 'Bearer ' + essai, Accept: 'application/vnd.github+json' } }).catch(() => { throw faute('reseau', 'connexion impossible, vérifie le réseau'); });
  if (r.status === 401) { jeton = ''; throw faute('cle', 'GitHub refuse cette clé : copie-la de nouveau.'); }
  if (!r.ok) { jeton = ''; throw faute('depot', 'Le dépôt « ' + CONF.depot + ' » est introuvable avec cette clé. Vérifie l’étape 1, et que la clé est limitée à ce dépôt.'); }
  if (await e404(() => api('muse.json'))) { jeton = ''; throw faute('deja', 'MUSE est déjà installée : recharge la page et entre ton mot de passe.'); }
  const sel = alea(16), cles = { kid: enUrl(alea(8)), cle: alea(32), e: alea(32), r: alea(32) };
  const moi = { id: nouvelId(), nom, role: 'proprietaire', k: enB(await derive(mdp, sel, TOURS)) };
  s = { id: moi.id, nom, role: moi.role, ...cles }; anneau = { [cles.kid]: cles.cle }; docs = { ...depart };
  try { await ecritBib(); await ecritPortail(sel, [moi], cles); }
  catch (e) { s = null; jeton = ''; throw e; }
  prete = Promise.resolve(); await range(garder);
}
export async function comptes() { proprio(); const { p } = await lisPortail(); return (await rouvreJ(s.r, p.registre)).map(({ id, nom, role }) => ({ id, nom, role })); }
const force = (mdp, role) => { if (mdp.trim().length < (role === 'visiteur' ? 12 : 14)) throw faute('court', 'Il faut au moins ' + (role === 'visiteur' ? 12 : 14) + ' caractères.'); };
export async function ajouteCompte({ nom, role, mdp }) {
  proprio(); force(mdp, role);
  const { p, sha } = await lisPortail(), sel = deB(p.sel), l = await rouvreJ(s.r, p.registre), k = enB(await derive(mdp, sel, TOURS));
  if (l.some(c => c.k === k)) throw faute('mdp', 'Ce mot de passe est déjà utilisé : choisis-en un autre.');
  await ecritPortail(sel, [...l, { id: nouvelId(), nom, role, k }], s, sha);
}
export async function changeMotDePasse(id, mdp) {
  proprio();
  const { p, sha } = await lisPortail(), sel = deB(p.sel), l = await rouvreJ(s.r, p.registre), c = l.find(x => x.id === id), k = enB(await derive(mdp, sel, TOURS));
  force(mdp, c.role); if (l.some(x => x.k === k && x !== c)) throw faute('mdp', 'Ce mot de passe est déjà utilisé : choisis-en un autre.');
  c.k = k; await tourne(l, sel, sha);
}
export async function retireCompte(id) {
  proprio(); if (id === s.id) throw faute('droit', 'tu ne peux pas retirer ton propre compte');
  const { p, sha } = await lisPortail(); await tourne((await rouvreJ(s.r, p.registre)).filter(c => c.id !== id), deB(p.sel), sha);
}
// nouvelles clés : l'ancien mot de passe ou la personne retirée n'ouvre plus rien de ce qui suit
async function tourne(l, sel, sha) {
  await vide(); await charge();
  const avant = { ...s }, neuf = { kid: enUrl(alea(8)), cle: alea(32), e: alea(32), r: alea(32), avant: { kid: s.kid, cle: enB(s.cle) } };
  Object.assign(s, neuf); anneau[neuf.kid] = neuf.cle;
  try {
    await ecritPortail(sel, l, neuf, sha);
    for (let i = 0; ; i++) try { await aLaSuite(ecritBib); break; } catch (e) { if (i > 4) throw e; if (/409|422/.test(e.code)) shaBib = await shaGit(new Uint8Array(await (await api('bibliotheque.bin')).arrayBuffer())); await pause(600); }
  } catch (e) { if (!(await lisPortail().then(x => x.sha !== sha, () => true))) Object.assign(s, avant); throw e; }
  await range(true);
}
export async function changeJeton(cle) {
  proprio(); const avant = jeton; jeton = cle.trim();
  try { const { p, sha } = await lisPortail(); await ecritPortail(deB(p.sel), await rouvreJ(s.r, p.registre), s, sha); await range(true); } catch (e) { jeton = avant; throw e; }
}

/* bibliothèque : chemin -> objet ; les modifications partent par lots, rejouées si quelqu'un d'autre a écrit */
let docs = {}, anneau = {}, shaBib = null, prete = null, file = [], envoi = null, minuterie = 0;
const ecoutes = new Set(), previens = () => ecoutes.forEach(f => f());
export const ecoute = f => { ecoutes.add(f); return () => ecoutes.delete(f); };
export const etat = { f: () => {}, dit(x, e) { this.f(x, e); } };
const kidDe = u => texte(u.subarray(0, 11)), scelle = async d => colle(octets(s.kid), d);
async function ecritBib() {
  const autres = Object.fromEntries(Object.entries(anneau).filter(([k]) => k !== s.kid).map(([k, v]) => [k, enB(v)]));
  shaBib = await pose('bibliotheque.bin', await scelle(await fermeDoc(s.cle, { docs, anneau: autres })), shaBib);
}
async function charge() {
  const u = await lis('bibliotheque.bin'), sha = await shaGit(u); if (sha === shaBib) return false;
  if (kidDe(u) !== s.kid) {
    // le propriétaire a changé les clés : ce compte doit entrer de nouveau son mot de passe
    if (!anneau[kidDe(u)]) { await deconnecte(); throw faute('session', 'Les accès ont changé : entre de nouveau ton mot de passe.'); }
  }
  const j = await rouvreDoc(anneau[kidDe(u)], u.subarray(11));
  for (const [k, v] of Object.entries(j.anneau || {})) anneau[k] = deB(v);
  docs = j.docs || {}; shaBib = sha; file.forEach(applique); return true;
}
export const pret = () => prete ||= charge().catch(e => { prete = null; throw e; });
export async function actualise() { if (!s || file.length || envoi) return; if (await charge()) previens(); }
function applique(o) {
  if (o.t === 'supprime') delete docs[o.c];
  else if (o.t === 'fusion') { if (docs[o.c]) docs[o.c] = { ...docs[o.c], ...o.d }; }
  else docs[o.c] = o.d;
}
function op(...l) {
  if (!session()?.ecrit) return Promise.reject(faute('lecture', 'Ton compte permet de regarder, pas de modifier.'));
  l.forEach(applique); previens();
  const p = new Promise((ok, non) => file.push(...l.map((o, i) => i === l.length - 1 ? { ...o, ok, non } : o)));
  p.catch(() => {}); clearTimeout(minuterie); minuterie = setTimeout(vide, 1200); etat.dit('attente'); return p;
}
export function vide() {
  clearTimeout(minuterie);
  return envoi ||= (async () => {
    while (file.length) {
      const lot = [...file]; etat.dit('envoi');
      try {
        await aLaSuite(async () => { for (let i = 0; ; i++) try { return await ecritBib(); } catch (e) { if (!/409|422/.test(e.code) || i > 6) throw e; await pause(300 * i + Math.random() * 300); await charge(); } });
        file.splice(0, lot.length); lot.forEach(o => o.ok?.()); etat.dit('fait');
      } catch (e) {
        if (/http_(401|403|404)|session/.test(e.code)) { file = []; lot.forEach(o => o.non?.(e)); etat.dit('echec', e); shaBib = null; await charge().then(previens, () => {}); break; }
        etat.dit('hors', e); await pause(8000);
      }
    }
  })().finally(() => { envoi = null; if (file.length) vide(); });
}
export const enAttente = () => file.length > 0 || !!envoi;
export const lisDoc = c => docs[c];
export const liste = nom => Object.keys(docs).filter(k => k.startsWith(nom + '/')).map(k => ({ id: k.slice(nom.length + 1), ...docs[k] }));
export const ecris = (c, d) => op({ t: 'pose', c, d });
export const change = (c, d) => op({ t: 'fusion', c, d });
export const changeTout = l => l.length ? op(...l.map(([c, d]) => ({ t: 'fusion', c, d }))) : Promise.resolve();
export const ote = (...l) => op(...l.map(c => ({ t: 'supprime', c })));

/* images */
const avecKid = o => anneau[o] || null;
export async function deposeImage(blob, vignette) {
  const id = nouvelId(), un = async (n, b) => { const u = await scelle(await fermeImg(s.cle, b)); await aLaSuite(() => poseNeuf('images/' + n, u)); globalThis.caches?.open('muse-images').then(c => c.put(BRUT + 'images/' + n, new Response(u))).catch(() => {}); };
  await Promise.all([un(id + '.bin', blob), un(id + '.v.bin', vignette)]); return id;
}
export async function image(id, vignette) {
  const u = await lisFige('images/' + id + (vignette ? '.v' : '') + '.bin'), o = avecKid(kidDe(u)); if (!o) throw faute('cle', 'image illisible');
  return rouvreImg(o, u.subarray(11));
}
export const jetteImage = id => aLaSuite(async () => { await retire('images/' + id + '.bin'); await retire('images/' + id + '.v.bin'); });

/* moodboards : fusion élément par élément (le plus récent gagne) */
const shaT = {};
export async function lisTableau(id) {
  let u; try { u = await lis('tableaux/' + id + '.bin'); } catch (e) { if (e.code === 'http_404') return { els: {} }; throw e; }
  shaT[id] = await shaGit(u); return rouvreDoc(avecKid(kidDe(u)), u.subarray(11));
}
export const fusionne = (a, b) => {
  const els = { ...a.els }; for (const [k, v] of Object.entries(b.els || {})) if (!els[k] || (v.m || 0) > (els[k].m || 0)) els[k] = v;
  return { ...((b.m || 0) > (a.m || 0) ? b : a), els };
};
export async function ecrisTableau(id, d) {
  if (!session()?.ecrit) throw faute('lecture', 'Ton compte permet de regarder, pas de modifier.');
  return aLaSuite(async () => { for (let i = 0; ; i++) try { shaT[id] = await pose('tableaux/' + id + '.bin', await scelle(await fermeDoc(s.cle, d)), shaT[id]); return d; }
    catch (e) { if (!/409|422/.test(e.code) || i > 5) throw e; await pause(300 * i); d = fusionne(await lisTableau(id), d); } });
}
export const jetteTableau = id => aLaSuite(() => retire('tableaux/' + id + '.bin'));

/* partages : copies chiffrées avec leur propre clé, portée par le lien */
export async function publie({ id = nouvelId(), cle, ouvert, contenu, images, avance }) {
  const k = cle ? deUrl(cle) : alea(32), serieImg = {}; let n = 0;
  for (const [nom, f] of Object.entries(images)) { avance?.(++n, Object.keys(images).length); const x = nouvelId(); await poseSuite(`partages/${id}/${x}.bin`, await fermeImg(k, await f())); serieImg[nom] = x; }
  await remplace(`partages/${id}/contenu.bin`, await fermeDoc(k, { ...contenu, images: serieImg }));
  if (ouvert) await remplace(`partages/${id}/cle.txt`, octets(enUrl(k))); else await aLaSuite(() => retire(`partages/${id}/cle.txt`));
  return { id, cle: enUrl(k), images: Object.values(serieImg) };
}
const poseSuite = (c, u) => aLaSuite(() => poseNeuf(c, u));
const remplace = (c, u) => aLaSuite(async () => { for (let i = 0; ; i++) try { const v = await api(c).then(async r => shaGit(new Uint8Array(await r.arrayBuffer())), e => { if (e.code === 'http_404') return; throw e; }); return await pose(c, u, v); } catch (e) { if (!/409|422|reseau/.test(e.code) || i > 4) throw e; await pause(500); } });
export const depublie = (id, images = [], tout = true) => aLaSuite(async () => { if (tout) { await retire(`partages/${id}/cle.txt`); await retire(`partages/${id}/contenu.bin`); } for (const x of images) await retire(`partages/${id}/${x}.bin`); });
export async function lisPartage(id, cle) {
  jeton = ''; if (!/^[\w-]+$/.test(id)) throw faute('http_404', 'lien incomplet');
  const k = deUrl(cle || texte(await lis(`partages/${id}/cle.txt`, true)).trim()), c = await rouvreDoc(k, await lis(`partages/${id}/contenu.bin`, true));
  return { ...c, image: async nom => rouvreImg(k, await lisFige(`partages/${id}/${c.images[nom]}.bin`)) };
}

/* versions précédentes de la bibliothèque */
export async function versions() {
  const r = await fetch(API.replace(/contents\/$/, `commits?sha=${CONF.branche}&path=bibliotheque.bin&per_page=40`), { cache: 'no-cache', headers: { Authorization: 'Bearer ' + jeton, Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw faute('http_' + r.status, explique(r.status));
  return (await r.json()).map(c => ({ ref: c.sha, date: new Date(c.commit.committer.date) }));
}
export async function lisVersion(ref) {
  const r = await fetch(API + 'bibliotheque.bin?ref=' + ref, { headers: { Authorization: 'Bearer ' + jeton, Accept: 'application/vnd.github.raw+json' } });
  if (!r.ok) throw faute('http_' + r.status, explique(r.status));
  const u = new Uint8Array(await r.arrayBuffer()), o = avecKid(kidDe(u)); if (!o) throw faute('cle', 'version illisible');
  return (await rouvreDoc(o, u.subarray(11))).docs;
}
// seules les fiches et collections reviennent ; partages et réglages restent ceux d'aujourd'hui
export const restaure = d => op(...Object.entries(d).filter(([c]) => /^(fiches|collections|tableaux)\//.test(c)).map(([c, v]) => ({ t: 'pose', c, d: v })));

/* ancien épinglier du théâtre */
export async function lisEpinglier(mdp) {
  const B = 'https://raw.githubusercontent.com/SLNDeditor/ada_loom/theatre-czerczuk-images/';
  const r = await fetch(B + 'donnees.json', { cache: 'no-cache' }); if (!r.ok) throw faute('http_' + r.status, 'Épinglier inaccessible');
  const d = await r.json(); let j, cle, cles;
  try { cle = await rouvre(await derive(mdp, deB(d.sel), d.tours), deB(d.cle)); j = JSON.parse(texte(await rouvre(cle, deB(d.contenu)))); } catch { throw faute('mdp', 'Mot de passe de l’Épinglier incorrect'); }
  cles = { ...Object.fromEntries(Object.entries(j.anneau || {}).map(([k, v]) => [k, deB(v)])), [d.kid]: cle };
  const cols = Object.entries(j.docs).filter(([k]) => k.startsWith('collections/')).map(([, v]) => v);
  return Object.entries(j.docs).filter(([k]) => k.startsWith('images/')).map(([k, v]) => ({
    cle: 'tec-' + k.slice(7), titre: v.titre || '', legende: v.legende || '', source: v.source || '', tags: [...new Set([v.theme, ...(v.mots || [])].filter(Boolean).map(x => x.toLowerCase()))], date: v.t,
    collections: cols.filter(c => c.images?.includes(k.slice(7))).map(c => c.nom),
    async blob() { const q = await fetch(B + 'images/' + v.asset); if (!q.ok) throw faute('http_' + q.status, 'image inaccessible'); if (!v.asset.endsWith('.bin')) return q.blob(); const u = new Uint8Array(await q.arrayBuffer()); return rouvreImg(cles[enB(u.subarray(0, 8))], u.subarray(8)); }
  }));
}
