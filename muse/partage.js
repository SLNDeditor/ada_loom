import { lisPartage } from './noyau.js';
import { h, $, web, hote, nb } from './outils.js';
import { monte } from './tableau.js';
const app = $('#app'), id = new URLSearchParams(location.search).get('id') || '', memo = new Map();
addEventListener('hashchange', () => location.reload());
try {
  const c = await lisPartage(id, location.hash.slice(1)), F = new Map(c.fiches.map(f => [f.id, f])), url = i => { if (!memo.has(i)) memo.set(i, c.image(i).then(b => URL.createObjectURL(b))); return memo.get(i); };
  document.title = c.nom + ', MUSE';
  if (c.genre === 'tableau') { document.body.classList.add('plan-ouvert'); const r = h('div.t-racine'); app.replaceChildren(h('main', { id: 'contenu', class: 'sans-tiroir' }, h('div.t-tete', {}, h('h1.t-nom', c.nom)), r)); monte(r, { data: c.tableau, fiche: i => F.get(i), vignette: url, pleine: url, lecture: true }); }
  else {
    const mur = h('div.mur'); app.replaceChildren(h('main', { id: 'contenu' }, h('header.tete', {}, h('h1', c.nom), h('p.discret', nb(c.fiches.length, 'image'))), mur));
    const o = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { o.unobserve(e.target); url(e.target.dataset.i).then(u => e.target.src = u, () => e.target.classList.add('absente')); } }), { rootMargin: '800px' });
    const pose = () => { const n = Math.max(1, Math.min(6, Math.round(mur.clientWidth / 290))); if (mur.children.length === n) return; const C = Array.from({ length: n }, () => h('div.colonne')), H = Array(n).fill(0); for (const f of c.fiches) { const k = H.indexOf(Math.min(...H)); H[k] += f.h / f.w + .3; const i = h('img', { alt: f.titre || f.legende || '', width: f.w, height: f.h }); i.dataset.i = f.id; i.style.backgroundColor = f.palette?.[0]?.[0] || ''; o.observe(i); C[k].append(h('article.carte', {}, h('button.c-vue', { 'aria-label': 'Agrandir', onclick: () => grand(f) }, i), f.legende && h('p.plume', f.legende), h('p.c-titre', f.titre || ''))); } mur.replaceChildren(...C); }; pose(); addEventListener('resize', pose);
  }
  function grand(f) { const g = h('img', { alt: f.titre || '' }); url(f.id).then(u => g.src = u); const d = h('dialog.large', {}, h('div.fiche', {}, h('div.f-image', {}, g), h('div.f-texte', {}, f.legende && h('p.plume', f.legende), f.titre && h('h2', f.titre), f.description && h('p', f.description), f.auteur && h('p', f.auteur), web(f.source) && h('a.f-source', { href: f.source, target: '_blank', rel: 'noopener noreferrer' }, 'Voir la page d’origine sur ' + hote(f.source)), h('div.actes', {}, h('button', { onclick: () => d.close() }, 'Fermer'))))); document.body.append(d); d.addEventListener('close', () => d.remove()); d.addEventListener('pointerdown', e => { if (e.target === d) d.close(); }); d.showModal(); }
} catch (e) { app.replaceChildren(h('main.porte', {}, h('p.marque', 'MUSE'), h('h1', e.code === 'reseau' ? 'Connexion impossible' : 'Ce lien ne fonctionne pas'), h('p', e.code === 'reseau' ? 'Vérifie ta connexion, puis recharge la page.' : 'Il a été retiré, ou il est incomplet. Vérifie que l’adresse a été copiée en entier.'))); }
