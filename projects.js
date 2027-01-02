// 영일고 대시보드 시제품: 프로젝트 페이지
// 프로젝트는 브라우저에 저장한다. Slack 전송은 사용자가 선택하고 확인한 공유문에 한한다.

const KEY = 'yi-projects';
const ME = '@me';

/* ---------- 날짜 ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayFromNow = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return ymd(d); };
const toUTC = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const cleanDate = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  const t = toUTC(s);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s ? s : '';
};
const daysLeft = s => Math.round((toUTC(s) - toUTC(dayFromNow(0))) / 86400000);
const niceDate = s => {
  const [y, m, d] = s.split('-').map(Number);
  const w = '일월화수목금토'[new Date(toUTC(s)).getUTCDay()];
  return `${y === new Date().getFullYear() ? '' : y + '년 '}${m}월 ${d}일(${w})`;
};
const dday = s => { const n = daysLeft(s); return n === 0 ? '오늘' : n > 0 ? `${n}일 남음` : `${-n}일 지남`; };
const niceTime = ms => { const d = new Date(ms); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/* ---------- 공통 ---------- */
let seq = 0;
const uid = p => `${p}-${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = v => (typeof v === 'string' ? v : '');
const arr = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);

function webUrl(raw) {
  let s = str(raw).trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.') ? u.href : '';
  } catch { return ''; }
}
function slackUrl(raw) {
  const s = webUrl(raw);
  if (!s) return '';
  const u = new URL(s);
  return u.protocol === 'https:' && (u.hostname === 'slack.com' || u.hostname.endsWith('.slack.com')) ? u.href : '';
}

/* ---------- 저장소 ---------- */
function seed() {
  const a = '김하늘(예시)', b = '박도윤(예시)';
  const t = (title, who, n, done = false) => ({ id: uid('t'), title, who, date: dayFromNow(n), done, example: true });
  return {
    v: 1, me: '',
    projects: [{
      id: uid('p'), title: '신입생 오리엔테이션 준비', desc: '안내 자료를 만들고 당일 운영을 나눠 맡습니다.',
      members: [a, b], slack: '', createdAt: Date.now(), example: true,
      tasks: [
        t('작년 운영 자료 모으기', ME, -2, true),
        t('안내 책자 초안 쓰기', a, 3),
        t('강당 사용 신청하기', b, 5),
        t('당일 역할표 정리하기', ME, 9),
      ],
      links: [{ id: uid('l'), title: '자료 링크 예시', url: 'https://example.com/' }],
      comments: [{ id: uid('c'), who: a, text: '책자 초안은 작년 목차를 그대로 쓰고 일정만 바꾸면 될 것 같아요.', at: Date.now() - 3600000 }],
    }],
  };
}
function normalize(raw) {
  return {
    v: 1, me: str(raw.me),
    projects: arr(raw.projects).map(p => ({
      id: str(p.id) || uid('p'), title: str(p.title) || '이름 없는 프로젝트', desc: str(p.desc),
      members: [...new Set((Array.isArray(p.members) ? p.members : []).filter(m => typeof m === 'string' && m && m !== ME))],
      slack: slackUrl(p.slack), createdAt: Number(p.createdAt) || 0, example: !!p.example,
      tasks: arr(p.tasks).map(t => ({ id: str(t.id) || uid('t'), title: str(t.title) || '이름 없는 업무', who: str(t.who), date: cleanDate(t.date), done: !!t.done, example: !!(t.example ?? p.example) })),
      links: arr(p.links).map(l => ({ id: str(l.id) || uid('l'), title: str(l.title), url: webUrl(l.url) })).filter(l => l.url),
      comments: arr(p.comments).map(c => ({ id: str(c.id) || uid('c'), who: str(c.who), text: str(c.text), at: Number(c.at) || 0 })),
    })),
  };
}
let memory = null; // 저장소를 쓸 수 없는 브라우저에서도 화면은 동작하게 한다
function save(state) {
  memory = state;
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
function load() {
  let text = null;
  try { text = localStorage.getItem(KEY); } catch { return memory || (memory = seed()); }
  if (text === null) { const s = seed(); save(s); return s; }
  try {
    const raw = JSON.parse(text);
    if (raw && typeof raw === 'object' && Array.isArray(raw.projects)) return normalize(raw);
  } catch { /* 아래에서 원본을 따로 보관 */ }
  try { localStorage.setItem(KEY + '-broken', text); } catch { /* 보관 실패는 무시 */ }
  const s = seed(); save(s); return s;
}

/** 메인 달력용. 마감일이 있는 업무만 돌려준다. project는 프로젝트 이름, example은 처음부터 들어 있던 예시 업무인지. */
export function projectTasks() {
  return load().projects.flatMap(p => p.tasks.filter(t => t.date)
    .map(t => ({ id: t.id, title: t.title, date: t.date, done: t.done, project: p.title, example: t.example })));
}

/* ---------- 모양 ---------- */
const CSS = `
&{--ink:#1b2450;--sub:#59628a;--pri:#5046dd;--pri-d:#3f36bd;--soft:#efeefd;--line:#e1e4f2;--bad:#b9264a;color:var(--ink);font-family:inherit;line-height:1.5;text-align:left;word-break:keep-all;overflow-wrap:anywhere}
& *,& *::before,& *::after{box-sizing:border-box}
& [hidden]{display:none!important}
& .yp-body{container-type:inline-size}
& h2,& h3,& p,& ul{margin:0;padding:0}
& ul{list-style:none}
& h2{font-size:26px;line-height:1.3;font-weight:700;letter-spacing:-.02em;color:var(--ink);outline:none}
& h3{font-size:17px;line-height:1.4;font-weight:700;color:var(--ink)}
& .yp-sub{color:var(--sub);font-size:14px}
& .yp-note{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;background:var(--soft);border-radius:10px;padding:10px 14px;font-size:14px;margin-bottom:20px}
& .yp-note b{color:var(--pri-d)}
& .yp-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:20px}
& .yp-top>div:first-child{flex:1 1 280px;min-width:0}
& .yp-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
& .yp-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;min-height:40px;margin:0;padding:8px 14px;border:1px solid var(--line);border-radius:9px;background:var(--surface,#fff);color:var(--ink);font:inherit;font-size:14px;font-weight:600;line-height:1.3;text-decoration:none;cursor:pointer;white-space:nowrap;box-shadow:none;width:auto}
& .yp-btn:hover{border-color:var(--pri);color:var(--pri-d)}
& .yp-btn.yp-pri{background:var(--pri);border-color:var(--pri);color:#fff}
& .yp-btn.yp-pri:hover{background:var(--pri-d);color:#fff}
& .yp-btn.yp-bad{color:var(--bad)}
& .yp-btn.yp-bad:hover{border-color:var(--bad)}
& .yp-btn.yp-fill-bad{background:var(--bad);border-color:var(--bad);color:#fff}
& .yp-btn.yp-text{border-color:transparent;background:transparent;padding:8px 10px;color:var(--sub)}
& .yp-btn.yp-text:hover{background:var(--soft);color:var(--pri-d)}
& .yp-btn.yp-text.yp-bad:hover{color:var(--bad)}
& .yp-btn[aria-pressed=true]{background:var(--soft);border-color:var(--pri);color:var(--pri-d)}
& :is(.yp-btn,.yp-open,input,select,textarea,a):focus-visible{outline:3px solid #a9a3f3;outline-offset:2px}
& .yp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));gap:16px;margin-top:16px}
& .yp-card{background:var(--surface,#fff);border:1px solid var(--line);border-radius:14px;padding:20px;min-width:0}
& .yp-pcard{position:relative;display:flex;flex-direction:column;gap:10px}
& .yp-pcard:hover{border-color:var(--pri)}
& .yp-open{appearance:none;border:0;background:none;padding:0;margin:0;font:inherit;font-size:18px;font-weight:700;line-height:1.4;color:var(--ink);text-align:left;cursor:pointer;width:auto}
& .yp-open::after{content:"";position:absolute;inset:0;border-radius:14px}
& .yp-tag{display:inline-block;font-size:13px;font-weight:600;border-radius:6px;padding:2px 8px;background:light-dark(#eef1f8,#303b50);color:var(--ink);white-space:nowrap}
& .yp-tag.yp-team{background:var(--soft);color:var(--pri-d)}
& .yp-bar{height:7px;border-radius:7px;background:light-dark(#e8eaf5,#364156);overflow:hidden}
& .yp-bar i{display:block;height:100%;background:var(--pri);border-radius:7px}
& .yp-foot{margin-top:auto;display:grid;gap:8px}
& .yp-cols{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(270px,1fr);gap:16px;align-items:start}
& .yp-stack{display:grid;gap:16px;min-width:0}
& .yp-head{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;flex-wrap:wrap;margin-bottom:12px}
& input:not([type=checkbox]),& select,& textarea{appearance:auto;display:block;width:100%;min-width:0;min-height:42px;margin:0;padding:8px 11px;border:1px solid #c9cee4;border-radius:9px;background:var(--surface,#fff);color:var(--ink);font:inherit;font-size:15px;font-weight:400;box-shadow:none}
& textarea{min-height:84px;resize:vertical;line-height:1.55}
& ::placeholder{color:#737ca0;opacity:1}
& label{display:grid;gap:5px;font-size:14px;font-weight:600;color:var(--ink);min-width:0}
& label.yp-check{display:flex;gap:9px;align-items:center;font-weight:500;min-height:32px;cursor:pointer}
& input[type=checkbox]{appearance:auto;width:20px;height:20px;margin:0;accent-color:var(--pri);flex:none;cursor:pointer}
& .yp-add{display:grid;grid-template-columns:minmax(0,1fr) 140px 150px auto;gap:8px;align-items:end;background:light-dark(#f7f8fd,#222d42);border-radius:11px;padding:14px;margin-bottom:8px}
& .yp-add .yp-btn,& .yp-inline .yp-btn{min-height:42px}
& .yp-task{display:flex;align-items:flex-start;gap:4px;padding:10px 0;border-top:1px solid var(--line)}
& .yp-task:first-child{border-top:0}
& .yp-task .yp-hit{display:grid;place-items:center;width:40px;height:40px;flex:none;cursor:pointer}
& .yp-task .yp-mid{flex:1;min-width:0;padding-top:7px}
& .yp-task .yp-name{font-weight:600}
& .yp-task.yp-done .yp-name{text-decoration:line-through;color:var(--sub);font-weight:500}
& .yp-meta{display:flex;flex-wrap:wrap;gap:2px 14px;font-size:14px;color:var(--sub);margin-top:2px}
& .yp-late{color:var(--bad);font-weight:600}
& .yp-inline{display:flex;gap:8px;margin-top:12px}
& .yp-inline input{flex:1}
& .yp-line{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;border-top:1px solid var(--line)}
& .yp-line:first-child{border-top:0}
& .yp-line>:first-child{min-width:0}
& a.yp-link{color:var(--pri-d);font-weight:600;text-underline-offset:3px}
& .yp-say{padding:12px 0;border-top:1px solid var(--line)}
& .yp-say:first-child{border-top:0;padding-top:0}
& .yp-say p{white-space:pre-wrap;margin-top:3px}
& .yp-sayhead{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:14px}
& .yp-empty{padding:18px 0;color:var(--sub);font-size:15px}
& dialog{width:min(520px,calc(100vw - 32px));max-height:calc(100dvh - 32px);margin:auto;padding:24px;border:0;border-radius:16px;background:var(--surface,#fff);color:var(--ink);overflow:auto;box-shadow:0 18px 50px rgba(27,36,80,.25)}
& dialog::backdrop{background:rgba(27,36,80,.42)}
& dialog form{display:grid;gap:16px;margin:0}
& dialog h3{font-size:20px}
& dialog .yp-row{justify-content:flex-end}
& .yp-err{color:var(--bad);font-size:14px;font-weight:600}
& .yp-ok{color:var(--pri-d);font-size:14px;font-weight:600}
& .yp-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:50;width:max-content;max-width:calc(100vw - 32px);padding:11px 18px;border-radius:10px;background:var(--ink);color:#fff;font-size:15px}
@container (max-width:860px){& .yp-cols{grid-template-columns:minmax(0,1fr)}}
@container (max-width:620px){
& h2{font-size:23px}
& .yp-card{padding:16px}
& .yp-add{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
& .yp-add label:first-of-type,& .yp-add .yp-btn{grid-column:1/-1}
& .yp-btn{min-height:44px}
& .yp-task{flex-wrap:wrap}
& .yp-task .yp-mid{flex-basis:calc(100% - 44px)}
& .yp-task .yp-acts{margin-left:34px}
}
@media (max-width:620px){& input:not([type=checkbox]),& select,& textarea{font-size:16px}& dialog{padding:20px}& dialog .yp-btn{min-height:44px}}
`.replace(/&(?=[ {:])/g, '.yi-prj');

/* ---------- 화면 ---------- */
export function renderProjects(el, api={}) {
  let state = load();
  let openId = null, listFilter = 'all', taskFilter = 'all';

  const root = document.createElement('div');
  root.className = 'yi-prj';
  root.innerHTML = `<style>${CSS}</style><div class="yp-body"></div><dialog aria-labelledby="yi-prj-dt"></dialog><div class="yp-toast" role="status" hidden></div>`;
  el.replaceChildren(root);
  const body = root.querySelector('.yp-body'), dlg = root.querySelector('dialog'), toastEl = root.querySelector('.yp-toast');

  let toastTimer;
  const toast = msg => {
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2800);
  };
  const nameOf = who => (who === ME ? state.me || '나' : who || '담당 미정');
  const project = () => state.projects.find(p => p.id === openId);
  const progress = p => { const done = p.tasks.filter(t => t.done).length, all = p.tasks.length; return { done, all, pct: all ? Math.round(done / all * 100) : 0 }; };

  // 저장 직전에 다시 읽어 다른 탭에서 바꾼 내용을 덮지 않는다
  function change(fn, msg) {
    state = load();
    const result = fn(state);
    if (result === false) { render(); toast('다른 창에서 이미 바뀐 내용입니다. 새로 불러왔습니다.'); return; }
    const ok = save(state);
    render();
    if (!ok) toast('이 브라우저에 저장하지 못했습니다. 새로 고치면 사라질 수 있습니다.');
    else if (msg) toast(msg);
  }
  const changeProject = (fn, msg) => change(() => { const p = project(); return p ? fn(p) : false; }, msg);

  /* 목록 */
  function listView() {
    const shown = state.projects.filter(p => listFilter === 'all' || (listFilter === 'team') === p.members.length > 0);
    const count = { all: state.projects.length, mine: state.projects.filter(p => !p.members.length).length, team: state.projects.filter(p => p.members.length).length };
    const cards = shown.map(p => {
      const g = progress(p);
      const next = p.tasks.filter(t => !t.done && t.date).sort((a, b) => a.date.localeCompare(b.date))[0];
      return `<li class="yp-card yp-pcard">
        <div class="yp-row"><span class="yp-tag ${p.members.length ? 'yp-team' : ''}">${p.members.length ? `팀 ${p.members.length + 1}명` : '개인'}</span>${p.example ? '<span class="yp-tag">예시</span>' : ''}</div>
        <button type="button" class="yp-open" data-act="open" data-id="${esc(p.id)}">${esc(p.title)}</button>
        ${p.desc ? `<p class="yp-sub">${esc(p.desc)}</p>` : ''}
        <div class="yp-foot">
          <p class="yp-sub">${next ? `다음 마감 <span class="${daysLeft(next.date) < 0 ? 'yp-late' : ''}">${niceDate(next.date)}, ${dday(next.date)}</span>` : '예정된 마감 없음'}</p>
          <div class="yp-bar" aria-hidden="true"><i style="width:${g.pct}%"></i></div>
          <p class="yp-sub">${g.all ? `업무 ${g.all}개 중 ${g.done}개 완료` : '아직 업무 없음'}</p>
        </div></li>`;
    }).join('');
    const tab = (k, label) => `<button type="button" class="yp-btn" data-act="list-filter" data-id="${k}" aria-pressed="${listFilter === k}">${label} ${count[k]}</button>`;
    return `<div class="yp-top"><div><h2 tabindex="-1">개인 프로젝트</h2><p class="yp-sub">이 브라우저에만 저장됩니다. 이름을 적어도 실제 초대되지는 않습니다.</p></div>
      <div class="yp-row"><button type="button" class="yp-btn" data-act="me">내 이름: ${esc(state.me || '정하기')}</button><button type="button" class="yp-btn yp-pri" data-act="new">새 프로젝트</button></div></div>
      <div class="yp-row">${tab('all', '전체')}${tab('mine', '개인')}${tab('team', '팀')}</div>
      ${shown.length ? `<ul class="yp-grid">${cards}</ul>` : `<p class="yp-empty">${state.projects.length ? '이 분류에는 프로젝트가 없습니다.' : '프로젝트가 없습니다. ‘새 프로젝트’로 시작하세요.'}</p>`}`;
  }

  /* 상세 */
  function whoOptions(p, sel) {
    return [['', '담당 미정'], [ME, state.me ? `${state.me}(나)` : '나'], ...p.members.map(m => [m, m])]
      .map(([v, l]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(l)}</option>`).join('');
  }
  function detailView(p) {
    const g = progress(p), k = n => `data-keep="${n}:${esc(p.id)}"`;
    const tasks = p.tasks
      .filter(t => taskFilter === 'all' || (taskFilter === 'mine' ? t.who === ME : !t.done))
      .sort((a, b) => a.done - b.done || (a.date || '9999').localeCompare(b.date || '9999'));
    const rows = tasks.map(t => `<li class="yp-task ${t.done ? 'yp-done' : ''}">
      <label class="yp-hit"><input type="checkbox" data-act="toggle" data-id="${esc(t.id)}" ${t.done ? 'checked' : ''} aria-label="${esc(t.title)} 완료"></label>
      <div class="yp-mid"><div class="yp-name">${esc(t.title)}</div><div class="yp-meta"><span>${esc(nameOf(t.who))}</span>
        <span class="${!t.done && t.date && daysLeft(t.date) < 0 ? 'yp-late' : ''}">${t.date ? niceDate(t.date) + (t.done ? '' : `, ${dday(t.date)}`) : '마감 없음'}</span></div></div>
      <div class="yp-row yp-acts"><button type="button" class="yp-btn yp-text" data-act="task-edit" data-id="${esc(t.id)}" aria-label="${esc(t.title)} 수정">수정</button><button type="button" class="yp-btn yp-text yp-bad" data-act="task-del" data-id="${esc(t.id)}" aria-label="${esc(t.title)} 삭제">삭제</button></div></li>`).join('');
    const tab = (v, l) => `<button type="button" class="yp-btn" data-act="task-filter" data-id="${v}" aria-pressed="${taskFilter === v}">${l}</button>`;
    return `<button type="button" class="yp-btn yp-text" data-act="back" style="margin:0 0 8px -10px">← 프로젝트 목록</button>
    <div class="yp-top"><div>
        <div class="yp-row" style="margin-bottom:6px"><span class="yp-tag ${p.members.length ? 'yp-team' : ''}">${p.members.length ? `팀 ${p.members.length + 1}명` : '개인'}</span>${p.example ? '<span class="yp-tag">예시</span>' : ''}</div>
        <h2 tabindex="-1">${esc(p.title)}</h2>${p.desc ? `<p class="yp-sub" style="font-size:15px;margin-top:4px;white-space:pre-wrap">${esc(p.desc)}</p>` : ''}</div>
      <div class="yp-row"><button type="button" class="yp-btn yp-pri" data-act="share">슬랙에 공유</button><button type="button" class="yp-btn" data-act="edit">정보 수정</button><button type="button" class="yp-btn" data-act="copy">복제</button><button type="button" class="yp-btn yp-bad" data-act="del">삭제</button></div></div>
    <div class="yp-row" style="margin:16px 0">
      <button type="button" class="yp-btn" data-view="work" aria-pressed="true">업무</button>
      <button type="button" class="yp-btn" data-view="chat" aria-pressed="false">대화</button>
    </div><div data-chat hidden></div>
    <div class="yp-cols">
      <div class="yp-stack">
        <section class="yp-card" aria-label="업무">
          <div class="yp-head"><h3>업무 <span class="yp-sub">${g.all ? `${g.all}개 중 ${g.done}개 완료` : ''}</span></h3><div class="yp-row">${tab('all', '전체')}${tab('left', '남은 업무')}${tab('mine', '내 업무')}</div></div>
          <div class="yp-bar" role="progressbar" aria-label="완료율" aria-valuenow="${g.pct}" aria-valuemin="0" aria-valuemax="100" style="margin-bottom:14px"><i style="width:${g.pct}%"></i></div>
          <form class="yp-add" data-form="task"><label>할 일<input name="title" maxlength="120" required placeholder="예: 가정통신문 초안" ${k('t')}></label>
            <label>담당<select name="who" ${k('w')}>${whoOptions(p, p.members.length ? '' : ME)}</select></label>
            <label>마감<input type="date" name="date" max="2099-12-31" ${k('d')}></label><button class="yp-btn yp-pri">추가</button></form>
          ${rows ? `<ul>${rows}</ul>` : `<p class="yp-empty">${p.tasks.length ? '여기에 해당하는 업무가 없습니다.' : '첫 업무를 적어 보세요.'}</p>`}
        </section>
        <section class="yp-card" aria-label="의견"><div class="yp-head"><h3>의견</h3></div>
          ${p.comments.length ? `<ul>${p.comments.map(c => `<li class="yp-say"><div class="yp-sayhead"><span><b>${esc(nameOf(c.who))}</b> <span class="yp-sub">${niceTime(c.at)}</span></span>${c.who === ME ? `<button type="button" class="yp-btn yp-text yp-bad" data-act="say-del" data-id="${esc(c.id)}" aria-label="내 의견 삭제">삭제</button>` : ''}</div><p>${esc(c.text)}</p></li>`).join('')}</ul>` : '<p class="yp-empty">아직 의견이 없습니다.</p>'}
          <form data-form="say" style="display:grid;gap:8px;justify-items:end;margin-top:8px"><textarea name="text" maxlength="2000" required aria-label="의견" placeholder="의견을 적어 주세요" ${k('c')}></textarea><button class="yp-btn yp-pri">의견 남기기</button></form>
        </section>
      </div>
      <div class="yp-stack">
        <section class="yp-card" aria-label="함께하는 사람"><h3>함께하는 사람</h3>
          <ul style="margin-top:6px"><li class="yp-line"><span>${esc(state.me || '나')}${state.me ? ' (나)' : ''}</span></li>${p.members.map(m => `<li class="yp-line"><span>${esc(m)}</span><button type="button" class="yp-btn yp-text yp-bad" data-act="member-del" data-id="${esc(m)}" aria-label="${esc(m)} 빼기">빼기</button></li>`).join('')}</ul>
          <form class="yp-inline" data-form="member"><input name="name" maxlength="60" required aria-label="동료 이름" placeholder="동료 이름" ${k('m')}><button class="yp-btn">추가</button></form>
          <p class="yp-sub" style="margin-top:8px">${p.members.length ? '이름만 적어 두는 단계라 동료에게 알림은 가지 않습니다.' : '직접 입력한 이름은 이 브라우저에만 저장됩니다.'}</p>
        </section>
        <section class="yp-card" aria-label="자료 링크"><div class="yp-head" style="margin-bottom:4px"><h3>자료 링크</h3><button type="button" class="yp-btn" data-act="link-new">링크 추가</button></div>
          ${p.links.length ? `<ul>${p.links.map(l => `<li class="yp-line"><a class="yp-link" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.title || l.url)}</a><button type="button" class="yp-btn yp-text yp-bad" data-act="link-del" data-id="${esc(l.id)}" aria-label="${esc(l.title || l.url)} 링크 삭제">삭제</button></li>`).join('')}</ul>` : '<p class="yp-empty">드라이브 문서나 안내 페이지 주소를 모아 두세요.</p>'}
        </section>
        <section class="yp-card" aria-label="Slack 채널"><div class="yp-head" style="margin-bottom:4px"><h3>Slack 채널</h3><button type="button" class="yp-btn" data-act="slack">${p.slack ? '주소 변경' : '채널 연결'}</button></div>
          ${p.slack ? `<a class="yp-link" href="${esc(p.slack)}" target="_blank" rel="noopener noreferrer">연결한 채널 열기</a>` : '<p class="yp-sub">채널 주소를 넣으면 공유문을 복사한 뒤 바로 열 수 있습니다.</p>'}
        </section>
      </div>
    </div>`;
  }

  let initialId=api.initialId
  async function renderTeam(container){
    const alive=()=>container.isConnected
    try{
      const {mountShared}=await import('./shared.js')
      if(!alive())return
      const chat=async (target,channel)=>{
        const {mountChat}=await import('./chat.js')
        if(target.isConnected&&channel)return mountChat(target,{api:slackRequest,connect:()=>connectAccount(()=>target.isConnected),channel,locked:true,saveChannel:()=>{throw Error()}})
      }
      mountShared(container,{api:slackRequest,connect:()=>connectAccount(alive),initialId,chat})
      initialId=null
    }catch{if(alive())container.textContent='공동 프로젝트를 불러오지 못했습니다. 새로고침해 주세요.'}
  }
  function render() {
    // 다시 그려도 쓰던 글과 초점은 남긴다
    const drafts = new Map([...body.querySelectorAll('[data-keep]')].map(i => [i.dataset.keep, i.value]));
    const f = body.contains(document.activeElement) ? document.activeElement : null;
    const fk = f && { keep: f.dataset.keep, act: f.dataset.act, id: f.dataset.id };
    const p = project();
    if (!p) openId = null;
    body.innerHTML = p ? '<div class="yp-note">이 브라우저에 저장한 프로젝트입니다. Slack으로 보낸 글만 공유됩니다.</div>'+detailView(p) : '<div class="team-area"></div><div class="local-area">'+listView()+'</div>'
    if(!p&&api.shared)renderTeam(body.querySelector('.team-area'))
    for (const i of body.querySelectorAll('[data-keep]')) {
      if (!drafts.has(i.dataset.keep)) continue;
      const v = drafts.get(i.dataset.keep);
      if (i.tagName !== 'SELECT' || [...i.options].some(o => o.value === v)) i.value = v;
    }
    if (fk && (fk.keep || fk.act)) {
      [...body.querySelectorAll('[data-keep],[data-act]')].find(i => (fk.keep ? i.dataset.keep === fk.keep : i.dataset.act === fk.act && i.dataset.id === fk.id))?.focus({ preventScroll: true });
    }
  }
  function go(id) {
    openId = id; taskFilter = 'all'; state = load(); render();
    root.scrollIntoView({ block: 'nearest' });
    if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'start' });
    body.querySelector('h2')?.focus({ preventScroll: true });
  }

  /* 팝업 */
  let onSubmit = null;
  function popup({ title, html = '', ok = '저장', danger = false, submit, buttons }) {
    onSubmit = submit;
    dlg.innerHTML = `<form novalidate><h3 id="yi-prj-dt">${esc(title)}</h3>${html}<p class="yp-err" role="alert" hidden></p>
      <div class="yp-row"><button type="button" class="yp-btn" data-close>${buttons ? '닫기' : '취소'}</button>${buttons || `<button class="yp-btn ${danger ? 'yp-fill-bad' : 'yp-pri'}">${esc(ok)}</button>`}</div></form>`;
    if (!dlg.open) dlg.showModal();
    const first = dlg.querySelector('input:not([type=checkbox]),textarea:not([readonly])') || dlg.querySelector('[data-close]');
    first.focus(); if (first.matches('input:not([type=date])')) first.select();
  }
  const dialogError = msg => { const e = dlg.querySelector('.yp-err'); e.textContent = msg; e.hidden = !msg; };
  const ask = (title, text, ok, run) => popup({ title, html: `<p>${esc(text)}</p>`, ok, danger: true, submit: () => { dlg.close(); run(); } });
  dlg.addEventListener('click', e => { if (e.target.closest('[data-close]')) dlg.close(); });
  dlg.addEventListener('submit', e => {
    e.preventDefault();
    if (!onSubmit) return;
    const f = new FormData(e.target);
    const err = onSubmit({ get: n => str(f.get(n)).trim(), has: n => f.has(n) });
    if (typeof err === 'string') dialogError(err);
  });

  function parseNames(text, p) {
    const names = [...new Set(text.split(/[,，、\n]/).map(s => s.trim()).filter(Boolean))];
    if (names.some(n => n === ME || n === '나' || (state.me && n === state.me))) return { err: '내 이름은 이미 들어 있습니다.' };
    const dup = names.find(n => p?.members.includes(n));
    return dup ? { err: `${dup} 이름은 이미 있습니다. 동명이인이면 과목을 함께 적어 주세요.` } : { names };
  }

  function shareText(p) {
    const g = progress(p);
    const line = t => `• ${t.title} / 담당: ${nameOf(t.who)}${t.date ? ` / 마감: ${niceDate(t.date)}${t.done ? '' : ` (${dday(t.date)})`}` : ''}`;
    const by = (a, b) => (a.date || '9999').localeCompare(b.date || '9999');
    const left = p.tasks.filter(t => !t.done).sort(by), done = p.tasks.filter(t => t.done).sort(by);
    return [`[${p.title}] 업무 공유`, p.desc, g.all ? `전체 ${g.all}개 중 ${g.done}개 완료` : '등록된 업무 없음',
      left.length && `\n남은 업무\n${left.map(line).join('\n')}`,
      done.length && `\n완료한 업무\n${done.map(t => `• ${t.title}`).join('\n')}`,
      p.links.length && `\n자료\n${p.links.map(l => `• ${l.title ? l.title + ': ' : ''}${l.url}`).join('\n')}`,
    ].filter(Boolean).join('\n');
  }
  function shareDialog(p) {
    popup({
      title: '슬랙에 공유',
      html: `<p class="yp-sub">공유할 내용과 자료 링크를 확인하세요. 직접 전송하거나 글을 복사할 수 있습니다.</p>
        <label>공유할 글<textarea name="text" rows="11">${esc(shareText(p))}</textarea></label>
        ${!state.me && p.tasks.some(t => t.who === ME && !t.done) ? '<p class="yp-sub">내 담당 업무가 ‘나’로 적혀 있습니다. 목록 화면에서 내 이름을 정하면 이름으로 바뀝니다.</p>' : ''}
        ${p.slack ? '' : '<p class="yp-sub">채널 주소를 등록하면 복사 후 Slack을 바로 열 수 있습니다.</p>'}
        <div data-slack><p class="yp-sub" role="status">직접 전송하려면 학교 Slack 계정을 연결하세요.</p><button type="button" class="yp-btn">Slack 계정 연결</button></div><p class="yp-ok" role="status" hidden></p>`,
      buttons: `<button type="button" class="yp-btn ${p.slack ? '' : 'yp-pri'}" data-copy>복사</button>${p.slack ? `<a class="yp-btn yp-pri" data-copy href="${esc(p.slack)}" target="_blank" rel="noopener noreferrer">복사하고 슬랙 열기</a>` : ''}`,
    });
    const ta = dlg.querySelector('textarea');
    const box=dlg.querySelector('[data-slack]')
    const status=box.querySelector('p'),action=box.querySelector('button')
    const alive=()=>dlg.open&&box.isConnected
    let stopped=false,used=null // used: 요청을 시작한 세션. 늦은 응답이 새 세션을 지우지 않게 한다
    dlg.addEventListener('close',()=>{stopped=true},{once:true})
    const api=slackRequest
    function problem(e){
      if(!alive())return
      const errors={popup_blocked:'팝업을 허용한 뒤 다시 눌러 주세요.',
       bad_client_secret:'Slack에서 Client Secret을 거부했습니다. Basic Information의 Client Secret을 다시 설정하세요.',
       invalid_client_id:'Slack에서 Client ID를 찾지 못했습니다.',
       invalid_client:'Slack 앱의 Client ID와 Client Secret을 확인하세요.',
       denied:'Slack에서 권한 승인이 취소되었습니다.',
       wrong_team:'JUVILAN 워크스페이스에서 승인해 주세요.',
       missing_user:'사용자 권한이 발급되지 않았습니다. Slack 앱의 User Token Scopes를 확인하세요.',
       invalid_code:'이미 사용했거나 만료된 인증 코드입니다. 연결을 다시 시작하세요.',
       bad_redirect_uri:'Slack에 등록된 Redirect URL과 대시보드 주소가 일치하지 않습니다.',
       network:'Slack 인증 서버에 연결하지 못했습니다.',
       unconfigured:'학교 Slack 앱 설정 전입니다. 지금은 아래에서 글을 복사해 주세요.',origin:'Slack 연결은 전용 HTTPS 주소에서 이용하세요.',expired:'인증이 취소되었거나 만료됐습니다. 다시 연결하세요.',ratelimited:'요청이 많습니다. 잠시 후 다시 시도하세요.',missing_scope:'앱의 권한 설정과 설치 상태를 확인하세요.'}
      status.textContent=errors[e.message]||'Slack에 연결하지 못했습니다. ('+e.message+')'
      if(e.message==='expired'&&used===sessionStorage.getItem(sk))sessionStorage.removeItem(sk)
      action.disabled=false
    }
    async function channels(){
      action.disabled=true
      used=sessionStorage.getItem(sk)
      const data=await api('channels')
      if(!alive()||stopped)return
      action.textContent='연결 해제'
      action.disabled=false
      action.onclick=async()=>{
        if(!confirm('작성 중인 Slack 초안을 삭제하고 이 탭의 연결만 해제합니다. 다른 탭과 브라우저의 Slack 로그인은 그대로 남습니다. 해제할까요?'))return
        action.disabled=true
        try{await api('logout')}catch{}
        sessionStorage.removeItem(sk)
        if(alive())dlg.close()
      }
      status.textContent=data.team+' · '+data.user+' 계정으로 전송합니다.'
      const select=document.createElement('select')
      select.setAttribute('aria-label','보낼 Slack 채널')
      select.add(new Option('참여 중인 채널 선택',''))
      for(const c of data.channels)select.add(new Option((c.private?'비공개 ':'')+'#'+c.name,c.id))
      const send=document.createElement('button')
      send.className='yp-btn yp-pri';send.type='button';send.disabled=true;send.textContent='Slack에 전송'
      select.onchange=()=>{send.disabled=!select.value}
      const linked=p.slack.match(/\/(?:archives|client\/T0997P26GKW)\/([CG][A-Z0-9]+)(?:[/?#]|$)/)?.[1]
      if(data.channels.some(c=>c.id===linked)){select.value=linked;select.onchange()}
      if(!data.channels.length)status.textContent+=' 전송할 수 있는 내부 채널이 없습니다.'
      box.append(select,send)
      send.onclick=async()=>{
        const text=ta.value.trim(),channel=select.value
        if(!channel||!text||text.length>4000){status.textContent='보낼 내용을 1~4,000자로 입력하세요.';return}
        const dest=data.team+' · '+select.selectedOptions[0].text
        if(!confirm(dest+'에 '+data.user+' 계정으로 위 내용을 전송할까요?'))return
        send.disabled=select.disabled=action.disabled=ta.readOnly=true
        status.textContent='전송 중…'
        try{
          await api('send',{text,channel,id:crypto.randomUUID()})
          status.textContent=dest+'에 전송했습니다.'
          send.textContent='전송 완료'
        }catch(e){
          status.textContent=e.message==='channel_changed'?'채널 정보가 변경되었습니다. 창을 다시 열어 주세요.':'전송 완료를 확인하지 못했습니다. 중복을 피하려면 Slack을 먼저 확인하세요.'
        }finally{action.disabled=false}
      }
    }
    action.onclick=async()=>{
      action.disabled=true
      used=null
      try{if(await connectAccount(()=>alive()&&!stopped,m=>status.textContent=m))await channels()}catch(e){problem(e)}
    }
    if(sessionStorage.getItem(sk))channels().catch(problem)
    ta.setSelectionRange(0, 0); ta.scrollTop = 0;
    // 새 탭이 뜨면 비동기 복사가 막힐 수 있어, 누른 순간 바로 끝나는 방식으로 복사한다
    dlg.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', e => {
      ta.focus(); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      const okEl = dlg.querySelector('.yp-ok');
      okEl.hidden = !ok;
      dialogError(ok ? '' : '자동 복사가 막혀 있습니다. 선택된 글을 Ctrl+C(맥은 ⌘C)로 복사해 주세요.');
      if (ok) okEl.textContent = '복사했습니다. 슬랙에 붙여 넣어 주세요.';
      else e.preventDefault();
    }));
  }

  /* 누르기 */
  const acts = {
    open: id => go(id),
    back: () => go(null),
    'list-filter': id => { listFilter = id; render(); },
    'task-filter': id => { taskFilter = id; render(); },
    me: () => popup({
      title: '내 이름', html: `<label>이름<input name="name" maxlength="40" value="${esc(state.me)}" placeholder="예: 홍길동"></label><p class="yp-sub">비워 두면 ‘나’로 표시합니다.</p>`,
      submit: f => {
        const n = f.get('name');
        if (n && state.projects.some(p => p.members.includes(n))) return '프로젝트에 같은 이름의 동료가 있습니다. 구분되게 적어 주세요.';
        dlg.close(); change(s => { s.me = n === '나' || n === ME ? '' : n; }, '내 이름을 저장했습니다.');
      },
    }),
    new: () => popup({
      title: '새 프로젝트', ok: '만들기',
      html: `<label>프로젝트 이름<input name="title" maxlength="80" placeholder="예: 과학 탐구 발표회"></label><label>설명 (선택)<textarea name="desc" maxlength="500"></textarea></label>
        <label>함께할 동료 (선택)<input name="names" placeholder="이름을 쉼표로 구분"></label><p class="yp-sub">동료 없이 만들면 개인 프로젝트이고, 나중에 추가할 수 있습니다.</p>`,
      submit: f => {
        if (!f.get('title')) return '프로젝트 이름을 적어 주세요.';
        const r = parseNames(f.get('names'));
        if (r.err) return r.err;
        const p = { id: uid('p'), title: f.get('title'), desc: f.get('desc'), members: r.names, slack: '', createdAt: Date.now(), example: false, tasks: [], links: [], comments: [] };
        dlg.close(); listFilter = 'all';
        change(s => { s.projects.unshift(p); openId = p.id; taskFilter = 'all'; }, '프로젝트를 만들었습니다.');
        body.querySelector('h2')?.focus();
      },
    }),
    edit: (_, p) => popup({
      title: '프로젝트 정보 수정', html: `<label>프로젝트 이름<input name="title" maxlength="80" value="${esc(p.title)}"></label><label>설명 (선택)<textarea name="desc" maxlength="500">${esc(p.desc)}</textarea></label>`,
      submit: f => {
        if (!f.get('title')) return '프로젝트 이름을 적어 주세요.';
        dlg.close(); changeProject(q => { q.title = f.get('title'); q.desc = f.get('desc'); q.example = false; q.tasks.forEach(t => { t.example = false; }); }, '저장했습니다.');
      },
    }),
    copy: (_, p) => popup({
      title: '프로젝트 복제', ok: '복제하기',
      html: `<label>새 이름<input name="title" maxlength="80" value="${esc(p.title.slice(0, 75))} 사본"></label>
        <div><label class="yp-check"><input type="checkbox" name="team" checked>동료, 담당, Slack 채널 가져오기</label><label class="yp-check"><input type="checkbox" name="dates" checked>마감일 가져오기</label></div>
        <p class="yp-sub">업무와 자료 링크를 복사하고 완료 표시는 지웁니다. 의견은 복사하지 않습니다.</p>`,
      submit: f => {
        if (!f.get('title')) return '새 이름을 적어 주세요.';
        const team = f.has('team'), dates = f.has('dates'), title = f.get('title'), nid = uid('p');
        dlg.close();
        change(s => {
          const src = s.projects.find(x => x.id === p.id);
          if (!src) return false;
          s.projects.unshift({
            id: nid, title, desc: src.desc, members: team ? [...src.members] : [], slack: team ? src.slack : '', createdAt: Date.now(), example: false,
            tasks: src.tasks.map(t => ({ id: uid('t'), title: t.title, who: team || t.who === ME ? t.who : '', date: dates ? t.date : '', done: false, example: false })),
            links: src.links.map(l => ({ ...l, id: uid('l') })), comments: [],
          });
          openId = nid; taskFilter = 'all';
        }, '복제했습니다. 지금 보이는 것이 사본입니다.');
        body.querySelector('h2')?.focus();
      },
    }),
    del: (_, p) => ask('프로젝트를 삭제할까요?', `‘${p.title}’의 업무 ${p.tasks.length}개와 의견, 링크가 모두 지워집니다. 되돌릴 수 없습니다.`, '삭제',
      () => { change(s => { s.projects = s.projects.filter(x => x.id !== p.id); openId = null; }, '프로젝트를 삭제했습니다.'); body.querySelector('h2')?.focus(); }),
    share: (_, p) => shareDialog(p),
    'task-edit': (id, p) => {
      const t = p.tasks.find(x => x.id === id);
      if (!t) return render();
      popup({
        title: '업무 수정', html: `<label>할 일<input name="title" maxlength="120" value="${esc(t.title)}"></label><label>담당<select name="who">${whoOptions(p, t.who)}</select></label><label>마감<input type="date" name="date" max="2099-12-31" value="${esc(t.date)}"></label>`,
        submit: f => {
          if (!f.get('title')) return '할 일을 적어 주세요.';
          dlg.close();
          changeProject(q => { const x = q.tasks.find(y => y.id === id); if (!x) return false; x.title = f.get('title'); x.who = f.get('who'); x.date = cleanDate(f.get('date')); x.example = false; }, '저장했습니다.');
        },
      });
    },
    'task-del': (id, p) => ask('업무를 삭제할까요?', `‘${p.tasks.find(t => t.id === id)?.title ?? ''}’ 업무가 지워집니다.`, '삭제', () => changeProject(q => { q.tasks = q.tasks.filter(t => t.id !== id); }, '업무를 삭제했습니다.')),
    'say-del': id => ask('의견을 삭제할까요?', '지운 의견은 되돌릴 수 없습니다.', '삭제', () => changeProject(q => { q.comments = q.comments.filter(c => c.id !== id); }, '의견을 삭제했습니다.')),
    'link-del': (id, p) => ask('링크를 삭제할까요?', `‘${p.links.find(l => l.id === id)?.title || '이 링크'}’를 목록에서 지웁니다. 원래 자료는 그대로 있습니다.`, '삭제', () => changeProject(q => { q.links = q.links.filter(l => l.id !== id); }, '링크를 삭제했습니다.')),
    'member-del': (name, p) => {
      const n = p.tasks.filter(t => t.who === name).length;
      ask(`${name} 님을 뺄까요?`, (n ? `맡은 업무 ${n}개는 ‘담당 미정’으로 바뀝니다.` : '맡은 업무는 없습니다.') + (p.members.length === 1 ? ' 남은 동료가 없어 개인 프로젝트가 됩니다.' : ''), '빼기',
        () => changeProject(q => { q.members = q.members.filter(m => m !== name); q.tasks.forEach(t => { if (t.who === name) t.who = ''; }); }, `${name} 님을 뺐습니다.`));
    },
    'link-new': () => popup({
      title: '자료 링크 추가', ok: '추가', html: '<label>주소<input name="url" inputmode="url" placeholder="https://"></label><label>이름 (선택)<input name="title" maxlength="100" placeholder="예: 운영 계획 문서"></label>',
      submit: f => {
        const url = webUrl(f.get('url'));
        if (!url) return 'https://로 시작하는 주소를 넣어 주세요.';
        dlg.close(); changeProject(q => { q.links.push({ id: uid('l'), title: f.get('title'), url }); }, '링크를 추가했습니다.');
      },
    }),
    slack: (_, p) => popup({
      title: 'Slack 채널 연결', html: `<label>채널 주소<input name="url" inputmode="url" value="${esc(p.slack)}" placeholder="https://학교이름.slack.com/archives/C…"></label><p class="yp-sub">슬랙에서 채널 이름을 오른쪽 클릭해 링크를 복사하세요. 비우고 저장하면 연결이 풀립니다.</p>`,
      submit: f => {
        const raw = f.get('url'), url = slackUrl(raw);
        if (raw && !url) return 'slack.com 채널 주소를 넣어 주세요.';
        dlg.close(); changeProject(q => { q.slack = url; }, url ? 'Slack 채널을 연결했습니다.' : 'Slack 연결을 풀었습니다.');
      },
    }),
  };
  const needsProject = new Set(['edit', 'copy', 'del', 'share', 'task-edit', 'task-del', 'say-del', 'link-del', 'member-del', 'link-new', 'slack']);
  body.addEventListener('click', async e => {
    if(e.target.closest('.team-area'))return
    const tab=e.target.closest('[data-view]')
    if(!tab||tab.getAttribute('aria-pressed')==='true')return
    const parent=body.querySelector('[data-chat]'),p=project()
    if(!parent||!p)return
    const chat=tab.dataset.view==='chat'
    for(const t of body.querySelectorAll('[data-view]'))t.setAttribute('aria-pressed',String(t===tab))
    body.querySelector('.yp-cols').hidden=chat
    parent.hidden=!chat
    parent.replaceChildren()
    if(!chat)return
    const el=document.createElement('div')
    parent.append(el)
    el.textContent='Slack 대화를 준비하고 있습니다…'
    try{
      const {mountChat}=await import('./chat.js')
      if(!el.isConnected)return
      const current=p.slack.match(/\/(?:archives|client\/T0997P26GKW)\/([CG][A-Z0-9]+)(?:[/?#]|$)/)?.[1]||''
      mountChat(el,{api:slackRequest,connect:()=>connectAccount(()=>el.isConnected),channel:current,saveChannel:id=>{
        if(!el.isConnected)return
        const fresh=load(),row=fresh.projects.find(t=>t.id===p.id)
        if(!row||row.slack!==p.slack){toast('다른 창에서 채널 정보가 바뀌었습니다. 프로젝트를 다시 열어 주세요.');throw Error('conflict')}
        row.slack=id?'https://app.slack.com/client/T0997P26GKW/'+id:''
        if(!save(fresh)){toast('채널을 저장하지 못했습니다.');throw Error('storage')}
        p.slack=row.slack
        const card=body.querySelector('[aria-label="Slack 채널"]')
        if(card){
          const tmp=document.createElement('div')
          tmp.innerHTML=detailView(p)
          card.replaceWith(tmp.querySelector('[aria-label="Slack 채널"]'))
        }
      }})
    }catch{el.textContent='대화 화면을 불러오지 못했습니다. 새로고침해 주세요.'}
  })
  body.addEventListener('click', e => {
    if(e.target.closest('.team-area'))return
    const b = e.target.closest('[data-act]');
    if (!b || b.dataset.act === 'toggle') return;
    state = load();
    const p = project();
    if (needsProject.has(b.dataset.act) && !p) { go(null); toast('다른 창에서 삭제된 프로젝트입니다.'); return; }
    acts[b.dataset.act]?.(b.dataset.id, p);
  });
  body.addEventListener('change', e => {
    const { act, id } = e.target.dataset;
    if (act !== 'toggle') return;
    const done = e.target.checked;
    changeProject(p => { const t = p.tasks.find(x => x.id === id); if (!t) return false; t.done = done; });
  });
  body.addEventListener('submit', e => {
    if(e.target.closest('.team-area'))return
    e.preventDefault();
    const form = e.target, f = new FormData(form), v = n => str(f.get(n)).trim();
    const clear = names => names.forEach(n => { form.elements[n].value = ''; });
    state = load();
    if (form.dataset.form === 'task') {
      if (!v('title')) return toast('할 일을 적어 주세요.');
      clear(['title', 'date']); form.elements.title.focus();
      changeProject(p => { p.tasks.push({ id: uid('t'), title: v('title'), who: v('who'), date: cleanDate(v('date')), done: false, example: false }); }, '업무를 추가했습니다.');
    } else if (form.dataset.form === 'say') {
      if (!v('text')) return toast('의견을 적어 주세요.');
      clear(['text']);
      changeProject(p => { p.comments.push({ id: uid('c'), who: ME, text: v('text'), at: Date.now() }); }, '의견을 남겼습니다.');
    } else if (form.dataset.form === 'member') {
      const p = project(), r = parseNames(v('name'), p);
      if (r.err) return toast(r.err);
      if (!r.names.length) return toast('동료 이름을 적어 주세요.');
      const first = p && !p.members.length;
      clear(['name']); form.elements.name.focus();
      changeProject(q => { q.members.push(...r.names); }, first ? '이름을 기록했습니다.' : '이름을 기록했습니다.');
    }
  });

  // 연결을 해제하면 공유창, 공동 프로젝트, 대화에 남은 Slack 글을 지우고 다시 그린다
  forget = () => {
    if (dlg.querySelector('[data-slack]')) { dlg.close(); dlg.replaceChildren(); }
    render();
  };
  render();
}
let forget = null; // 마지막으로 그린 화면만 정리한다
globalThis.addEventListener?.('yi-slack-logout', () => forget?.());


import {slackRequest,connectAccount} from './direct.js'
export {slackRequest,connectAccount}
const sk='yi-slack-session'
