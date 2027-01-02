/* Fenêtre d'épinglage ouverte par l'extension, ou par le bouton des favoris (Safari, iPhone). */
import * as N from './noyau.js';
import { h, $ } from './outils.js';
import { panneau, infosDepuis } from './panneau.js';
const B = globalThis.browser?.runtime?.id ? globalThis.browser : globalThis.chrome?.runtime?.id ? globalThis.chrome : null, app = $('#app'), CLE = 'muse-session';
N.utiliseMemoire(B ? { lis: async () => (await B.storage.local.get(CLE))[CLE], pose: v => B.storage.local.set({ [CLE]: v }), efface: () => B.storage.local.remove(CLE) }
  : { async lis() { return sessionStorage.getItem(CLE) || localStorage.getItem(CLE); }, async pose(v, g) { (g && !sessionStorage.getItem(CLE) ? localStorage : sessionStorage).setItem(CLE, v); }, async efface() { sessionStorage.removeItem(CLE); localStorage.removeItem(CLE); } });
const derniere = { async lis() { return B ? (await B.storage.local.get('derniere')).derniere : localStorage.getItem('muse-derniere'); }, pose(v) { B ? B.storage.local.set({ derniere: v || '' }) : localStorage.setItem('muse-derniere', v || ''); } };

const veut = async u => { const r = await fetch(u, { credentials: B ? 'include' : 'same-origin', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('http ' + r.status); const b = await r.blob(); if (!/^image\//.test(b.type) && !await createImageBitmap(b).catch(() => null)) throw new Error('pas une image'); return b; };
const deData = async d => (await fetch(d)).blob();
async function capture() {
  if (!B) return new Promise(ok => { // favori : la page visitée envoie l'image
    if (!opener) return ok({ blob: null, d: {} }); let vu = false;
    addEventListener('message', e => { if (e.source !== opener || e.data?.muse !== 'capture' || vu) return; vu = true; const d = e.data, t = k => typeof d[k] === 'string' ? d[k] : ''; ok({ d: { src: t('src'), alt: t('alt'), titre: t('titre'), source: t('source'), auteur: t('auteur') }, blob: d.blob instanceof Blob && d.blob.size ? d.blob : null }); });
    opener.postMessage('muse-pret', '*'); setTimeout(() => ok({ blob: null, d: {} }), 20000);
  });
  const p = JSON.parse(decodeURIComponent(location.hash.slice(1))), parle = m => B.tabs.sendMessage(p.onglet, m, { frameId: p.cadre }).catch(() => null);
  const d = { source: p.page, titre: p.titre, src: p.src, ...(await parle({ muse: 'infos', src: p.src })) }; return { d, blob: null, parle, p };
}
async function image(c) { // du plus fidèle au plus sûr
  if (c.blob) return c.blob; const s = c.d.src || '';
  if (c.parle) {
    for (const u of [...new Set([c.d.grande, s])].filter(u => /^https?:/.test(u || ''))) try { return await veut(u); } catch {}
    const r = await c.parle({ muse: 'octets', src: s, grande: c.d.grande }); if (r?.data) return deData(r.data); // la page elle-même y a droit
    const z = await c.parle({ muse: 'cadre' }); // dernier recours : ce que l'écran montre
    if (z && c.p.cadre === 0) { const e = await B.tabs.captureVisibleTab(c.p.fenetre, { format: 'png' }).catch(() => null); if (e) { const im = await createImageBitmap(await deData(e)), k = im.width / z.largeur, t = h('canvas', { width: Math.round(z.w * k), height: Math.round(z.h * k) }); if (t.width > 20 && t.height > 20) { t.getContext('2d').drawImage(im, -z.x * k, -z.y * k); return new Promise(o => t.toBlob(o, 'image/png')); } } }
  } else if (/^https?:/.test(s)) try { return await veut(s); } catch {}
  throw new Error('Ce site protège son image.');
}
function porte(message, suite) {
  const err = h('p.erreur', { role: 'alert' }, message || ''), b = h('button.plein', {}, 'Entrer'), f = h('form.boite', { onsubmit: async e => { e.preventDefault(); b.disabled = true; err.textContent = ''; try { await N.connecte(f.mdp.value, true); suite(); } catch (x) { err.textContent = x.message; b.disabled = false; f.mdp.select(); } } },
    h('p.marque', 'MUSE'), h('p', 'Entre ton mot de passe MUSE. C’est demandé une seule fois sur ce navigateur.'), h('input', { type: 'password', name: 'mdp', required: true, autocomplete: 'current-password', 'aria-label': 'Mot de passe', placeholder: 'Mot de passe' }), err, b); app.replaceChildren(f); $('input', f).focus();
}
const fin = (t, ...x) => app.replaceChildren(h('div.boite', {}, h('h1', t), ...x));
const attendue = capture();
(async function lance() {
  app.replaceChildren(h('p.discret.attente', 'Ouverture…'));
  if (!await N.reprend()) return porte('', lance);
  try { await N.pret(); } catch (e) { return e.code === 'session' ? porte(e.message, lance) : fin('Connexion impossible', h('p', e.message), h('button.plein', { onclick: lance }, 'Réessayer')); }
  if (!N.session().ecrit) return fin('Compte en lecture', h('p', 'Ce compte permet de regarder, pas d’épingler.'), h('button', { onclick: async () => { await N.deconnecte(); porte('', lance); } }, 'Changer de compte'));
  const c = await attendue, d = infosDepuis(c.d), der = await derniere.lis();
  panneau(app, N, { image: image(c), infos: d, collection: der, annule: () => close(), colle: v => { if (!B && /^https:/.test(c.d.src || '')) v.prepend(h('img', { src: c.d.src, alt: 'Aperçu' })); },
    fini: f => { derniere.pose(f.collection); fin('Épinglée', f.legende && h('p.plume', f.legende), h('p.discret', f.collection ? 'Dans ' + N.lisDoc('collections/' + f.collection).nom + '.' : 'Sans collection.')); setTimeout(() => close(), 900); } });
})();
