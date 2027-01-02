/* Le moodboard : un plan libre, sans bord. Sert à l'édition, à la page partagée et à l'export. */
import { h, $, $$, trait } from './outils.js';
export const FONDS = ['#ffffff', '#fbf9f2', '#ebe6d8', '#cfc9ba', '#23211c', '#2a3bd0', '#cdd5f6', '#f0d264', '#e9b9a6', '#b8ccb2'];
const SANS = '"Bricolage", system-ui, sans-serif', PLUME = '"Plume", Georgia, serif';
const clair = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 > 140; };
const encre = c => !c || c === 'vide' || clair(c) ? '#23211c' : '#fbf9f2';
const neuf = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const tourne = (x, y, r) => { const c = Math.cos(r * Math.PI / 180), s = Math.sin(r * Math.PI / 180); return [x * c - y * s, x * s + y * c]; };
const TEXTES = /^(titre|texte|note|commentaire)$/, POLICE = { titre: [44, 1.08], texte: [18, 1.42], note: [17, 1.4], commentaire: [15, 1.4] }, MARGE = { note: 18, commentaire: 14 };
const vivants = d => Object.entries(d.els).filter(([, e]) => !e.sup).map(([id, e]) => ({ id, ...e }));
export const legendeDe = (e, f) => e.leg ?? f?.legende ?? '';

export function monte(racine, { data, fiche, vignette, pleine, lecture = false, change = () => {}, ouvreFiche, auteur = '', recoitDepot }) {
  data = { fond: '#fbf9f2', ...data, els: { ...data.els } };
  let vx = 0, vy = 0, z = 1, main = false, lie = null, geste = null, edite = null, espace = false; const sel = new Set(), dom = new Map(), passe = [], futur = [], doigts = new Map(), urls = new Map();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.classList.add('liens');
  const cadre = h('div.cadre', { hidden: true }), feuille = h('div.feuille', {}, svg, cadre), lasso = h('div.lasso', { hidden: true }), plan = h('div.plan', { tabIndex: -1 }, feuille, lasso), ctx = h('div.ctx', { hidden: true, role: 'toolbar', 'aria-label': 'Élément sélectionné' }), dock = h('div.dock.dock-t', { role: 'toolbar', 'aria-label': 'Outils du moodboard' }), aide = h('p.t-aide', { hidden: true, role: 'status' });
  racine.replaceChildren(plan, ctx, dock, aide);
  const E = id => data.els[id] && !data.els[id].sup ? data.els[id] : null;
  const haut = id => { const e = E(id); return TEXTES.test(e.t) ? dom.get(id)?.offsetHeight || e.h || 40 : e.h; };

  /* modifications : chacune est un lot {id: [avant, après]}, annulable */
  function applique(lot, sens) { for (const [id, p] of Object.entries(lot)) { const v = p[sens]; if (id === '§fond') data = { ...data, fond: v, m: Date.now() }; else data.els[id] = v ? { ...v, m: Date.now() } : { sup: 1, m: Date.now() }; } }
  function fais(modifs) { // {id: nouvel élément | null}
    const lot = {}; for (const [id, v] of Object.entries(modifs)) lot[id] = [id === '§fond' ? data.fond : E(id), v]; applique(lot, 1); passe.push(lot); if (passe.length > 120) passe.shift(); futur.length = 0; dessine(); change(data);
  }
  const mod = (ids, f) => fais(Object.fromEntries([...ids].filter(E).map(id => [id, { ...E(id), ...f(E(id), id) }])));
  const recule = (a, b, sens) => { const l = a.pop(); if (!l) return; applique(l, sens); b.push(l); for (const i of sel) if (!E(i)) sel.delete(i); dessine(); change(data); };
  const annule = () => recule(passe, futur, 0), retablis = () => recule(futur, passe, 1);

  /* dessin */
  function el(id, e) {
    let d = dom.get(id);
    if (!d) {
      d = h('div.el', { tabIndex: lecture ? -1 : 0, onfocus: () => { if (!geste && !sel.has(id) && !edite && d.matches(':focus-visible')) { choisis([id]); } } }); d.dataset.id = id; d.classList.add('t-' + e.t);
      if (e.t === 'image') d.append(h('img', { alt: fiche(e.f)?.titre || '', draggable: false }), h('div.leg'));
      else if (e.t !== 'forme' && e.t !== 'trait') d.append(h('div.txt'));
      if (e.t === 'image') vignette(e.f).then(u => { urls.set(id, u); const i = $('img', d); if (!i.src) i.src = u; }, () => d.classList.add('absente'));
      dom.set(id, d); feuille.insertBefore(d, cadre);
    }
    const s = d.style; s.left = e.x + 'px'; s.top = e.y + 'px'; s.width = e.w + 'px'; s.height = TEXTES.test(e.t) ? 'auto' : e.h + 'px'; s.transform = e.r ? `rotate(${e.r}deg)` : ''; s.zIndex = e.t === 'zone' ? 1 : 5 + (e.z || 0);
    if (e.t === 'image') { const t = legendeDe(e, fiche(e.f)), l = $('.leg', d); if (edite !== l) { l.textContent = t; l.hidden = e.voir === false || !t; } l.style.color = encre(data.fond); if (e.w * z * devicePixelRatio > 900 && !d.grande) { d.grande = true; pleine(e.f).then(u => { $('img', d).src = u; }, () => {}); } }
    else if (e.t === 'forme') { s.background = e.fond || '#cdd5f6'; s.borderRadius = e.rond ? '50%' : '2px'; }
    else if (e.t === 'trait') s.setProperty('--c', e.fond || encre(data.fond));
    else { const x = $('.txt', d); if (edite !== x) x.textContent = e.txt || ''; x.dataset.vide = e.t === 'zone' ? 'Nom de la zone' : e.t === 'titre' ? 'Titre' : e.t === 'commentaire' ? 'Commentaire' : 'Texte'; x.style.fontSize = (e.taille || POLICE[e.t]?.[0] || 22) + 'px';
      if (e.t === 'note') { s.background = e.fond || '#f0d264'; s.color = encre(e.fond || '#f0d264'); } else if (e.t === 'zone') { s.setProperty('--c', e.fond || '#ebe6d8'); s.color = encre(data.fond); } else if (e.t !== 'commentaire') s.color = e.fond && e.fond !== 'vide' ? e.fond : encre(data.fond);
      if (e.t === 'commentaire') d.dataset.qui = e.qui || ''; }
    d.classList.toggle('pris', sel.has(id));
  }
  const centre = id => { const e = E(id); return [e.x + e.w / 2, e.y + haut(id) / 2]; };
  function bord(id, vers) { // où le lien touche le bord de l'élément
    const e = E(id), c = centre(id), [dx, dy] = tourne(vers[0] - c[0], vers[1] - c[1], -(e.r || 0)), k = Math.min(1, Math.min((e.w / 2 + 5) / Math.abs(dx || 1e-9), (haut(id) / 2 + 5) / Math.abs(dy || 1e-9))), [x, y] = tourne(dx * k, dy * k, e.r || 0); return [c[0] + x, c[1] + y];
  }
  function dessineLiens() {
    const c = encre(data.fond); let t = '';
    for (const e of vivants(data)) { if (e.t !== 'lien' || !E(e.a) || !E(e.b)) continue; const a = bord(e.a, centre(e.b)), b = bord(e.b, centre(e.a)), on = sel.has(e.id), k = on ? '#2a3bd0' : e.fond || c; t += `<g data-id="${e.id}"><line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="transparent" stroke-width="16" class="prise"/><line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${k}" stroke-width="${on ? 2.5 : 1.5}"/><circle cx="${a[0]}" cy="${a[1]}" r="4" fill="${k}"/><circle cx="${b[0]}" cy="${b[1]}" r="4" fill="${k}"/></g>`; }
    svg.innerHTML = t;
  }
  function dessine() {
    plan.style.background = data.fond; plan.style.setProperty('--encre', encre(data.fond));
    const la = new Set(); for (const { id, ...e } of vivants(data)) { if (e.t === 'lien') continue; la.add(id); el(id, e); } for (const [id, d] of dom) if (!la.has(id)) { d.remove(); dom.delete(id); }
    dessineLiens(); dessineCadre(); barre(); $$('[data-hist]', dock).forEach(b => b.disabled = !(b.dataset.hist === 'a' ? passe : futur).length);
    const v = $('.t-vide', racine); if (v) v.hidden = la.size > 0;
  }
  function dessineCadre() {
    const un = sel.size === 1 && [...sel][0], e = un && E(un); cadre.hidden = lecture || !e || e.t === 'lien' || !!edite; if (cadre.hidden) return;
    const s = cadre.style; s.left = e.x + 'px'; s.top = e.y + 'px'; s.width = e.w + 'px'; s.height = haut(un) + 'px'; s.transform = `rotate(${e.r || 0}deg)`; s.setProperty('--u', 1 / z);
    if (!cadre.firstChild) cadre.append(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const p = h('i.poignee', { style: { left: (x + 1) * 50 + '%', top: (y + 1) * 50 + '%' } }); p.dataset.x = x; p.dataset.y = y; return p; }), h('i.pivot', { title: 'Faire pivoter' }));
  }
  function regarde() { feuille.style.transform = `translate(${vx}px,${vy}px) scale(${z})`; const p = $('[data-zoom]', dock); if (p) p.textContent = Math.round(z * 100) + ' %'; cadre.style.setProperty('--u', 1 / z); }
  const vers = (x, y) => { const r = plan.getBoundingClientRect(); return [(x - r.left - vx) / z, (y - r.top - vy) / z]; };
  function zoome(k, x, y) { const r = plan.getBoundingClientRect(); x ??= r.left + r.width / 2; y ??= r.top + r.height / 2; const n = Math.min(6, Math.max(.05, z * k)), a = x - r.left, b = y - r.top; vx = a - (a - vx) * n / z; vy = b - (b - vy) * n / z; z = n; regarde(); dessineCadre(); clearTimeout(zoome.t); zoome.t = setTimeout(dessine, 200); }
  function limites(l = vivants(data)) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const e of l) { if (e.t === 'lien') continue; const H = haut(e.id), cx = e.x + e.w / 2, cy = e.y + H / 2, sous = e.t === 'image' && !$('.leg', dom.get(e.id))?.hidden ? ($('.leg', dom.get(e.id))?.offsetHeight || 0) + 8 : 0; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [p, q] = tourne(x * e.w / 2, y > 0 ? H / 2 + sous : -H / 2, e.r || 0); a = Math.min(a, cx + p); c = Math.max(c, cx + p); b = Math.min(b, cy + q); d = Math.max(d, cy + q); } } return a > c ? null : [a, b, c, d]; }
  function toutVoir() { const l = limites(), r = plan.getBoundingClientRect(); if (!l) { z = 1; vx = r.width / 2; vy = r.height / 2; } else { const w = l[2] - l[0], q = l[3] - l[1]; z = Math.min(1.2, (r.width - 80) / w, (r.height - 190) / q); z = Math.max(.05, z); vx = r.width / 2 - (l[0] + w / 2) * z; vy = (r.height - 30) / 2 - (l[1] + q / 2) * z; } regarde(); dessine(); }

  /* sélection et barre de l'élément */
  function choisis(l) { sel.clear(); l.forEach(i => sel.add(i)); dessine(); }
  const icone = (titre, d, f, a = {}) => h('button.ico', { type: 'button', title: titre, 'aria-label': titre, onclick: f, ...a }, trait(d));
  const mot = (t, f) => h('button.nu', { type: 'button', onclick: f }, t);
  function couleurs(actuelle, f, vide) {
    const perso = h('input', { type: 'color', value: /^#/.test(actuelle || '') ? actuelle : '#888888', 'aria-label': 'Autre couleur', onchange: e => f(e.target.value) });
    return h('details.coul', {}, h('summary', { title: 'Couleur', 'aria-label': 'Couleur' }, h('i', { style: { background: /^#/.test(actuelle || '') ? actuelle : 'transparent' } })), h('div', {}, ...FONDS.map(c => h('button', { type: 'button', title: c, 'aria-label': 'Couleur ' + c, style: { background: c }, onclick: () => f(c) })), vide && h('button.sans', { type: 'button', title: 'Automatique', 'aria-label': 'Couleur automatique', onclick: () => f(null) }), h('label.autre', { title: 'Autre couleur' }, perso)));
  }
  function barre() {
    const ids = [...sel].filter(E); ctx.hidden = lecture || !ids.length || !!edite; if (ctx.hidden) return;
    const un = ids.length === 1 ? ids[0] : null, e = un && E(un), o = [], types = new Set(ids.map(i => E(i).t)), ouvert = $('details[open]', ctx);
    if (e?.t === 'image') {
      const f = fiche(e.f), t = legendeDe(e, f);
      o.push(t ? mot(e.voir === false ? 'Afficher la légende' : 'Masquer la légende', () => mod([un], x => ({ voir: x.voir === false }))) : null, mot(t ? 'Modifier la légende' : 'Écrire une légende', () => ecrisLegende(un)));
      if (e.leg != null) o.push(mot('Reprendre celle de la fiche', () => mod([un], () => ({ leg: null, voir: true })))); if (ouvreFiche && f) o.push(mot('Ouvrir la fiche', () => ouvreFiche(e.f)));
    } else if (ids.length > 1 && types.size === 1 && types.has('image')) o.push(mot('Afficher les légendes', () => mod(ids, () => ({ voir: true }))), mot('Masquer les légendes', () => mod(ids, () => ({ voir: false }))));
    if (e && TEXTES.test(e.t)) { const b = e.taille || POLICE[e.t][0]; o.push(mot('Modifier', () => ecrisTexte(un)), icone('Plus petit', 'M5 10h10', () => mod([un], () => ({ taille: Math.max(10, Math.round(b / 1.15)) }))), icone('Plus grand', 'M5 10h10M10 5v10', () => mod([un], () => ({ taille: Math.min(300, Math.round(b * 1.15) + 1) })))); }
    if (e?.t === 'zone') o.push(mot('Renommer', () => ecrisTexte(un)));
    if (![...types].every(t => t === 'image' || t === 'commentaire')) o.push(couleurs(E(ids[0]).fond, c => mod(ids.filter(i => E(i).t !== 'image'), () => ({ fond: c })), true));
    if (!types.has('lien')) o.push(mot('Relier', () => { if (ids.length > 1) { const n = {}; for (let i = 1; i < ids.length; i++) n[neuf()] = { t: 'lien', a: ids[i - 1], b: ids[i] }; fais(n); } else { lie = un; aide.hidden = false; aide.textContent = 'Clique sur l’élément à relier. Échap pour annuler.'; } }),
      icone('Premier plan', 'M4 12l6 4 6-4M10 4l6 4-6 4-6-4z', () => { const m = Math.max(0, ...vivants(data).map(x => x.z || 0)); mod(ids, () => ({ z: m + 1 })); }), icone('Arrière-plan', 'M4 8l6-4 6 4M10 16l6-4-6-4-6 4z', () => { const m = Math.min(0, ...vivants(data).map(x => x.z || 0)); if (m > -2) return mod(ids, () => ({ z: m - 1 })); const n = {}; for (const { id, ...x } of vivants(data)) if (x.t !== 'lien' && x.t !== 'zone') n[id] = { ...x, z: ids.includes(id) ? -2 : Math.max(-1, x.z || 0) }; fais(n); }),
      icone('Dupliquer', 'M7 7h9v9H7zM4 13V4h9', dupliquer));
    o.push(icone('Supprimer', 'M5 6h10M8 6V4h4v2M6 6l1 10h6l1-10', efface)); ctx.replaceChildren(...o.filter(Boolean)); if (ouvert && $('details', ctx)) $('details', ctx).open = true;
  }
  const efface = () => { const n = {}; for (const i of sel) if (E(i)) n[i] = null; for (const e of vivants(data)) if (e.t === 'lien' && (sel.has(e.a) || sel.has(e.b))) n[e.id] = null; sel.clear(); fais(n); };
  const dupliquer = () => { const n = {}, t = {}; for (const i of sel) { const e = E(i); if (!e || e.t === 'lien') continue; t[i] = neuf(); n[t[i]] = { ...e, x: e.x + 24, y: e.y + 24 }; } for (const e of vivants(data)) if (e.t === 'lien' && t[e.a] && t[e.b]) n[neuf()] = { t: 'lien', a: t[e.a], b: t[e.b], fond: e.fond }; if (!Object.keys(n).length) return; fais(n); choisis(Object.values(t)); };

  /* écrire sur place */
  function ecris(d, avant, fini) {
    edite = d; d.hidden = false; d.contentEditable = 'plaintext-only'; if (d.contentEditable !== 'plaintext-only') d.contentEditable = 'true'; d.textContent = avant; dessineCadre(); barre(); d.focus(); const r = getSelection(); r.selectAllChildren(d); if (avant) r.collapseToEnd();
    const coller = e => { e.preventDefault(); e.stopPropagation(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); };
    const touche = e => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); d.blur(); } };
    const sort = () => { d.removeEventListener('blur', sort); d.removeEventListener('keydown', touche); d.removeEventListener('paste', coller); d.contentEditable = 'false'; edite = null; getSelection().removeAllRanges(); fini(d.innerText.replace(/\n$/, '').trim()); dessine(); };
    d.addEventListener('blur', sort); d.addEventListener('keydown', touche); d.addEventListener('paste', coller);
  }
  const ecrisTexte = id => ecris($('.txt', dom.get(id)), E(id).txt || '', t => { if (!E(id)) return; if (!t && E(id).t !== 'zone') { sel.delete(id); return fais({ [id]: null }); } if (t !== E(id).txt) mod([id], () => ({ txt: t })); });
  // la légende du moodboard est à part : celle de la fiche n'est jamais touchée
  const ecrisLegende = id => { const e = E(id), f = fiche(e.f), a = legendeDe(e, f); ecris($('.leg', dom.get(id)), a, t => { if (t !== a && E(id)) mod([id], () => ({ leg: t === (f?.legende || '') ? null : t, voir: true })); }); };

  /* ajouter */
  const milieu = () => { const r = plan.getBoundingClientRect(); return vers(r.left + r.width / 2, r.top + r.height / 2 - 20); };
  const zMax = () => Math.max(0, ...vivants(data).map(x => x.z || 0)) + 1;
  function pose(e, p = milieu(), ecrire) { const id = neuf(); fais({ [id]: { r: 0, z: zMax(), ...e, x: Math.round(p[0] - e.w / 2), y: Math.round(p[1] - (e.h || 30) / 2) } }); main = false; outil(); choisis([id]); if (ecrire) ecrisTexte(id); return id; }
  function ajouteImages(l, p = milieu()) { const n = {}, ids = []; let x = p[0] - (l.length > 1 ? 130 : 0), y = p[1], k = 0, zz = zMax(); for (const fid of l) { const f = fiche(fid); if (!f) continue; const ra = f.w / f.h || 1, w = Math.round(Math.sqrt(72000 * ra)), q = Math.round(w / ra), id = neuf(); n[id] = { t: 'image', f: fid, w, h: q, x: Math.round(x - (l.length > 1 ? 0 : w / 2)), y: Math.round(y - q / 2), r: 0, z: zz++ }; ids.push(id); x += w + 30; if (++k % 4 === 0) { x = p[0] - 130; y += 340; } } if (!ids.length) return; fais(n); choisis(ids); }
  const OUTILS = [['Titre', 'M5 5h10M10 5v11', () => pose({ t: 'titre', txt: '', w: 420 }, undefined, true)], ['Texte', 'M4 5h12M4 9h12M4 13h8', () => pose({ t: 'texte', txt: '', w: 300 }, undefined, true)], ['Note', 'M4 4h12v8l-4 4H4zM16 12h-4v4', () => pose({ t: 'note', txt: '', w: 220 }, undefined, true)], ['Commentaire', 'M4 4h12v9H9l-4 3v-3H4z', () => pose({ t: 'commentaire', txt: '', w: 220, qui: auteur }, undefined, true)], ['Zone', 'M4 7V4h3M13 4h3v3M16 13v3h-3M7 16H4v-3', () => { const l = [...sel].filter(i => E(i) && E(i).t !== 'lien' && E(i).t !== 'zone'), b = l.length && limites(l.map(i => ({ id: i, ...E(i) }))); const id = b ? pose({ t: 'zone', txt: '', w: b[2] - b[0] + 60, h: b[3] - b[1] + 100 }, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2 - 20]) : pose({ t: 'zone', txt: '', w: 560, h: 400 }); ecrisTexte(id); }],
    ['Rectangle', 'M4 5h12v10H4z', () => pose({ t: 'forme', w: 200, h: 140 })], ['Cercle', 'M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12', () => pose({ t: 'forme', rond: 1, w: 160, h: 160 })], ['Séparateur', 'M3 10h14', () => pose({ t: 'trait', w: 360, h: 12 })]];
  function outil() { plan.classList.toggle('main', main || espace); $('[data-main]', dock)?.setAttribute('aria-pressed', main); }
  dock.append(...(lecture ? [] : [icone('Déplacer la vue (ou barre d’espace)', 'M10 3v14M3 10h14M8 5l2-2 2 2M8 15l2 2 2-2M5 8l-2 2 2 2M15 8l2 2-2 2', () => { main = !main; outil(); }, { 'data-main': '', 'aria-pressed': 'false' }), h('hr'), ...OUTILS.map(([t, d, f]) => icone(t, d, f)), h('div.fondplan', {}, couleurs(null, c => fais({ '§fond': c || '#fbf9f2' }))), h('hr'), icone('Annuler', 'M7 5L3 9l4 4M3 9h9a4 4 0 0 1 0 8h-2', annule, { 'data-hist': 'a' }), icone('Rétablir', 'M13 5l4 4-4 4M17 9H8a4 4 0 0 0 0 8h2', retablis, { 'data-hist': 'r' }), h('hr')]), icone('Dézoomer', 'M5 10h10', () => zoome(1 / 1.25)), h('button.nu', { type: 'button', 'data-zoom': '', title: 'Tout voir', onclick: toutVoir }, '100 %'), icone('Zoomer', 'M5 10h10M10 5v10', () => zoome(1.25)));
  const fp = $('.fondplan summary', dock); if (fp) { fp.title = 'Couleur du fond'; fp.setAttribute('aria-label', 'Couleur du fond'); }
  if (!lecture) racine.append(h('div.t-vide', { hidden: true }, h('p', 'Glisse des images depuis la bibliothèque, à gauche, ou dépose un fichier.')));

  /* gestes */
  plan.addEventListener('pointerdown', e => {
    if (edite) { if (edite.contains(e.target)) return; edite.blur(); }
    $$('details[open]', racine).forEach(d => d.open = false);
    doigts.set(e.pointerId, [e.clientX, e.clientY]); if (doigts.size === 2) { finGeste(true); const [a, b] = [...doigts.values()]; geste = { t: 'pince', d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return; }
    const cible = e.target.closest('.el,.cadre,g[data-id]'), id = cible === cadre ? [...sel][0] : cible?.dataset.id, p = vers(e.clientX, e.clientY);
    if (e.button === 1 || espace || main || lecture || (!cible && e.pointerType === 'touch')) { geste = { t: 'vue', x: e.clientX - vx, y: e.clientY - vy }; if (!lecture && !main && !espace && !cible) choisis([]); }
    else if (e.button !== 0) return;
    else if (lie) { const a = lie; lie = null; aide.hidden = true; if (id && id !== a && E(id).t !== 'lien') fais({ [neuf()]: { t: 'lien', a, b: id } }); return; }
    else if (e.target.closest('.poignee,.pivot')) { const i = [...sel][0], o = E(i), H = haut(i), c = [o.x + o.w / 2, o.y + H / 2]; if (e.target.matches('.pivot')) geste = { t: 'tourne', i, o, c }; else { const sx = +e.target.dataset.x, sy = +e.target.dataset.y, [ax, ay] = tourne(-sx * o.w / 2, -sy * H / 2, o.r || 0); geste = { t: 'taille', i, o, H, sx, sy, a: [c[0] + ax, c[1] + ay] }; } }
    else if (id) {
      if (e.shiftKey) { sel.has(id) ? sel.delete(id) : sel.add(id); dessine(); } else if (!sel.has(id)) choisis([id]);
      if (E(id).t !== 'lien' && sel.has(id)) { const l = new Set([...sel].filter(i => E(i).t !== 'lien')); for (const i of [...l]) if (E(i).t === 'zone') { const q = E(i); for (const v of vivants(data)) if (v.t !== 'lien' && v.id !== i) { const c = centre(v.id); if (c[0] > q.x && c[0] < q.x + q.w && c[1] > q.y && c[1] < q.y + q.h) l.add(v.id); } } geste = { t: 'bouge', p, o: Object.fromEntries([...l].map(i => [i, E(i)])) }; }
    } else { if (!e.shiftKey) choisis([]); geste = { t: 'lasso', x: e.clientX, y: e.clientY, garde: new Set(sel) }; }
    plan.setPointerCapture(e.pointerId); if (!edite) e.preventDefault(); if (!lecture) plan.focus({ preventScroll: true });
  });
  // pendant le geste, l'élément est montré sans être enregistré
  const montre = n => { geste.n = n; for (const [i, v] of Object.entries(n)) { data.els[i] = v; el(i, v); } dessineLiens(); dessineCadre(); };
  plan.addEventListener('pointermove', e => {
    if (!doigts.has(e.pointerId)) return; doigts.set(e.pointerId, [e.clientX, e.clientY]); if (!geste) return; const p = vers(e.clientX, e.clientY);
    if (geste.t === 'pince') { const [a, b] = [...doigts.values()]; if (!b) return; const d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; vx += m[0] - geste.m[0]; vy += m[1] - geste.m[1]; zoome(d / geste.d, ...m); geste.d = d; geste.m = m; }
    else if (geste.t === 'vue') { vx = e.clientX - geste.x; vy = e.clientY - geste.y; regarde(); }
    else if (geste.t === 'bouge') { let dx = p[0] - geste.p[0], dy = p[1] - geste.p[1]; if (!geste.n && Math.hypot(dx, dy) * z < 4) return; if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0; montre(Object.fromEntries(Object.entries(geste.o).map(([i, o]) => [i, { ...o, x: Math.round(o.x + dx), y: Math.round(o.y + dy) }]))); }
    else if (geste.t === 'tourne') { let r = Math.atan2(p[1] - geste.c[1], p[0] - geste.c[0]) * 180 / Math.PI + 90; r = e.shiftKey ? Math.round(r / 15) * 15 : Math.abs(((r + 405) % 90) - 45) < 3 ? Math.round(r / 90) * 90 : Math.round(r * 10) / 10; montre({ [geste.i]: { ...geste.o, r: ((r % 360) + 360) % 360 } }); }
    else if (geste.t === 'taille') {
      const { o, H, sx, sy, a } = geste, [dx, dy] = tourne(p[0] - a[0], p[1] - a[1], -(o.r || 0)); let w = Math.max(24, dx * sx), q = Math.max(o.t === 'trait' ? 12 : 24, dy * sy);
      if (TEXTES.test(o.t)) { w = Math.max(60, w); q = H; } else if (o.t === 'trait') q = H; else if (o.t === 'image' || e.shiftKey) { const ra = o.w / o.h; w = Math.max(w, q * ra); q = w / ra; }
      const [cx, cy] = tourne(sx * w / 2, sy * q / 2, o.r || 0); montre({ [geste.i]: { ...o, w: Math.round(w), h: TEXTES.test(o.t) ? o.h : Math.round(q), x: Math.round(a[0] + cx - w / 2), y: Math.round(a[1] + cy - q / 2) } });
    } else if (geste.t === 'lasso') {
      const r = plan.getBoundingClientRect(), x = Math.min(geste.x, e.clientX), y = Math.min(geste.y, e.clientY), w = Math.abs(geste.x - e.clientX), q = Math.abs(geste.y - e.clientY); Object.assign(lasso.style, { left: x - r.left + 'px', top: y - r.top + 'px', width: w + 'px', height: q + 'px' }); lasso.hidden = w + q < 6;
      const a = vers(x, y), b = vers(x + w, y + q); sel.clear(); geste.garde.forEach(i => sel.add(i)); if (w + q >= 6) for (const v of vivants(data)) { if (v.t === 'lien') continue; const dedans = v.t === 'zone' ? v.x > a[0] && v.y > a[1] && v.x + v.w < b[0] && v.y + v.h < b[1] : v.x < b[0] && v.x + v.w > a[0] && v.y < b[1] && v.y + haut(v.id) > a[1]; if (dedans) sel.add(v.id); } for (const [i, d] of dom) d.classList.toggle('pris', sel.has(i));
    }
  });
  function finGeste(abandon) { const g = geste; geste = null; lasso.hidden = true; if (g?.n) { const avant = g.o && g.i ? { [g.i]: g.o } : g.o; for (const [i, o] of Object.entries(avant)) data.els[i] = o; if (abandon) dessine(); else fais(g.n); } else if (g?.t === 'lasso') dessine(); }
  for (const t of ['pointerup', 'pointercancel']) plan.addEventListener(t, e => { doigts.delete(e.pointerId); if (geste) finGeste(t === 'pointercancel'); });
  plan.addEventListener('dblclick', e => { const id = e.target.closest('.el')?.dataset.id || (e.target.closest('.cadre') && [...sel][0]); if (lecture || !id) return; const t = E(id).t; if (t === 'image') ecrisLegende(id); else if (TEXTES.test(t) || t === 'zone') ecrisTexte(id); });
  plan.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey) zoome(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .01)), e.clientX, e.clientY); else { const k = e.deltaMode ? 30 : 1; vx -= (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * k; vy -= (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * k; regarde(); } }, { passive: false });
  const touche = e => {
    if (edite || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; const k = e.key, c = e.metaKey || e.ctrlKey;
    if (k === ' ' && !/BUTTON|SUMMARY/.test(e.target.tagName)) { espace = true; outil(); e.preventDefault(); } else if (k === '0' && !c) toutVoir(); else if (k === '+' && !c) zoome(1.25); else if (k === '-' && !c) zoome(.8); else if (lecture) return;
    else if (c && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? retablis() : annule(); } else if (c && k.toLowerCase() === 'd') { e.preventDefault(); dupliquer(); } else if (c && k.toLowerCase() === 'a') { e.preventDefault(); choisis(vivants(data).filter(x => x.t !== 'lien').map(x => x.id)); }
    else if ((k === 'Delete' || k === 'Backspace') && sel.size) { e.preventDefault(); efface(); } else if (k === 'Escape') { lie = null; aide.hidden = true; main = false; outil(); choisis([]); }
    else if (k === 'Enter' && sel.size === 1 && e.target.closest('.plan')) { const i = [...sel][0], t = E(i).t; if (TEXTES.test(t) || t === 'zone') { e.preventDefault(); ecrisTexte(i); } else if (t === 'image') { e.preventDefault(); ecrisLegende(i); } }
    else if (/^Arrow/.test(k) && sel.size) { e.preventDefault(); const p = e.shiftKey ? 20 : 2, d = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[k]; mod([...sel].filter(i => E(i).t !== 'lien'), x => ({ x: x.x + d[0], y: x.y + d[1] })); }
  }, releve = e => { if (e.key === ' ') { espace = false; outil(); } };
  addEventListener('keydown', touche); addEventListener('keyup', releve);
  const taille = new ResizeObserver(() => { if (!taille.vu) { taille.vu = true; toutVoir(); } }); taille.observe(plan);
  if (!lecture) { plan.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }); plan.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); const l = e.dataTransfer.getData('text/muse'), p = vers(e.clientX, e.clientY); if (l) ajouteImages(l.split(','), p); else recoitDepot?.(e.dataTransfer, p); }); }
  dessine(); document.fonts?.ready.then(() => dom.size && dessine());

  return {
    get data() { return data; }, get occupe() { return !!geste || !!edite; }, ajouteImages, toutVoir,
    recoit(d) { if (geste || edite) return false; data = { ...d, els: { ...d.els } }; for (const i of sel) if (!E(i)) sel.delete(i); dessine(); return true; },
    apercu() { const l = vivants(data).filter(e => e.t !== 'lien').sort((a, b) => (a.t === 'zone' ? -9 : a.z || 0) - (b.t === 'zone' ? -9 : b.z || 0)), b = limites(l); return b && { b: b.map(Math.round), l: l.slice(0, 40).map(e => [e.t === 'image' ? e.f : e.t === 'titre' || e.t === 'texte' || e.t === 'commentaire' ? '' : e.t === 'note' ? e.fond || '#f0d264' : e.t === 'zone' ? e.fond || '#ebe6d8' : e.fond || (e.t === 'trait' ? '#23211c' : '#cdd5f6'), e.x, e.y, e.w, e.t === 'trait' ? 3 : haut(e.id), Math.round(e.r || 0), e.rond ? 1 : 0]) }; },
    fiches: () => [...new Set(vivants(data).filter(e => e.t === 'image').map(e => e.f))],
    async peins(max = 2) { // le plan entier sur une image
      const b = limites(); if (!b) throw new Error('Ce moodboard est vide.'); await document.fonts.load('400 20px "Bricolage"').catch(() => {}); await document.fonts.load('italic 400 20px "Plume"').catch(() => {});
      const M = 60, W = b[2] - b[0] + 2 * M, H = b[3] - b[1] + 2 * M, k = Math.min(max, 12000 / W, 12000 / H, Math.sqrt(9e7 / (W * H))), c = h('canvas', { width: Math.round(W * k), height: Math.round(H * k) }), x = c.getContext('2d'); x.scale(k, k); x.translate(M - b[0], M - b[1]); x.fillStyle = data.fond; x.fillRect(b[0] - M, b[1] - M, W, H); x.imageSmoothingQuality = 'high'; x.textBaseline = 'alphabetic';
      const lignes = (t, w) => t.split('\n').flatMap(p => { const o = []; let l = ''; for (let m of p.split(' ')) { const n = l ? l + ' ' + m : m; if (x.measureText(n).width <= w + .5) { l = n; continue; } if (l) o.push(l); while (x.measureText(m).width > w && m.length > 1) { let i = m.length; while (i > 1 && x.measureText(m.slice(0, i)).width > w) i--; o.push(m.slice(0, i)); m = m.slice(i); } l = m; } o.push(l); return o; });
      const texte = (t, px, py, w, s, il) => { const m = x.measureText('Hg'), a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent; lignes(t, w).forEach((l, i) => x.fillText(l, px, py + i * s * il + (s * il - a - d) / 2 + a)); };
      const tous = vivants(data), un = async e => {
        const q = haut(e.id); let im; if (e.t === 'image') { im = new Image(); im.crossOrigin = 'anonymous'; im.src = await pleine(e.f).catch(() => vignette(e.f)); await im.decode().catch(() => { im = null; }); }
        x.save(); x.translate(e.x + e.w / 2, e.y + q / 2); x.rotate((e.r || 0) * Math.PI / 180); x.translate(-e.w / 2, -q / 2); const s = e.taille || POLICE[e.t]?.[0] || 22;
        if (e.t === 'image') { if (im) x.drawImage(im, 0, 0, e.w, q); const t = e.voir === false ? '' : legendeDe(e, fiche(e.f)); if (t) { x.font = `italic 400 16px ${PLUME}`; x.fillStyle = encre(data.fond); texte(t, 0, q + 8, e.w, 16, 1.35); } }
        else if (e.t === 'forme') { x.fillStyle = e.fond || '#cdd5f6'; x.beginPath(); e.rond ? x.ellipse(e.w / 2, q / 2, e.w / 2, q / 2, 0, 0, 7) : x.rect(0, 0, e.w, q); x.fill(); } else if (e.t === 'trait') { x.fillStyle = e.fond || encre(data.fond); x.fillRect(0, q / 2 - .75, e.w, 1.5); }
        else if (e.t === 'zone') { x.globalAlpha = .6; x.fillStyle = e.fond || '#ebe6d8'; x.fillRect(0, 0, e.w, q); x.globalAlpha = 1; x.font = `500 22px ${SANS}`; x.fillStyle = encre(data.fond); texte(e.txt || '', 20, 16, e.w - 40, 22, 1.2); }
        else { const m = MARGE[e.t] || 0; if (m) { x.fillStyle = e.t === 'note' ? e.fond || '#f0d264' : '#ffffff'; x.fillRect(0, 0, e.w, q); if (e.t === 'commentaire') { x.strokeStyle = '#2a3bd0'; x.lineWidth = 1.5; x.strokeRect(0, 0, e.w, q); } } const il = POLICE[e.t][1]; let y = m; if (e.t === 'commentaire' && e.qui) { x.font = `500 13px ${SANS}`; x.fillStyle = '#2a3bd0'; texte(e.qui, m, y, e.w - 2 * m, 13, 1.4); y += 18.2; } x.font = `${e.t === 'titre' ? 500 : 400} ${s}px ${SANS}`; x.fillStyle = e.t === 'note' ? encre(e.fond || '#f0d264') : e.t === 'commentaire' ? '#23211c' : e.fond || encre(data.fond); texte(e.txt || '', m, y, e.w - 2 * m, s, il); } x.restore();
      };
      for (const e of tous.filter(e => e.t === 'zone')) await un(e);
      for (const e of tous) if (e.t === 'lien' && E(e.a) && E(e.b)) { const a = bord(e.a, centre(e.b)), d = bord(e.b, centre(e.a)); x.strokeStyle = x.fillStyle = e.fond || encre(data.fond); x.lineWidth = 1.5; x.beginPath(); x.moveTo(...a); x.lineTo(...d); x.stroke(); for (const p of [a, d]) { x.beginPath(); x.arc(...p, 4, 0, 7); x.fill(); } }
      for (const e of tous.filter(e => e.t !== 'zone' && e.t !== 'lien').sort((a, b) => (a.z || 0) - (b.z || 0))) await un(e); return c;
    },
    detruis() { removeEventListener('keydown', touche); removeEventListener('keyup', releve); taille.disconnect(); if (edite) edite.blur(); racine.replaceChildren(); }
  };
}
