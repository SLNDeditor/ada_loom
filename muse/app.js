import * as N from './noyau.js';
import { h, $, $$, plat, web, hote, jour, nb, grandis, trait, fichierSur, telecharge, zip, dezip, pdf } from './outils.js';
import { prepare, enJpeg, lab, deHex, ecart, doublon, ressemblance } from './images.js';
import { panneau, arborescence, options, lisTags } from './panneau.js';
import { monte } from './tableau.js';

const CLE = 'muse-session', app = $('#app');
N.utiliseMemoire({
  async lis() { try { return sessionStorage.getItem(CLE) || localStorage.getItem(CLE); } catch { return null; } },
  async pose(v, garder) { try { const dur = garder && !sessionStorage.getItem(CLE); (dur ? localStorage : sessionStorage).setItem(CLE, v); } catch {} },
  async efface() { try { sessionStorage.removeItem(CLE); localStorage.removeItem(CLE); } catch {} }
});
const ecrit = () => !!N.session()?.ecrit, patron = () => N.session()?.role === 'proprietaire';
const fiches = () => N.liste('fiches'), cols = () => N.liste('collections'), tableaux = () => N.liste('tableaux').filter(t => !t.corbeille);
const F = id => N.lisDoc('fiches/' + id) && { id, ...N.lisDoc('fiches/' + id) }, Col = id => id && N.lisDoc('collections/' + id) && { id, ...N.lisDoc('collections/' + id) };
const urls = new Map();
const urlDe = (asset, petite = true) => { const k = asset + (petite ? 'v' : ''); if (!urls.has(k)) urls.set(k, N.image(asset, petite).then(b => URL.createObjectURL(b)).catch(e => { urls.delete(k); throw e; })); return urls.get(k); };
const vignette = id => { const f = F(id); return f ? urlDe(f.asset) : Promise.reject(new Error('fiche absente')); }, pleine = id => { const f = F(id); return f ? urlDe(f.asset, false) : Promise.reject(new Error('fiche absente')); };
const approche = new IntersectionObserver(l => l.forEach(e => { if (!e.isIntersecting) return; approche.unobserve(e.target); urlDe(e.target.dataset.asset).then(u => e.target.src = u, () => e.target.classList.add('absente')); }), { rootMargin: '900px' });
const img = (f, a = {}) => { const i = h('img', { alt: f.titre || f.legende || '', width: f.w, height: f.h, draggable: false, ...a }); i.dataset.asset = f.asset; i.style.backgroundColor = f.palette?.[0]?.[0] || ''; approche.observe(i); return i; };

/* messages */
const avis = $('#avis'); let avisT;
function dit(t, action, f) { clearTimeout(avisT); avis.replaceChildren(h('span', t), ...(action ? [h('button.nu', { type: 'button', onclick: () => { avis.hidden = true; f(); } }, action)] : [])); avis.hidden = false; avisT = setTimeout(() => avis.hidden = true, action ? 8000 : 4000); }
const rate = e => dit(e?.message || String(e));
N.etat.f = (x, e) => { const t = $('#sync'); if (t) t.textContent = { attente: 'Enregistrement…', envoi: 'Enregistrement…', fait: 'Enregistré', hors: 'Hors ligne, nouvel essai…', echec: 'Non enregistré' }[x] || ''; if (x === 'echec') dit('Non enregistré : ' + e.message + '.'); if (x === 'hors') dit('Connexion perdue. Tes modifications partiront dès son retour : garde la page ouverte.'); };
addEventListener('beforeunload', e => { if (N.enAttente() || sale) e.preventDefault(); });
function dialogue(titre, contenu, { large, ferme } = {}) {
  const d = h('dialog' + (large ? '.large' : ''), { 'aria-label': titre }, contenu); document.body.append(d);
  d.addEventListener('close', () => { d.remove(); ferme?.(); }); d.addEventListener('pointerdown', e => { if (e.target === d) d.close(); }); d.showModal(); return d;
}
const demande = (titre, texte, oui, danger) => new Promise(ok => { let v = false; const d = dialogue(titre, h('div.boite', {}, h('h2', titre), texte && h('p', texte), h('div.actes', {}, h('button.nu', { onclick: () => d.close() }, 'Annuler'), h('button.plein' + (danger ? '.danger' : ''), { onclick: () => { v = true; d.close(); } }, oui))), { ferme: () => ok(v) }); });
const saisie = (titre, champs, oui) => new Promise(ok => { let v = null; const f = h('form.boite', { onsubmit: e => { e.preventDefault(); v = Object.fromEntries(new FormData(f)); d.close(); } }, h('h2', titre), ...champs, h('div.actes', {}, h('button.nu', { type: 'button', onclick: () => d.close() }, 'Annuler'), h('button.plein', {}, oui))); const d = dialogue(titre, f, { ferme: () => ok(v) }); $('input', f)?.focus(); });
const champ = (t, e) => h('label.champ', {}, h('span', t), e);

/* entrée et première installation */
const suggere = () => { const c = 'bcdfghjkmnpqrstvwxz', v = 'aeiou', r = n => crypto.getRandomValues(new Uint32Array(1))[0] % n; return Array.from({ length: 4 }, () => c[r(19)] + v[r(5)] + c[r(19)] + v[r(5)]).join('-') + '-' + (10 + r(90)); };
function garde(contenu) { document.body.className = 'porte'; app.replaceChildren(h('main.porte', {}, h('p.marque', 'MUSE'), contenu)); $('input', app)?.focus(); }
function porte(message = '') {
  const err = h('p.erreur', { role: 'alert' }, message), b = h('button.plein', {}, 'Entrer');
  const f = h('form', { onsubmit: async e => { e.preventDefault(); b.disabled = true; err.textContent = ''; try { await N.connecte(f.mdp.value, f.garder.checked); await ouvre(); } catch (x) { err.textContent = x.message; b.disabled = false; f.mdp.select(); } } },
    h('h1', 'Bibliothèque d’images et moodboards'), h('input', { type: 'password', name: 'mdp', required: true, autocomplete: 'current-password', placeholder: 'Mot de passe', 'aria-label': 'Mot de passe' }), h('label.coche', {}, h('input', { type: 'checkbox', name: 'garder', checked: true }), 'Rester connecté sur cet appareil'), err, b);
  garde(f);
}
const DEPART = { Architecture: ['Architecture minimaliste', 'Architecture brutaliste', 'Architecture méditerranéenne'], Photographie: ['Portraits', 'Nature morte', 'Photographie éditoriale'], Design: ['Mobilier', 'Objets', 'Typographie'], 'Matières et couleurs': ['Textures', 'Matériaux', 'Palettes chromatiques'] };
const depart = () => { const o = {}; for (const [a, l] of Object.entries(DEPART)) { const p = N.nouvelId(); o['collections/' + p] = { nom: a, parent: null, t: Date.now() }; for (const b of l) o['collections/' + N.nouvelId()] = { nom: b, parent: p, t: Date.now() }; } return o; };
const lienCle = `https://github.com/settings/personal-access-tokens/new?name=MUSE&description=${encodeURIComponent('Bibliothèque MUSE')}&expires_in=365&contents=write`;
function installation() {
  const err = h('p.erreur', { role: 'alert' }), b = h('button.plein', {}, 'Créer ma bibliothèque'), ext = (u, t) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t);
  const f = h('form.longue', { onsubmit: async e => { e.preventDefault(); b.disabled = true; err.textContent = ''; try { if (f.mdp.value.trim().length < 14) throw new Error('Le mot de passe doit avoir au moins 14 caractères.'); await N.installe({ cle: f.cle.value, nom: f.nom.value.trim(), mdp: f.mdp.value, garder: true, depart: f.depart.checked ? depart() : {} }); await ouvre(); dit('Ta bibliothèque est prête.'); } catch (x) { err.textContent = x.message; b.disabled = false; } } },
    h('h1', 'Première installation'), h('p', 'À faire une seule fois, par le propriétaire. Tes images seront rangées, chiffrées, dans un espace GitHub à toi.'),
    h('ol', {}, h('li', {}, ext(`https://github.com/new?name=${N.CONF.depot}&visibility=public&description=${encodeURIComponent('Données chiffrées de MUSE')}`, 'Crée le dépôt « ' + N.CONF.depot + ' »'), ' : laisse « Public », active « Add README », puis « Create repository ».'),
      h('li', {}, ext(lienCle, 'Crée la clé d’accès'), ' : dans « Repository access », choisis « Only select repositories », puis « ' + N.CONF.depot + ' ». Vérifie que « Contents » est en « Read and write ». Génère la clé et copie-la.'), h('li', 'Remplis ce formulaire.')),
    champ('Clé GitHub', h('input', { type: 'password', name: 'cle', required: true, autocomplete: 'off', placeholder: 'github_pat_…' })), champ('Ton nom', h('input', { type: 'text', name: 'nom', required: true, autocomplete: 'name', maxLength: 60 })),
    champ('Mot de passe, 14 caractères au moins', h('input', { type: 'text', name: 'mdp', required: true, autocomplete: 'off', spellcheck: false, autocapitalize: 'off' })), h('button.nu', { type: 'button', onclick: () => { f.mdp.value = suggere(); } }, 'En proposer un'),
    h('p.discret', 'Note-le : il protège tout, et personne ne peut le retrouver à ta place.'), h('label.coche', {}, h('input', { type: 'checkbox', name: 'depart', checked: true }), 'Créer les collections de départ (Architecture, Photographie, Design, Matières et couleurs)'), err, b);
  garde(f);
}

/* cadre de l'application */
const NAV = [['accueil', 'Accueil'], ['images', 'Toutes les images'], ['collections', 'Collections'], ['moodboards', 'Moodboards'], ['favoris', 'Favoris'], ['recentes', 'Récemment ajoutées'], ['archives', 'Archives'], ['corbeille', 'Corbeille']];
let vue = ['accueil'], liste = [], repousse = false, tab = null, sale = false; const filtre = { q: '', tri: 'date', couleur: null, tag: null, sans: false, doubles: false, proche: null }, pris = new Set(), cartes = new Map();
async function ouvre() {
  try { await N.pret(); } catch (e) { if (e.code === 'session') return porte(e.message); return garde(h('div', {}, h('h1', 'Bibliothèque inaccessible'), h('p', e.message), h('div.actes', {}, h('button.plein', { onclick: ouvre }, 'Réessayer'), h('button.nu', { onclick: async () => { await N.deconnecte(); porte(); } }, 'Changer de compte')))); }
  document.body.className = ecrit() ? '' : 'lecture';
  app.replaceChildren(h('a.saut', { href: '#contenu', onclick: e => { e.preventDefault(); $('#contenu').focus(); } }, 'Aller au contenu'), h('aside', { id: 'cote', 'aria-label': 'Navigation' }), h('main', { id: 'contenu', tabIndex: -1 }), h('div', { id: 'bas' }));
  N.ecoute(() => rends()); route();
}
addEventListener('hashchange', () => route());
async function route() {
  if (!N.session()) return; const v = (location.hash.replace(/^#\/?/, '') || 'accueil').split('/').map(decodeURIComponent); if (tab && !(v[0] === 'tableau' && v[1] === tab.id)) await quitteTableau();
  const change = v.join('/') !== vue.join('/'); vue = v; pris.clear(); if (change) { filtre.q = ''; filtre.couleur = filtre.tag = filtre.proche = null; filtre.sans = filtre.doubles = false; scrollTo(0, 0); } document.body.classList.remove('menu'); rends(true);
}
const va = (...l) => { location.hash = '/' + l.map(encodeURIComponent).join('/'); };
function descendants(id) { const o = [id], l = cols(); for (let i = 0; i < o.length; i++) l.forEach(c => { if (c.parent === o[i] && !o.includes(c.id)) o.push(c.id); }); return o; }
const compteCol = id => { const d = new Set(descendants(id)); return fiches().filter(f => !f.corbeille && !f.archive && d.has(f.collection)).length; };
function cote() {
  const l = arborescence(cols()), ici = vue[0] + '/' + (vue[1] || '');
  const noeuds = parent => { const e = l.filter(c => (Col(c.parent) ? c.parent : null) === parent); return e.length ? h('ul', {}, ...e.map(c => h('li', {}, h('a', { href: '#/collection/' + c.id, 'aria-current': ici === 'collection/' + c.id ? 'page' : null, ondragover: x => { if (ecrit() && x.dataTransfer.types.includes('text/muse')) { x.preventDefault(); x.currentTarget.classList.add('cible'); } }, ondragleave: x => x.currentTarget.classList.remove('cible'), ondrop: x => { x.preventDefault(); x.currentTarget.classList.remove('cible'); deplace(x.dataTransfer.getData('text/muse').split(','), c.id); } }, c.nom), (descendants(vue[1]).length && [c.id, ...descendants(c.id)].includes(vue[1]) || c.niveau < 0) && noeuds(c.id)))) : null; };
  $('#cote').replaceChildren(h('a.marque', { href: '#/accueil', 'aria-label': 'MUSE, accueil' }, 'MUSE'), h('nav', {}, h('ul', {}, ...NAV.map(([k, t]) => h('li', {}, h('a', { href: '#/' + k, 'aria-current': vue[0] === k ? 'page' : null }, t), k === 'collections' && noeuds(null))))),
    h('div.cote-bas', {}, h('p', { id: 'sync', role: 'status' }), ecrit() && h('a', { href: '#/installer' }, 'Installer l’extension'), h('a', { href: '#/reglages' }, 'Réglages')));
}
function rends(force) {
  if (!N.session()) return porte(); if (vue[0] === 'tableau') { if (force) ouvreTableau(vue[1]); return; }
  const a = document.activeElement; if (!force && a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#contenu').contains(a) && a.id !== 'q') { repousse = true; for (const c of cartes.values()) c.maj(); return; } repousse = false;
  document.body.classList.remove('plan-ouvert'); cote(); const V = { accueil, collections: vueCollections, moodboards: vueTableaux, installer, reglages }[vue[0]]; if (V) { pris.clear(); $('#contenu').replaceChildren(...[V()].flat(3).filter(Boolean)); } else vueImages(force); bas();
}
document.addEventListener('focusout', () => setTimeout(() => { if (repousse && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) rends(); }, 50));
function bas() {
  const b = $('#bas'); if (!ecrit() || ['installer', 'reglages', 'corbeille'].includes(vue[0]) && !pris.size) return b.replaceChildren();
  if (!pris.size) return b.replaceChildren(h('button.plein.epingler', { type: 'button', onclick: () => epingler() }, '+ Épingler'));
  const ids = [...pris], mot = (t, f) => h('button.nu', { type: 'button', onclick: f }, t), fin = () => { pris.clear(); rends(true); }, deb = h('strong', nb(ids.length, 'image'));
  if (vue[0] === 'corbeille') return b.replaceChildren(h('div.dock', { role: 'toolbar' }, deb, mot('Restaurer', () => { N.changeTout(ids.map(i => ['fiches/' + i, { corbeille: null }])).catch(rate); fin(); }), mot('Supprimer définitivement', async () => { if (await detruis(ids)) fin(); }), mot('Terminer', fin)));
  const sel = h('select', { 'aria-label': 'Déplacer vers une collection', onchange: () => { deplace(ids, sel.value === '-' ? null : sel.value); fin(); } }, h('option', { value: '', disabled: true, selected: true }, 'Déplacer vers…'), h('option', { value: '-' }, 'Sans collection'), ...options(N).slice(1));
  b.replaceChildren(h('div.dock', { role: 'toolbar', 'aria-label': 'Images sélectionnées' }, deb, sel, mot('Mots-clés', async () => { const r = await saisie('Ajouter des mots-clés', [champ('Séparés par des virgules', h('input', { type: 'text', name: 't', required: true }))], 'Ajouter'); if (r) { N.changeTout(ids.map(i => ['fiches/' + i, { tags: [...new Set([...(F(i).tags || []), ...lisTags(r.t)])] }])).catch(rate); fin(); } }),
    mot('Favoris', () => { const v = !ids.every(i => F(i).favori); N.changeTout(ids.map(i => ['fiches/' + i, { favori: v }])).catch(rate); fin(); }), mot('Moodboard', () => nouveauTableau(ids)), mot(vue[0] === 'archives' ? 'Désarchiver' : 'Archiver', () => { N.changeTout(ids.map(i => ['fiches/' + i, { archive: vue[0] !== 'archives' }])).catch(rate); fin(); }), mot('Corbeille', () => { jette(ids); fin(); }), mot('Terminer', fin)));
}
const deplace = (ids, c) => { N.changeTout(ids.filter(F).map(i => ['fiches/' + i, { collection: c }])).then(() => {}, rate); dit(nb(ids.length, 'image déplacée', 'images déplacées') + (c ? ' dans « ' + Col(c).nom + ' ».' : '.')); };
const jette = ids => { N.changeTout(ids.map(i => ['fiches/' + i, { corbeille: Date.now() }])).catch(rate); dit(nb(ids.length, 'image mise', 'images mises') + ' à la corbeille.', 'Annuler', () => N.changeTout(ids.map(i => ['fiches/' + i, { corbeille: null }])).catch(rate)); };
async function detruis(ids) {
  if (!await demande('Supprimer définitivement ?', nb(ids.length, 'image') + ' et leurs légendes. Cette action ne s’annule pas.', 'Supprimer', true)) return false; const a = ids.map(i => F(i).asset);
  N.ote(...ids.map(i => 'fiches/' + i)).then(async () => { for (const x of a) if (!fiches().some(f => f.asset === x)) await N.jetteImage(x).catch(() => {}); }, rate); return true;
}

/* images : grille, recherche et filtres */
function choix() {
  const [v, id] = vue, d = v === 'collection' && new Set(descendants(id)), mots = plat(filtre.q).split(/\s+/).filter(Boolean), noms = new Map(cols().map(c => [c.id, c.nom])), cible = filtre.couleur && lab(deHex(filtre.couleur)), ref = filtre.proche && F(filtre.proche);
  let l = fiches().filter(f => v === 'corbeille' ? f.corbeille : !f.corbeille && (v === 'archives' ? f.archive : !f.archive) && (v !== 'favoris' || f.favori) && (v !== 'recentes' || f.date > Date.now() - 30 * 864e5) && (!d || d.has(f.collection)));
  const base = l; if (mots.length) l = l.filter(f => { const t = plat([f.titre, f.legende, f.description, f.notes, f.auteur, (f.tags || []).join(' '), hote(f.source), noms.get(f.collection)].join(' ')); return mots.every(m => t.includes(m)); });
  if (filtre.tag) l = l.filter(f => f.tags?.includes(filtre.tag)); if (filtre.sans) l = l.filter(f => !f.legende);
  const nom = f => plat(f.titre || f.legende) || '\uffff'; l.sort({ date: (a, b) => b.date - a.date, ancien: (a, b) => a.date - b.date, nom: (a, b) => nom(a).localeCompare(nom(b), 'fr'), collection: (a, b) => (plat(noms.get(a.collection)) || '\uffff').localeCompare(plat(noms.get(b.collection)) || '\uffff', 'fr') || b.date - a.date }[filtre.tri]);
  if (cible) l = l.map(f => [f, Math.min(...(f.palette || []).filter(p => p[1] > .03).map(p => ecart(lab(deHex(p[0])), cible) - Math.min(8, p[1] * 16)), 999)]).filter(x => x[1] < 24).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  if (ref) l = l.map(f => [f, ressemblance(f, ref)]).filter(x => x[1] < 30).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  if (filtre.doubles) { const g = []; for (const f of l) { const t = g.find(t => doublon(t[0], f)); t ? t.push(f) : g.push([f]); } l = g.filter(t => t.length > 1).flat(); } return [l, base];
}
const TEINTES = ['#c8322b', '#e0762d', '#ecc53c', '#6f9a45', '#2f7f77', '#3a74c4', '#2b2f86', '#7b4a9e', '#d8809c', '#7a4f32', '#d9c6a3', '#ffffff', '#8f8f8f', '#141414'];
function vueImages() {
  const m = $('#contenu'), c = vue[0] === 'collection' && Col(vue[1]), cle = vue.join('/'); if (vue[0] === 'collection' && !c) { m.replaceChildren(h('h1', 'Collection introuvable'), h('p', 'Elle a peut-être été supprimée.')); return; }
  const [l, base] = choix(); liste = l.map(f => f.id); const actif = filtre.q || filtre.couleur || filtre.tag || filtre.sans || filtre.doubles || filtre.proche, titre = c ? c.nom : NAV.find(n => n[0] === vue[0])?.[1] || 'Images';
  let chemin = [], p = c; while (p && (p = Col(p.parent)) && chemin.length < 9) chemin.unshift(p);
  const actes = [l.length > 0 && ecrit() && vue[0] !== 'corbeille' && h('button.nu', { onclick: () => { l.forEach(f => pris.add(f.id)); rends(true); } }, 'Tout sélectionner'), l.length > 0 && h('button.nu', { onclick: () => exporte(l, titre) }, 'Exporter'), ...(c && ecrit() ? [h('button.nu', { onclick: () => partage('collection', c) }, N.lisDoc('partages/c-' + c.id) ? 'Partagée' : 'Partager'), h('button.nu', { onclick: () => editeCollection(null, c.id) }, 'Sous-collection'), h('button.nu', { onclick: () => editeCollection(c) }, 'Modifier')] : []), vue[0] === 'corbeille' && base.length > 0 && ecrit() && h('button.nu', { onclick: () => detruis(base.map(f => f.id)) }, 'Vider la corbeille')];
  const tete = h('header.tete', {}, chemin.length > 0 && h('p.chemin', {}, ...chemin.map(x => h('a', { href: '#/collection/' + x.id }, x.nom))), h('h1', titre), h('div.actes', {}, h('span.discret', actif ? l.length + ' sur ' + nb(base.length, 'image') : nb(base.length, 'image')), ...actes.filter(Boolean)));
  let barre = $('.filtres', m); // gardée d'un rendu à l'autre, pour ne pas perdre le curseur
  if (!barre || barre.dataset.cle !== cle) barre = filtres(cle); $('.f-etat', barre).replaceChildren(...etatFiltres(base)); $('.f-tri', barre).value = filtre.tri;
  const sous = c ? arborescence(cols()).filter(x => x.parent === c.id) : [], planches = c ? tableaux().filter(t => t.collection === c.id) : [], mur = h('div.mur');
  const jetes = vue[0] === 'corbeille' && ecrit() ? N.liste('tableaux').filter(t => t.corbeille) : [];
  const corps = [tete, sous.length > 0 && h('div.sous-cols', {}, ...sous.map(carteCol)), planches.length > 0 && h('div.planches', {}, ...planches.map(carteTableau)), base.length > 0 && barre, jetes.length > 0 && h('ul.lignes', {}, ...jetes.map(t => h('li', {}, h('span', 'Moodboard « ' + t.nom + ' »'), h('button.nu', { onclick: () => N.change('tableaux/' + t.id, { corbeille: null }).catch(rate) }, 'Restaurer'), h('button.nu', { onclick: async () => { if (await demande('Supprimer « ' + t.nom + ' » ?', 'Les images restent dans ta bibliothèque. Cette action ne s’annule pas.', 'Supprimer', true)) N.ote('tableaux/' + t.id).then(() => N.jetteTableau(t.id), rate); } }, 'Supprimer')))), mur,
    !l.length && !jetes.length && h('div.vide', {}, h('p', base.length ? (filtre.doubles ? 'Aucun doublon.' : 'Aucune image ne correspond.') : vue[0] === 'corbeille' ? 'La corbeille est vide.' : vue[0] === 'archives' ? 'Rien d’archivé. Archive une image pour la sortir de la bibliothèque sans la perdre.' : vue[0] === 'favoris' ? 'Aucun favori. L’étoile, au survol d’une image, la range ici.' : 'Aucune image ici.'), base.length > 0 && h('button.nu', { onclick: () => { Object.assign(filtre, { q: '', couleur: null, tag: null, sans: false, doubles: false, proche: null }); $('#q').value = ''; rends(true); } }, 'Effacer les filtres'))].filter(Boolean);
  const f = document.activeElement?.id === 'q'; m.replaceChildren(...corps); if (f) $('#q')?.focus(); maconne(mur, l);
}
function filtres(cle) {
  const q = h('input', { id: 'q', type: 'search', value: filtre.q, placeholder: 'Chercher dans les légendes, titres, mots-clés', 'aria-label': 'Chercher', autocomplete: 'off', oninput: () => { filtre.q = q.value; clearTimeout(q.t); q.t = setTimeout(() => rends(true), 120); } });
  const b = h('div.filtres', { role: 'search' }, q, h('select.f-tri', { 'aria-label': 'Trier', onchange: e => { filtre.tri = e.target.value; rends(true); } }, ...[['date', 'Plus récentes'], ['ancien', 'Plus anciennes'], ['nom', 'Par nom'], ['collection', 'Par collection']].map(([v, t]) => h('option', { value: v }, t))), h('div.f-etat')); b.dataset.cle = cle; return b;
}
function etatFiltres(base) {
  const bascule = (t, on, f) => h('button.nu', { type: 'button', 'aria-pressed': !!on ? 'true' : 'false', onclick: () => { f(); rends(true); } }, t), n = new Map(); base.forEach(f => f.tags?.forEach(t => n.set(t, (n.get(t) || 0) + 1)));
  const ferme = e => { e.currentTarget.closest('details').open = false; }, perso = h('input', { type: 'color', value: filtre.couleur || '#3a74c4', 'aria-label': 'Une couleur précise', onchange: () => { filtre.couleur = perso.value; rends(true); } });
  return [h('details.menu-f', {}, h('summary', {}, filtre.couleur ? h('i.pastille', { style: { background: filtre.couleur } }) : null, 'Couleur'), h('div.teintes', {}, ...TEINTES.map(c => h('button', { type: 'button', 'aria-label': 'Couleur ' + c, 'aria-pressed': c === filtre.couleur ? 'true' : 'false', style: { background: c }, onclick: e => { ferme(e); filtre.couleur = filtre.couleur === c ? null : c; rends(true); } })), h('label', {}, perso, 'Autre'))),
    n.size > 0 && h('details.menu-f', {}, h('summary', filtre.tag || 'Mots-clés'), h('div.tags', {}, ...[...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).slice(0, 120).map(([t, k]) => h('button', { type: 'button', 'aria-pressed': t === filtre.tag ? 'true' : 'false', onclick: e => { ferme(e); filtre.tag = filtre.tag === t ? null : t; rends(true); } }, t, h('small', k))))),
    bascule('Sans légende', filtre.sans, () => filtre.sans = !filtre.sans), bascule('Doublons', filtre.doubles, () => filtre.doubles = !filtre.doubles), filtre.proche && bascule('Images proches ×', true, () => filtre.proche = null)].filter(Boolean);
}
document.addEventListener('pointerdown', e => $$('details.menu-f[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }));
function carte(id) {
  let c = cartes.get(id); if (c) { c.maj(); return c.e; } const f = F(id), e = h('article.carte', { draggable: ecrit() }), leg = h('textarea', { rows: 1, maxLength: 4000, placeholder: 'Ajouter une légende', 'aria-label': 'Légende', readOnly: !ecrit(), tabIndex: ecrit() ? 0 : -1, oninput: () => grandis(leg), onblur: () => { if (F(id) && leg.value.trim() !== (F(id).legende || '')) N.change('fiches/' + id, { legende: leg.value.trim() }).catch(rate); }, onkeydown: x => { if (x.key === 'Enter' && !x.shiftKey && !x.isComposing) { x.preventDefault(); leg.blur(); } } }), tit = h('p.c-titre');
  const etoile = h('button.c-etoile', { type: 'button', 'aria-label': 'Favori', onclick: () => N.change('fiches/' + id, { favori: !F(id).favori }).catch(rate) }, trait('M10 3l2.2 4.6 5 .7-3.6 3.5.9 5L10 14.4l-4.5 2.4.9-5L2.8 8.3l5-.7z')), coche = h('button.c-coche', { type: 'button', 'aria-label': 'Sélectionner', onclick: () => bascule(id) }, trait('M5 10.5l3.5 3.5L15 7'));
  e.append(h('button.c-vue', { type: 'button', 'aria-label': 'Ouvrir la fiche', onclick: x => pris.size || x.metaKey || x.ctrlKey ? bascule(id) : ouvreFiche(id) }, img(f)), ...(ecrit() ? [etoile, coche] : []), leg, tit);
  e.addEventListener('dragstart', x => { if (x.target.tagName === 'TEXTAREA') return x.preventDefault(); x.dataTransfer.setData('text/muse', (pris.has(id) ? [...pris] : [id]).join(',')); x.dataTransfer.effectAllowed = 'all'; });
  const maj = () => { const f = F(id); if (!f) return; if (document.activeElement !== leg) { leg.value = f.legende || ''; requestAnimationFrame(() => grandis(leg)); } leg.hidden = !ecrit() && !f.legende; tit.textContent = f.titre || hote(f.source); etoile.setAttribute('aria-pressed', !!f.favori); coche.setAttribute('aria-pressed', pris.has(id)); e.classList.toggle('pris', pris.has(id)); };
  cartes.set(id, c = { e, maj }); maj(); return e;
}
function bascule(id) { pris.has(id) ? pris.delete(id) : pris.add(id); cartes.get(id)?.maj(); document.body.classList.toggle('selection', pris.size > 0); bas(); }
let largeur = 0;
function maconne(mur, l) { // chaque image rejoint la colonne la plus courte
  const w = mur.clientWidth || 900, n = Math.max(2, Math.min(7, Math.round(w / 265))), t = Array(n).fill(0), C = t.map(() => h('div.colonne')); largeur = n;
  for (const f of l) { let k = 0; for (let i = 1; i < n; i++) if (t[i] < t[k] - .02) k = i; t[k] += Math.min(3, f.h / f.w) + .32; C[k].append(carte(f.id)); } mur.replaceChildren(...C); document.body.classList.toggle('selection', pris.size > 0);
}
addEventListener('resize', () => { const m = $('.mur'); if (m?.children.length && Math.max(2, Math.min(7, Math.round(m.clientWidth / 265))) !== largeur && !repousse) maconne(m, liste.map(F).filter(Boolean)); });

/* fiche */
function ouvreFiche(id) {
  const suite = liste.includes(id) ? liste : [id], corps = h('div.fiche'), d = dialogue('Fiche de l’image', corps, { large: true, ferme: () => rends() }); let i = id;
  const pas = n => { document.activeElement?.blur(); const k = suite.indexOf(i); i = suite[(k + n + suite.length) % suite.length]; montre(); };
  d.addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'ArrowLeft') pas(-1); if (e.key === 'ArrowRight') pas(1); });
  function montre() {
    const f = F(i); if (!f) return d.close(); const id = i, lect = !ecrit(), pose = (k, v) => { if (JSON.stringify(F(id)?.[k] ?? '') !== JSON.stringify(v)) N.change('fiches/' + id, { [k]: v }).catch(rate); };
    const ligne = (t, k, a = {}) => (lect && !f[k]) ? null : champ(t, h('input', { type: 'text', value: f[k] || '', readOnly: lect, maxLength: 2000, onchange: e => pose(k, k === 'source' ? web(e.target.value.trim()) : e.target.value.trim()), ...a })), zone = (t, k) => (lect && !f[k]) ? null : champ(t, h('textarea', { rows: 1, value: f[k] || '', readOnly: lect, maxLength: 8000, oninput: e => grandis(e.target), onchange: e => pose(k, e.target.value.trim()) }));
    const g = h('img', { alt: f.titre || f.legende || '' }); urlDe(f.asset).then(u => { g.src ||= u; }, () => {}); urlDe(f.asset, false).then(u => { g.src = u; }, () => dit('L’image d’origine est inaccessible.'));
    const proches = fiches().filter(x => x.id !== id && !x.corbeille).map(x => [x, ressemblance(x, f)]).filter(x => x[1] < 30).sort((a, b) => a[1] - b[1]).slice(0, 5).map(x => x[0]), planches = tableaux().filter(t => t.fiches?.includes(id));
    const mot = (t, k) => h('button.nu', { type: 'button', onclick: k }, t);
    corps.replaceChildren(h('div.f-image', {}, g, suite.length > 1 && h('div.f-pas', {}, h('button.ico', { 'aria-label': 'Image précédente', onclick: () => pas(-1) }, trait('M12 4l-6 6 6 6')), h('button.ico', { 'aria-label': 'Image suivante', onclick: () => pas(1) }, trait('M8 4l6 6-6 6')))),
      h('div.f-texte', {}, h('button.ico.f-ferme', { 'aria-label': 'Fermer', onclick: () => d.close() }, trait('M5 5l10 10M15 5L5 15')),
        h('textarea.p-legende', { rows: 2, value: f.legende || '', readOnly: lect, maxLength: 4000, placeholder: lect ? '' : 'Ta légende', 'aria-label': 'Légende', oninput: e => grandis(e.target), onchange: e => pose('legende', e.target.value.trim()) }),
        ligne('Titre', 'titre'), zone('Description', 'description'), ligne('Auteur, photographe', 'auteur'), champ('Collection', h('select', { disabled: lect, onchange: e => pose('collection', e.target.value || null) }, ...options(N, f.collection))),
        (!lect || f.tags?.length > 0) && champ('Mots-clés', h('input', { type: 'text', value: (f.tags || []).join(', '), readOnly: lect, onchange: e => { const t = lisTags(e.target.value); e.target.value = t.join(', '); pose('tags', t); } })), zone('Notes personnelles', 'notes'), ligne('Source', 'source', { type: 'url' }), web(f.source) && h('a.f-source', { href: f.source, target: '_blank', rel: 'noopener noreferrer' }, 'Voir la page d’origine sur ' + hote(f.source)),
        f.palette?.length > 0 && h('div.palette', { 'aria-label': 'Palette' }, ...f.palette.map(([c, p]) => h('button', { type: 'button', title: c + ' : chercher cette couleur', 'aria-label': 'Chercher la couleur ' + c, style: { background: c, 'flex-grow': Math.max(.12, p) }, onclick: () => { d.close(); va('images'); setTimeout(() => { filtre.couleur = c; rends(true); }, 60); } }))),
        proches.length > 0 && h('div.proches', {}, h('button.nu', { onclick: () => { d.close(); va('images'); setTimeout(() => { filtre.proche = id; rends(true); }, 60); } }, 'Images proches'), h('div', {}, ...proches.map(x => h('button', { 'aria-label': 'Ouvrir ' + (x.titre || 'cette image'), onclick: () => { i = x.id; montre(); } }, img(x))))),
        planches.length > 0 && h('p', 'Dans ', ...planches.flatMap((t, k) => [k ? ', ' : '', h('a', { href: '#/tableau/' + t.id, onclick: () => d.close() }, t.nom)])), h('p.discret', 'Épinglée le ' + jour(f.date) + '. ' + f.w + ' × ' + f.h + ' pixels.'),
        h('div.actes', {}, ...(lect ? [] : [mot(f.favori ? 'Retirer des favoris' : 'Mettre en favori', () => { pose('favori', !f.favori); montre(); }), mot(f.archive ? 'Désarchiver' : 'Archiver', () => { pose('archive', !f.archive); d.close(); dit(f.archive ? 'Image désarchivée.' : 'Image archivée.'); }), f.corbeille ? mot('Restaurer', () => { pose('corbeille', null); d.close(); }) : mot('Corbeille', () => { jette([id]); d.close(); })]), mot('Télécharger', async () => { try { const b = await N.image(f.asset); telecharge(fichierSur(f.titre || f.legende || 'image', EXT(b.type)), b); } catch (e) { rate(e); } }))));
    $$('textarea', corps).forEach(grandis);
  } montre();
}
const EXT = t => ({ 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp', 'image/avif': '.avif', 'image/svg+xml': '.svg' }[t] || '.jpg');

/* épingler depuis l'application */
const ici = () => vue[0] === 'collection' ? vue[1] : vue[0] === 'tableau' ? N.lisDoc('tableaux/' + vue[1])?.collection : null;
function epingler(image, infos = {}, fini) {
  if (!ecrit()) return dit('Ton compte permet de regarder, pas d’ajouter.');
  if (image) { let p; const d = dialogue('Épingler', h('div'), { ferme: () => p.ferme() }); d.classList.add('d-panneau'); p = panneau(d.firstChild, N, { image: Promise.resolve(image), infos, collection: ici(), annule: () => d.close(), fini: f => { d.close(); fini ? fini(f) : dit('Image épinglée.'); } }); return; }
  const fich = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { const l = [...fich.files]; d.close(); recoisFichiers(l); } }), url = h('input', { type: 'url', placeholder: 'https://…', 'aria-label': 'Adresse de l’image' });
  const d = dialogue('Épingler', h('div.boite', {}, h('h2', 'Épingler une image'), h('p', 'Colle une image avec ⌘V, ou dépose-la n’importe où dans la page.'), fich, h('button.plein', { onclick: () => fich.click() }, 'Choisir des fichiers'), h('form.enligne', { onsubmit: async e => { e.preventDefault(); const u = web(url.value.trim()); if (!u) return; d.close(); epingler((async () => { try { const r = await fetch(u, { referrerPolicy: 'no-referrer' }); if (!r.ok) throw 0; const b = await r.blob(); if (!b.type.startsWith('image/')) throw 0; return b; } catch { throw new Error('Ce site ne laisse pas une page web prendre l’image. Utilise l’extension : clic droit sur l’image, « Épingler dans MUSE ».'); } })(), { origine: u, source: u }); } }, url, h('button', {}, 'Ajouter')), h('p.discret', {}, 'Pendant ta navigation, le plus rapide reste ', h('a', { href: '#/installer', onclick: () => d.close() }, 'l’extension'), '.'), h('div.actes', {}, h('button.nu', { onclick: () => d.close() }, 'Fermer'))));
}
async function recoisFichiers(l, infos = {}, fini) {
  l = l.filter(f => f.type.startsWith('image/')); if (!l.length) return; if (!ecrit()) return dit('Ton compte permet de regarder, pas d’ajouter.'); if (l.length === 1) return epingler(l[0], { titre: l[0].name && !/^image\.\w+$/.test(l[0].name) ? l[0].name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ') : '', ...infos }, fini);
  const c = ici(); let n = 0; for (const [k, b] of l.entries()) { dit('Image ' + (k + 1) + ' sur ' + l.length + '…'); try { const p = await prepare(b), asset = await N.deposeImage(p.blob, p.vignette), id = N.nouvelId(); N.ecris('fiches/' + id, { asset, ...p.infos, titre: b.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' '), legende: '', description: '', notes: '', auteur: '', source: '', tags: [], collection: c, date: Date.now() }).catch(rate); n++; fini?.({ id }); } catch (e) { rate(e); } }
  dit(nb(n, 'image épinglée', 'images épinglées') + '. Il reste à écrire les légendes.');
}
function prends(dt, fini) {
  const l = [...dt.files].filter(f => f.type.startsWith('image/')), html = dt.getData('text/html'), src = html ? new DOMParser().parseFromString(html, 'text/html').querySelector('img')?.getAttribute('src') || '' : '';
  if (l.length) { recoisFichiers(l, l.length === 1 && web(src) ? { origine: src } : {}, fini); return true; }
  const u = web(src) || (/^https?:\S+\.(jpe?g|png|webp|gif|avif)(\?\S*)?$/i.test((dt.getData('text/uri-list') || dt.getData('text/plain')).trim()) && (dt.getData('text/uri-list') || dt.getData('text/plain')).trim()); if (!u) return false;
  epingler((async () => { try { const r = await fetch(u, { referrerPolicy: 'no-referrer' }); if (!r.ok) throw 0; return await r.blob(); } catch { throw new Error('Seule l’adresse de l’image est arrivée.'); } })(), { origine: u }, fini); return true;
}
addEventListener('paste', e => { if (!N.session() || $('dialog.d-panneau') || (/INPUT|TEXTAREA/.test(e.target.tagName) && !e.clipboardData.files.length) || e.target.isContentEditable) return; $$('dialog[open]').forEach(d => d.close()); if (prends(e.clipboardData, tab && (f => tab?.m.ajouteImages([f.id])))) e.preventDefault(); });
let prof = 0; const dehors = e => ecrit() && e.dataTransfer && !e.dataTransfer.types.includes('text/muse') && e.dataTransfer.types.includes('Files');
addEventListener('dragenter', e => { if (dehors(e)) { prof++; document.body.classList.add('depot'); } }); addEventListener('dragleave', () => { if (--prof <= 0) { prof = 0; document.body.classList.remove('depot'); } });
addEventListener('dragover', e => { if (dehors(e)) e.preventDefault(); }); addEventListener('drop', e => { prof = 0; document.body.classList.remove('depot'); if (dehors(e)) { e.preventDefault(); prends(e.dataTransfer); } });
document.addEventListener('drop', () => { prof = 0; document.body.classList.remove('depot'); }, true);

/* accueil, collections, moodboards */
function accueil() {
  const l = fiches().filter(f => !f.corbeille && !f.archive).sort((a, b) => b.date - a.date); liste = l.map(f => f.id); if (!l.length) return h('div.debut', {}, h('h1', 'Ta bibliothèque attend sa première image'), h('p', ecrit() ? 'Installe l’extension, puis, sur n’importe quel site : clic droit sur une image, « Épingler dans MUSE ». Tu écris la légende aussitôt.' : 'Le propriétaire n’a encore rien épinglé.'), ecrit() && h('div.actes', {}, h('a.bouton.plein', { href: '#/installer' }, 'Installer l’extension'), h('button', { onclick: () => epingler() }, 'Ajouter un fichier')));
  const [une, ...reste] = l, t = tableaux().sort((a, b) => (b.modifie || b.t) - (a.modifie || a.t)).slice(0, 4), sans = l.filter(f => !f.legende), c = arborescence(cols()).filter(x => !x.niveau), bloc = (titre, lien, ...x) => h('section.bloc', {}, h('h2', {}, h('a', { href: lien }, titre)), ...x);
  return [h('section.une', {}, h('button.c-vue', { 'aria-label': 'Ouvrir la dernière image', onclick: () => ouvreFiche(une.id) }, img(une)), h('div', {}, h('h1', une.titre || 'Dernière image épinglée'), une.legende && h('p.plume', une.legende), h('p.discret', jour(une.date) + (Col(une.collection) ? ', dans ' + Col(une.collection).nom : '')))),
    reste.length > 0 && bloc('Récemment ajoutées', '#/recentes', h('div.bande', {}, ...reste.slice(0, 10).map(f => h('button.c-vue', { title: f.legende || f.titre || '', 'aria-label': 'Ouvrir ' + (f.titre || f.legende || 'cette image'), style: { '--r': f.w / f.h }, onclick: () => ouvreFiche(f.id) }, img(f))))),
    ecrit() && sans.length > 0 && h('p.rappel', {}, h('button.nu', { onclick: () => { va('images'); setTimeout(() => { filtre.sans = true; rends(true); }, 60); } }, nb(sans.length, 'image attend sa légende', 'images attendent leur légende'))), t.length > 0 && bloc('Moodboards', '#/moodboards', h('div.planches', {}, ...t.map(carteTableau))), c.length > 0 && bloc('Collections', '#/collections', h('div.sous-cols', {}, ...c.map(carteCol)))];
}
function carteCol(c) { const d = new Set(descendants(c.id)), l = fiches().filter(f => !f.corbeille && !f.archive && d.has(f.collection)).sort((a, b) => b.date - a.date); return h('a.carte-col', { href: '#/collection/' + c.id }, h('div.couv', {}, ...l.slice(0, 3).map(f => img(f))), h('strong', c.nom), h('small', l.length ? nb(l.length, 'image') : 'Vide')); }
function vueCollections() {
  const l = arborescence(cols()); return [h('header.tete', {}, h('h1', 'Collections'), ecrit() && h('div.actes', {}, h('button.nu', { onclick: () => editeCollection() }, 'Nouvelle collection'))), !l.length && h('div.vide', {}, h('p', 'Aucune collection.')), ...l.filter(c => !c.niveau).map(c => { const s = l.filter(x => x.parent === c.id); return h('section.bloc', {}, h('h2', {}, h('a', { href: '#/collection/' + c.id }, c.nom), h('small', String(compteCol(c.id)))), s.length ? h('div.sous-cols', {}, ...s.map(carteCol)) : h('div.sous-cols', {}, carteCol(c))); })];
}
async function editeCollection(c, parent) {
  const interdits = c ? descendants(c.id) : [], r = await saisie(c ? 'Modifier la collection' : 'Nouvelle collection', [champ('Nom', h('input', { type: 'text', name: 'nom', required: true, maxLength: 80, value: c?.nom || '' })), champ('Dans', h('select', { name: 'parent' }, ...options(N, c ? c.parent : parent, 'À la racine').filter(o => !interdits.includes(o.value)))), c && h('button.nu.danger', { type: 'button', onclick: async e => { e.target.closest('dialog').close(); if (!await demande('Supprimer « ' + c.nom + ' » ?', 'Ses images et ses sous-collections remontent d’un niveau ; rien d’autre n’est supprimé.', 'Supprimer', true)) return; const p = c.parent || null; N.changeTout([...cols().filter(x => x.parent === c.id).map(x => ['collections/' + x.id, { parent: p }]), ...fiches().filter(f => f.collection === c.id).map(f => ['fiches/' + f.id, { collection: p }]), ...N.liste('tableaux').filter(t => t.collection === c.id).map(t => ['tableaux/' + t.id, { collection: p }])]).catch(rate); N.ote('collections/' + c.id).catch(rate); p ? va('collection', p) : va('collections'); } }, 'Supprimer cette collection')].filter(Boolean), c ? 'Enregistrer' : 'Créer');
  if (!r || !r.nom.trim()) return; if (c) N.change('collections/' + c.id, { nom: r.nom.trim(), parent: r.parent || null }).catch(rate); else { const id = N.nouvelId(); N.ecris('collections/' + id, { nom: r.nom.trim(), parent: r.parent || null, t: Date.now() }).catch(rate); va('collection', id); }
}
function carteTableau(t) {
  const c = h('div.apercu', { style: { background: t.fond || '#fbf9f2' } }); if (t.apercu) { const [a, b, x, y] = t.apercu.b, w = x - a, q = y - b, k = Math.min(92 / w, 69 / q / 1) , L = k * w, H = k * q; // en centièmes d'un cadre 4 × 3
    for (const [s, ex, ey, ew, eh, r, rond] of t.apercu.l) { if (!s) continue; const st = { left: (100 - L) / 2 + (ex - a) * k + '%', top: ((75 - H) / 2 + (ey - b) * k) / .75 + '%', width: ew * k + '%', height: eh * k / .75 + '%', transform: `rotate(${r}deg)` }; if (s[0] === '#') c.append(h('i', { style: { ...st, background: s, 'border-radius': rond ? '50%' : '0' } })); else if (F(s)) { const i = img(F(s)); Object.entries(st).forEach(([p, v]) => i.style.setProperty(p, v)); c.append(i); } } }
  return h('a.carte-t', { href: '#/tableau/' + t.id }, c, h('strong', t.nom), h('small', 'Modifié le ' + jour(t.modifie || t.t)));
}
function vueTableaux() { const l = tableaux().sort((a, b) => (b.modifie || b.t) - (a.modifie || a.t)); return [h('header.tete', {}, h('h1', 'Moodboards'), ecrit() && h('div.actes', {}, h('button.nu', { onclick: () => nouveauTableau() }, 'Nouveau moodboard'))), l.length ? h('div.planches', {}, ...l.map(carteTableau)) : h('div.vide', {}, h('p', 'Aucun moodboard. Une même image peut servir dans plusieurs.'))]; }
async function nouveauTableau(ids = []) {
  const r = await saisie('Nouveau moodboard', [champ('Nom', h('input', { type: 'text', name: 'nom', required: true, maxLength: 120 })), champ('Collection', h('select', { name: 'col' }, ...options(N, ici())))], 'Créer'); if (!r) return;
  const id = N.nouvelId(); N.ecris('tableaux/' + id, { nom: r.nom.trim() || 'Sans titre', collection: r.col || null, t: Date.now(), modifie: Date.now() }).catch(rate); semis = ids; va('tableau', id);
}
let semis = [];

/* moodboard ouvert */
const brouillon = id => 'muse-brouillon-' + id;
async function ouvreTableau(id) {
  const t = N.lisDoc('tableaux/' + id), m = $('#contenu'); if (!t || t.corbeille) { $('#contenu').replaceChildren(h('h1', 'Moodboard introuvable')); cote(); $('#bas').replaceChildren(); return; } if (tab?.id === id) return;
  document.body.classList.add('plan-ouvert'); $('#bas').replaceChildren(); m.replaceChildren(h('p.discret.attente', 'Ouverture…')); let data;
  try { data = await N.lisTableau(id); } catch (e) { m.replaceChildren(h('div.vide', {}, h('p', 'Ce moodboard ne s’ouvre pas : ' + e.message + '.'), h('button', { onclick: () => ouvreTableau(id) }, 'Réessayer'), h('a', { href: '#/moodboards' }, 'Retour'))); return; } if (vue[1] !== id) return;
  try { const b = JSON.parse(localStorage.getItem(brouillon(id))); if (b && ecrit()) { data = N.fusionne(data, b); sale = true; } } catch {}
  const racine = h('div.t-racine'), tiroir = h('div.tiroir', { 'aria-label': 'Bibliothèque' }), q = h('input', { type: 'search', placeholder: 'Chercher', 'aria-label': 'Chercher dans la bibliothèque', oninput: () => remplis() }), sc = h('select', { 'aria-label': 'Collection', onchange: () => remplis() }, ...options(N, t.collection && compteCol(t.collection) ? t.collection : '', 'Toutes les images')), grille = h('div.t-grille');
  function remplis() { const mots = plat(q.value).split(/\s+/).filter(Boolean), d = sc.value && new Set(descendants(sc.value)), l = fiches().filter(f => !f.corbeille && !f.archive && (!d || d.has(f.collection)) && mots.every(x => plat([f.titre, f.legende, (f.tags || []).join(' '), f.auteur].join(' ')).includes(x))).sort((a, b) => b.date - a.date).slice(0, 300); const C = [h('div'), h('div')], H = [0, 0]; for (const f of l) { const k = H[1] < H[0] ? 1 : 0; H[k] += f.h / f.w; C[k].append(h('button', { type: 'button', draggable: true, title: f.legende || f.titre || '', 'aria-label': 'Ajouter ' + (f.titre || f.legende || 'cette image'), onclick: () => tab.m.ajouteImages([f.id]), ondragstart: e => { e.dataTransfer.setData('text/muse', f.id); e.dataTransfer.effectAllowed = 'copy'; } }, img(f))); } grille.replaceChildren(...(l.length ? C : [h('p.discret', 'Aucune image.')])); }
  const nom = h('input.t-nom', { value: t.nom, 'aria-label': 'Nom du moodboard', maxLength: 120, readOnly: !ecrit(), onchange: () => N.change('tableaux/' + id, { nom: nom.value.trim() || 'Sans titre' }).catch(rate), onkeydown: e => { if (e.key === 'Enter') nom.blur(); } }), mot = (x, f, a = {}) => h('button.nu', { type: 'button', onclick: f, ...a }, x);
  const sortie = h('details.menu-f', {}, h('summary', 'Exporter'), h('div.tags', {}, ...['PNG', 'JPG', 'PDF'].map(x => h('button', { type: 'button', onclick: e => { e.currentTarget.closest('details').open = false; exporteTableau(x, N.lisDoc('tableaux/' + id).nom); } }, x))));
  const plus = h('details.menu-f', {}, h('summary', { 'aria-label': 'Autres actions' }, 'Plus'), h('div.tags', {}, h('button', { onclick: () => { copieTableau(id); } }, 'Dupliquer'), h('button', { onclick: async () => { const r = await saisie('Ranger le moodboard', [champ('Collection', h('select', { name: 'c' }, ...options(N, N.lisDoc('tableaux/' + id).collection)))], 'Ranger'); if (r) N.change('tableaux/' + id, { collection: r.c || null }).catch(rate); } }, 'Ranger dans une collection'), h('button', { onclick: () => { N.change('tableaux/' + id, { corbeille: Date.now() }).catch(rate); va('moodboards'); dit('Moodboard mis à la corbeille.'); } }, 'Mettre à la corbeille')));
  m.replaceChildren(h('div.t-tete', {}, h('a.ico', { href: '#/moodboards', 'aria-label': 'Retour aux moodboards', title: 'Moodboards' }, trait('M12 4l-6 6 6 6')), nom, h('span.discret', { id: 'sync', role: 'status' }), ecrit() && mot('Bibliothèque', e => { const o = !m.classList.toggle('sans-tiroir'); e.currentTarget.setAttribute('aria-pressed', o); }, { 'aria-pressed': 'true' }), ecrit() && mot('Partager', async () => { await sauve(); partage('tableau', { id, ...N.lisDoc('tableaux/' + id) }); }), sortie, ecrit() && plus), ...(ecrit() ? [tiroir] : []), racine);
  tiroir.append(q, sc, grille, h('button', { type: 'button', onclick: () => epingler(null) }, 'Épingler une image')); if (innerWidth < 760) m.classList.add('sans-tiroir'); else m.classList.remove('sans-tiroir');
  const ed = monte(racine, { data, fiche: F, vignette, pleine, lecture: !ecrit(), auteur: N.session().nom, ouvreFiche, change: d => { sale = true; try { localStorage.setItem(brouillon(id), JSON.stringify(d)); } catch {} $('#sync').textContent = 'Enregistrement…'; clearTimeout(tab.t); tab.t = setTimeout(() => sauve().catch(rate), 2500); }, recoitDepot: (dt, p) => prends(dt, f => tab?.m.ajouteImages([f.id], p)) });
  tab = { id, m: ed, remplis }; remplis(); if (semis.length) { ed.ajouteImages(semis); ed.toutVoir(); semis = []; } if (sale) sauve().catch(rate);
}
async function sauve() {
  if (!tab || !sale || !ecrit()) return; if (tab.envoi) { await tab.envoi.catch(() => {}); if (!tab || !sale) return; } const T = tab, d = T.m.data; clearTimeout(T.t); sale = false;
  T.envoi = N.ecrisTableau(T.id, d); try { const r = await T.envoi; T.sale = true; if (r !== d && tab === T && !sale) T.m.recoit(r); if (!sale) { localStorage.removeItem(brouillon(T.id)); if ($('#sync')) $('#sync').textContent = 'Enregistré'; } } catch (e) { sale = true; if ($('#sync')) $('#sync').textContent = 'Non enregistré'; clearTimeout(T.t); T.t = setTimeout(() => sauve().catch(() => {}), 10000); throw e; } finally { T.envoi = null; }
}
async function quitteTableau() {
  const T = tab; if (!T) return; const d = T.m.data, ap = T.m.apercu(), fi = T.m.fiches(); try { await sauve(); } catch (e) { rate(e); sale = false; } clearTimeout(T.t); if (T.sale && N.lisDoc('tableaux/' + T.id)) N.change('tableaux/' + T.id, { modifie: Date.now(), apercu: ap, fond: d.fond, fiches: fi }).catch(rate); T.m.detruis(); tab = null; document.body.classList.remove('plan-ouvert');
}
async function copieTableau(id) { try { await sauve(); const n = N.nouvelId(), t = N.lisDoc('tableaux/' + id); await N.ecrisTableau(n, tab.m.data); N.ecris('tableaux/' + n, { ...t, nom: t.nom + ' (copie)', t: Date.now(), modifie: Date.now(), apercu: tab.m.apercu(), fiches: tab.m.fiches(), fond: tab.m.data.fond }).catch(rate); va('tableau', n); } catch (e) { rate(e); } }
async function exporteTableau(f, nom) {
  try { dit('Préparation du ' + f + '…'); const c = await tab.m.peins(2), b = await new Promise(o => c.toBlob(o, f === 'PNG' ? 'image/png' : 'image/jpeg', .93)); if (!b) throw new Error('Ce moodboard est trop grand pour être exporté.'); telecharge(fichierSur(nom, '.' + f.toLowerCase()), f === 'PDF' ? pdf(new Uint8Array(await b.arrayBuffer()), c.width * .375, c.height * .375) : b); dit(f + ' téléchargé.'); } catch (e) { rate(e); }
}
// ce que les autres écrivent arrive tout seul
setInterval(async () => { if (document.hidden || !N.session()) return; try { await N.actualise(); } catch (e) { if (e.code === 'session') porte(e.message); } }, 25000);
setInterval(async () => { if (document.hidden || !tab || sale || tab.envoi || tab.m.occupe) return; const T = tab; try { const d = await N.lisTableau(T.id); if (tab === T && !sale && !T.envoi) { const f = N.fusionne(T.m.data, d); if (JSON.stringify(f) !== JSON.stringify(T.m.data)) T.m.recoit(f); } } catch {} }, 12000);
document.addEventListener('visibilitychange', () => { if (document.hidden) { N.vide(); if (tab && sale) sauve().catch(() => {}); } else if (N.session()) N.actualise().catch(() => {}); });

/* partage */
const adresse = (id, p) => new URL('partage.html?id=' + id + (p.ouvert ? '' : '#' + p.cle), location.href.split('#')[0]).href;
function partage(genre, o) {
  const doc = 'partages/' + (genre === 'tableau' ? 't-' : 'c-') + o.id, boite = h('div.boite'), d = dialogue('Partager', boite);
  function montre(msg = '') {
    const p = N.lisDoc(doc), etat = p ? p.ouvert ? 'public' : 'lien' : 'prive', msgE = h('p.discret', { role: 'status' }, msg), b = h('button.plein', {}, p ? 'Mettre à jour' : 'Partager'), lien = p && h('input', { readOnly: true, value: adresse(p.id, p), 'aria-label': 'Lien de partage', onfocus: e => e.target.select() });
    const radios = [['prive', 'Privé', 'Seuls les comptes de MUSE y ont accès.'], ['lien', 'Partagé', 'Toute personne qui reçoit le lien peut regarder, sans mot de passe.'], ['public', 'Public', 'Adresse courte, lisible par tous.']].map(([v, t, x]) => h('label.radio', {}, h('input', { type: 'radio', name: 'etat', value: v, checked: v === etat }), h('span', {}, h('strong', t), x)));
    const f = h('form', { onsubmit: async e => {
      e.preventDefault(); const v = f.etat.value; b.disabled = true;
      try { if (v === 'prive') { if (p) { msgE.textContent = 'Suppression des copies partagées…'; await N.depublie(p.id, p.images); await N.ote(doc); } return montre(p ? 'Le lien ne fonctionne plus.' : ''); }
        const r = await publie(genre, o, p && etat === v ? p : null, v === 'public', (i, n) => { msgE.textContent = 'Copie des images : ' + i + ' sur ' + n; }); if (p && etat !== v) await N.depublie(p.id, p.images); else if (p) await N.depublie(p.id, p.images, false); await N.ecris(doc, { id: r.id, cle: r.cle, ouvert: v === 'public', images: r.images, t: Date.now() }); montre('Le lien est prêt. Il peut mettre une minute à répondre.'); } catch (x) { msgE.textContent = x.message; b.disabled = false; } } },
      ...radios, p && h('div.enligne', {}, lien, h('button', { type: 'button', onclick: async e => { await navigator.clipboard.writeText(lien.value).catch(() => lien.select()); e.target.textContent = 'Copié'; } }, 'Copier')), p && h('p.discret', 'Le lien montre l’état du ' + jour(p.t) + '. « Mettre à jour » y envoie la version actuelle.'), h('p.discret', 'Les notes personnelles ne sont jamais partagées. Avant de diffuser des images, vérifie que leurs droits le permettent.'), msgE, h('div.actes', {}, h('button.nu', { type: 'button', onclick: () => d.close() }, 'Fermer'), b));
    f.addEventListener('change', () => { b.textContent = f.etat.value === 'prive' ? 'Rendre privé' : etat === f.etat.value ? 'Mettre à jour' : 'Partager'; }); boite.replaceChildren(h('h2', 'Partager « ' + o.nom + ' »'), f);
  } montre();
}
async function publie(genre, o, p, ouvert, avance) {
  const t = genre === 'tableau' ? await N.lisTableau(o.id) : null, d = new Set(descendants(o.id)), l = (t ? [...new Set(Object.values(t.els).filter(e => e.t === 'image' && !e.sup).map(e => e.f))].map(F).filter(Boolean) : fiches().filter(f => !f.corbeille && !f.archive && d.has(f.collection)).sort((a, b) => b.date - a.date)); if (!l.length) throw new Error('Il n’y a aucune image à partager.');
  const pub = l.map(({ id, titre, legende, description, auteur, source, w, h, palette }) => ({ id, titre, legende, description, auteur, source, w, h, palette }));
  return N.publie({ id: p?.id, cle: p?.cle, ouvert, avance, contenu: { nom: o.nom, genre, fiches: pub, tableau: t, t: Date.now() }, images: Object.fromEntries(l.map(f => [f.id, async () => enJpeg(await N.image(f.asset), 1600, .84)])) });
}

/* export et sauvegarde */
const csv = l => '\ufeff' + [['fichier', 'titre', 'legende', 'description', 'auteur', 'source', 'collection', 'mots-cles', 'palette', 'notes', 'date'], ...l].map(r => r.map(x => '"' + String(x ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"').join(';')).join('\r\n');
const cheminCol = id => { const o = []; let c = Col(id); while (c && o.length < 9) { o.unshift(c.nom); c = Col(c.parent); } return o.join(' / '); };
async function exporte(l, nom, complet) {
  try {
    const fich = [], lignes = [], e = new TextEncoder(); let rates = 0;
    for (const [i, f] of l.entries()) { dit('Export : ' + (i + 1) + ' sur ' + l.length); let n = ''; try { const b = await N.image(f.asset); n = 'images/' + String(i + 1).padStart(4, '0') + '-' + fichierSur(f.titre || f.legende || 'image', EXT(b.type)); fich.push([n, new Uint8Array(await b.arrayBuffer())]); } catch { rates++; } lignes.push([n, f.titre, f.legende, f.description, f.auteur, f.source, cheminCol(f.collection), (f.tags || []).join(', '), (f.palette || []).map(p => p[0]).join(' '), f.notes, new Date(f.date).toISOString()]); }
    const planches = {}; if (complet) for (const t of tableaux()) { dit('Export : ' + t.nom); planches[t.id] = await N.lisTableau(t.id); }
    fich.push(['fiches.csv', e.encode(csv(lignes))], ['muse.json', e.encode(JSON.stringify({ v: 1, date: Date.now(), fiches: l.map((f, i) => ({ ...f, fichier: lignes[i][0] })), collections: cols(), tableaux: complet ? tableaux() : [], planches }, null, 1))]);
    telecharge(fichierSur(nom, '') + '-' + new Date().toISOString().slice(0, 10) + '.zip', zip(fich)); dit(rates ? 'Export terminé, sans ' + nb(rates, 'image inaccessible', 'images inaccessibles') + '.' : 'Export téléchargé.');
  } catch (x) { rate(x); }
}
async function importe(l, quoi) { // [{id, blob(), …fiche}] ; ce qui est déjà là n'est pas repris
  let n = 0, r = 0; for (const [i, x] of l.entries()) { if (F(x.id)) continue; dit(quoi + ' : image ' + (i + 1) + ' sur ' + l.length); try { const { id, blob, ...f } = x, p = await prepare(await blob()), asset = await N.deposeImage(p.blob, p.vignette); N.ecris('fiches/' + id, { titre: '', legende: '', description: '', notes: '', auteur: '', source: '', tags: [], collection: null, date: Date.now(), ...f, asset, ...p.infos }).catch(rate); n++; } catch { r++; } }
  await N.vide(); return nb(n, 'image ajoutée', 'images ajoutées') + (r ? ', ' + nb(r, 'illisible', 'illisibles') : '') + '.';
}
async function restaureZip(fichier) {
  const z = await dezip(fichier), j = z.get('muse.json') && JSON.parse(new TextDecoder().decode(z.get('muse.json'))); if (j?.v !== 1) throw new Error('Ce fichier n’est pas une sauvegarde MUSE.');
  for (const c of j.collections || []) if (!Col(c.id)) { const { id, ...d } = c; N.ecris('collections/' + id, d).catch(rate); }
  const m = await importe((j.fiches || []).map(({ fichier, asset, ...f }) => ({ ...f, blob: async () => { const u = z.get(fichier); if (!u) throw 0; return new Blob([u], { type: f.type }); } })), 'Restauration');
  for (const t of j.tableaux || []) if (!N.lisDoc('tableaux/' + t.id)) { const { id, ...d } = t; if (j.planches?.[id]) await N.ecrisTableau(id, j.planches[id]); N.ecris('tableaux/' + id, d).catch(rate); } await N.vide(); return m;
}

/* installer l'extension */
const MARQUE = o => `javascript:(()=>{const O=${JSON.stringify(o)},U=${JSON.stringify(new URL('epingler.html', location.href).href)},d=document,n=d.createElement('div');n.textContent='MUSE : clique sur une image (Échap pour annuler)';n.style.cssText='position:fixed;z-index:2147483647;left:50%;top:16px;transform:translateX(-50%);background:#2a3bd0;color:#fff;font:15px/1.3 system-ui;padding:12px 18px;border-radius:8px;pointer-events:none';d.body.append(n);const fin=()=>{n.remove();d.removeEventListener('click',c,true);d.removeEventListener('keydown',k,true)},k=e=>{if(e.key==='Escape')fin()},c=e=>{e.preventDefault();e.stopImmediatePropagation();let s='',a='';for(const x of d.elementsFromPoint(e.clientX,e.clientY)){const i=x.tagName==='IMG'?x:null,b=getComputedStyle(x).backgroundImage.match(/url\\("?(.+?)"?\\)/);if(i){s=i.currentSrc||i.src;a=i.alt;break}if(b){s=b[1];break}}if(!s)return;s=new URL(s,location.href).href;fin();const w=open(U,'muse','width=480,height=820'),p=fetch(s).then(r=>r.ok?r.blob():null).catch(()=>null),m=d.querySelector('meta[name=author],meta[property="article:author"]');addEventListener('message',async e=>{if(e.source!==w||e.origin!==O||e.data!=='muse-pret')return;w.postMessage({muse:'capture',src:s,alt:a,titre:d.title,source:location.href,auteur:m?m.content:'',blob:await p},O)})};d.addEventListener('click',c,true);d.addEventListener('keydown',k,true)})()`;
function installer() {
  const code = MARQUE(location.origin), k = (...x) => h('kbd', ...x);
  return [h('header.tete', {}, h('h1', 'Installer l’extension')), h('div.prose', {},
    h('p', 'Une fois installée : clic droit sur une image, « Épingler dans MUSE », ta légende, ta collection, Entrée. L’extension demande ton mot de passe MUSE une seule fois.'),
    h('h2', 'Firefox'), h('a.bouton.plein', { href: 'extension/muse-firefox.zip', download: 'muse-firefox.zip' }, 'Télécharger pour Firefox'), h('p', 'Firefox n’installe durablement que les extensions signées par Mozilla. La signature est gratuite et automatique : ', h('a', { href: 'https://addons.mozilla.org/developers/addon/submit/distribution', target: '_blank', rel: 'noopener' }, 'dépose le fichier sur ton compte Mozilla'), ', choisis « On your own », puis ouvre le fichier .xpi signé avec Firefox.'), h('p', 'Pour essayer tout de suite, sans signature : ouvre ', k('about:debugging#/runtime/this-firefox'), ', « Charger un module complémentaire temporaire », et choisis le fichier zip. Cet essai disparaît quand Firefox se ferme.'),
    h('h2', 'Chrome, Edge, Brave, Arc'), h('a.bouton.plein', { href: 'extension/muse-chrome.zip', download: 'muse-chrome.zip' }, 'Télécharger pour Chrome'), h('ol', {}, h('li', 'Décompresse le fichier et range le dossier à un endroit définitif.'), h('li', {}, 'Ouvre ', k('chrome://extensions'), ' et active « Mode développeur », en haut à droite.'), h('li', 'Clique sur « Charger l’extension non empaquetée » et choisis le dossier.')),
    h('h2', 'Safari, iPhone et iPad'), h('p', 'Safari n’accepte une extension que dans une application construite avec Xcode. À la place, ce bouton fait le même travail : glisse-le dans la barre des favoris de Safari, clique dessus sur n’importe quel site, puis clique sur l’image.'), h('p', {}, h('a.bouton', { href: code, onclick: e => { e.preventDefault(); dit('Glisse ce bouton dans la barre des favoris.'); } }, 'Épingler dans MUSE')),
    h('p', {}, 'Sur iPhone : ', h('button.nu', { onclick: () => navigator.clipboard.writeText(code).then(() => dit('Code copié.'), () => dit('Copie refusée par le navigateur.')) }, 'copie le code'), ', ajoute cette page aux favoris, modifie le favori et colle le code à la place de l’adresse.'))];
}

/* réglages */
function reglages() {
  const moi = N.session(), ROLE = { proprietaire: 'Propriétaire', editeur: 'Peut modifier', visiteur: 'Peut regarder' }, l = h('ul.lignes', {}, h('li', 'Chargement…')), occupe = async (b, f) => { b.disabled = true; try { await f(); } catch (e) { rate(e); } b.disabled = false; };
  const mdpChamp = () => { const i = h('input', { type: 'text', name: 'mdp', required: true, minLength: 12, autocomplete: 'off', spellcheck: false, autocapitalize: 'off', value: suggere() }); return champ('Mot de passe', i); };
  const lisComptes = () => N.comptes().then(c => l.replaceChildren(...c.map(x => h('li', {}, h('span', {}, h('strong', x.nom), ' ', h('small', ROLE[x.role])), h('button.nu', { onclick: async e => { const b = e.currentTarget, r = await saisie('Nouveau mot de passe pour ' + x.nom, [mdpChamp(), h('p.discret', 'Par sécurité, tous les comptes devront entrer de nouveau leur mot de passe.')], 'Changer'); if (r) occupe(b, async () => { await N.changeMotDePasse(x.id, r.mdp); dit('Mot de passe changé.'); }); } }, 'Mot de passe'), x.id !== moi.id && h('button.nu', { onclick: async e => { const b = e.currentTarget; if (await demande('Retirer ' + x.nom + ' ?', 'Son mot de passe ne donnera plus accès à rien de nouveau.' + (x.role === 'editeur' ? ' Comme ce compte pouvait modifier, remplace ensuite la clé GitHub, plus bas.' : ''), 'Retirer', true)) occupe(b, async () => { await N.retireCompte(x.id); await lisComptes(); dit(x.nom + ' n’a plus accès.'); }); } }, 'Retirer')))), e => l.replaceChildren(h('li', e.message)));
  if (patron()) lisComptes(); const ver = h('div'), section = (t, ...x) => h('section', {}, h('h2', t), ...x), fz = h('input', { type: 'file', accept: '.zip', hidden: true, onchange: async () => { try { dit(await restaureZip(fz.files[0])); } catch (e) { rate(e); } fz.value = ''; } });
  return [h('header.tete', {}, h('h1', 'Réglages')), h('div.prose', {},
    patron() && section('Comptes', h('p', 'Chaque personne a son propre mot de passe. Celles qui peuvent modifier travaillent avec toi sur les mêmes moodboards.'), l, h('button', { onclick: async e => { const b = e.currentTarget, r = await saisie('Inviter quelqu’un', [champ('Nom', h('input', { type: 'text', name: 'nom', required: true, maxLength: 60 })), champ('Accès', h('select', { name: 'role' }, h('option', { value: 'editeur' }, 'Peut modifier'), h('option', { value: 'visiteur' }, 'Peut regarder'))), mdpChamp(), h('p.discret', 'Note le mot de passe avant de valider : il ne sera plus affiché.')], 'Inviter'); if (r) occupe(b, async () => { await N.ajouteCompte({ ...r, nom: r.nom.trim() }); await lisComptes(); dit('Compte créé. Transmets à ' + r.nom.trim() + ' l’adresse de MUSE et son mot de passe.'); }); } }, 'Inviter quelqu’un')),
    section('Sauvegarde', h('p', 'L’archive contient les images, les fiches (tableur et JSON), les collections et les moodboards.'), h('div.actes', {}, h('button', { onclick: () => exporte(fiches().filter(f => !f.corbeille), 'muse-sauvegarde', true) }, 'Tout sauvegarder'), ecrit() && h('button', { onclick: () => fz.click() }, 'Restaurer une archive'), fz),
      patron() && h('div', {}, h('p', 'Chaque enregistrement garde aussi la version précédente des fiches et des collections.'), h('button', { onclick: e => occupe(e.currentTarget, async () => { const v = await N.versions(); ver.replaceChildren(h('ul.lignes', {}, ...v.slice(1).map(x => h('li', {}, h('span', x.date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })), h('button.nu', { onclick: ev => occupe(ev.currentTarget, async () => { const d = await N.lisVersion(x.ref), n = Object.keys(d).filter(k => k.startsWith('fiches/')).length; if (await demande('Revenir à cette version ?', nb(n, 'fiche') + ' retrouveront l’état de ce jour-là. Ce qui a été ajouté depuis reste en place.', 'Revenir')) { await N.restaure(d); dit('Version rétablie.'); } }) }, 'Rétablir'))))); if (v.length < 2) ver.replaceChildren(h('p.discret', 'Aucune version précédente.')); }) }, 'Voir les versions'), ver)),
    ecrit() && section('Importer l’Épinglier du théâtre', h('p', 'Reprend les images, légendes, mots-clés et collections de la page Théâtre Elizabeth Czerczuk. L’Épinglier n’est pas modifié.'), h('button', { onclick: async e => { const b = e.currentTarget, r = await saisie('Importer l’Épinglier', [champ('Mot de passe de l’Épinglier', h('input', { type: 'password', name: 'mdp', required: true, autocomplete: 'off' }))], 'Importer'); if (r) occupe(b, async () => { const x = await N.lisEpinglier(r.mdp); let p = cols().find(c => c.nom === 'Théâtre Elizabeth Czerczuk' && !c.parent)?.id; if (!p) { p = N.nouvelId(); N.ecris('collections/' + p, { nom: 'Théâtre Elizabeth Czerczuk', parent: null, t: Date.now() }).catch(rate); } const s = {}; for (const n of new Set(x.flatMap(i => i.collections))) { s[n] = cols().find(c => c.nom === n && c.parent === p)?.id; if (!s[n]) { s[n] = N.nouvelId(); N.ecris('collections/' + s[n], { nom: n, parent: p, t: Date.now() }).catch(rate); } } dit(await importe(x.map(({ cle, collections, ...f }) => ({ ...f, id: cle, collection: s[collections[0]] || p, tags: [...f.tags, ...collections.slice(1).map(n => n.toLowerCase())] })), 'Import')); }); } }, 'Importer')),
    patron() && section('Clé GitHub', h('p', 'Elle expire au bout d’un an. Si MUSE annonce qu’elle est refusée, ', h('a', { href: lienCle, target: '_blank', rel: 'noopener' }, 'crée-en une nouvelle'), ' pour « ' + N.CONF.depot + ' » et colle-la ici.'), h('button', { onclick: async e => { const b = e.currentTarget, r = await saisie('Remplacer la clé GitHub', [champ('Nouvelle clé', h('input', { type: 'password', name: 'cle', required: true, autocomplete: 'off' }))], 'Remplacer'); if (r) occupe(b, async () => { await N.changeJeton(r.cle); dit('Clé remplacée. Les autres comptes devront entrer de nouveau leur mot de passe.'); }); } }, 'Remplacer la clé')),
    section('Ce compte', h('p', moi.nom + ', ' + ROLE[moi.role].toLowerCase() + '.'), h('button', { onclick: async () => { await N.vide(); await N.deconnecte(); cartes.clear(); location.hash = ''; porte(); } }, 'Se déconnecter')))];
}

/* démarrage */
$('#menu').onclick = () => document.body.classList.toggle('menu');
(async () => { try { if (await N.reprend()) return await ouvre(); if (await N.installee()) porte(); else installation(); } catch (e) { garde(h('div', {}, h('h1', 'Connexion impossible'), h('p', e.message), h('button.plein', { onclick: () => location.reload() }, 'Réessayer'))); } })();
