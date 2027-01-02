// 주간 시간표. 시간표 화면과 대시보드가 함께 쓴다. 누르면 기록하는 창이, 빈 곳을 누르면 넣을 일을 고르는 창이 열린다.
// 마우스로 끌면 다른 시간으로 옮긴다. 휴대폰에서는 고른 하루만 보인다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as S from '../domain/slots.js';
import { html, $, raw } from '../core/html.js';
import { ctxOf, setting } from '../core/store.js';
import { on, toast, openDialog, run } from '../core/app.js';
import { icon } from './parts.js';
import { hue } from './hue.js';
import './took.js';

const MARK = { do: '했음', swap: '대신 했음', skip: '쉼', miss: '기록 없음', plan: '예정' };
const mark = b => (b.state === 'do' ? icon('check', 14) : b.state === 'swap' ? icon('swap', 14) : '');
const span = b => `${b.time}부터 ${S.toTime(Math.min(1440, S.toMin(b.time) + b.mins))}까지`;
const attrs = (b, d, place) => raw(`data-act="dayCard" data-kind="act" data-id="${b.action.id}" data-date="${d}" data-key="tt${place}${b.action.id}${d}"`);
const name = (b, d) => `${b.action.title}, ${D.fmtDow(d)}${b.time ? ` ${span(b)}` : ', 시각 없음'}, ${MARK[b.state]}`;
export const blockRow = (b, d, place = 'm') => html`<button class="tt-chip ${b.state}" ${hue(b.goal)} ${attrs(b, d, place)} aria-label="${name(b, d)}">${mark(b)}<b>${b.action.title}</b></button>`;

function block(b, d, from, all, small) {
  const tall = b.to - b.from >= (small ? 80 : 60); // 두 줄이 들어갈 만큼 긴 일에만 시각을 함께 적는다
  return html`<button class="tt-b ${b.state} ${tall ? 'tall' : ''}" ${hue(b.goal)} ${attrs(b, d, 'b')} style="top:${((b.from - from) / all * 100).toFixed(3)}%;height:${((b.to - b.from) / all * 100).toFixed(3)}%;left:${(b.lane / b.of * 100).toFixed(2)}%;width:${(100 / b.of).toFixed(2)}%" title="${b.action.title}, ${span(b)}" aria-label="${name(b, d)}"><span>${mark(b)}<b>${b.action.title}</b></span>${tall && html`<small>${b.time}~${S.toTime(b.to)}</small>`}</button>`;
}
export function timetable(d, base, small = false) {
  const c = ctxOf(), t = D.today(), ws = D.weekStart(d), days = D.range(ws, D.add(ws, 6)), lists = days.map(x => S.dayBlocks(c, x, t)), timed = lists.map(S.lanes), flat = timed.flat(), hours = setting('hours', S.NO_HOURS), wins = days.map((_, i) => S.windows(hours, i)), open = hours.free.length > 0;
  const from = Math.floor(Math.min(420, ...flat.map(b => b.from), ...wins.flat().map(w => w[0])) / 60), to = Math.ceil(Math.max(1380, ...flat.map(b => b.to)) / 60), all = (to - from) * 60, rows = Array.from({ length: to - from }, (_, i) => from + i), any = lists.map(l => l.filter(b => !b.time)), now = new Date().getHours() * 60 + new Date().getMinutes();
  const shade = list => { let x = from * 60; const out = []; for (const [a, b] of [...list, [to * 60, to * 60]]) { if (a > x) out.push([x, a]); x = Math.max(x, b); } return out; };
  return html`<div class="tt" style="--rows:${rows.length}"><div class="tt-head"><span></span>${days.map((x, i) => html`<a href="#${base}/${x}" class="${x === t ? 'now' : ''} ${x === d ? 'sel' : ''}" aria-label="${D.fmtDow(x)}, 일정 ${lists[i].length}개" ${x === d && raw('aria-current="date"')}><small>${D.DAYS[i]}</small><b>${+x.slice(8)}</b></a>`)}</div>
  ${any.some(l => l.length) ? html`<div class="tt-any"><small>시각<br>없음</small>${days.map((x, i) => html`<div class="${x === d ? 'sel' : ''}">${any[i].map(b => blockRow(b, x, 'a'))}</div>`)}</div>` : ''}
  <div class="tt-body"><div class="tt-hours" aria-hidden="true">${rows.map(h => html`<small>${h}</small>`)}</div>${days.map((x, i) => html`<div class="tt-col ${x === d ? 'sel' : ''} ${x === t ? 'now' : ''}" data-act="slotNew" data-date="${x}" data-from="${from * 60}" data-all="${all}">${open && shade(wins[i]).map(([a, b]) => html`<i class="tt-shut" style="top:${(a / 60 - from) / rows.length * 100}%;height:${(b - a) / 60 / rows.length * 100}%"></i>`)}${timed[i].map(b => block(b, x, from * 60, all, small))}${x === t && now > from * 60 && now < to * 60 ? html`<u style="top:${(now - from * 60) / all * 100}%"></u>` : ''}</div>`)}</div></div>`;
}

/* 끌어서 옮기기. 마우스에서만 된다. 손가락과 자판에서는 일을 눌러 시각을 바꾼다. */
let drag = null, pos = null;
document.addEventListener('pointerdown', e => {
  const col = e.target.closest?.('.tt-col'); pos = col ? e.clientY : null; const el = e.target.closest?.('.tt-b');
  if (!el || e.button || e.pointerType !== 'mouse') return; const box = el.parentElement.getBoundingClientRect();
  drag = { el, x: e.clientX, y: e.clientY, grab: e.clientY - el.getBoundingClientRect().top, h: box.height, all: +el.parentElement.dataset.all, on: false };
});
document.addEventListener('pointermove', e => {
  if (!drag) return; if (!drag.el.isConnected) { drag = null; return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.on && Math.hypot(dx, dy) < 6) return;
  drag.on = true; drag.el.classList.add('drag'); drag.el.style.transform = `translate(${dx}px,${dy}px)`; e.preventDefault();
});
document.addEventListener('pointercancel', () => { if (drag) { drag.el.style.transform = ''; drag.el.classList.remove('drag'); drag = null; } });
document.addEventListener('pointerup', e => {
  const g = drag; drag = null; if (!g?.on) return; g.el.style.transform = ''; g.el.classList.remove('drag');
  // 끌고 나서 이어지는 누르기는 무시한다.
  const stop = x => { x.stopPropagation(); x.preventDefault(); }; window.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', stop, true));
  const col = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.matches('.tt-col')); if (!col) return;
  const r = col.getBoundingClientRect(), raw = +col.dataset.from + (e.clientY - g.grab - r.top) / r.height * g.all, time = S.toTime(Math.max(0, Math.min(1410, Math.round(raw / 15) * 15)));
  const { id, date } = g.el.dataset, to = col.dataset.date, c = ctxOf(), a = c.state.actions.find(x => x.id === id), p = P.nextPlan(a, date); if (to === date && !c.byAction.get(id).get(date) && time === P.timeOn(c, a, date)) return;
  const log = c.byAction.get(id).get(date);
  if (log) return to !== date ? toast('한 일은 다른 날로 옮기지 않습니다. 같은 날 안에서 시각만 고칠 수 있습니다.') : log.kind === 'do' ? run('tookMove', { id, date, time }) : toast('쉰 날은 옮기지 않습니다.');
  const fixed = !P.isFlex(p) && !P.isSpan(p); if (to !== date && (fixed || S.everyDay(p))) return toast(`${a.title}: 하는 요일이 정해져 있어 시간만 옮길 수 있습니다. 요일은 목표 고치기에서 바꿉니다.`);
  const go = when => run('slotMove', { id, date, to, time, when }); if (P.isSpan(p) || p.repeat === 'month') return go('once');
  openDialog('언제부터 이렇게 할까요?', html`<p><b>${a.title}</b>을 ${D.fmtDow(to)} ${time}로 옮깁니다.</p><div class="picks"><button class="btn" data-act="slotMove" data-id="${id}" data-date="${date}" data-to="${to}" data-time="${time}" data-when="once">이번만 옮기기</button><button class="btn" data-act="slotMove" data-id="${id}" data-date="${date}" data-to="${to}" data-time="${time}" data-when="week">매주 ${D.DAYS[D.dow(to)]}요일마다 이 시각에 하기</button></div>`);
});
on({
  slotNew(d, el) {
    const r = el.getBoundingClientRect(), y = pos == null ? 0 : pos - r.top, m = Math.floor((+d.from + y / r.height * +d.all) / 30) * 30;
    run('slotPick', { date: d.date, time: S.toTime(Math.max(0, Math.min(1410, m))) });
  },
});
