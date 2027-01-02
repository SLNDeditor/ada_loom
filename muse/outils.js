export const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
// h('div.classe', {attributs}, enfants…)
export function h(quoi, a = {}, ...enfants) {
  if (typeof a !== 'object' || a === null || a instanceof Node || Array.isArray(a)) { enfants.unshift(a); a = {}; }
  const [tag, ...cl] = quoi.split('.'), e = document.createElement(tag || 'div'); if (cl.length) e.className = cl.join(' ');
  for (const [k, v] of Object.entries(a)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
    else if (k in e && !/^(list|form|type|role)$/.test(k) && !k.startsWith('aria')) e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat(9).filter(x => x != null && x !== false).map(x => typeof x === 'string' ? x.replace(/« /g, '«\u00a0').replace(/ ([»:;?!])/g, '\u00a0$1') : x)); return e;
}
export const plat = s => (s || '').replace(/[łŁ]/g, 'l').replace(/œ/g, 'oe').replace(/’/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const web = u => /^https?:\/\//i.test(u || '') ? u : '';
export const hote = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const jour = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const nb = (n, un, des = un + 's') => n.toLocaleString('fr-FR') + ' ' + (n > 1 ? des : un);
export const grandis = t => { if (!CSS.supports('field-sizing', 'content')) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; } };
export const trait = (d, t = 20) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('viewBox', '0 0 20 20'); e.setAttribute('width', t); e.setAttribute('height', t); e.setAttribute('aria-hidden', 'true'); e.innerHTML = `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`; return e; };
export const fichierSur = (t, ext) => (plat(t).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'muse') + ext;
export function telecharge(nom, data) { const a = h('a', { href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data])), download: nom }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

/* archives zip, sans compression (les images le sont déjà) */
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc = u => { let c = -1; for (let i = 0; i < u.length; i++) c = TABLE[(c ^ u[i]) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; };
const champs = (...l) => { const o = new DataView(new ArrayBuffer(l.reduce((a, [n]) => a + n, 0))); let i = 0; for (const [n, v] of l) { n === 2 ? o.setUint16(i, v, true) : o.setUint32(i, v, true); i += n; } return new Uint8Array(o.buffer); };
export function zip(fichiers) { // [[nom, Uint8Array]]
  const corps = [], index = []; let pos = 0, taille = 0;
  for (const [nom, u] of fichiers) {
    const n = new TextEncoder().encode(nom), c = crc(u), commun = [[2, 0x800], [2, 0], [2, 0], [2, 0x5c21], [4, c], [4, u.length], [4, u.length], [2, n.length], [2, 0]];
    corps.push(champs([4, 0x04034b50], [2, 20], ...commun), n, u);
    const e = champs([4, 0x02014b50], [2, 20], [2, 20], ...commun, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]); index.push(e, n); taille += e.length + n.length; pos += 30 + n.length + u.length;
  }
  return new Blob([...corps, ...index, champs([4, 0x06054b50], [2, 0], [2, 0], [2, fichiers.length], [2, fichiers.length], [4, taille], [4, pos], [2, 0])], { type: 'application/zip' });
}
export async function dezip(blob) {
  const u = new Uint8Array(await blob.arrayBuffer()), v = new DataView(u.buffer), o = new Map(); let f = u.length - 22;
  while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--; if (f < 0) throw new Error('ce fichier n’est pas une sauvegarde MUSE');
  let p = v.getUint32(f + 16, true);
  for (let i = v.getUint16(f + 10, true); i--;) {
    const mode = v.getUint16(p + 10, true), t = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), d = v.getUint32(p + 42, true), nom = new TextDecoder().decode(u.subarray(p + 46, p + 46 + n));
    const a = d + 30 + v.getUint16(d + 26, true) + v.getUint16(d + 28, true); let x = u.subarray(a, a + t);
    if (mode === 8) x = new Uint8Array(await new Response(new Blob([x]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    o.set(nom, x); p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  } return o;
}
/* un PDF d'une page portant une image JPEG */
export function pdf(jpeg, w, hh) {
  const k = Math.min(1, 14000 / Math.max(w, hh)), L = (w * k).toFixed(2), H = (hh * k).toFixed(2), px = champsJpeg(jpeg), e = new TextEncoder(), m = [], pos = []; let n = 0;
  const met = x => { const u = typeof x === 'string' ? e.encode(x) : x; m.push(u); n += u.length; }, obj = (i, ...l) => { pos[i] = n; met(i + ' 0 obj\n'); l.forEach(met); met('\nendobj\n'); };
  met('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${L} ${H}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>`);
  obj(4, `<</Type/XObject/Subtype/Image/Width ${px[0]}/Height ${px[1]}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>stream\n`, jpeg, '\nendstream');
  const c = `q ${L} 0 0 ${H} 0 0 cm /I Do Q`; obj(5, `<</Length ${c.length}>>stream\n${c}\nendstream`);
  const x = n; met('xref\n0 6\n0000000000 65535 f \n' + pos.slice(1).map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(m, { type: 'application/pdf' });
}
function champsJpeg(u) { for (let i = 2; i < u.length;) { const c = u[i + 1]; if (c >= 0xc0 && c <= 0xc2) return [u[i + 7] << 8 | u[i + 8], u[i + 5] << 8 | u[i + 6]]; i += 2 + (u[i + 2] << 8 | u[i + 3]); } return [1, 1]; }
