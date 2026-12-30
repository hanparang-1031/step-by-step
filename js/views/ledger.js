// 실행 기록판. 대시보드에는 작게, 누르면 큰 창으로 목표마다 한 날과 못 한 날을 보여 준다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import { marks, tally, tallyText, MARKS } from '../domain/ledger.js';
import { html, $, $$ } from '../core/html.js';
import { ctxOf } from '../core/store.js';
import { on, onInput, openDialog, closeDialog, go, render } from '../core/app.js';
import { icon, tone, seg } from '../ui/parts.js';

let small = 'all';
const big = { goal: 'all', weeks: 4, back: 0, g: null, d: null };
const RANGES = [[4, '4주'], [12, '12주'], [26, '26주'], [52, '1년']];
const label = (g, d, m) => `${g.title}, ${D.fmtDow(d)}, ${MARKS[m.k]}`;
const weekStarts = (from, to) => { const out = []; for (let w = D.weekStart(from); w <= to; w = D.add(w, 7)) out.push(w); return out; };
const legend = keys => html`<ul class="lg-key">${keys.map(k => html`<li><i class="mk ${k}"></i>${MARKS[k]}</li>`)}</ul>`;
// 여러 목표를 견줄 때 쓰는 이름. 진행 중인 목표가 하나면 고를 것도 없다.
const picked = (id, goals) => goals.find(g => g.id === id) || null;

// 큰 창의 칸은 누를 수 있고, 작은 판의 칸은 그림이다.
const cell = (g, d, m, live) => (live
  ? html`<button type="button" class="mk ${m.k}" data-act="lgDay" data-g="${g.id}" data-d="${d}" data-key="lg${g.id}${d}" tabindex="${g.id === big.g && d === big.d ? 0 : -1}" aria-pressed="${String(g.id === big.g && d === big.d)}" title="${label(g, d, m)}" aria-label="${label(g, d, m)}" ${m.k === 'f' && 'disabled'}></button>`
  : html`<i class="mk ${m.k}" title="${label(g, d, m)}"></i>`);

// 목표가 줄, 날짜가 칸인 표
function rows(c, goals, days, t, live) {
  return html`<div class="lg-rows ${live ? 'live' : ''}" style="--n:${days.length}"><div class="lg-row lg-days" aria-hidden="true"><span></span>${days.map((d, i) => html`<small class="${d === t ? 'now' : ''} ${D.dow(d) === 0 && i ? 'wk0' : ''}">${live ? html`${D.DAYS[D.dow(d)]}<b>${+d.slice(8)}</b>` : D.DAYS[D.dow(d)]}</small>`)}</div>
  ${goals.map(g => html`<div class="lg-row" ${tone(g)}><span class="lg-name" title="${g.title}">${g.title}${live && html`<small>${tallyText(tally(c, g, days[0], days.at(-1), t), g)}</small>`}</span>${days.map(d => cell(g, d, marks(c, d, t).get(g.id), live))}</div>`)}</div>`;
}
// 목표 하나를 주마다 세로 한 줄로 이어 보여 주는 판
function heat(c, g, from, to, t, live, solo) {
  // 목표를 시작하기 전의 빈 자리는 줄이되, 적어도 12주는 보여 준다.
  const ws = weekStarts(D.min(D.max(from, D.weekStart(g.start)), D.max(from, D.add(to, -83))), to);
  return html`<div class="lg-heat ${live ? 'live' : ''}" ${tone(g)} style="--n:${ws.length};--c:${solo ? 46 : 32}px"><div class="lg-col lg-dow" aria-hidden="true"><small></small>${D.DAYS.map((x, i) => html`<span>${i % 2 ? '' : x}</span>`)}</div>${ws.map((w, i) => { const m = +D.add(w, 6).slice(5, 7), show = !i || m !== +D.add(w, -1).slice(5, 7); return html`<div class="lg-col"><small>${show ? `${m}월` : ''}</small>${D.range(w, D.add(w, 6)).map(d => cell(g, d, marks(c, d, t).get(g.id), live))}</div>`; })}</div>`;
}
// 목표 하나의 4주. 달력처럼 날짜와 표시를 함께 적는다.
const calendar = (c, g, days, t) => html`<div class="lg-cal" ${tone(g)}>${D.DAYS.map(x => html`<small aria-hidden="true">${x}</small>`)}${days.map(d => { const m = marks(c, d, t).get(g.id); return html`<div class="lg-date ${d === t ? 'now' : ''}"><b>${d.slice(8) === '01' || d === days[0] ? `${+d.slice(5, 7)}/${+d.slice(8)}` : +d.slice(8)}</b>${cell(g, d, m, true)}<small>${m.k === 'f' || m.k === 'z' ? '' : MARKS[m.k]}</small></div>`; })}</div>`;

// 날마다 마친 비율을 불빛으로 보여 주는 판. 세로 한 줄이 한 주다.
export function matrix(c, from, to, t) {
  const weeks = []; for (let w = D.weekStart(from); w <= to; w = D.add(w, 7)) weeks.push(w); let days = 0;
  const cols = weeks.map((w, i) => { const m = +D.add(w, 6).slice(5, 7), show = !i || m !== +D.add(w, -1).slice(5, 7); return html`<div class="mx-col"><small>${show ? `${m}월` : ''}</small>${D.range(w, D.add(w, 6)).map(d => { if (d > t || d < from) return html`<i class="f"></i>`; const s = P.dayScore(c, d); if (s.done) days++; const k = !s.total ? 'z' : !s.done ? 'n' : s.done === s.total ? 'd' : s.done / s.total >= 0.5 ? 'b' : 'a'; return html`<i class="${k}" title="${D.fmt(d)}: ${s.total ? `${s.total}개 가운데 ${s.done}개` : '정한 일 없음'}"></i>`; })}</div>`; });
  return { days, view: html`<div class="mx" role="img" aria-label="실행한 날 ${days}일">${cols}</div>` };
}
export function panel() {
  const c = ctxOf(), t = D.today(), goals = P.activeGoals(c), g = picked(small, goals), ws = D.weekStart(t), from = g ? D.add(ws, -7 * 25) : D.add(t, -13), n = g && tally(c, g, from, t, t);
  return html`<section class="panel ledger"><div class="p-head"><h2>실행 기록판</h2><button class="btn tiny" data-act="ledger" data-key="ledger">${icon('expand', 18)}크게 보기</button></div>
  <div class="lg-bar"><select data-in="lgGoal" data-key="lgGoal" aria-label="기록판에서 볼 목표"><option value="all" ${!g && 'selected'}>전체 목표</option>${goals.map(x => html`<option value="${x.id}" ${x === g && 'selected'}>${x.title}</option>`)}</select><span class="readout">${g ? `최근 26주, ${tallyText(n, g)}` : '최근 2주'}</span></div>
  <div class="lg-open" data-act="ledger">${g ? heat(c, g, from, D.add(ws, 6), t) : rows(c, goals, D.range(from, t), t)}</div>${legend(['d', 'p', 's', 'n', 'r', ...((g ? [g] : goals).some(x => x.form === 'limit') ? ['w'] : [])])}</section>`;
}

function dayBar(c, t) {
  const g = c.goal.get(big.g), m = g && marks(c, big.d, t).get(g.id);
  if (!m || m.k === 'f') return html`<p class="muted">칸을 누르면 그날 무엇을 했는지 보입니다.</p>`;
  return html`<div><b>${D.fmtDow(big.d)}</b><span>${g.title}</span><p>${m.lines.length ? m.lines.join(' · ') : '정한 일이 없던 날입니다.'}</p></div><button class="btn" data-act="lgOpenDay" data-d="${big.d}">이날 기록 열기</button>`;
}
function body() {
  const c = ctxOf(), t = D.today(), goals = P.activeGoals(c), g = picked(big.goal, goals), to = D.add(D.weekStart(t), 6 - big.back * big.weeks * 7), from = D.add(to, 1 - big.weeks * 7), days = D.range(from, to);
  const first = goals.reduce((x, y) => D.min(x, y.start), t), show = g ? [g] : goals;
  const main = big.weeks === 4 ? (g ? calendar(c, g, days, t) : rows(c, goals, days, t, true))
    : html`<div class="lg-stack ${!g && D.diff(D.max(from, first), to) < 98 ? 'pairs' : ''}">${show.map(x => html`<section><h3>${x.title}<small>${tallyText(tally(c, x, from, to, t), x)}</small></h3>${heat(c, x, from, to, t, true, !!g)}</section>`)}</div>`;
  return html`<div class="lg-tools"><div class="seg wrap" role="group" aria-label="볼 목표"><button type="button" data-act="lgPick" data-v="all" data-key="lgPick-all" aria-pressed="${String(!g)}">전체 목표</button>${goals.map(x => html`<button type="button" data-act="lgPick" data-v="${x.id}" data-key="lgPick-${x.id}" aria-pressed="${String(x === g)}">${x.title}</button>`)}</div>
  <div class="row">${seg('lgWeeks', big.weeks, RANGES, '기간')}<div class="lg-move"><button class="icon-btn" data-act="lgMove" data-v="1" data-key="lgBack" aria-label="이전 기간" ${from <= first && 'disabled'}>${icon('left')}</button><b>${D.fmt(from)} ~ ${D.fmt(D.min(to, t))}</b><button class="icon-btn" data-act="lgMove" data-v="-1" data-key="lgNext" aria-label="다음 기간" ${!big.back && 'disabled'}>${icon('right')}</button></div></div></div>
  <div class="lg-scroll">${main}</div>${legend(['d', 'p', 's', 'n', 'r', 't', 'w', 'z'])}<div class="lg-day" id="lg-day" aria-live="polite">${dayBar(c, t)}</div>`;
}
function draw(key) {
  const box = $('#ledger'); if (!box) return;
  box.innerHTML = body();
  // 화면이 좁아 옆으로 밀리면 가장 가까운 날부터 보여 준다.
  const s = $('.lg-scroll', box); s.scrollLeft = s.scrollWidth;
  if (!$('.mk[tabindex="0"]', box)) $$('.mk:not(:disabled)', box).at(-1)?.setAttribute('tabindex', '0');
  if (key) $(`[data-key="${CSS.escape(key)}"]`, box)?.focus({ preventScroll: true });
}
function select(g, d) {
  Object.assign(big, { g, d });
  $$('#ledger button.mk').forEach(x => { const me = x.dataset.g === g && x.dataset.d === d; x.setAttribute('aria-pressed', String(me)); x.tabIndex = me ? 0 : -1; });
  $('#lg-day').innerHTML = dayBar(ctxOf(), D.today());
}
// 화살표로 칸을 옮긴다. 표에서는 위아래가 목표, 판에서는 위아래가 하루이고 좌우가 한 주이다.
document.addEventListener('keydown', e => {
  const el = e.target.closest?.('#ledger button.mk'), at = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key); if (!el || at < 0) return;
  e.preventDefault(); const { g, d } = el.dataset, sign = at % 2 ? 1 : -1, find = (x, y) => $(`#ledger [data-key="lg${CSS.escape(x)}${y}"]:not(:disabled)`); let to;
  if (el.closest('.lg-rows') && at > 1) { const ids = P.activeGoals(ctxOf()).map(x => x.id); for (let i = ids.indexOf(g) + sign; ids[i] && !to; i += sign) to = find(ids[i], d); }
  else to = find(g, D.add(d, sign * (el.closest('.lg-heat') ? (at < 2 ? 7 : 1) : el.closest('.lg-cal') && at > 1 ? 7 : 1)));
  if (to) { select(to.dataset.g, to.dataset.d); to.focus(); }
});
onInput({ lgGoal(el, type) { if (type === 'change' && el.value !== small) { small = el.value; render(); } } });
on({
  ledger() { const g = picked(small, P.activeGoals(ctxOf())); Object.assign(big, { goal: g ? g.id : 'all', weeks: g ? 26 : 4, back: 0, g: null, d: null }); openDialog('실행 기록판', html`<div id="ledger"></div>`, 'full'); draw(`lgPick-${big.goal}`); },
  lgPick(d) { big.goal = d.v; if (d.v !== 'all' && big.g !== d.v) big.g = big.d = null; draw(`lgPick-${d.v}`); },
  lgWeeks(d) { big.weeks = +d.v; big.back = 0; draw(`lgWeeks-${d.v}`); },
  lgMove(d) { big.back = Math.max(0, big.back + +d.v); draw(d.v === '1' ? 'lgBack' : 'lgNext'); },
  lgDay: d => select(d.g, d.d),
  lgOpenDay(d) { closeDialog(); go(`today/${d.d}`); },
});
