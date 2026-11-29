// Shared helpers for the public pages.
const DATA_URL = 'data/peptides.json';

async function loadPeptides() {
  const r = await fetch(DATA_URL + '?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) return [];
  try { return await r.json(); } catch { return []; }
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Only allow http(s) links or relative paths inside this site.
function safeUrl(u) {
  if (!u) return '';
  try {
    const x = new URL(u, location.href);
    return ['http:', 'https:'].includes(x.protocol) ? x.href : '';
  } catch { return ''; }
}

// Seller contact: link it if it's a website or email; otherwise show as text.
function contactHtml(v) {
  if (!v) return '—';
  const t = v.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return `<a href="mailto:${esc(t)}">${esc(t)}</a>`;
  const url = /^https?:\/\//i.test(t) ? t : (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) ? 'https://' + t : '');
  const safe = url && safeUrl(url);
  return safe ? `<a href="${esc(safe)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
}

// Report link (online) and Uploaded Lab COA file are stored separately.
// Older entries kept an uploaded file path in reportUrl.
const isWebLink = u => /^https?:\/\//i.test(String(u || ''));
function reportLinkOf(p) { return isWebLink(p.reportUrl) ? p.reportUrl : ''; }
function reportFileOf(p) { return p.reportFile || (p.reportUrl && !isWebLink(p.reportUrl) ? p.reportUrl : ''); }
const isPdf = u => /\.pdf($|[?#])/i.test(String(u || ''));

function purityPill(p) {
  if (p === '' || p == null) return '';
  const n = parseFloat(p);
  const low = !isNaN(n) && n < 98;
  return `<span class="pill${low ? ' low' : ''}">${esc(p)}% pure</span>`;
}

// ---------- Vial picture (3 ml vial with the entry's cap color and name) ----------
const CAP_COLORS = [
  ['Red', '#c62828'], ['Orange', '#ef6c00'], ['Yellow', '#f9c80e'], ['Green', '#2e7d32'],
  ['Teal', '#0f766e'], ['Blue', '#1e5bb8'], ['Purple', '#6a3fb5'], ['Pink', '#e05297'],
  ['White', '#f4f4f4'], ['Silver', '#a7adb4'], ['Gold', '#c9a227'], ['Black', '#1f2328'],
  ["Burgundy","#800020"],
  ["Maroon","#5b1725"],
  ["Coral","#ff6f61"],
  ["Salmon","#fa8072"],
  ["Peach","#ffcba4"],
  ["Amber","#ffbf00"],
  ["Lemon","#fff44f"],
  ["Lime","#a4d233"],
  ["Mint","#98e2ba"],
  ["Sage","#9caf88"],
  ["Olive","#808000"],
  ["Forest Green","#14532d"],
  ["Turquoise","#40e0d0"],
  ["Aqua","#00bcd4"],
  ["Sky Blue","#87ceeb"],
  ["Baby Blue","#b5d9f5"],
  ["Royal Blue","#4169e1"],
  ["Navy","#172554"],
  ["Indigo","#4338ca"],
  ["Lavender","#c4b5fd"],
  ["Lilac","#c8a2c8"],
  ["Magenta","#c2188b"],
  ["Hot Pink","#ff1493"],
  ["Rose","#d67b91"],
  ["Blush","#f4c2c2"],
  ["Cream","#fff2d5"],
  ["Beige","#d9c5a5"],
  ["Copper","#b87333"],
  ["Bronze","#9c7043"],
  ["Brown","#795548"],
  ["Gray","#808080"],
  ["Charcoal","#41464d"],
  ["Slate","#64748b"],
  ["Pearl","#e7e5e4"],
  ["Clear / Frosted (approx.)","#e1edf0"],
];
const DEFAULT_CAP = '#a7adb4';
function hexOk(h) { return /^#[0-9a-f]{6}$/i.test(h || '') ? h : DEFAULT_CAP; }
function mix(hex, other, t) {          // blend two #rrggbb colors; t = share of `other`
  const a = parseInt(hex.slice(1), 16), b = parseInt(other.slice(1), 16);
  const ch = s => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}
// Returns an SVG string. Text is escaped, colors are validated.
function vialSvg(p) { return pepperVial(p); }

// ---------- QR labels (shared by the peptide page and the admin page) ----------
function makeQR(url) {
  const qr = qrcode(0, 'L');   // low error correction = fewest squares; fine on a clean printed label
  qr.addData(url);
  qr.make();
  return qr;
}
function drawQR(g, qr, x, y, size) {
  const n = qr.getModuleCount(), m = size / n;
  g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++)
    if (qr.isDark(r, c)) g.fillRect(Math.floor(x + c * m), Math.floor(y + r * m), Math.ceil(m), Math.ceil(m));
}
// Vial label: QR + short code in big letters, small margin. Print about 12–15 mm wide.
function vialLabelCanvas(p, qr) {
  const M = 24, n = qr.getModuleCount(), q = 2, side = (n + 2 * q) * M, textH = Math.round(M * 4.5);
  const c = document.createElement('canvas');
  c.width = side; c.height = side + textH;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  drawQR(g, qr, q * M, q * M, n * M);
  g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${Math.round(M * 2.6)}px system-ui, sans-serif`;
  g.fillText(p.code ? p.code.toUpperCase() : p.name, side / 2, side + textH / 2 - M * 0.6, side - M * 2);
  return c;
}
// Full label with name and details, for boxes or bags.
function fullLabelCanvas(p, qr) {
  const W = 720, pad = 40, c = document.createElement('canvas');
  c.width = W; c.height = W + 130;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  drawQR(g, qr, pad, pad, W - 2 * pad);
  g.fillStyle = '#111'; g.textAlign = 'center';
  g.font = 'bold 40px system-ui, sans-serif';
  g.fillText(p.name, W / 2, W + 25, W - 40);
  g.font = '28px system-ui, sans-serif';
  g.fillText([p.code?.toUpperCase(), p.seller, p.batch ? 'Batch ' + p.batch : '', p.mass, p.purity ? p.purity + '%' : ''].filter(Boolean).join(' · '), W / 2, W + 75, W - 40);
  return c;
}
// Save an image: share sheet on phones (→ "Save Image" to Photos), download elsewhere.
async function saveCanvas(canvas, filename) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], filename, { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return;
    }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// Groups entries for the same peptide (case/spacing-insensitive).
const nameKey = s => String(s || '').toLowerCase().replace(/[\s_-]+/g, '');

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? esc(iso) : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
