/* Préparation des images : vignette, palette, empreinte pour les doublons et la ressemblance. */
const toile = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const enBlob = (c, q = .84, t = 'image/jpeg') => new Promise(o => c.toBlob(o, t, q));
export async function charge(blob) {
  const u = URL.createObjectURL(blob), im = new Image();
  try { im.src = u; await im.decode(); return im; } catch { throw new Error('ce fichier n’est pas une image lisible'); } finally { setTimeout(() => URL.revokeObjectURL(u), 60000); }
}
export function reduis(im, max, fond = '#fff') {
  const w = im.naturalWidth || im.width || 800, h = im.naturalHeight || im.height || 800, k = Math.min(1, max / Math.max(w, h)), c = toile(w * k, h * k), x = c.getContext('2d');
  if (fond) { x.fillStyle = fond; x.fillRect(0, 0, c.width, c.height); } x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return c;
}
export const enJpeg = async (blob, max, q = .86) => enBlob(reduis(await charge(blob), max), q);

/* couleurs, comparées dans l'espace Lab, proche de la perception */
export const deHex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const enHex = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
export function lab([r, g, b]) {
  const l = v => (v /= 255) > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92, f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const R = l(r), G = l(g), B = l(b), x = f((.4124 * R + .3576 * G + .1805 * B) / .95047), y = f(.2126 * R + .7152 * G + .0722 * B), z = f((.0193 * R + .1192 * G + .9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const ecart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function palette(im) {
  const c = reduis(im, 72), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, cases = new Map();
  for (let i = 0; i < d.length; i += 4) { const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4, v = cases.get(k) || [0, 0, 0, 0]; v[0]++; v[1] += d[i]; v[2] += d[i + 1]; v[3] += d[i + 2]; cases.set(k, v); }
  const pts = [...cases.values()].map(v => { const rgb = [v[1] / v[0], v[2] / v[0], v[3] / v[0]]; return { n: v[0], rgb, l: lab(rgb) }; }).sort((a, b) => b.n - a.n), total = pts.reduce((a, p) => a + p.n, 0);
  const tas = []; // du plus fréquent au plus rare, en réunissant les voisines ; les couleurs vives comptent davantage
  for (const p of pts) { const t = tas.find(t => ecart(t.l, p.l) < 17); if (t) { t.n += p.n; } else tas.push({ ...p }); }
  return tas.map(t => ({ ...t, s: t.n / total * (1 + Math.hypot(t.l[1], t.l[2]) / 40) })).filter(t => t.n / total > .012).sort((a, b) => b.s - a.s).slice(0, 6).map(t => [enHex(t.rgb), +(t.n / total).toFixed(3)]);
}
function empreinte(im) { // différences de gris entre voisins : résiste au redimensionnement et à la compression
  const c = toile(9, 8), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 9, 8); x.imageSmoothingQuality = 'high'; x.drawImage(reduis(im, 180), 0, 0, 9, 8);
  const d = x.getImageData(0, 0, 9, 8).data, g = i => d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; let t = '';
  for (let y = 0; y < 8; y++) { let o = 0; for (let k = 0; k < 8; k++) o = o << 1 | (g(y * 9 + k) > g(y * 9 + k + 1) ? 1 : 0); t += o.toString(16).padStart(2, '0'); } return t;
}
function allure(im) { // répartition des couleurs sur une grille 4 × 4
  const c = toile(4, 4), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 4, 4); x.imageSmoothingQuality = 'high'; x.drawImage(reduis(im, 64), 0, 0, 4, 4);
  const d = x.getImageData(0, 0, 4, 4).data, l = []; for (let i = 0; i < 64; i += 4) l.push(...lab([d[i], d[i + 1], d[i + 2]]).map(Math.round)); return l;
}
const bits = n => { let c = 0; while (n) { n &= n - 1; c++; } return c; };
export const distance = (a, b) => { if (!a || !b) return 64; let n = 0; for (let i = 0; i < 16; i += 2) n += bits(parseInt(a.substr(i, 2), 16) ^ parseInt(b.substr(i, 2), 16)); return n; };
// une image unie donne une empreinte vide : on exige aussi des couleurs proches
export const doublon = (a, b) => distance(a.empreinte, b.empreinte) <= 5 && ressemblance(a, b) < 12;
export function ressemblance(a, b) {
  if (!a.allure || !b.allure) return 999; let n = 0;
  for (let i = 0; i < 48; i += 3) n += Math.hypot((a.allure[i] - b.allure[i]) * .7, a.allure[i + 1] - b.allure[i + 1], a.allure[i + 2] - b.allure[i + 2]);
  return n / 16;
}
export async function prepare(blob) {
  const im = await charge(blob), w = im.naturalWidth || 800, h = im.naturalHeight || 800;
  if (!/^image\/(jpeg|png|gif|webp|avif|svg\+xml)$/.test(blob.type) || blob.size > 14e6) blob = await enBlob(reduis(im, 5000), .92);
  return { blob, vignette: await enBlob(reduis(im, 720), .8), infos: { w, h, type: blob.type, poids: blob.size, palette: palette(im), empreinte: empreinte(im), allure: allure(im) } };
}
