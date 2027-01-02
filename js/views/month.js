// 월 달력. 날마다 놓인 일과 그날 끝나는 중간 목표, 단계를 함께 본다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as S from '../domain/slots.js';
import * as X from '../domain/periods.js';
import { html } from '../core/html.js';
import { ctxOf } from '../core/store.js';
import { icon } from '../ui/parts.js';
import { hue } from '../ui/hue.js';
import { tabs } from './week.js';

const MANY = 4;
function dueOn(c, from, to) {
  const out = new Map(), add = (d, x) => { if (d >= from && d <= to) out.set(d, [...(out.get(d) || []), x]); };
  for (const g of P.activeGoals(c)) {
    for (const x of c.parts.get(g.id)) if (x.level !== 'day') add(X.at(g, x.level, x.start).end, { g, title: x.title, done: !!x.done_on });
    for (const s of c.steps.get(g.id)) if (s.due) add(s.due, { g, title: s.title, done: !!s.done_on });
    add(g.end, { g, title: `${g.title} 끝나는 날`, done: false });
  }
  return out;
}
export const view = {
  title: '월 달력', nav: 'week',
  render(arg) {
    const c = ctxOf(), t = D.today(), d = /^\d{4}-\d\d-\d\d$/.test(arg || '') ? arg : t, a = D.monthStart(d), z = D.monthEnd(d), from = D.weekStart(a), to = D.add(D.weekStart(z), 6), due = dueOn(c, from, to), cur = a === D.monthStart(t);
    const cell = x => {
      const list = S.dayBlocks(c, x, t), ends = due.get(x) || [], rows = [...ends.map(e => html`<span class="m-due ${e.done ? 'do' : ''}" ${hue(e.g)}>${icon(e.done ? 'check' : 'done', 13)}<b>${e.title}</b></span>`), ...list.map(b => html`<span class="tt-chip ${b.state}" ${hue(b.goal)}>${b.state === 'do' ? icon('check', 13) : b.state === 'swap' ? icon('swap', 13) : ''}<b>${b.action.title}</b></span>`)];
      return html`<a class="m-day ${x === t ? 'now' : ''} ${x < a || x > z ? 'out' : ''}" href="#today/${x}" aria-label="${D.fmtDow(x)}, 일 ${list.length}개${ends.length ? `, 끝나는 것 ${ends.map(e => e.title).join(', ')}` : ''}"><em>${+x.slice(8)}</em>${rows.slice(0, rows.length > MANY ? MANY - 1 : MANY)}${rows.length > MANY ? html`<small>${rows.length - MANY + 1}개 더</small>` : ''}</a>`;
    };
    return html`<div class="head"><div><h1>${+d.slice(0, 4)}년 ${+d.slice(5, 7)}월</h1><p>날을 누르면 그날의 할 일이 열립니다.</p></div>${tabs('month', d)}<div class="row"><button class="icon-btn" data-act="go" data-to="month/${D.monthStart(D.add(a, -1))}" aria-label="지난달">${icon('left')}</button>${!cur && html`<button class="btn" data-act="go" data-to="month">이번 달</button>`}<button class="icon-btn" data-act="go" data-to="month/${D.add(z, 1)}" aria-label="다음 달">${icon('right')}</button></div></div>
    <section class="panel m-cal"><div class="m-grid m-names" aria-hidden="true">${D.DAYS.map(n => html`<small>${n}</small>`)}</div><div class="m-grid">${D.range(from, to).map(cell)}</div><p class="legend"><span>${icon('done', 16)}중간 목표나 단계가 끝나는 날</span><span>${icon('check', 16)}마친 일</span></p></section>`;
  },
};
