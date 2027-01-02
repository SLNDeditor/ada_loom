/* Menu du clic droit et ouverture de la fenêtre d'épinglage. */
const B = globalThis.browser ?? globalThis.chrome;
const menus = async () => { await B.contextMenus.removeAll(); B.contextMenus.create({ id: 'image', title: 'Épingler dans MUSE', contexts: ['image'] }); B.contextMenus.create({ id: 'dessous', title: 'Épingler l’image sous le curseur dans MUSE', contexts: ['page', 'link'] }); };
B.runtime.onInstalled.addListener(async d => { await menus(); if (d.reason === 'install') B.runtime.openOptionsPage(); });
B.runtime.onStartup.addListener(menus);
async function ouvre(onglet, cadre, src, page) {
  // une image intégrée à la page (data:) serait trop longue pour une adresse : la page la transmettra
  const p = { onglet: onglet.id, fenetre: onglet.windowId, cadre: cadre || 0, src: /^(https?|blob):/.test(src || '') && src.length < 6000 ? src : '', page: /^https?:/.test(page || '') ? page : onglet.url, titre: onglet.title || '' };
  const f = await B.windows.get(onglet.windowId).catch(() => null), h = Math.min(840, f?.height || 840), w = 480;
  const quoi = { type: 'popup', url: B.runtime.getURL('epingler.html') + '#' + encodeURIComponent(JSON.stringify(p)), width: w, height: h }, place = f?.width && f.state !== 'fullscreen' ? { left: Math.max(0, Math.round(f.left + f.width - w - 24)), top: Math.max(0, Math.round(f.top + 40)) } : {};
  // certains écrans refusent la position demandée : la fenêtre s'ouvre alors où le navigateur veut
  await B.windows.create({ ...quoi, ...place }).catch(() => B.windows.create(quoi));
}
B.contextMenus.onClicked.addListener((i, t) => { if (t) ouvre(t, i.frameId, i.srcUrl, i.pageUrl); });
B.runtime.onMessage.addListener((m, qui) => { if (m?.muse === 'epingle' && qui.tab) ouvre(qui.tab, qui.frameId, m.src); });
