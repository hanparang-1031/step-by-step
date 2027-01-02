// 대시보드. 모든 목표의 성취율과 지금 기간의 진행을 한 화면에 모은다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as G from '../domain/progress.js';
import * as X from '../domain/periods.js';
import { html } from '../core/html.js';
import { ctxOf } from '../core/store.js';
import { icon, tone, bar, buddy, empty } from '../ui/parts.js';
import { FORMS } from '../domain/forms.js';
import { meter } from './goals.js';
import { welcome } from './today.js';
import { panel } from './ledger.js';
import { timetable } from '../ui/timetable.js';
import { picture } from '../ui/pictures.js';
import { hue } from '../ui/hue.js';
import './daycard.js';
import '../ui/slot.js';
import '../ui/record.js';

const pc = v => (v == null ? '–' : `${Math.round(v * 100)}%`);
const LAMPS = { good: '●', slow: '▲', fix: '■', new: '○' };
const lampTag = s => { const k = G.lamp(s); return html`<span class="lamp ${k}"><i aria-hidden="true">${LAMPS[k]}</i>${G.LAMP[k]}</span>`; };
const CELLS = ['quarter', 'month', 'week'];
// 그 목표에서 쓰는 기간만 보여 준다. 같은 기간은 목표가 달라도 같은 줄에 놓인다.
const cellOf = (c, g, l, t) => { const x = G.describe(c, g, X.at(g, l, t), t); return html`<div class="q ${l}"><small>${X.NOW_NAME[l]}</small><b>${x.text}</b>${x.pct == null ? html`<span class="off"></span>` : bar(x.pct, pc(x.pct))}</div>`; };

export const view = {
  title: '대시보드', nav: 'home',
  render() {
    const c = ctxOf(), t = D.today(); if (!c.state.goals.length) return welcome();
    const goals = P.activeGoals(c), live = goals.filter(g => g.start <= t && t <= g.end), sc = new Map(goals.map(g => [g.id, G.score(c, g, t)])), all = G.overall(c, live, t), ws = D.weekStart(t);
    if (!goals.length) return html`<div class="head"><h1>대시보드</h1></div>${empty('지금 진행하는 목표가 없습니다', '쉬고 있는 목표를 다시 시작하거나 새 목표를 만들어 보세요.', html`<div class="row center"><button class="btn primary" data-act="go" data-to="new">새 목표 만들기</button><button class="btn" data-act="go" data-to="goals">목표 보기</button></div>`)}`;
    const day = P.dayScore(c, t), todo = day.items.filter(i => !i.log), todoParts = [...day.parts, ...day.steps].filter(x => !x.done_on); let wt = 0, wd = 0;
    for (const g of live) for (const a of c.actions.get(g.id)) { const n = P.weekTarget(a, g, ws); wt += n; wd += Math.min(n, P.weekDone(c, a, ws)); }
    const later = P.dayItems(c, t).filter(i => i.span && i.kind === 'open' && !i.log);
    const next = goals.flatMap(g => [...c.parts.get(g.id).filter(x => !x.done_on).map(x => ({ g, title: x.title, d: X.at(g, x.level, x.start).end, l: X.LEVEL_NAME[x.level] })), ...c.steps.get(g.id).filter(x => !x.done_on && x.due).map(x => ({ g, title: x.title, d: x.due, l: '단계' }))]).filter(x => x.d >= t).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(0, 5);
    const areas = [...new Set(live.map(g => g.area))].map(a => { const l = live.filter(g => g.area === a); return { a, n: l.length, s: G.overall(c, l, t) }; });
    const month = new Set(c.state.logs.filter(l => l.kind === 'do' && l.date >= D.monthStart(t) && l.date <= t).map(l => l.date)).size, todayAll = [...day.items.map(i => ({ g: i.goal, done: !!i.log })), ...[...day.parts, ...day.steps].map(x => ({ g: c.goal.get(x.goal_id), done: !!x.done_on }))].sort((x, y) => y.done - x.done);
    const weekly = live.map(g => { let n = 0, k = 0; for (const a of c.actions.get(g.id)) { const w = P.weekTarget(a, g, ws); n += w; k += P.weekDone(c, a, ws); } return { g, n, k }; }).filter(x => x.n), did = day.items.filter(i => i.log);
    const sub = i => [P.timeOn(c, i.action, t), i.amount.base ? `${P.num(i.amount.base)}${i.amount.unit}` : '', ...(i.inner || []).filter(x => !x.done_on).map(x => x.title)].filter(Boolean).join(' · ');
    const tick = (act, id, title) => html`<button class="tick" data-act="${act}" data-id="${id}" data-date="${t}" aria-label="${title} 기록">${icon('check', 20)}</button>`;
    return html`<div class="head"><div><h1>대시보드</h1><p>${D.fmtYear(t)} ${D.DAYS[D.dow(t)]}요일, 이번 달 기록한 날 ${month}일</p></div><button class="btn" data-act="go" data-to="new">${icon('plus', 20)}새 목표</button></div>
    <div class="desk"><div class="d-left"><a class="score" href="#today"><h2>오늘 한 일</h2><div><p class="huge"><b>${day.total ? Math.round(day.done / day.total * 100) : '–'}</b>${day.total ? html`<span>%</span>` : ''}</p>${buddy(!day.done ? 'nap' : day.done === day.total ? 'joy' : 'ok', 84)}</div>${day.total ? html`<div class="segs" aria-hidden="true">${todayAll.slice(0, 16).map(x => html`<i class="${x.done ? 'on' : ''}" ${hue(x.g)}></i>`)}</div>` : ''}<p>${day.total ? (day.done === day.total ? '정한 일을 모두 마쳤습니다' : `${day.total}개 가운데 ${day.done}개 마침`) : '오늘은 정해진 일이 없습니다'}</p></a>
      <section class="panel"><div class="p-head"><h2>오늘 할 일</h2><a class="more" href="#today">오늘 화면</a></div>${todo.length || todoParts.length || did.length ? html`<ul class="todo">${todo.map(i => html`<li>${tick('log', i.action.id, i.action.title)}<div><b>${i.action.title}</b><small>${sub(i)}</small></div><i class="dot" ${hue(i.goal)}></i></li>`)}${todoParts.map(x => html`<li>${tick(x.level ? 'partDone' : 'stepDone', x.id, x.title)}<div><b>${x.title}</b><small>${x.level ? '오늘의 중간 목표' : '오늘까지 할 단계'}</small></div><i class="dot" ${hue(c.goal.get(x.goal_id))}></i></li>`)}${did.map(i => html`<li class="on"><button class="tick" data-act="dayCard" data-kind="act" data-id="${i.action.id}" data-date="${t}" aria-label="${i.action.title}, 기록함. 기록 보기">${icon('check', 20)}</button><div><b>${i.action.title}</b></div><i class="dot" ${hue(i.goal)}></i></li>`)}</ul>` : html`<p class="muted">오늘은 정해진 일이 없습니다.</p>`}${later.length ? html`<h3 class="later">여유 있게 할 일</h3><ul class="todo">${later.map(i => html`<li>${tick('log', i.action.id, i.action.title)}<div><b>${i.action.title}</b><small>${P.CYCLE[i.span.every]} ${i.done}/${i.target}, <span class="due ${i.span.soon ? 'soon' : ''}">${D.fmt(i.span.x.end)}까지</span></small></div><i class="dot" ${hue(i.goal)}></i></li>`)}</ul>` : ''}</section>
      <section class="panel"><h2>다가오는 중간 목표</h2>${next.length ? html`<ul class="mini">${next.slice(0, 4).map(x => html`<li><div><b>${x.title}</b><small>${x.g.title}</small></div><span class="due">${x.l}<b>${D.fmt(x.d)}까지</b></span></li>`)}</ul>` : html`<p class="muted">목표를 열어 기간마다 이룰 것을 적으면 여기에 차례대로 나옵니다.</p>`}</section></div>
    <div class="d-mid"><section class="panel tt-home"><div class="p-head"><h2>주간 시간표</h2><a class="more" href="#week">크게 보기</a></div>${timetable(t, 'week', true)}</section><div class="pics">${live.map(g => picture(c, g, t))}</div></div>
    <div class="d-right"><section class="panel"><div class="p-head"><h2>이번 주</h2><a class="more" href="#record">${wd}/${wt}번</a></div>${weekly.length ? html`<ul class="wk-goals">${weekly.map(x => html`<li ${hue(x.g)}><p><a href="#goal/${x.g.id}">${x.g.title}</a><b>${x.k}/${x.n}</b></p><div class="marks" aria-hidden="true">${Array.from({ length: Math.min(14, Math.max(x.n, x.k)) }, (_, i) => html`<i class="${i < x.k ? 'on' : ''}"></i>`)}</div></li>`)}</ul>` : html`<p class="muted">이번 주에 횟수를 정한 일이 없습니다.</p>`}</section>
      <section class="panel"><h2>전체 성취율</h2><div class="total"><p class="huge"><b>${all == null ? '–' : Math.round(all * 100)}</b>${all == null ? '' : html`<span>%</span>`}</p><p>${all == null ? '하루 이틀 기록하면 숫자가 나옵니다.' : '지금까지의 몫 가운데 해낸 비율'}</p></div><ul class="yr-goals">${goals.map(g => { const s = sc.get(g.id); return html`<li ${tone(g)}><p><a href="#goal/${g.id}">${g.title}</a><b>${pc(s)}</b></p>${bar(s ?? 0, `${g.title} ${pc(s)}`)}</li>`; })}</ul></section></div></div>
    <section class="panel"><div class="p-head"><div><h2>목표 현황</h2><p class="sub">집중 목표를 먼저 보여 줍니다. 막대는 전체 진행, 위 화살표는 오늘까지 와 있을 자리입니다.</p></div></div><ul class="status">${goals.map(g => { const p = G.progress(c, g, t), e = G.expectedPct(c, g, t); return html`<li ${tone(g)}><div class="st-main"><span class="st-ico">${icon(g.form, 24)}</span><div><a href="#goal/${g.id}">${g.title}</a><p><span>${FORMS[g.form].name}</span><span>${g.area}</span>${lampTag(sc.get(g.id))}</p></div></div><div class="st-bar"><p><b>${p.big}</b>${p.pct != null && html`<span>${pc(p.pct)}</span>`}</p>${p.pct != null ? bar(p.pct, pc(p.pct), e) : meter(p, g)}</div><div class="qs">${(l => (l.length ? l : ['year']))(CELLS.filter(l => X.shows(g, l))).map(l => cellOf(c, g, l, t))}</div></li>`; })}</ul></section>
    <div class="two home-two">
    ${panel()}
    <section class="panel"><h2>삶의 영역별 성취율</h2><ul class="areas">${areas.map(x => html`<li><span>${x.a}<small>${x.n}개</small></span>${bar(x.s ?? 0, pc(x.s))}<b>${pc(x.s)}</b></li>`)}</ul></section></div>`;
  },
};
