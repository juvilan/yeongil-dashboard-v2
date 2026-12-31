// 달력 본문(요일·날짜·범례). 카드가 작으면 예전처럼 점, 크면(컨테이너 질의) 날짜 칸에 일정 제목과 '+n' 을 보인다.
// 제목 몇 개를 보일지는 CSS 가 카드 높이로 고른다 → '+n' 도 단계마다 미리 만들어 두고 맞는 것만 보인다.
const LEVELS = [1, 2, 3, 4, 5, 6];   // 카드 높이 단계별로 보일 제목 수 (calendar.css 의 @container 와 맞춤)
const MAX = LEVELS[LEVELS.length - 1];

export function calendar({ week, start, last, prefix, pad, chosen, today, events, dot, palette, esc }) {
  const now = today(), lead = start.getDay(), rows = Math.ceil((lead + last) / 7);
  const byDay = new Map();
  for (const e of events) { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); }
  const days = Array.from({ length: last }, (_, i) => {
    const day = prefix + pad(i + 1), list = byDay.get(day) || [];
    const kinds = [...new Set(list.map(e => e.k))];
    const titles = list.slice(0, MAX).map((e, j) => {
      const c = palette[e.k] || ['#888', '#eee'];
      return `<span class="ev l${j + 1}" style="--dot:${c[0]};--bg:${c[1]}" title="${esc((e.time ? e.time + ' ' : '') + e.title)}">${esc(e.title)}</span>`;
    }).join('');
    const more = LEVELS.filter(n => list.length > n).map(n => `<span class="more m${n}">+${list.length - n}</span>`).join('');
    const cls = day === chosen ? 'chosen' : now === day ? 'now' : '';
    const label = `${i + 1}일${list.length ? ', 일정 ' + list.length + '개' : ''}`;
    return `<button data-a="day:${day}" class="${cls}" aria-pressed="${day === chosen}" aria-label="${label}"><b class="num">${i + 1}</b><span class="marks">${kinds.map(dot).join('')}</span><span class="evs">${titles}${more}</span></button>`;
  }).join('');
  return `<div class="cal" style="--rows:${rows}"><div class="week">${week.map(w => '<small>' + w + '</small>').join('')}${'<span></span>'.repeat(lead)}${days}</div>`
    + `<div class="legend">${Object.keys(palette).map(k => '<span>' + dot(k) + k + '</span>').join('')}</div></div>`;
}
