// 사무도구: PDF 병합 · 페이지 추출 · PDF 용량 줄이기 · 이미지 압축. 모든 처리는 이 브라우저 안에서만 한다(파일을 서버로 보내지 않음).
// 필요: /vendor/pdf-lib.min.js (UMD, window.PDFLib), /vendor/pdf.mjs + /vendor/pdf.worker.mjs (pdf.js)

let libPromise = null, pdfjsPromise = null;
function pdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  return libPromise ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = './vendor/pdf-lib.min.js';
    s.onload = () => window.PDFLib ? ok(window.PDFLib) : no(new Error('pdf-lib을 불러오지 못했습니다.'));
    s.onerror = () => { libPromise = null; no(new Error('pdf-lib을 불러오지 못했습니다.')); };
    document.head.append(s);
  });
}
function pdfjs() {
  return pdfjsPromise ||= import('./vendor/pdf.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.mjs'; return m; })
    .catch(e => { pdfjsPromise = null; throw new Error('pdf.js를 불러오지 못했습니다.'); });
}

const CSS = `
.office { --navy:#1b2440; --soft:#5d6680; --line:#e2e5ee; --pt:#5046dd; --pt-bg:#efeefd; --bad:#c0362c;
  width:100%; box-sizing:border-box; padding:24px clamp(12px,3vw,32px) 48px; background:var(--surface,#fff); color:var(--navy);
  font:15px/1.55 "Noto Sans KR Variable","Noto Sans KR","맑은 고딕","Apple SD Gothic Neo",sans-serif; }
.office *, .office *::before, .office *::after { box-sizing:border-box; }
.office h2 { margin:0 0 4px; font-size:22px; }
.office .lead { margin:0 0 20px; color:var(--soft); }
.office .tabs { display:flex; gap:6px; flex-wrap:wrap; margin-bottom:16px; }
.office .tab { border:1px solid var(--line); background:var(--surface,#fff); color:var(--navy); padding:8px 14px; border-radius:999px; cursor:pointer; font:inherit; }
.office .tab[aria-selected="true"] { background:var(--pt); border-color:var(--pt); color:#fff; }
.office .card { border:1px solid var(--line); border-radius:14px; padding:18px; max-width:880px; }
.office .card h3 { margin:0 0 4px; font-size:17px; }
.office .card .desc { margin:0 0 14px; color:var(--soft); font-size:14px; }
.office .drop { border:2px dashed var(--line); border-radius:12px; padding:22px 14px; text-align:center; color:var(--soft); cursor:pointer; transition:.15s; }
.office .drop:hover, .office .drop.over { border-color:var(--pt); background:var(--pt-bg); color:var(--pt); }
.office .drop b { color:var(--pt); }
.office .files { list-style:none; margin:12px 0 0; padding:0; }
.office .files li { display:flex; align-items:center; gap:8px; padding:8px 0; border-top:1px solid var(--line); font-size:14px; }
.office .files li:first-child { border-top:0; }
.office .files .name { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.office .files .meta { color:var(--soft); white-space:nowrap; }
.office .mini { border:1px solid var(--line); background:var(--surface,#fff); color:var(--navy); border-radius:8px; padding:3px 9px; cursor:pointer; font:inherit; font-size:13px; }
.office .mini:disabled { opacity:.35; cursor:default; }
.office .row { display:flex; flex-wrap:wrap; gap:12px; align-items:end; margin-top:14px; }
.office .row label { display:flex; flex-direction:column; gap:4px; font-size:13px; color:var(--soft); }
.office .row input, .office .row select { font:inherit; color:var(--navy); padding:7px 10px; border:1px solid var(--line); border-radius:8px; min-width:120px; background:var(--surface,#fff); }
.office .go { background:var(--pt); color:#fff; border:0; border-radius:10px; padding:10px 18px; font:inherit; font-weight:600; cursor:pointer; }
.office .go:disabled { opacity:.4; cursor:default; }
.office .warn { margin:12px 0 0; padding:10px 12px; border-radius:10px; background:#fff6e5; color:#7a4b00; font-size:13.5px; }
.office .msg { margin:12px 0 0; font-size:14px; min-height:1.4em; }
.office .msg.err { color:var(--bad); }
.office .msg a { color:var(--pt); font-weight:600; }
.office progress { width:100%; height:8px; margin-top:10px; accent-color:var(--pt); }
.office .note { margin-top:18px; color:var(--soft); font-size:13px; }
@media (max-width:600px) { .office .card { padding:14px; } .office .row > * { flex:1 1 100%; } .office .go { width:100%; } .office .tab { flex:1 1 auto; } }
`;

const TOOLS = [
  { id: 'merge', name: 'PDF 합치기', desc: '여러 PDF를 순서대로 하나로 합칩니다. 순서는 ↑↓로 바꿉니다.', accept: 'application/pdf,.pdf', multi: true },
  { id: 'extract', name: '페이지 뽑기', desc: 'PDF에서 원하는 쪽만 골라 새 PDF로 만듭니다. 예: 1-3, 5, 8-', accept: 'application/pdf,.pdf', multi: false },
  { id: 'shrink', name: 'PDF 용량 줄이기', desc: '각 쪽을 그림으로 바꿔 다시 저장해 용량을 줄입니다.', accept: 'application/pdf,.pdf', multi: false },
  { id: 'image', name: '이미지 줄이기', desc: '사진·그림의 크기와 화질을 낮춰 용량을 줄입니다(JPG로 저장).', accept: 'image/*', multi: true },
];

export function renderTools(el) {
  el.innerHTML = '';
  const root = h('div', { class: 'office' });
  root.append(h('style', {}, CSS), h('h2', {}, '사무도구'), h('p', { class: 'lead' }, '파일은 이 컴퓨터 안에서만 처리되고 어디에도 올라가지 않습니다.'));
  const tabs = h('div', { class: 'tabs', role: 'tablist' }), body = h('div');
  root.append(tabs, body, h('p', { class: 'note' }, '큰 파일(수백 쪽, 수십 MB)은 시간이 걸리고, 휴대폰에서는 메모리가 부족할 수 있습니다.'));
  const show = id => {
    [...tabs.children].forEach(b => b.setAttribute('aria-selected', String(b.dataset.id === id)));
    body.replaceChildren(card(TOOLS.find(t => t.id === id)));
  };
  TOOLS.forEach(t => tabs.append(h('button', { class: 'tab', role: 'tab', 'data-id': t.id, onclick: () => show(t.id) }, t.name)));
  const watch = new MutationObserver(changes => {
    for(const change of changes) for(const node of change.removedNodes){
      if(node.nodeType!==1) continue;
      const links = node.matches('a[download]') ? [node] : node.querySelectorAll('a[download]');
      for(const a of links) URL.revokeObjectURL(a.href);
    }
    if(!root.isConnected) watch.disconnect();
  });
  el.append(root);
  watch.observe(el,{childList:true,subtree:true});
  show('merge');
  return root;
}

// ── 공통 화면 조각 ─────────────────────────────────────────
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v);
  e.append(...kids.flat().filter(k => k != null));
  return e;
}
const kb = n => n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + 'KB' : (n / 1048576).toFixed(1) + 'MB';
const base = name => name.replace(/\.[^.]+$/, '');

function card(tool) {
  const files = [];
  const list = h('ul', { class: 'files' });
  const msg = h('p', { class: 'msg', 'aria-live': 'polite' });
  const bar = h('progress', { max: '1', value: '0', hidden: '' });
  const input = h('input', { type: 'file', accept: tool.accept, hidden: '' });
  if (tool.multi) input.multiple = true;
  const drop = h('div', { class: 'drop', tabindex: '0', role: 'button' }, h('b', {}, '파일 고르기'), ' 또는 여기로 끌어 놓기');
  const opts = h('div', { class: 'row' });
  const go = h('button', { class: 'go', disabled: '' }, tool.name);
  const add = fl => {
    const ok = [...fl].filter(f => tool.accept.startsWith('image') ? f.type.startsWith('image/') : (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)));
    if (!ok.length) return say('알맞은 파일이 아닙니다.', true);
    if (!tool.multi) files.length = 0;
    files.push(...(tool.multi ? ok : ok.slice(0, 1)));
    draw(); say('');
  };
  const say = (t, err = false, link) => { msg.className = 'msg' + (err ? ' err' : ''); msg.replaceChildren(t); if (link) msg.append(' ', link); };
  const draw = () => {
    list.replaceChildren(...files.map((f, i) => h('li', {},
      h('span', { class: 'name', title: f.name }, f.name), h('span', { class: 'meta' }, kb(f.size)),
      tool.multi && files.length > 1 ? h('button', { class: 'mini', 'aria-label': '위로', disabled: i ? null : '', onclick: () => { [files[i - 1], files[i]] = [files[i], files[i - 1]]; draw(); } }, '↑') : null,
      tool.multi && files.length > 1 ? h('button', { class: 'mini', 'aria-label': '아래로', disabled: i < files.length - 1 ? null : '', onclick: () => { [files[i + 1], files[i]] = [files[i], files[i + 1]]; draw(); } }, '↓') : null,
      h('button', { class: 'mini', 'aria-label': '빼기', onclick: () => { files.splice(i, 1); draw(); } }, '✕'))));
    go.disabled = tool.id === 'merge' ? files.length < 2 : !files.length;
    if (tool.id === 'extract' && files[0]) pageCount(files[0]).then(n => { info.textContent = `전체 ${n}쪽`; }).catch(() => { info.textContent = ''; });
  };
  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  drop.addEventListener('click', () => input.click());
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); add(e.dataTransfer.files); });

  const info = h('span', { class: 'meta' });
  const field = (label, el) => h('label', {}, label, el);
  let get = () => ({});
  if (tool.id === 'extract') {
    const range = h('input', { type: 'text', placeholder: '예: 1-3, 5', inputmode: 'numeric' });
    opts.append(field('뽑을 쪽', range), info); get = () => ({ range: range.value });
  } else if (tool.id === 'shrink') {
    const q = h('select', {}, h('option', { value: '110,0.6' }, '많이 줄이기 (화면용)'), h('option', { value: '150,0.7', selected: '' }, '보통 (권장)'), h('option', { value: '200,0.8' }, '조금 줄이기 (인쇄용)'));
    opts.append(field('줄이는 정도', q)); get = () => { const [dpi, quality] = q.value.split(',').map(Number); return { dpi, quality }; };
  } else if (tool.id === 'image') {
    const w = h('select', {}, ...[['1024', '1024px (메신저용)'], ['1600', '1600px (권장)'], ['2400', '2400px (인쇄용)'], ['0', '크기 그대로']].map(([v, t]) => h('option', v === '1600' ? { value: v, selected: '' } : { value: v }, t)));
    const q = h('select', {}, ...[['0.6', '낮음'], ['0.75', '보통'], ['0.85', '높음']].map(([v, t]) => h('option', v === '0.75' ? { value: v, selected: '' } : { value: v }, t)));
    opts.append(field('긴 변 최대', w), field('화질', q)); get = () => ({ max: +w.value, quality: +q.value });
  }
  opts.append(go);

  go.addEventListener('click', async () => {
    const panel = go.closest("section"); panel.inert = true;
    go.disabled = true; bar.hidden = false; bar.value = 0; say('처리 중…');
    try {
      const out = await RUN[tool.id](files.slice(), get(), p => { bar.value = p; });
      bar.value = 1;
      if (!go.isConnected) return;
      const links = out.map(o => { const a = h('a', { href: URL.createObjectURL(o.blob), download: o.name }, `${o.name} 받기 (${kb(o.blob.size)})`); return a; });
      say(out.note || '완료했습니다.', false);
      links.forEach(a => msg.append(h('br'), a));
      if (links.length === 1) links[0].click();
    } catch (e) { say(e.message || String(e), true); }
    finally { panel.inert = false; go.disabled = false; setTimeout(() => { bar.hidden = true; }, 600); draw(); go.disabled = tool.id === 'merge' ? files.length < 2 : !files.length; }
  });

  const warn = tool.id === 'shrink' ? h('p', { class: 'warn' }, '주의: 결과 PDF는 쪽마다 그림이 됩니다. 글자 검색·복사·링크가 사라지고, 확대하면 흐려질 수 있습니다. 원본은 꼭 보관하세요.') : null;
  return h('section', { class: 'card', 'data-tool': tool.id }, h('h3', {}, tool.name), h('p', { class: 'desc' }, tool.desc), drop, input, list, opts, warn, bar, msg);
}

async function pageCount(file) {
  const { PDFDocument } = await pdfLib();
  return (await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })).getPageCount();
}
async function openPdf(PDFDocument, file) {
  try { return await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: false }); }
  catch (e) { throw new Error(/encrypt/i.test(e.message) ? `${file.name}: 암호가 걸린 PDF는 처리할 수 없습니다.` : `${file.name}: PDF를 열지 못했습니다.`); }
}
const pdfBlob = bytes => new Blob([bytes], { type: 'application/pdf' });

// 쪽 범위 "1-3, 5, 8-" → 0부터 세는 번호 목록 (순서·중복은 적은 그대로)
export function parseRange(text, total) {
  const out = [];
  const parts = String(text).replace(/[~–—]/g, '-').split(/[,\s]+/).filter(Boolean);
  if (!parts.length) throw new Error('뽑을 쪽을 적어 주세요. 예: 1-3, 5');
  for (const p of parts) {
    const m = p.match(/^(\d*)-(\d*)$/) || p.match(/^(\d+)$/);
    if (!m) throw new Error(`'${p}'를 이해하지 못했습니다. 예: 1-3, 5`);
    let a, b;
    if (m.length === 2) a = b = +m[1];
    else { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : total; }
    if (a < 1 || b > total || a > b) throw new Error(`'${p}': 1~${total}쪽 안에서 적어 주세요.`);
    for (let i = a; i <= b; i++) out.push(i - 1);
  }
  return out;
}

const RUN = {
  async merge(files, _, prog) {
    const { PDFDocument } = await pdfLib();
    const doc = await PDFDocument.create();
    for (let i = 0; i < files.length; i++) {
      const src = await openPdf(PDFDocument, files[i]);
      (await doc.copyPages(src, src.getPageIndices())).forEach(p => doc.addPage(p));
      prog((i + 1) / files.length * 0.9);
    }
    const out = [{ name: base(files[0].name) + '_합본.pdf', blob: pdfBlob(await doc.save()) }];
    out.note = `${files.length}개 파일, 모두 ${doc.getPageCount()}쪽을 합쳤습니다.`;
    return out;
  },
  async extract([file], { range }, prog) {
    const { PDFDocument } = await pdfLib();
    const src = await openPdf(PDFDocument, file);
    const idx = parseRange(range, src.getPageCount());
    const doc = await PDFDocument.create();
    (await doc.copyPages(src, idx)).forEach(p => doc.addPage(p));
    prog(0.9);
    const out = [{ name: `${base(file.name)}_${range.replace(/[^\d,-]+/g, '').replace(/,/g, '_')}쪽.pdf`, blob: pdfBlob(await doc.save()) }];
    out.note = `${idx.length}쪽을 뽑았습니다.`;
    return out;
  },
  async shrink([file], { dpi, quality }, prog) {
    const [{ PDFDocument }, pj] = await Promise.all([pdfLib(), pdfjs()]);
    let src;
    try { src = await pj.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; }
    catch (e) { throw new Error(/password/i.test(e.name + e.message) ? '암호가 걸린 PDF는 처리할 수 없습니다.' : 'PDF를 열지 못했습니다.'); }
    const doc = await PDFDocument.create();
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    try { for (let n = 1; n <= src.numPages; n++) {
      const page = await src.getPage(n);
      const pt = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: dpi / 72 });
      canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
      const jpg = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));
      if (!jpg) throw new Error(`${n}쪽을 그림으로 바꾸지 못했습니다(메모리 부족일 수 있음).`);
      const img = await doc.embedJpg(await jpg.arrayBuffer());
      doc.addPage([pt.width, pt.height]).drawImage(img, { x: 0, y: 0, width: pt.width, height: pt.height });
      page.cleanup();
      prog(n / src.numPages * 0.95);
    }
    } finally { canvas.width = canvas.height = 0; await src.loadingTask.destroy(); }
    const blob = pdfBlob(await doc.save());
    const out = [{ name: base(file.name) + '_줄임.pdf', blob }];
    const pct = Math.round((1 - blob.size / file.size) * 100);
    out.note = pct > 0 ? `${kb(file.size)} → ${kb(blob.size)} (${pct}% 줄었습니다). 글자 검색·복사는 안 됩니다.`
      : `줄어들지 않았습니다(${kb(file.size)} → ${kb(blob.size)}). 원본이 이미 작습니다. '많이 줄이기'를 쓰거나 원본을 쓰세요.`;
    return out;
  },
  async image(files, { max, quality }, prog) {
    const out = [];
    let before = 0, after = 0;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      let bmp;
      try { bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }); }
      catch (e) { throw new Error(`${f.name}: 이 브라우저에서 열 수 없는 그림입니다(HEIC 등).`); }
      const s = max && Math.max(bmp.width, bmp.height) > max ? max / Math.max(bmp.width, bmp.height) : 1;
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
      let blob = await new Promise(r => c.toBlob(r, 'image/jpeg', quality));
      if (!blob) throw new Error(`${f.name}: 변환하지 못했습니다.`);
      if (blob.size >= f.size && s === 1 && f.type === 'image/jpeg') blob = f;   // 더 커지면 원본 그대로
      before += f.size; after += blob.size;
      out.push({ name: base(f.name) + '_줄임.jpg', blob });
      prog((i + 1) / files.length);
    }
    out.note = `${files.length}장: ${kb(before)} → ${kb(after)}` + (after < before ? ` (${Math.round((1 - after / before) * 100)}% 줄었습니다)` : ' (줄지 않았습니다)');
    return out;
  },
};
