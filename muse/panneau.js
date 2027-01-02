/* La fenêtre d'épinglage : la même dans l'extension et dans l'application.
   L'image part dès l'ouverture, pendant qu'on écrit la légende : valider est alors immédiat. */
import { h, $, plat, web, hote, grandis, jour } from './outils.js';
import { prepare, doublon } from './images.js';

// collections dans l'ordre de l'arborescence, avec leur profondeur
export function arborescence(cols) {
  const o = [], vus = new Set(), va = (parent, n) => cols.filter(c => (c.parent || null) === parent).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).forEach(c => { if (vus.has(c.id)) return; vus.add(c.id); o.push({ ...c, niveau: n }); va(c.id, n + 1); });
  va(null, 0); cols.filter(c => !vus.has(c.id)).forEach(c => { if (!vus.has(c.id)) { vus.add(c.id); o.push({ ...c, niveau: 0 }); va(c.id, 1); } }); return o;
}
export const options = (N, choisie, vide = 'Sans collection') => [h('option', { value: '' }, vide), ...arborescence(N.liste('collections')).map(c => h('option', { value: c.id, selected: c.id === choisie }, '\u2003'.repeat(c.niveau) + c.nom))];
export const lisTags = t => [...new Set(t.split(/[,;\n]/).map(x => x.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60)).filter(Boolean))].slice(0, 40);

export function panneau(racine, N, { image, infos = {}, collection, fini, annule, colle }) {
  const id = N.nouvelId(); let depot = null, analyse = null, clos = false, url;
  const champ = (nom, e) => h('label.champ', {}, h('span', nom), e), texte = (n, v, a = {}) => h('input', { type: 'text', name: n, value: v || '', autocomplete: 'off', ...a });
  const vue = h('div.p-vue', { 'aria-live': 'polite' }, h('p.discret', 'Récupération de l’image…')), avis = h('p.p-avis', { role: 'status', hidden: true }), erreur = h('p.erreur', { role: 'alert', hidden: true });
  const legende = h('textarea.p-legende', { name: 'legende', rows: 2, maxLength: 4000, placeholder: 'Ta légende', 'aria-label': 'Légende personnelle', value: infos.legende || '', oninput: e => grandis(e.target) });
  const choix = h('select', { name: 'collection', onchange: () => { nouvelle.hidden = choix.value !== '+'; if (!nouvelle.hidden) $('input', nouvelle).focus(); } });
  const remplis = v => choix.replaceChildren(...options(N, v), h('option', { value: '+' }, 'Nouvelle collection…'));
  const dans = h('select', { name: 'parent', 'aria-label': 'Ranger la nouvelle collection dans' }, ...options(N, '', 'À la racine'));
  const nouvelle = h('div.p-nouvelle', { hidden: true }, texte('nomcol', '', { placeholder: 'Nom de la collection', 'aria-label': 'Nom de la nouvelle collection', maxLength: 80 }), dans);
  remplis(collection);
  const connus = [...new Set(N.liste('fiches').flatMap(f => f.tags || []))].sort();
  const bouton = h('button.plein', { type: 'submit' }, 'Épingler');
  const f = h('form.panneau', { noValidate: true, onsubmit: e => { e.preventDefault(); valide(); } }, h('div.p-champs', {}, vue, avis, legende,
    champ('Collection', choix), nouvelle,
    champ('Titre', texte('titre', infos.titre, { maxLength: 300 })),
    champ('Mots-clés', texte('tags', (infos.tags || []).join(', '), { list: 'p-tags', placeholder: 'séparés par des virgules' })), h('datalist', { id: 'p-tags' }, ...connus.map(t => h('option', { value: t }))),
    champ('Description', h('textarea', { name: 'description', rows: 2, maxLength: 8000, value: infos.description || '', oninput: e => grandis(e.target) })),
    champ('Auteur, photographe', texte('auteur', infos.auteur, { maxLength: 200 })),
    champ('Source', texte('source', infos.source, { type: 'url', maxLength: 2000 }))),
    h('div.p-pied', {}, erreur, h('button.nu', { type: 'button', onclick: () => ferme() }, 'Annuler'), bouton));
  f.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && ((e.target === legende && !e.shiftKey) || e.metaKey || e.ctrlKey)) { e.preventDefault(); valide(); } if (e.key === 'Escape') { e.preventDefault(); ferme(); } });
  const rate = e => { erreur.hidden = false; erreur.textContent = e?.message || String(e); };
  async function recois(p) {
    try {
      const b = await p; if (clos || !b) return; analyse = await prepare(b);
      URL.revokeObjectURL(url); url = URL.createObjectURL(analyse.vignette); vue.replaceChildren(h('img', { src: url, alt: 'Image à épingler' })); erreur.hidden = true;
      const d = N.liste('fiches').find(x => !x.corbeille && doublon(x, analyse.infos));
      if (d) { avis.hidden = false; avis.textContent = 'Déjà dans ta bibliothèque depuis le ' + jour(d.date) + (d.legende ? ' : «\u00a0' + d.legende.slice(0, 80) + '\u00a0»' : '.'); }
      const neuf = N.deposeImage(analyse.blob, analyse.vignette); depot = neuf; neuf.catch(() => {});
      if (clos) neuf.then(N.jetteImage).catch(() => {});
    } catch (e) { vue.replaceChildren(h('p', e?.message || 'Image inaccessible.'), h('p.discret', 'Copie l’image (clic droit, « Copier l’image »), puis colle-la ici avec ⌘V.')); colle?.(vue); }
  }
  const surColle = e => { const b = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (b) { e.preventDefault(); depot?.then(N.jetteImage).catch(() => {}); recois(b); } };
  addEventListener('paste', surColle);
  async function valide() {
    if (clos) return; if (!analyse) return rate('L’image n’est pas encore arrivée.');
    bouton.disabled = true; bouton.textContent = 'Enregistrement…'; erreur.hidden = true;
    try {
      const v = n => f.elements[n].value.trim(), ecritures = []; let col = choix.value || null;
      if (col === '+') { const nom = v('nomcol'); if (!nom) throw new Error('Donne un nom à la nouvelle collection.'); col = N.nouvelId(); ecritures.push(N.ecris('collections/' + col, { nom, parent: dans.value || null, t: Date.now() })); remplis(col); nouvelle.hidden = true; }
      depot = depot.catch(() => N.deposeImage(analyse.blob, analyse.vignette)); // un envoi raté est retenté ici
      const asset = await depot;
      const fiche = { asset, ...analyse.infos, legende: v('legende'), titre: v('titre'), description: v('description'), notes: '', tags: lisTags(v('tags')), auteur: v('auteur'), source: web(v('source')), origine: web(infos.origine).slice(0, 2000), collection: col, date: Date.now() };
      ecritures.push(N.ecris('fiches/' + id, fiche)); N.vide(); await Promise.all(ecritures);
      clos = true; fin(); fini?.({ id, ...fiche });
    } catch (e) { rate(e); bouton.disabled = false; bouton.textContent = 'Épingler'; }
  }
  const fin = () => { removeEventListener('paste', surColle); URL.revokeObjectURL(url); };
  function ferme() { if (clos) return; clos = true; fin(); depot?.then(N.jetteImage).catch(() => {}); annule?.(); }
  racine.replaceChildren(f); recois(image); requestAnimationFrame(() => legende.focus()); return { ferme, recois };
}
/* devine ce qu'un titre de page ou un texte alternatif peut apporter */
export const infosDepuis = ({ alt, titre, source, auteur, src }) => ({ titre: (alt && alt.length > 3 && alt.length < 180 ? alt : titre || '').trim().slice(0, 300), source, auteur: (auteur || '').slice(0, 200), origine: src });
export { hote, plat };
