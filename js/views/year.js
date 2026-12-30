import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as G from '../domain/progress.js';
import { html } from '../core/html.js';
import { ctxOf } from '../core/store.js';
import { icon, tone, empty, formTag } from '../ui/parts.js';
import { periodsOf, NOW_NAME } from '../domain/periods.js';
import { matrix } from './ledger.js';

// 12월에 다음 해를 볼 때는 지금이 보이도록 12월부터 펼친다.
export function windowOf(y, t) { const pre = t.slice(5, 7) === '12' && y === +t.slice(0, 4) + 1; return { start: pre ? `${y - 1}-12-01` : `${y}-01-01`, end: `${y}-12-31` }; }
export function defaultYear(goals, t) {
  const y = +t.slice(0, 4); if (t.slice(5, 7) !== '12') return y;
  return goals.some(g => g.end > `${y}-12-31`) ? y + 1 : y;
}
export const view = {
  title: '한 해', nav: 'year',
  render(arg) {
    const c = ctxOf(), t = D.today(), all = c.state.goals.filter(g => g.status !== 'wait' && g.status !== 'dropped'), y = /^\d{4}$/.test(arg || '') ? +arg : defaultYear(all, t), w = windowOf(y, t);
    const goals = all.filter(g => g.start <= w.end && g.end >= w.start).sort((a, b) => (a.status === b.status ? a.sort - b.sort : a.status === 'focus' ? -1 : b.status === 'focus' ? 1 : 0)), n = D.span(w.start, w.end), x = d => D.diff(w.start, d) / n * 100;
    const months = []; for (let d = w.start; d <= w.end; d = D.add(D.monthEnd(d), 1)) months.push(d);
    const dates = goals.filter(P.isActive).flatMap(g => [...c.steps.get(g.id).filter(s => s.due && !s.done_on).map(s => ({ d: s.due, g, text: s.title })), ...(g.form === 'reach' ? G.segments(g).map(s => ({ d: s.end, g, text: `중간 지점 ${P.num(G.pointAt(g, s.end, c))}${g.config.unit}` })) : []), ...(['sum', 'habit', 'limit', 'keep'].includes(g.form) ? [{ d: g.end, g, text: '목표가 끝나는 날' }] : [])]).filter(z => z.d >= t && z.d <= w.end).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(0, 6);
    const mx = matrix(c, w.start, w.end, t);
    return html`<div class="head"><div><h1>${y}년</h1><p>${w.start.slice(0, 4) < y ? '지금부터 내년 끝까지 한눈에 봅니다' : '목표마다 기간별 몫과 중간 목표를 한눈에 봅니다'}</p></div><div class="row"><button class="icon-btn" data-act="go" data-to="year/${y - 1}" aria-label="지난해">${icon('left')}</button><button class="icon-btn" data-act="go" data-to="year/${y + 1}" aria-label="다음 해">${icon('right')}</button></div></div>
    ${goals.length ? html`<section class="panel"><h2>목표별 한 해 계획</h2><p class="sub">색이 찬 만큼 해냈습니다. 동그라미는 중간 목표, 세로선은 오늘입니다.</p><div class="tracks"><div class="t-months" aria-hidden="true">${months.map(d => html`<span style="left:${x(d)}%">${+d.slice(5, 7)}월</span>`)}</div>${goals.map(g => html`<div class="track" ${tone(g)}><a href="#goal/${g.id}">${g.title}</a>${formTag(g)}<span class="t-now">${(s => `${NOW_NAME[s.level]} ${s.text}`)(G.route(c, g, t).find(s => s.now))}</span><div class="lane">${G.route(c, g, t).filter(s => s.end >= w.start && s.start <= w.end).map(s => { const a = Math.max(0, x(s.start)), b = Math.min(100, x(D.add(s.end, 1))); return html`<div class="t-seg ${s.state} ${s.ok ? 'ok' : ''} ${b - a < 11 ? 'thin' : ''}" style="left:${a}%;width:${b - a}%" title="${s.name}, ${s.sub}: ${s.text}"><span style="--v:${Math.round((s.pct ?? 0) * 100)}%">${s.text}</span></div>`; })}${c.steps.get(g.id).filter(s => s.due && s.due >= w.start && s.due <= w.end).map(s => html`<i class="pin ${s.done_on ? 'on' : ''}" style="left:${x(s.due)}%" title="${D.fmt(s.due)}: ${s.title}"></i>`)}${c.parts.get(g.id).filter(x => x.level !== 'day').map(x => ({ x, e: periodsOf(g, x.level).find(p => p.start <= x.start && x.start <= p.end)?.end })).filter(z => z.e >= w.start && z.e <= w.end).map(({ x: q, e }) => html`<i class="pin ${q.done_on ? 'on' : ''}" style="left:${x(e)}%" title="${D.fmt(e)}까지: ${q.title}"></i>`)}${t >= w.start && t <= w.end ? html`<u style="left:${x(t)}%"></u>` : ''}</div></div>`)}</div></section>
    <section class="panel"><div class="p-head"><h2>실행 기록판</h2><span class="readout">실행한 날 ${mx.days}일</span></div>${mx.view}</section>
    ${dates.length ? html`<section class="panel"><h2>다가오는 날</h2><ol class="dates">${dates.map(z => html`<li ${tone(z.g)}><time datetime="${z.d}">${z.d.slice(0, 4) !== t.slice(0, 4) ? D.fmtYear(z.d) : D.fmt(z.d)}</time><div><b>${z.text}</b><a class="goal-link" href="#goal/${z.g.id}">${z.g.title}</a></div><span class="soft">${D.diff(t, z.d) ? `${D.diff(t, z.d)}일 뒤` : '오늘'}</span></li>`)}</ol></section>` : ''}` : empty(`${y}년에 진행하는 목표가 없습니다`, '한 해 동안 이루고 싶은 것 하나로 시작해 보세요.', html`<button class="btn primary" data-act="go" data-to="new">새 목표 만들기</button>`)}`;
  },
};
