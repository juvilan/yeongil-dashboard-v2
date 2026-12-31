// 프로젝트 대화(Slack) 패널. 메시지는 textContent로만 출력하고 브라우저에 저장하지 않는다.
const REFRESH_MS = 60000;
const MAX_REPLY_PAGES = 10;
const AUTH = new Set(['expired', 'missing_scope', 'invalid_auth', 'token_revoked', 'token_expired', 'account_inactive']);
const ERRORS = new Map([
  ['token_revoked','Slack 연결 권한이 해제됐습니다.'],
  ['token_expired','Slack 연결 시간이 끝났습니다.'],
  ['popup_blocked','브라우저의 팝업을 허용하고 다시 시도하세요.'],
  ['wrong_team','JUVILAN 워크스페이스를 선택하세요.'],
  ['duplicate','이미 전송을 시도한 글입니다. Slack에서 확인하세요.'],
  ['uncertain','Slack에서 글이 올라갔는지 확인한 뒤 다시 시도하세요.'],
  ['expired', 'Slack 로그인이 필요하거나 만료되었습니다.'],
  ['invalid_auth', 'Slack 로그인 정보가 올바르지 않습니다. 다시 연결해 주세요.'],
  ['missing_scope', 'Slack 권한이 부족합니다. 다시 연결해 권한을 허용해 주세요.'],
  ['unconfigured', 'Slack 연동이 아직 설정되지 않았습니다. 관리자에게 문의해 주세요.'],
  ['ratelimited', '요청이 많아 잠시 제한되었습니다. 1분쯤 뒤에 다시 시도해 주세요.'],
  ['channel_changed', '연결된 채널이 바뀌었습니다. 채널을 다시 선택해 주세요.'],
]);

const CSS = `
.yichat{--c-ink:var(--ink,#222);--c-line:var(--line,#ddd);--c-sub:var(--sub,#666);--c-soft:var(--soft,#f5f5f5);--c-pri:var(--pri,#2563eb);
  color:var(--c-ink);display:flex;flex-direction:column;gap:10px;min-width:0;font-size:14px;line-height:1.5}
@media (prefers-color-scheme:dark){.yichat{--c-ink:var(--ink,#eee);--c-line:var(--line,#444);--c-sub:var(--sub,#aaa);--c-soft:var(--soft,#262626);--c-pri:var(--pri-d,#bdb8ff)}}
.yichat *{box-sizing:border-box}
.yichat [hidden]{display:none!important}
.yichat .yc-head,.yichat .yc-row,.yichat .yc-status{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.yichat .yc-title{flex:1 1 160px;min-width:0;overflow-wrap:anywhere}
.yichat .yc-title b{display:block;font-size:15px}
.yichat .yc-sub{color:var(--c-sub);font-size:12px}
.yichat button{font:inherit;font-size:13px;min-height:34px;padding:5px 12px;border:1px solid var(--c-line);border-radius:8px;background:transparent;color:var(--c-ink);cursor:pointer}
.yichat button.yc-pri{border-color:var(--c-pri);color:var(--c-pri);font-weight:600}
.yichat button.yc-link{border:0;padding:2px 0;min-height:28px;color:var(--c-pri)}
.yichat button:disabled{opacity:.5;cursor:default}
.yichat button:focus-visible,.yichat textarea:focus-visible,.yichat select:focus-visible{outline:2px solid var(--c-pri);outline-offset:1px}
.yichat .yc-picker{padding:12px;border:1px solid var(--c-line);border-radius:10px;background:var(--c-soft)}
.yichat select{flex:1 1 180px;min-width:0;min-height:36px;padding:5px 8px;font:inherit;color:var(--c-ink);background:transparent;border:1px solid var(--c-line);border-radius:8px}
.yichat option{color:CanvasText;background:Canvas}
.yichat .yc-status{color:var(--c-sub);font-size:13px}
.yichat .yc-err{color:#d9534f}
.yichat .yc-list{max-height:60vh;overflow-y:auto;overflow-anchor:none;display:flex;flex-direction:column;gap:8px}
.yichat .yc-msg{flex:none;padding:8px 12px;border:1px solid var(--c-line);border-radius:10px;min-width:0}
.yichat .yc-mine{background:var(--c-soft);border-left:3px solid var(--c-pri)}
.yichat .yc-meta{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px}
.yichat .yc-badge{font-size:11px;padding:0 6px;border:1px solid var(--c-pri);border-radius:9px;color:var(--c-pri)}
.yichat .yc-text{white-space:pre-wrap;overflow-wrap:anywhere}
.yichat .yc-thread{margin-top:6px;padding-left:10px;border-left:2px solid var(--c-line);display:flex;flex-direction:column;gap:8px}
.yichat .yc-replies{display:flex;flex-direction:column;gap:6px}
.yichat form{display:flex;flex-direction:column;gap:6px}
.yichat textarea{width:100%;min-height:64px;resize:vertical;padding:8px 10px;font:inherit;color:var(--c-ink);background:transparent;border:1px solid var(--c-line);border-radius:8px}
.yichat textarea::placeholder{color:var(--c-sub)}
.yichat .yc-row .yc-sub{flex:1 1 120px;min-width:0;overflow-wrap:anywhere}
@media (max-width:600px){.yichat textarea,.yichat select{font-size:16px}.yichat button{min-height:40px}.yichat .yc-list{max-height:55vh}.yichat .yc-thread{padding-left:8px}}
`;

const mounted = new WeakMap();

const h = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, onClick) => {
  const b = h('button', cls, text);
  b.type = 'button';
  if (onClick) b.addEventListener('click', () => onClick());
  return b;
};
const label = v => (typeof v === 'string' ? v : v?.name || '');
const codeOf = e => String(e?.message || '');
const errorText = e => ERRORS.get(codeOf(e)) || 'Slack과 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.';
const byTs = (a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0);
const validMessages = r => (r?.messages || []).filter(m => m && m.ts);
const timeText = ts => {
  const d = new Date(parseFloat(ts) * 1000);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

function fillMessage(node, m, capture) {
  node.classList.toggle('yc-mine', !!m.mine);
  const meta = h('div', 'yc-meta');
  meta.append(h('b', '', m.name || '알 수 없음'));
  if (m.mine) meta.append(h('span', 'yc-badge', '나'));
  meta.append(h('span', 'yc-sub', timeText(m.ts)));
  if(capture && m.text?.trim())meta.append(button('일정에 추가','yc-link',()=>capture(m.text,false)),button('할 일로 추가','yc-link',()=>capture(m.text,true)))
  node.replaceChildren(meta, h('div', 'yc-text', m.text || ''));
}

export function mountChat(el, { api, connect, channel = '', locked=false, capture, focusTs, saveChannel }) {
  mounted.get(el)?.();

  let dead = false, authLost = false, busy = false, sending = 0, lastLoad = 0;
  let seq = 0, initSeq = 0, connectSeq = 0; // 늦게 도착한 응답을 버리기 위한 순번
  let team = '', user = '', channels = [], cur = null, cursor = '', open = null;
  const items = new Map(); // ts -> 글 항목

  /* ---------- 화면 뼈대 ---------- */
  const root = h('section', 'yichat');
  root.setAttribute('aria-label', '프로젝트 대화');
  const head = h('div', 'yc-head');
  const title = h('div', 'yc-title');
  const titleName = h('b', '', '프로젝트 대화');
  const titleSub = h('span', 'yc-sub');
  title.append(titleName, titleSub);
  const refreshBtn = button('새로고침', '', () => {
    refresh();
    if (open) loadReplies(open, { all: !open.cursor });
  });
  const changeBtn = button(capture?'업무방 변경':'채널 변경', '', () => (picker.hidden ? showPicker() : closePicker()));
  head.append(title, refreshBtn, changeBtn);

  const picker = h('div', 'yc-picker');
  const pickerRow = h('div', 'yc-row');
  const select = h('select');
  select.setAttribute('aria-label', '연결할 Slack 채널');
  const applyBtn = button('연결', 'yc-pri', applyChannel);
  const cancelBtn = button('취소', '', closePicker);
  const pickerNote = h('div', 'yc-sub');
  pickerRow.append(select, applyBtn, cancelBtn);
  picker.append(pickerNote, pickerRow);
  select.addEventListener('change', updateApply);

  const status = h('div', 'yc-status');
  status.setAttribute('role', 'status');
  const olderBtn = button('이전 글 더 보기', '', older);
  const empty = h('div', 'yc-sub', '아직 대화가 없습니다.');
  const list = h('div', 'yc-list');
  const main = makeForm(null);

  const style = h('style');
  style.textContent = CSS;
  root.append(style, head, picker, status, olderBtn, empty, list, main.form);
  picker.hidden = olderBtn.hidden = empty.hidden = true;
  el.replaceChildren(root);
  syncView();

  /* ---------- 공통 ---------- */
  function destroy() {
    if (dead) return;
    dead = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', tick);
    if (mounted.get(el) === destroy) mounted.delete(el);
  }
  function live() {
    if (!dead && (!el.isConnected || root.parentNode !== el)) destroy();
    return !dead;
  }
  function say(text, { err = false, action } = {}) {
    status.replaceChildren();
    status.hidden = !text;
    if (!text) return;
    status.append(h('span', err ? 'yc-err' : '', text));
    if (action) status.append(button(action[0], 'yc-pri', action[1]));
  }
  function fail(e, { note = '', retry } = {}) {
    const text = (note ? note + ' ' : '') + errorText(e);
    if (codeOf(e)==='channel_changed' || AUTH.has(codeOf(e))) {
      reset()
      if(codeOf(e)==='channel_changed'){cur=null;syncView();say(text,{err:true,action:['채널 다시 조회',init]});return}
    }
    if (AUTH.has(codeOf(e))) {
      authLost = true;
      say(text, { err: true, action: ['Slack 다시 연결', reconnect] });
    } else {
      say(text, { err: true, action: retry && ['다시 시도', retry] });
    }
  }
  function setBusy(v) {
    busy = v;
    refreshBtn.disabled = olderBtn.disabled = v;
  }
  function syncView() {
    titleName.textContent = cur ? `${cur.private ? '🔒 ' : '#'}${cur.name}` : capture?'업무방 선택':'프로젝트 대화';
    titleSub.textContent = [team, user].filter(Boolean).join(' · ');
    refreshBtn.hidden = changeBtn.hidden = list.hidden = main.form.hidden = !cur;
    if(locked)changeBtn.hidden=true
    olderBtn.hidden = !cur || !cursor;
    if (!cur) empty.hidden = true;
    main.target.textContent = cur ? `보낼 곳: #${cur.name}` : '';
  }
  function occupied() {
    const a = document.activeElement;
    return !!open || !picker.hidden || !!main.ta.value.trim() || (a?.tagName === 'TEXTAREA' && root.contains(a));
  }

  /* ---------- 연결과 채널 ---------- */
  function reconnect() {
    const my = ++connectSeq;
    let p;
    try { p = Promise.resolve(connect()); } catch (e) { p = Promise.reject(e); } // 팝업 차단을 피하려고 클릭 즉시 호출
    say('열린 창에서 Slack 로그인을 마쳐 주세요.', { action: ['로그인 창 다시 열기', reconnect] });
    p.then(
      () => { if (my === connectSeq && live()) init(); },
      e => {
        if (my !== connectSeq || !live()) return;
        say(ERRORS.get(codeOf(e)) || 'Slack 로그인을 마치지 못했습니다. 다시 시도해 주세요.', { err: true, action: ['Slack 다시 연결', reconnect] });
      },
    );
  }
  async function init() {
    const my = ++initSeq;
    say('Slack 정보를 불러오는 중…');
    try {
      const r = await api('channels');
      if (my !== initSeq || !live()) return;
      authLost = false;
      const sameAccount = team === label(r?.team) && user === label(r?.user);
      team = label(r?.team);
      user = label(r?.user);
      channels = (r?.channels || []).filter(c => c && c.id);
      const wanted = cur?.id || channel;
      const found = channels.find(c => c.id === wanted);
      if (cur && found && sameAccount) { // 재연결: 작성 중인 글과 펼친 답글을 유지
        cur = found;
        syncView();
        refresh();
        if (open) loadReplies(open, { all: !open.cursor });
        return;
      }
      reset();
      cur = found || null;
      syncView();
      say('');
      if (cur) { picker.hidden = true; refresh(); }
      else if(locked)say('이 프로젝트의 Slack 채널에 참여한 계정만 대화를 볼 수 있습니다.',{err:true,action:['다시 확인',init]});
      else showPicker(wanted ? '저장된 채널을 찾을 수 없습니다. 참여 중인 채널을 선택해 주세요.' : '');
    } catch (e) {
      if (my === initSeq && live()) fail(e, { retry: init });
    }
  }
  function reset() {
    seq++;
    setBusy(false);
    open = null;
    cursor = '';
    items.clear();
    list.replaceChildren();
    empty.hidden = true;
  }
  function showPicker(note) {
    select.replaceChildren();
    const first = h('option', '', channels.length ? '채널을 선택하세요' : '참여 중인 채널이 없습니다');
    first.value = '';
    select.append(first);
    for (const c of channels) {
      const o = h('option', '', `${c.private ? '🔒 ' : '#'}${c.name}`);
      o.value = c.id;
      select.append(o);
    }
    select.value = cur?.id || '';
    pickerNote.textContent = note || (capture?'참여 중인 Slack 채널을 고르면 교무실 소식에도 표시됩니다.':cur ? '이 프로젝트에 연결할 다른 채널을 선택하세요.' : '이 프로젝트에 연결할 Slack 채널을 선택하세요.');
    applyBtn.textContent = capture?'업무방 열기':cur ? '변경' : '연결';
    cancelBtn.hidden = !cur;
    picker.hidden = false;
    updateApply();
  }
  function closePicker() { picker.hidden = true; }
  function updateApply() {
    applyBtn.disabled = !select.value || select.value === cur?.id || sending > 0;
  }
  function applyChannel() {
    const next = channels.find(c => c.id === select.value);
    if (!next || next.id === cur?.id || sending) return;
    const hasDraft = main.ta.value.trim() || [...items.values()].some(it => it.compose?.ta.value.trim());
    if (hasDraft && !confirm('작성 중인 내용이 지워집니다. 채널을 변경할까요?')) return;
    try { saveChannel(next.id,next.name); } catch {
      say('채널을 저장하지 못했습니다. 다시 시도해 주세요.', { err: true });
      return;
    }
    reset();
    main.clear();
    cur = next;
    closePicker();
    syncView();
    refresh();
  }

  /* ---------- 글 목록 ---------- */
  async function refresh({ note = '', auto = false, toBottom = false } = {}) {
    if (!cur || !live()) return;
    const my = ++seq;
    lastLoad = Date.now();
    setBusy(true);
    if (!items.size) say('대화를 불러오는 중…');
    try {
      const r = await api('history', { channel: cur.id });
      if (my !== seq || !live()) return;
      if (auto && occupied()) return; // 그사이 작성이나 답글 조회를 시작했으면 건드리지 않음
      mergeLatest(r, toBottom);
      say(note);
    } catch (e) {
      if (my === seq && live()) fail(e, { note, retry: () => refresh() });
    } finally {
      if (my === seq) setBusy(false);
    }
  }
  async function older() {
    if (!cur || !cursor || busy || !live()) return;
    const my = ++seq;
    setBusy(true);
    try {
      const r = await api('history', { channel: cur.id, cursor });
      if (my !== seq || !live()) return;
      const height = list.scrollHeight, top = list.scrollTop;
      cursor = r?.cursor || '';
      validMessages(r).forEach(upsert);
      arrange();
      list.scrollTop = top + list.scrollHeight - height;
      say('');
    } catch (e) {
      if (my === seq && live()) fail(e, { retry: older });
    } finally {
      if (my === seq) setBusy(false);
    }
  }
  function mergeLatest(r, toBottom) {
    const msgs = validMessages(r).sort(byTs);
    const stick = toBottom || !items.size || (!open && list.scrollHeight - list.scrollTop - list.clientHeight < 60);
    const fresh = new Set(msgs.map(m => m.ts));
    const overlap = msgs.some(m => items.has(m.ts));
    // 겹치는 글이 없으면 중간이 비므로 목록을 새로 시작하고, 겹치면 삭제된 글만 뺀다.
    if (!overlap) cursor = r?.cursor || '';
    for (const it of [...items.values()]) {
      const gone = !fresh.has(it.ts) && (!overlap || it.ts >= msgs[0].ts);
      if (gone && it !== open && !it.compose?.ta.value.trim()) {
        items.delete(it.ts);
        it.node.remove();
      }
    }
    msgs.forEach(upsert);
    arrange();
    if (stick) list.scrollTop = list.scrollHeight;
    if(focusTs){
      const target=items.get(focusTs)?.node
      focusTs=null
      if(target){target.scrollIntoView({block:'center'});target.classList.add('room-selected')}
    }
  }
  function upsert(m) {
    let it = items.get(m.ts);
    if (!it) {
      it = { ts: m.ts, node: h('article', 'yc-msg'), body: h('div'), box: null, compose: null, replies: [], cursor: '', seq: 0 };
      it.toggle = button('', 'yc-link', () => toggleThread(it));
      it.node.append(it.body, it.toggle);
      items.set(m.ts, it);
    }
    it.msg = m;
    it.node.dataset.ts=m.ts;
    fillMessage(it.body, m, capture);
    it.body.classList.remove('yc-mine');
    it.node.classList.toggle('yc-mine', !!m.mine);
    updateToggle(it);
  }
  function arrange() { // 이미 있는 노드는 옮기지 않아 입력 포커스와 한글 조합이 유지된다.
    let ref = list.firstChild;
    for (const it of [...items.values()].sort(byTs)) {
      if (it.node === ref) ref = ref.nextSibling;
      else list.insertBefore(it.node, ref);
    }
    empty.hidden = items.size > 0;
    olderBtn.hidden = !cursor;
  }

  /* ---------- 답글 ---------- */
  function updateToggle(it) {
    const n = Number(it.msg.replies) || 0;
    it.toggle.textContent = it === open ? '답글 접기' : n ? `답글 ${n}개 보기` : '답글 달기';
    it.toggle.setAttribute('aria-expanded', String(it === open));
  }
  function toggleThread(it) {
    const prev = open;
    open = prev === it ? null : it;
    if (prev) { prev.seq++; prev.box.hidden = true; updateToggle(prev); }
    if (!open) return;
    if (!it.box) {
      it.box = h('div', 'yc-thread');
      it.repliesEl = h('div', 'yc-replies');
      it.note = h('div', 'yc-sub');
      it.note.setAttribute('role', 'status');
      it.more = button('답글 더 보기', 'yc-link', () => loadReplies(it, { more: true }));
      it.compose = makeForm(it);
      it.box.append(it.repliesEl, it.more, it.note, it.compose.form);
      it.node.append(it.box);
    }
    it.box.hidden = false;
    updateToggle(it);
    loadReplies(it);
  }
  async function loadReplies(it, { more = false, all = false } = {}) {
    if (!cur || !live()) return;
    const my = ++it.seq, ch = cur.id;
    const current = () => live() && my === it.seq && items.get(it.ts) === it;
    const found = new Map(more ? it.replies.map(m => [m.ts, m]) : []);
    let next = more ? it.cursor : '', pages = 0;
    it.more.disabled = true;
    it.more.hidden = !it.cursor;
    it.note.className = 'yc-sub';
    it.note.textContent = '답글을 불러오는 중…';
    try {
      do {
        const r = await api('replies', { channel: ch, thread: it.ts, ...(next ? { cursor: next } : {}) });
        if (!current()) return;
        validMessages(r).forEach(m => found.set(m.ts, m));
        next = r?.cursor || '';
      } while (all && next && ++pages < MAX_REPLY_PAGES);
      it.cursor = next;
      it.replies = [...found.values()].sort(byTs);
      it.repliesEl.replaceChildren(...it.replies.map(m => {
        const n = h('div', 'yc-msg');
        fillMessage(n, m, capture);
        return n;
      }));
      it.more.hidden = !next;
      it.note.textContent = it.replies.length ? '' : '아직 답글이 없습니다.';
    } catch (e) {
      if (!current()) return;
      it.note.className = 'yc-err';
      it.note.textContent = errorText(e);
      if (AUTH.has(codeOf(e))||codeOf(e)==='channel_changed') fail(e);
    } finally {
      if (my === it.seq) it.more.disabled = false;
    }
  }

  /* ---------- 글쓰기 ---------- */
  function makeForm(it) { // it이 있으면 답글, 없으면 새 글
    const form = h('form');
    const ta = h('textarea');
    const kind = it ? '답글' : '새 글';
    ta.placeholder = it ? '답글을 입력하세요' : '새 글을 입력하세요';
    ta.setAttribute('aria-label', `${kind} 내용`);
    const row = h('div', 'yc-row');
    const target = h('span', 'yc-sub', it ? `${it.msg.name || '알 수 없음'} 님 글의 답글` : '');
    const send = h('button', 'yc-pri', it ? '답글 보내기' : '보내기');
    send.type = 'submit';
    row.append(target, send);
    form.append(ta, row);
    let id = '', idText = '', working = false;
    const clear = () => { ta.value = ''; id = idText = ''; };

    ta.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (working || !cur || !live() || sending || authLost) return;
      const text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      const where = `#${cur.name}${team ? ` (${team})` : ''}`;
      const what = it ? `${it.msg.name || '알 수 없음'} 님 글의 답글` : '새 글';
      const preview = text.length > 200 ? text.slice(0, 200) + '…' : text;
      if (!confirm(`보낼 곳: ${where}\n종류: ${what}\n\n${preview}\n\n보낼까요?`)) return;
      // 실패 후 같은 내용을 다시 보낼 때는 같은 id를 써서 중복 등록을 막는다.
      if (!id || idText !== text) { id = crypto.randomUUID(); idText = text; }
      working = true;
      sending++;
      ta.disabled = send.disabled = changeBtn.disabled = true;
      updateApply();
      say('보내는 중…');
      let ok = false;
      try {
        await api('send', { channel: cur.id, text, id, ...(it ? { thread: it.ts } : {}) });
        ok = true;
      } catch (err) {
        if (live()) fail(err, { note: '전송을 확인하지 못했습니다.' });
      } finally {
        working = false;
        sending--;
        ta.disabled = send.disabled = false;
        changeBtn.disabled = sending > 0;
        updateApply();
      }
      if (!ok) return;
      clear();
      if (!live()) return;
      refresh({ note: '보냈습니다.', toBottom: !it });
      if (it && it === open) loadReplies(it, { more: !!it.cursor, all: true });
    });
    return { form, ta, target, clear };
  }

  /* ---------- 자동 갱신 ---------- */
  function tick() {
    if (!live()) return;
    if (document.visibilityState !== 'visible' || !root.getClientRects().length) return;
    if (!cur || authLost || busy || sending || occupied() || Date.now() - lastLoad < REFRESH_MS - 5000) return;
    refresh({ auto: true });
  }
  const timer = setInterval(tick, REFRESH_MS);
  document.addEventListener('visibilitychange', tick);
  mounted.set(el, destroy);
  init();
  return destroy;
}
