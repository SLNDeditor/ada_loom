import * as N from './noyau.js';
import { h, $ } from './outils.js';
const B = globalThis.browser ?? globalThis.chrome, CLE = 'muse-session', app = $('#app'), PARTOUT = { origins: ['<all_urls>'] };
N.utiliseMemoire({ lis: async () => (await B.storage.local.get(CLE))[CLE], pose: v => B.storage.local.set({ [CLE]: v }), efface: () => B.storage.local.remove(CLE) });
async function montre(message = '') {
  const la = await N.reprend(), s = la && N.session(), droits = await B.permissions.contains(PARTOUT), { survol } = await B.storage.local.get('survol');
  const err = h('p.erreur', { role: 'alert' }, message), b = h('button.plein', {}, 'Connecter');
  app.replaceChildren(h('div.boite', {}, h('p.marque', 'MUSE'),
    s ? h('p', 'Connectée au compte « ' + s.nom + ' ».' + (s.ecrit ? ' Clic droit sur une image, « Épingler dans MUSE ».' : ' Ce compte permet de regarder, pas d’épingler.')) : h('form', { onsubmit: async e => { e.preventDefault(); b.disabled = true; try { await N.connecte(e.target.mdp.value, true); montre(); } catch (x) { err.textContent = x.message; b.disabled = false; } } }, h('p', 'Entre ton mot de passe MUSE. C’est demandé une seule fois sur ce navigateur.'), h('input', { type: 'password', name: 'mdp', required: true, 'aria-label': 'Mot de passe', placeholder: 'Mot de passe', autocomplete: 'current-password' }), err, h('div.actes', {}, b)),
    !droits && h('p.p-avis', {}, 'Le navigateur n’autorise pas encore MUSE à prendre les images des sites. ', h('button', { onclick: async () => { await B.permissions.request(PARTOUT); montre(); } }, 'Autoriser')),
    h('label.coche', {}, h('input', { type: 'checkbox', checked: survol !== false, onchange: e => B.storage.local.set({ survol: e.target.checked }) }), 'Montrer l’épingle au survol des images'),
    h('div.actes', { style: { 'justify-content': 'flex-start' } }, h('a.bouton', { href: N.CONF.site, target: '_blank' }, 'Ouvrir MUSE'), s && h('button.nu', { onclick: async () => { await N.deconnecte(); montre(); } }, 'Se déconnecter')))); $('input[type=password]')?.focus();
}
montre();
