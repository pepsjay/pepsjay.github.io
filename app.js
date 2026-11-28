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

// Report link (online) and uploaded report file are stored separately.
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
];
const DEFAULT_CAP = '#a7adb4';
function hexOk(h) { return /^#[0-9a-f]{6}$/i.test(h || '') ? h : DEFAULT_CAP; }
function mix(hex, other, t) {          // blend two #rrggbb colors; t = share of `other`
  const a = parseInt(hex.slice(1), 16), b = parseInt(other.slice(1), 16);
  const ch = s => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}
// Returns an SVG string. Text is escaped, colors are validated.
function vialSvg(p) {
  const cap = hexOk(p.capColor);
  const bg = mix(cap, '#ffffff', 0.84), shadow = mix(cap, '#000000', 0.25);
  const ring = mix(cap, '#000000', 0.22), capHi = mix(cap, '#ffffff', 0.35);
  const capLine = cap.toLowerCase() === '#f4f4f4' ? '#c9ced4' : ring;
  const name = String(p.name || '').trim();
  // Fit the name on the label: one line, or two lines split near the middle for long names.
  let lines = [name];
  if (name.length > 12) {
    const breaks = [...name.matchAll(/[\s/]/g)].map(m => m.index);
    if (breaks.length) {
      const mid = name.length / 2, i = breaks.reduce((x, y) => Math.abs(y - mid) < Math.abs(x - mid) ? y : x);
      const cut = name[i] === '/' ? i + 1 : i;
      lines = [name.slice(0, cut).trim(), name.slice(cut).trim()].filter(Boolean);
    }
  }
  const longest = Math.max(...lines.map(l => l.length), 1);
  const fs = Math.max(12, Math.min(lines.length > 1 ? 22 : 28, Math.floor(126 / (longest * 0.6))));
  const lineH = fs * 1.15, y0 = 178 - (lines.length - 1) * lineH / 2;
  const text = lines.map((l, i) => {
    const fit = l.length * fs * 0.6 > 126 ? ` textLength="126" lengthAdjust="spacingAndGlyphs"` : '';
    return `<text x="200" y="${(y0 + i * lineH).toFixed(1)}" text-anchor="middle" dominant-baseline="central"
      font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-weight="700"
      font-size="${fs}" fill="#1c2330"${fit}>${esc(l)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(name)} vial">
    <rect width="400" height="300" fill="${bg}"/>
    <ellipse cx="200" cy="268" rx="92" ry="11" fill="${shadow}" opacity=".28"/>
    <rect x="128" y="92" width="144" height="178" rx="20" fill="#eef2f6" stroke="#c3cad3" stroke-width="3"/>
    <rect x="118" y="34" width="164" height="50" rx="9" fill="${cap}" stroke="${capLine}" stroke-width="2"/>
    <rect x="128" y="40" width="144" height="8" rx="4" fill="${capHi}" opacity=".55"/>
    <rect x="124" y="80" width="152" height="18" rx="4" fill="${ring}"/>
    <rect x="140" y="104" width="12" height="154" rx="6" fill="#fff" opacity=".75"/>
    <rect x="128" y="132" width="144" height="92" fill="#fff" stroke="#d9dee5" stroke-width="1.5"/>
    <rect x="128" y="132" width="144" height="7" fill="${cap}" opacity=".85"/>
    ${text}
  </svg>`;
}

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
