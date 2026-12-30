import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import { html } from '../core/html.js';
import { ctxOf, setting } from '../core/store.js';
import { on, openDialog, run } from '../core/app.js';
import { icon, tone, empty } from '../ui/parts.js';
import { save } from '../ui/record.js';
import { lines } from '../ui/note.js';
import { bodyOf, dayId, weekId } from '../domain/notes.js';
import { at, lastOf } from '../domain/periods.js';

function cell(c, g, a, d, t) {
  const l = c.byAction.get(a.id).get(d), plan = P.fixedOn(a, g, d), live = P.inGoal(g, d) && P.planAt(a, d);
  const swap = P.isSwap(l), k = l ? l.kind : !live ? 'off' : plan ? (d < t ? 'missed' : 'plan') : 'free', name = { do: '했음', skip: '쉼', off: '기간 아님', missed: '기록 없음', plan: '예정', free: '정해진 날 아님' }[k] + (swap ? `, 대신 ${P.swapText(l)}` : '');
  return html`<td class="${d === t ? 'col-now' : ''}"><button class="cell ${k}" data-act="cell" data-id="${a.id}" data-date="${d}" data-key="c${a.id}${d}" ${d > t || k === 'off' ? 'disabled' : ''} aria-label="${a.title}, ${D.fmtDow(d)}, ${name}">${k === 'do' ? icon(swap ? 'swap' : 'check', 18) : k === 'skip' ? '쉼' : ''}</button></td>`;
}
export const view = {
  title: '이번 주', nav: 'week',
  render(arg) {
    const c = ctxOf(), t = D.today(), ws = D.weekStart(/^\d{4}-\d\d-\d\d$/.test(arg || '') ? arg : t), we = D.add(ws, 6), days = D.range(ws, we), cur = ws === D.weekStart(t);
    const goals = P.activeGoals(c).filter(g => g.start <= we && g.end >= ws), rows = goals.flatMap(g => c.actions.get(g.id).filter(a => a.active).map(a => ({ g, a, target: P.weekTarget(a, g, ws), done: P.weekDone(c, a, ws), span: P.spanOf(c, a, g, D.min(D.max(cur ? t : we, g.start), g.end)) }))).filter(r => r.target || r.done || (r.span && (r.span.left || r.span.soon)));
    const m = P.weekMinutes(c, ws), limit = setting('budget', 0), maxDay = Math.max(60, ...m.days), total = rows.reduce((n, r) => n + r.target, 0), done = rows.reduce((n, r) => n + Math.min(r.target, r.done), 0);
    const steps = c.state.steps.filter(s => (s.due && s.due >= ws && s.due <= we && !s.done_on) || (s.done_on >= ws && s.done_on <= we)).map(s => ({ s, g: c.goal.get(s.goal_id) })).filter(x => P.isActive(x.g));
    const mids = goals.flatMap(g => c.parts.get(g.id).filter(x => (x.level === 'week' && D.weekStart(x.start) === ws) || (x.level === 'day' && x.start >= ws && x.start <= we) || ((x.level === 'month' || x.level === 'quarter') && x.level === lastOf(g) && (e => e >= ws && e <= we)(at(g, x.level, x.start).end))).map(x => ({ x, g }))), rev = c.state.reviews.find(r => r.week === ws);
    return html`<div class="head"><div><h1>${cur ? '이번 주' : '한 주 보기'}</h1><p>${D.fmt(ws)}부터 ${D.fmt(we)}까지${total ? `. 계획한 ${total}번 가운데 ${done}번 했습니다` : ''}</p></div><div class="row"><button class="icon-btn" data-act="go" data-to="week/${D.add(ws, -7)}" aria-label="지난주">${icon('left')}</button>${!cur && html`<button class="btn" data-act="go" data-to="week">이번 주</button>`}<button class="icon-btn" data-act="go" data-to="week/${D.add(ws, 7)}" aria-label="다음 주">${icon('right')}</button></div></div>
    ${rows.length ? html`<section class="panel"><div class="table-wrap"><table class="board"><caption class="sr">행동별 한 주 기록</caption><thead><tr><th scope="col">행동</th>${days.map(d => html`<th scope="col" class="${d === t ? 'col-now' : ''}"><small>${D.DAYS[D.dow(d)]}</small>${+d.slice(8)}</th>`)}<th scope="col">채운 횟수</th></tr></thead><tbody>${rows.map(r => html`<tr ${tone(r.g)}><th scope="row"><b>${r.a.title}</b><a class="goal-link" href="#goal/${r.g.id}">${r.g.title}</a></th>${days.map(d => cell(c, r.g, r.a, d, t))}<td class="sum">${r.span ? html`<small>${P.CYCLE[r.span.every]}</small><b>${r.span.done}</b>/${r.span.target}` : html`<b>${r.done}</b>/${r.target}`}</td></tr>`)}</tbody>${m.total ? html`<tfoot><tr><th scope="row"><b>걸리는 시간</b><span class="soft">한 주에 약 ${P.hours(m.total)}</span></th>${m.days.map((v, i) => html`<td class="${days[i] === t ? 'col-now' : ''}"><div class="tbar"><i style="height:${Math.round(v / maxDay * 100)}%"></i></div><small>${v ? `${v}분` : ''}</small></td>`)}<td></td></tr></tfoot>` : ''}</table></div><p class="legend"><span><i class="cell do">${icon('check', 12)}</i>했음</span><span><i class="cell do">${icon('swap', 12)}</i>대신 했음</span><span><i class="cell plan"></i>예정</span><span><i class="cell missed"></i>기록 없음</span><span><i class="cell skip">쉼</i>쉼</span><span class="soft">오늘과 지난 칸을 누르면 기록합니다.</span></p>
    ${limit && m.total > limit ? html`<p class="warn">정해 둔 ${P.hours(limit)}보다 ${P.hours(m.total - limit)} 많습니다. 횟수를 줄이거나 목표 하나를 대기로 옮겨 보세요.</p>` : ''}</section>` : empty('이 주에 정해진 행동이 없습니다', '목표에 되풀이할 행동을 더하면 여기에 한 주가 펼쳐집니다.', html`<button class="btn" data-act="go" data-to="goals">목표 보기</button>`)}
    <div class="two">${mids.length ? html`<section class="panel"><h2>이 주의 중간 목표</h2><ul class="list flat">${mids.map(({ x, g }) => html`<li class="item ${x.done_on ? 'is-done' : ''}" ${tone(g)}><div class="item-text"><p class="path"><a class="goal-link" href="#goal/${g.id}">${g.title}</a><span>${x.level === 'day' ? D.fmtDow(x.start) : x.level === 'week' ? '이 주' : `${at(g, x.level, x.start).name}의 마지막 주`}</span></p><h3>${x.title}</h3></div><button class="btn ${x.done_on ? 'quiet' : ''}" data-act="partDone" data-id="${x.id}">${x.done_on ? '마침 취소' : '마쳤어요'}</button></li>`)}</ul></section>` : ''}${steps.length ? html`<section class="panel"><h2>이 주의 단계와 약속</h2><ul class="list flat">${steps.map(({ s, g }) => html`<li class="item ${s.done_on ? 'is-done' : ''}" ${tone(g)}><div class="item-text"><a class="goal-link" href="#goal/${g.id}">${g.title}</a><h3>${s.title}</h3></div><button class="btn ${s.done_on ? 'quiet' : ''}" data-act="stepDone" data-id="${s.id}">${s.done_on ? '마침 취소' : '마쳤어요'}</button></li>`)}</ul></section>` : ''}
    ${ws <= t ? html`<section class="panel cta"><h2>${rev ? '돌아보기를 마친 주입니다' : '한 주 돌아보기'}</h2>${rev ? html`${rev.win && html`<p><b>잘된 점</b> ${rev.win}</p>`}${rev.block && html`<p><b>막힌 점</b> ${rev.block}</p>`}${goals.map(g => [g, c.note.get(weekId(ws, g))]).filter(x => x[1]).map(([g, n]) => html`<div class="n-body"><b>${g.title}</b>${lines(n.body)}</div>`)}${rev.decisions.length ? html`<ul class="plain">${rev.decisions.map(x => html`<li><b>${x.title}</b> ${x.text}</li>`)}</ul>` : ''}<button class="btn" data-act="go" data-to="review/${ws}">다시 돌아보기</button>` : html`<p>목표마다 잘된 점과 막힌 점을 적고, 다음 주에 바꿀 것 하나를 고릅니다.</p><button class="btn primary" data-act="go" data-to="review/${ws}">돌아보기 시작</button>`}</section>` : ''}</div>`;
  },
};
on({
  cell(d) {
    const c = ctxOf(), l = c.byAction.get(d.id).get(d.date), a = c.state.actions.find(x => x.id === d.id);
    if (!l) return save(d.id, d.date, 'base');
    const g = c.goal.get(a.goal_id);
    openDialog(`${a.title}, ${D.fmt(d.date)}`, html`<p>${l.kind === 'skip' ? '쉬기로 한 날입니다.' : P.isSwap(l) ? `${P.swapText(l)}, 대신 했다고 기록했습니다.` : `${l.amount ? `${P.logAmount(g, l)} ` : ''}했다고 기록했습니다.`}</p>${l.note && !P.isSwap(l) && html`<p class="muted">${l.note}</p>`}<div class="n-body">${lines(bodyOf(c, c.note.get(dayId(d.date, g, a.id))))}</div><div class="row end"><button class="btn quiet" data-act="noteDay" data-goal="${g.id}" data-id="${a.id}" data-date="${d.date}">느낌과 메모</button><button class="btn quiet" data-act="cellDel" data-id="${d.id}" data-date="${d.date}">기록 지우기</button>${l.kind === 'do' ? html`<button class="btn quiet" data-act="cellSkip" data-id="${d.id}" data-date="${d.date}">쉼으로 바꾸기</button>` : ''}${P.isSwap(l) ? html`<button class="btn primary" data-act="swap" data-id="${d.id}" data-date="${d.date}">대신 한 일 고치기</button>` : html`<button class="btn quiet" data-act="swap" data-id="${d.id}" data-date="${d.date}">대신 하기로 바꾸기</button><button class="btn primary" data-act="custom" data-id="${d.id}" data-date="${d.date}">${l.kind === 'skip' ? '한 양 적기' : '양 고치기'}</button>`}</div>`);
  },
  cellDel(d) { run('dropDialog'); run('unlog', d); }, cellSkip(d) { run('dropDialog'); run('skip', d); },
});
