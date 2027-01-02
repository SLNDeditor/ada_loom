/* Dans les pages visitées : repère l'image visée et propose l'épingle au survol. Rien n'est lu ni envoyé sans un clic. */
(() => {
  const B = globalThis.browser ?? globalThis.chrome; let vise = null, survol = null, hote, bouton, actif = true;
  const fond = e => { const m = getComputedStyle(e).backgroundImage.match(/url\("?(.+?)"?\)/); return m ? m[1] : ''; };
  const sourceDe = e => e ? e.tagName === 'IMG' ? e.currentSrc || e.src : e.tagName === 'image' ? e.href?.baseVal : e.tagName === 'VIDEO' ? e.poster : fond(e) : '';
  const sous = (x, y) => document.elementsFromPoint(x, y).find(e => e !== hote && sourceDe(e) && e.getBoundingClientRect().width > 30);
  const abs = u => { try { return new URL(u, location.href).href; } catch { return ''; } };
  function grande(e) { // la plus grande version annoncée par la page
    if (e?.tagName !== 'IMG') return ''; const l = [e.srcset, ...(e.parentElement?.tagName === 'PICTURE' ? [...e.parentElement.querySelectorAll('source')].map(s => s.srcset) : [])].filter(Boolean).flatMap(s => [...s.matchAll(/(\S+?)\s+([\d.]+)(w|x)(?=\s*,|\s*$)/g)].map(m => [m[1].replace(/^,/, ''), m[2] * (m[3] === 'x' ? e.width || 500 : 1)]));
    const m = l.sort((a, b) => b[1] - a[1])[0]; if (m && m[1] > e.naturalWidth) return abs(m[0]); const a = e.closest('a')?.href; return a && /\.(jpe?g|png|webp|avif)(\?|$)/i.test(a) ? a : '';
  }
  const meta = (...n) => { for (const x of n) { const v = document.querySelector(`meta[name="${x}"],meta[property="${x}"]`)?.content?.trim(); if (v && !/^https?:/.test(v)) return v; } return ''; };
  function infos(e) {
    const f = e?.closest?.('figure')?.querySelector('figcaption')?.innerText?.trim() || '', m = f.match(/(?:photo(?:graph(?:ie|e|er|y))?|cr[ée]dits?|©|\bby\b)\s*(?:par|by|de|:|©)?\s*:?\s*([^\n|;()]{2,80})/i);
    return { src: abs(sourceDe(e)).slice(0, 1e5), grande: grande(e), alt: e?.alt || '', titre: document.title, source: location.href, auteur: m ? m[1].trim() : e?.closest?.('[itemprop=author]')?.innerText?.trim() || meta('author', 'article:author') };
  }
  const enData = b => new Promise(o => { const f = new FileReader(); f.onload = () => o(f.result); f.readAsDataURL(b); });
  async function octets(...l) {
    for (const u of l.filter(Boolean)) try { const r = await fetch(u, { credentials: 'same-origin' }), b = await r.blob(); if (r.ok && b.type.startsWith('image/')) return await enData(b); } catch {}
    if (vise?.tagName === 'IMG') try { const c = document.createElement('canvas'); c.width = vise.naturalWidth; c.height = vise.naturalHeight; c.getContext('2d').drawImage(vise, 0, 0); return c.toDataURL('image/png'); } catch {}
    return null;
  }
  document.addEventListener('contextmenu', e => { vise = sous(e.clientX, e.clientY) || e.target; }, true);
  B.runtime.onMessage.addListener((m, _, rends) => {
    if (m?.muse === 'infos') { if (m.src && abs(sourceDe(vise)) !== m.src) vise = [...document.images].find(i => i.currentSrc === m.src || i.src === m.src) || vise; rends(infos(vise)); }
    else if (m?.muse === 'octets') { octets(m.grande, m.src || sourceDe(vise)).then(data => rends({ data })); return true; }
    else if (m?.muse === 'cadre') { const r = vise?.getBoundingClientRect(); if (!r) return rends(null); const x = Math.max(0, r.left), y = Math.max(0, r.top); if (hote) hote.style.display = 'none'; rends({ x, y, w: Math.min(innerWidth, r.right) - x, h: Math.min(innerHeight, r.bottom) - y, largeur: innerWidth }); }
  });
  /* épingle au survol */
  const cache = () => { if (hote) hote.style.display = 'none'; survol = null; };
  function cree() {
    hote = document.createElement('div'); hote.style.cssText = 'all:initial;position:fixed;z-index:2147483646;display:none'; const r = hote.attachShadow({ mode: 'closed' });
    bouton = document.createElement('button'); bouton.type = 'button'; bouton.title = 'Épingler dans MUSE'; bouton.setAttribute('aria-label', 'Épingler dans MUSE');
    bouton.style.cssText = 'all:unset;box-sizing:border-box;width:36px;height:36px;border-radius:50%;background:#fffefa;cursor:pointer;display:grid;place-items:center;box-shadow:0 1px 5px #0006'; bouton.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20"><path d="M10 9v8" stroke="#23211c" stroke-width="1.6" stroke-linecap="round"/><circle cx="10" cy="7" r="5" fill="#2a3bd0"/></svg>';
    bouton.addEventListener('click', e => { if (!e.isTrusted) return; e.preventDefault(); e.stopPropagation(); vise = survol; const s = abs(sourceDe(vise)); cache(); B.runtime.sendMessage({ muse: 'epingle', src: s.length < 6000 ? s : '' }).catch(() => {}); }); r.append(bouton); document.documentElement.append(hote);
  }
  document.addEventListener('mousemove', e => {
    if (!actif || cree.t) return; cree.t = setTimeout(() => cree.t = 0, 90); if (e.target === hote) return; const c = sous(e.clientX, e.clientY), r = c?.getBoundingClientRect();
    if (!c || r.width < 150 || r.height < 110 || (c.tagName !== 'IMG' && (r.width > innerWidth * .95 && r.height > innerHeight * .95))) return cache(); if (!hote) cree(); survol = c; hote.style.left = Math.max(8, r.left + 10) + 'px'; hote.style.top = Math.max(8, r.top + 10) + 'px'; hote.style.display = 'block';
  }, { passive: true }); addEventListener('scroll', cache, { passive: true, capture: true }); document.addEventListener('mouseleave', cache);
  const site = /(^|\.)adaloom\.studio$/.test(location.hostname) && location.pathname.startsWith('/muse'); const regle = v => { actif = v !== false && !site; if (!actif) cache(); };
  B.storage.local.get('survol').then(r => regle(r.survol)); B.storage.onChanged.addListener(c => { if (c.survol) regle(c.survol.newValue); });
})();
