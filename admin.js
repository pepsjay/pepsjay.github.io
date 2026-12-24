// Admin page: saves entries + files to GitHub via the REST API, generates QR codes.
const $ = id => document.getElementById(id);
const KEY = 'pepperProductionSettings';
let S = {}; try { S = JSON.parse(sessionStorage.getItem(KEY) || '{}'); delete S.token; sessionStorage.setItem(KEY, JSON.stringify(S)); } catch {}
let current = [];        // peptide list as last loaded from GitHub
let editing = null;      // entry being edited, or null

// ---------- settings ----------
function guessBase(owner, repo) {
  if (!owner || !repo) return '';
  return repo.toLowerCase() === `${owner.toLowerCase()}.github.io`
    ? `https://${repo}/` : `https://${owner}.github.io/${repo}/`;
}
function fillSettings() {
  // Guess owner/repo from the address if we're already on GitHub Pages.
  const m = location.hostname.match(/^([^.]+)\.github\.io$/);
  const guessOwner = m ? m[1] : '';
  // /repo/admin.html → project site "repo"; /admin.html → user site "<owner>.github.io"
  const segs = location.pathname.split('/').filter(Boolean);
  const guessRepo = m ? (segs.length > 1 ? segs[0] : `${guessOwner}.github.io`) : '';
  // On other hosts (e.g. pepsjay.vercel.app) default to this site's repo and use this address for QR codes.
  const onPages = !!m;
  $('s_owner').value = S.owner || guessOwner || 'pepsjay';
  $('s_repo').value = S.repo || guessRepo || 'pepsjay.github.io';
  $('s_branch').value = 'main'; $('s_branch').readOnly = true;
  $('s_base').value = S.base || (onPages ? guessBase($('s_owner').value, $('s_repo').value) : location.origin + '/');
  $('s_token').value = S.token || '';
  if (!S.token) $('settingsBox').open = true;
}
function readSettings() {
  S = {
    owner: $('s_owner').value.trim(),
    repo: $('s_repo').value.trim(),
    branch: 'main',
    token: $('s_token').value.trim(),
    base: $('s_base').value.trim(),
  };
  if (!S.base) S.base = guessBase(S.owner, S.repo);
  if (S.base && !S.base.endsWith('/')) S.base += '/';
  $('s_base').value = S.base;
}
['s_owner', 's_repo'].forEach(id => $(id).addEventListener('change', () => {
  if (!S.base) $('s_base').value = guessBase($('s_owner').value.trim(), $('s_repo').value.trim());
}));
$('saveSettings').onclick = () => {
  readSettings();
  const {token,...safeSettings}=S;
  sessionStorage.setItem(KEY, JSON.stringify(safeSettings));
  status('settingsStatus', 'ok', 'Settings saved. Token retained only until this page closes or reloads.');
  refreshList();
};
$('testSettings').onclick = async () => {
  readSettings();
  try {
    const r = await api(`https://api.github.com/repos/${S.owner}/${S.repo}`);
    if (!r.ok) throw new Error(await errText(r));
    const j = await r.json();
    if (!j.permissions?.push) throw new Error('Token can read the repo but cannot write. Give it Contents: Read and write.');
    status('settingsStatus', 'ok', `Connected to ${j.full_name}. Remember to tap “Save settings”.`);
  } catch (e) { status('settingsStatus', 'err', e.message); }
};

// ---------- GitHub API ----------
function api(url, opts = {}) {
  return fetch(url, {
    ...opts,
    headers: {
      Authorization: `Bearer ${S.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}
const contentsUrl = path => `https://api.github.com/repos/${S.owner}/${S.repo}/contents/${path}`;
async function errText(r) {
  let msg = `${r.status} ${r.statusText}`;
  try { const j = await r.json(); if (j.message) msg += ` – ${j.message}`; } catch {}
  if (r.status === 401) msg += ' (token is wrong or expired)';
  if (r.status === 404) msg += ' (check username/repo, and that the token has access to this repo)';
  return msg;
}
function b64FromBytes(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const b64FromText = t => b64FromBytes(new TextEncoder().encode(t));
const textFromB64 = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), c => c.charCodeAt(0)));

async function getData() {
  const r = await api(contentsUrl('data/peptides.json') + `?ref=${encodeURIComponent(S.branch)}&t=${Date.now()}`);
  if (r.status === 404) return { list: [], sha: null };
  if (!r.ok) throw new Error('Could not read data: ' + await errText(r));
  const j = await r.json();
  const text = textFromB64(j.content || '');
  return { list: text.trim() ? JSON.parse(text) : [], sha: j.sha };
}
async function putFile(path, b64, message, sha) {
  const r = await api(contentsUrl(path), {
    method: 'PUT',
    body: JSON.stringify({ message, content: b64, branch: S.branch, ...(sha ? { sha } : {}) }),
  });
  if (!r.ok) { const e = new Error(await errText(r)); e.status = r.status; throw e; }
  return r.json();
}
// Read-modify-write peptides.json, retrying once if someone else changed it meanwhile.
async function saveData(mutate, message) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { list, sha } = await getData();
    const next = mutate(list).map(p=>{const n={...p};for(const k of Object.keys(n))if(/^report(?:Url|File)(?:[23])?$/.test(k)||['batch','seller','sellerLink','sellerWebsite','sellerContact','pricePaid','vialCount','sellerPlatforms','reportAvailability'].includes(k))delete n[k];return n;});
    try {
      await putFile('data/peptides.json', b64FromText(JSON.stringify(next, null, 2) + '\n'), message, sha);
      return next;
    } catch (e) { if (e.status !== 409 && e.status !== 422 || attempt) throw e; }
  }
}

// ---------- files ----------
// Shrinks photos to max 1600px JPEG so the repo and pages stay fast.
function resizeImage(file, max = 1600, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? resolve(b) : reject(new Error('Could not process image')), 'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Could not read image "${file.name}" (HEIC photos: switch your camera to "Most Compatible" or pick a JPEG)`)); };
    img.src = url;
  });
}
async function uploadBlob(blob, path, message) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length > 25 * 1024 * 1024) throw new Error('File is too large (max ~25 MB).');
  await putFile(path, b64FromBytes(bytes), message);
  return path;
}
function slugify(s) {
  return s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 40) || 'peptide';
}

// ---------- platform metadata ----------
const platformButtons = [...document.querySelectorAll('#platforms button')];
function setPlatforms(values=[]){for(const b of platformButtons){const on=values.includes(b.dataset.platform);b.setAttribute('aria-pressed',String(on));b.classList.toggle('selected',on)}}
for(const b of platformButtons)b.onclick=()=>{const on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));b.classList.toggle('selected',on)};
const chosenPlatforms=()=>platformButtons.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.dataset.platform);
function websiteOf(p){return p.sellerWebsite??(isWebLink(p.sellerLink)?p.sellerLink:'')}
function sellerNotesOf(p){return p.sellerContact??(isWebLink(p.sellerLink)?'':p.sellerLink||'')}
// ---------- form ----------
$('form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!S.token || !S.owner || !S.repo) { status('formStatus', 'err', 'Open “Connection settings” and save them first.'); $('settingsBox').open = true; return; }
  const btn = $('submitBtn');
  btn.disabled = true;
  try {
    await PJReports.member();
    const name = $('f_name').value.trim();
    const id = editing ? editing.id : `${slugify(name)}-${Date.now().toString(36).slice(-5)}`;
    const stamp = Date.now().toString(36);
    const images = editing ? [...(editing.images || [])] : [];

    for (const [i, input] of [[0, 'f_img1'], [1, 'f_img2']]) {
      const f = $(input).files[0];
      if (!f) continue;
      status('formStatus', 'info', `Uploading image ${i + 1}…`);
      const blob = await resizeImage(f);
      images[i] = await uploadBlob(blob, `images/${id}-${i + 1}-${stamp}.jpg`, `Image ${i + 1} for ${name}`);
    }

    // Keep each report link and its independent attachment.
    const reportFields = {};
    const pendingReports = [];
    for (const n of [1,2,3]) {
      const s=n===1?'':String(n), url=$('f_report'+s).value.trim(), f=$('f_reportFile'+s).files[0];
      if(url && !isWebLink(url)) throw Error('Lab COA '+n+' must be an HTTP or HTTPS link.');
      reportFields['reportUrl'+s]=url;
      reportFields['reportFile'+s]=editing && !$('f_removeFile'+s)?.checked ? (n===1?reportFileOf(editing):editing['reportFile'+s]||'') : '';
      if(f){
        if(f.size>25*1024*1024)throw Error('Lab COA '+n+' exceeds 25 MB.');
        const types={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/bmp':'bmp','image/tiff':'tiff','image/avif':'avif','image/heic':'heic','image/heif':'heif'};
        const ext=types[f.type];
        if(!ext)throw Error('Lab COA '+n+': choose a PDF or supported image (JPEG, PNG, WebP, GIF, BMP, TIFF, AVIF, HEIC or HEIF).');
        pendingReports.push({n,s,f,ext});
      }
    }
    for(const {n,s,f,ext} of pendingReports){
      status('formStatus','info','Uploading Lab COA '+n+' upload…');
      const fd=new FormData();fd.append('peptide_id',id);fd.append('report_number',String(n));fd.append('file',f);reportFields['reportFile'+s]=(await PJReports.admin(S.token,fd)).storage_path;
    }

    const privateRows=[1,2,3].map(n=>{const s=n===1?'':String(n);return {report_number:n,online_url:reportFields['reportUrl'+s]||'',storage_path:reportFields['reportFile'+s]||''}});
    await PJReports.admin(S.token,{peptide_id:id,reports:privateRows});
    await PJReports.admin(S.token,{action:'seller',peptide_id:id,seller_name:$('f_seller').value.trim(),batch_number:$('f_batch').value.trim(),seller_website:$('f_sellerWebsite').value.trim(),seller_contact:$('f_sellerLink').value.trim()});
    const entry = {
      ...(editing || {}),
      id, name,
      code: editing?.code || newCode(current),
      sellerPlatforms: chosenPlatforms(),
      endotoxin: $('f_endotoxin').value.trim(),
      capColor: $('f_cap').value,
      collarColor: $('f_collar').value || '',
      mass: $('f_mass').value.trim(),
      purity: $('f_purity').value.trim(),
      pricePaid: $('f_price').value.trim(),
      vialCount: $('f_vials').value.trim() || '10',
      reportAvailability: privateRows.map(r=>({n:r.report_number,link:!!r.online_url,file:!!r.storage_path})),
      images: images.filter(Boolean),
      created: editing?.created || new Date().toISOString(),
      ...(editing ? { updated: new Date().toISOString() } : {}),
    };

    await PJReports.admin(S.token,{action:'catalog_metadata',peptide_id:id,metadata:Object.fromEntries(['pricePaid','vialCount','sellerPlatforms','reportAvailability'].map(k=>[k,entry[k]]))});
    status('formStatus', 'info', 'Saving page…');
    current = await saveData(list => {
      const i = list.findIndex(p => p.id === id);
      if (i >= 0) list[i] = {...list[i], ...entry}; else list.push(entry);
      return list;
    }, `${editing ? 'Update' : 'Add'} ${name}`);

    status('formStatus', 'ok', `Saved! The page goes live in about 1 minute. Your QR code is below.`);
    showQR({...entry,seller:$('f_seller').value.trim(),batch:$('f_batch').value.trim()});
    resetForm();
    await refreshList();
  } catch (err) {
    status('formStatus', 'err', 'Error: ' + err.message);
  } finally { btn.disabled = false; }
});

function resetForm() {
  editing = null;
  $('form').reset(); setPlatforms();
  $('f_id').value = '';
  $('f_vials').value = '10';
  updatePerVial();
  for(const s of ['', '2', '3']) $('curFile'+s).innerHTML = '';
  setCollar(''); closeCollar(); setCap(DEFAULT_CAP);
  $('formTitle').textContent = 'Add a peptide';
  $('submitBtn').textContent = 'Save peptide page';
  $('cancelEdit').style.display = 'none';
  $('editHint').style.display = 'none';
}
$('cancelEdit').onclick = () => { resetForm(); $('formStatus').className = 'status'; };

async function startEdit(id) {
  const source = current.find(x => x.id === id);
  if (!source) return;
  let p={...source};
  try{const seller=await PJReports.seller(id);p.seller=seller.seller_name;p.batch=seller.batch_number;p.sellerWebsite=seller.seller_website;p.sellerContact=seller.seller_contact;for(const r of await PJReports.get(id)){const s=r.report_number===1?'':String(r.report_number);p['reportUrl'+s]=r.online_url;p['reportFile'+s]=r.storage_path;}}catch(e){status('formStatus','err',e.message+' Use Sign-In, then return here.');return;}
  editing = p;
  $('f_name').value = p.name || '';
  $('f_seller').value = p.seller || '';
  $('f_sellerLink').value = sellerNotesOf(p); $('f_sellerWebsite').value = websiteOf(p); setPlatforms(Array.isArray(p.sellerPlatforms)?p.sellerPlatforms:[]); $('f_endotoxin').value = p.endotoxin || ''; $('f_report2').value=p.reportUrl2||''; $('f_report3').value=p.reportUrl3||'';
  $('f_batch').value = p.batch || '';
  setCollar(p.collarColor || ''); setCap(p.capColor || DEFAULT_CAP);
  $('f_mass').value = p.mass || '';
  $('f_purity').value = p.purity || '';
  $('f_price').value = p.pricePaid || '';
  $('f_vials').value = p.vialCount || '10';
  updatePerVial();
  $('f_report').value = reportLinkOf(p);
  for(const n of [1,2,3]){
    const s=n===1?'':String(n),file=n===1?reportFileOf(p):p['reportFile'+s]||'';
    $('f_reportFile'+s).value='';
    $('curFile'+s).innerHTML=file?`Current record: <button type="button" class="btn small secondary" data-private-view="${n}">View private record</button><label class="remove-report"><input type="checkbox" id="f_removeFile${s}"> Remove this record</label>`:'';
  }
  for(const el of document.querySelectorAll('[data-private-view]'))el.onclick=async()=>{try{await PJReports.open(p.id,+el.dataset.privateView,'file')}catch(e){status('formStatus','err',e.message)}};
  $('formTitle').textContent = `Edit: ${p.name}`;
  $('submitBtn').textContent = 'Save changes';
  $('cancelEdit').style.display = '';
  $('editHint').style.display = '';
  $('formTitle').scrollIntoView({ behavior: 'smooth' });
}

async function del(id) {
  const p = current.find(x => x.id === id);
  if (!p || !confirm(`Delete “${p.name}”? Its QR code will stop working.`)) return;
  try {
    current = await saveData(list => list.filter(x => x.id !== id), `Delete ${p.name}`);
    renderRows();
  } catch (e) { alert('Error: ' + e.message); }
}

// ---------- QR ----------
// Short link: https://you.github.io/repo/?k3x9  (index.html forwards it to the full page).
function siteBase() { return S.base || guessBase(S.owner, S.repo); }
function pageUrl(p) {
  return p.code ? `${siteBase()}?${p.code}` : `${siteBase()}peptide.html?id=${encodeURIComponent(p.id)}`;
}
// 4 lowercase letters/digits, skipping look-alikes (0/o, 1/l/i). ~700k combinations.
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
function newCode(list) {
  const used = new Set(list.map(p => p.code).filter(Boolean));
  let c;
  do { c = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''); }
  while (used.has(c));
  return c;
}
function showQR(p) {
  const url = pageUrl(p);
  const qr = makeQR(url);
  const n = qr.getModuleCount();
  $('qrImg').src = qr.createDataURL(8, 2);
  $('qrName').textContent = p.name + (p.seller ? ` · ${p.seller}` : '');
  $('qrUrl').textContent = url;
  const ok = n <= 25;
  $('qrInfo').innerHTML = `${n}×${n} squares · ${url.length} characters ` + (ok
    ? '<span class="pill">vial-friendly</span>'
    : `<span class="pill low">bigger than ideal</span><br>A shorter username or repo name gives a simpler code (25×25 fits links up to 32 characters).`);
  if (!p.code) $('qrInfo').innerHTML += '<br>This older entry uses a long link. Tap Edit → Save once to give it a short code.';
  $('qrCard').style.display = '';

  const vial = vialLabelCanvas(p, qr);
  $('qrVial').href = vial.toDataURL('image/png');
  $('qrVial').download = `${p.code || p.id}-vial.png`;
  const full = fullLabelCanvas(p, qr);
  $('qrDownload').href = full.toDataURL('image/png');
  $('qrDownload').download = `${p.code || p.id}-label.png`;
  $('qrCard').scrollIntoView({ behavior: 'smooth' });
}

// ---------- list ----------
// Start a new entry for the same peptide (new seller/batch), keeping the name and mass.
function addSellerFor(id) {
  const p = current.find(x => x.id === id);
  if (!p) return;
  resetForm();
  $('f_name').value = p.name || '';
  $('f_mass').value = p.mass || '';
  setCollar(p.collarColor || ''); setCap(p.capColor || DEFAULT_CAP);
  $('formTitle').textContent = `Add another source for ${p.name}`;
  $('f_seller').focus();
  $('formTitle').scrollIntoView({ behavior: 'smooth' });
}
function renderRows() {
  $('nameList').innerHTML = [...new Map(current.map(p => [nameKey(p.name), p.name])).values()]
    .map(n => `<option value="${esc(n)}">`).join('');
  const rows = $('rows');
  if (!current.length) { rows.innerHTML = '<tr><td class="muted">No peptides yet.</td></tr>'; return; }
  rows.innerHTML = [...current].sort((a, b) => (b.created || '').localeCompare(a.created || '')).map(p => `
    <tr>
      <td><a href="peptide.html?id=${encodeURIComponent(p.id)}"><b>${esc(p.name)}</b></a><br>
        <span class="muted">${p.seller?esc(p.seller):'🔒 Seller private'}${p.batch ? ' · Batch ' + esc(p.batch) : ''}${p.mass ? ' · ' + esc(p.mass) : ''}${p.purity ? ' · ' + esc(p.purity) + '%' : ''}</span></td>
      <td class="actions">
        <button class="btn small secondary" data-qr="${esc(p.id)}">QR</button>
        <button class="btn small secondary" data-copy="${esc(p.id)}" title="New entry for the same peptide">+ Seller</button>
        <button class="btn small secondary" data-edit="${esc(p.id)}">Edit</button>
        <button class="btn small danger" data-del="${esc(p.id)}">Delete</button>
      </td>
    </tr>`).join('');
}
$('rows').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.qr) showQR(current.find(p => p.id === b.dataset.qr));
  if (b.dataset.edit) startEdit(b.dataset.edit);
  if (b.dataset.del) del(b.dataset.del);
  if (b.dataset.copy) addSellerFor(b.dataset.copy);
});
async function refreshList() {
  try {
    // Read straight from GitHub when connected (always fresh); otherwise from the published site.
    current = S.token ? (await getData()).list : await loadPeptides();
  } catch (e) { current = await loadPeptides(); }
  try{const [names,batches,metadata]=await Promise.all([PJReports.sellerNames(),PJReports.batchNumbers(),PJReports.catalogMetadata()]);current=current.map(p=>({...p,...metadata[p.id],seller:names[p.id]||'',batch:batches[p.id]||''}));}catch{current=current.map(({seller,batch,...p})=>p);}
  renderRows();
}

function status(id, kind, msg) { const el = $(id); el.className = `status show ${kind}`; el.textContent = msg; }

// ---------- price per vial ----------
function updatePerVial() {
  const price = parseFloat($('f_price').value), n = parseInt($('f_vials').value, 10);
  $('perVial').textContent = price > 0 && n > 0 ? `$${(price / n).toFixed(2)} per vial` : '';
}
$('f_price').addEventListener('input', updatePerVial);
$('f_vials').addEventListener('input', updatePerVial);

// ---------- cap color picker ----------
function setCap(hex) {
  hex = hexOk(hex);
  $('f_cap').value = hex;
  const named = CAP_COLORS.find(([, h]) => h.toLowerCase() === hex.toLowerCase());
  $('capName').textContent = named ? `(${named[0]})` : `(custom ${hex})`;
  $('swatches').querySelectorAll('.swatch').forEach(b => {const on=b.dataset.hex.toLowerCase()===hex.toLowerCase();b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});
  $('capCustom').value = hex;
  renderVialPreview();
}
$('swatches').innerHTML = CAP_COLORS.map(([n, h]) =>
  `<button type="button" class="swatch" data-hex="${h}" title="${n}" aria-label="${n}" aria-pressed="false" style="background:${h}"></button>`).join('') +
  `<label class="custom-cap-label">Custom color <input type="color" id="capCustom" title="Custom color" aria-label="Custom color"></label>`;
$('swatches').addEventListener('click', e => { const b = e.target.closest('.swatch'); if (b) setCap(b.dataset.hex); });
$('capCustom').addEventListener('input', e => setCap(e.target.value));
$('f_name').addEventListener('input', () => setCap($('f_cap').value));
const COLLAR_COLORS=[['Silver',''],['Gold','#d4af37'],['Rose gold','#b76e79'],['Copper','#b87333'],['Bronze','#a87942'],['Gunmetal','#535b65'],['Black','#22252a'],['Titanium','#888b93'],['Red','#b82032'],['Blue','#2458a0'],['Teal','#0f766e'],['Green','#39804b'],['Purple','#7952a2'],['Pink','#d477a2'],...CAP_COLORS.filter(([n,h])=>!['Silver','Gold','Copper','Bronze','Black','Red','Blue','Teal','Green','Purple','Pink'].includes(n))];
function renderVialPreview(){ $('capPreview').innerHTML=vialSvg({name:$('f_name').value||'Peptide',capColor:$('f_cap').value,collarColor:$('f_collar').value}); }
function setCollar(hex){hex=/^#[0-9a-f]{6}$/i.test(hex||'')?hex.toLowerCase():'';$('f_collar').value=hex;const named=COLLAR_COLORS.find(([,h])=>h.toLowerCase()===hex);$('collarName').textContent=named?'('+named[0]+')':'(custom '+hex+')';for(const b of $('collarSwatches').querySelectorAll('button')){const on=b.dataset.hex.toLowerCase()===hex;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))}if(hex)$('collarCustom').value=hex;renderVialPreview()}
function closeCollar(){$('collarOptions').hidden=true;$('collarToggle').setAttribute('aria-expanded','false');$('collarToggle').textContent='Change collar color'}
$('collarSwatches').innerHTML=COLLAR_COLORS.map(([n,h])=>`<button type="button" class="swatch" data-hex="${h}" title="${n}" aria-label="${n}" aria-pressed="false" style="background:linear-gradient(110deg,#ffffff80,${h||'#a7adb4'} 48%,#ffffff80),${h||'#a7adb4'}"></button>`).join('');
$('collarSwatches').onclick=e=>{const b=e.target.closest('button[data-hex]');if(b)setCollar(b.dataset.hex)};
$('collarCustom').oninput=e=>setCollar(e.target.value);
$('collarReset').onclick=()=>setCollar('');
$('collarToggle').onclick=()=>{if(!$('collarOptions').hidden){closeCollar();return}$('collarOptions').hidden=false;$('collarToggle').setAttribute('aria-expanded','true');$('collarToggle').textContent='Hide collar colors'};
setCollar('');
setCap(DEFAULT_CAP);

fillSettings();
refreshList();
