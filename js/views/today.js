// 오늘. 할 일과 한 일을 나누어 보여 주고 하루를 평가한다. 이어진 내용은 카드를 눌러 여는 창에 있다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as G from '../domain/progress.js';
import { html } from '../core/html.js';
import { ctxOf, setting, commit } from '../core/store.js';
import { on, onInput, lazy, go, render, toast } from '../core/app.js';
import { buddy, icon, tone, empty } from '../ui/parts.js';
import { segs } from '../ui/hue.js';
import { put, del, setStatus } from '../domain/build.js';
import { dayPlan } from '../domain/day.js';
import { MOODS } from '../domain/notes.js';
import { EXAMPLES } from '../domain/forms.js';
import '../ui/record.js';
import { card } from './daycard.js';

export function strip(d, base) {
  const c = ctxOf(), t = D.today(), ws = D.weekStart(d);
  return html`<nav class="strip" aria-label="날짜 고르기"><button class="icon-btn" data-act="go" data-to="${base}/${D.add(d, -7)}" aria-label="지난주">${icon('left')}</button>${D.range(ws, D.add(ws, 6)).map(x => { const s = P.dayScore(c, x), full = s.total && s.done === s.total; return html`<a href="#${base}/${x}" class="${x === d ? 'sel' : ''} ${x === t ? 'now-day' : ''} ${full ? 'full' : s.done ? 'some' : ''}" ${x === d ? 'aria-current="date"' : ''} aria-label="${D.fmtDow(x)}, ${s.total}개 가운데 ${s.done}개 마침"><small>${D.DAYS[D.dow(x)]}</small><b>${+x.slice(8)}</b><i></i></a>`; })}<button class="icon-btn" data-act="go" data-to="${base}/${D.add(d, 7)}" aria-label="다음 주">${icon('right')}</button></nav>`;
}
export const welcome = () => html`<section class="welcome screen" data-title="처음 오셨네요"><div class="w-art" aria-hidden="true">${buddy('joy', 300)}</div><div class="w-body"><h1>한 해의 목표를<br>오늘 할 일로 바꿉니다</h1><p>이루고 싶은 것 하나를 적어 주세요. 필요한 기간으로 나누는 초안을 만들어 드립니다.</p><form class="w-form" data-form="start"><label class="sr" for="w-title">이루고 싶은 것</label><input id="w-title" maxlength="100" placeholder="예: 올해 책 24권 읽기" autocomplete="off"><button class="btn primary big">시작하기</button></form><p class="w-eg">이런 것도 됩니다</p><div class="chips">${EXAMPLES.slice(0, 8).map(([t]) => html`<button class="chip" data-act="startWith" data-title="${t}">${t}</button>`)}</div><button class="link" data-act="demo">먼저 예시 화면 둘러보기</button></div></section>`;

let opened = false; // 오늘이 아니어도 되는 일을 펼쳤는지
const listOf = (rows, d, future) => html`<ul class="day-list">${rows.map(e => card(e, d, future))}</ul>`;
const FACES = { good: 'joy', ok: 'ok', hard: 'nap' };
function diary(d, name) {
  const now = setting(`mood-${d}`, '');
  return html`<section class="block diary"><h2>${name} 하루</h2><div class="moods" role="group" aria-label="${name} 하루 평가">${MOODS.map(([k, t]) => html`<button data-act="mood" data-v="${k}" data-date="${d}" data-key="mood${k}" aria-pressed="${String(now === k)}">${buddy(FACES[k], 52)}<span>${t}</span></button>`)}</div><label class="sr" for="memo">${name} 메모</label><textarea id="memo" data-in="memo" data-date="${d}" rows="3" maxlength="1000" placeholder="오늘 하루에 대해 남기고 싶은 말을 적어 보세요.">${setting(`day-${d}`, '')}</textarea></section>`;
}

export const view = {
  title: '오늘', nav: 'today',
  render(arg) {
    const c = ctxOf(), t = D.today(), d = /^\d{4}-\d\d-\d\d$/.test(arg || '') ? arg : t;
    if (!c.state.goals.length) return welcome();
    const future = d > t, name = d === t ? '오늘' : '이날', score = P.dayScore(c, d), goals = P.activeGoals(c).filter(g => P.inGoal(g, d)), { todo, did, later } = dayPlan(c, d, t);
    const y = D.diff(`${d.slice(0, 4)}-01-01`, d) + 1, len = D.span(`${d.slice(0, 4)}-01-01`, `${d.slice(0, 4)}-12-31`);
    const back = c.state.goals.filter(g => g.status === 'rest' && g.config.until && g.config.until <= t), lastWs = D.weekStart(D.add(t, D.dow(t) >= 5 ? 0 : -7));
    const needReview = d === t && (D.dow(t) >= 5 || D.dow(t) <= 1) && !c.state.reviews.some(r => r.week === lastWs) && c.state.goals.some(g => g.start < D.add(lastWs, 5) && (!P.isActive(g) || G.weekly(c, g, lastWs)));
    const all = score.total > 0 && score.done === score.total, show = opened || (!todo.length && !did.length);
    const msg = future ? `예정된 일이 ${todo.length}개 있습니다` : all ? '정한 일을 모두 마쳤습니다' : score.total ? score.done ? `${score.total - score.done}개 남았습니다` : `할 일이 ${score.total}개 있습니다` : '정해진 일이 없는 날입니다';
    return html`<header class="hero screen" data-title="${d === t ? '오늘' : '하루 보기'}">${buddy(future || !score.total ? 'ok' : all ? 'joy' : score.done ? 'ok' : 'nap', 104)}<div class="hero-text"><p class="readout">${d.slice(0, 4)}년 ${y}일째 <span>/ ${len}</span></p><h1>${d === t ? '오늘, ' : ''}${D.fmtDow(d)}</h1><p class="hero-msg" aria-live="polite">${msg}</p>${d !== t && html`<button class="btn" data-act="go" data-to="today">오늘로 돌아가기</button>`}</div><div class="hero-num"><p class="huge"><b>${score.done}</b><span>/ ${score.total}</span></p>${segs(c, score)}</div></header>${strip(d, 'today')}
    ${back.map(g => html`<div class="notice" ${tone(g)}><p><b>${g.title}</b> 쉬기로 한 기간이 끝났습니다. 다시 시작할까요?</p><div class="row"><button class="btn" data-act="wake" data-id="${g.id}">다시 시작하기</button><button class="btn quiet" data-act="restMore" data-id="${g.id}">2주 더 쉬기</button></div></div>`)}
    ${needReview && html`<div class="notice"><p><b>한 주를 돌아볼 때입니다.</b> 목표마다 짧게 적으면 다음 주 계획이 맞춰집니다.</p><button class="btn" data-act="go" data-to="review/${lastWs}">돌아보기</button></div>`}
    ${!goals.length && !needReview ? empty('이날 진행하는 목표가 없습니다', '기다리는 목표를 시작하거나 새 목표를 만들어 보세요.', html`<div class="row center"><button class="btn primary" data-act="go" data-to="new">새 목표 만들기</button><button class="btn" data-act="go" data-to="goals">목표 보기</button></div>`) : ''}
    <div class="day-grid ${future ? 'solo' : ''}"><div><section class="block d-todo"><h2>${name} 할 일${todo.length ? html` <span class="n">${todo.length}</span>` : ''}</h2>${todo.length ? listOf(todo, d, future) : html`<p class="day-none">${all ? '모두 마쳤습니다. 더 하지 않아도 됩니다.' : '정해진 일이 없습니다.'}</p>`}</section>
    ${later.length ? html`<section class="block d-later"><button class="fold" data-act="fold" data-key="fold" aria-expanded="${String(show)}">${icon(show ? 'down' : 'right', 20)}<span><b>${name}이 아니어도 되는 일 ${later.length}개</b><small>${[...new Set(later.map(e => e.group))].join(', ')}</small></span></button>${show ? listOf(later, d, future) : ''}</section>` : ''}</div>
    ${!future && html`<div><section class="block d-did"><h2>한 일${did.length ? html` <span class="n">${score.done}</span>` : ''}</h2>${did.length ? listOf(did, d) : html`<p class="day-none">할 일의 네모 칸을 누르면 여기로 옮겨집니다.</p>`}</section>${diary(d, name)}</div>`}</div>`;
  },
};
onInput({ memo(el, type) { const { date } = el.dataset; lazy(type, () => { if (setting(`day-${date}`, '') !== el.value) commit([put('settings', { id: `day-${date}`, value: el.value })]); }); } });
on({
  fold(d, el) { opened = el.getAttribute('aria-expanded') !== 'true'; render(); },
  mood(d) { const id = `mood-${d.date}`; commit([setting(id, '') === d.v ? del('settings', id) : put('settings', { id, value: d.v })]); },
  startWith(d) { document.dispatchEvent(new CustomEvent('newgoal', { detail: d.title })); go('new'); },
  wake(d) { const g = ctxOf().goal.get(d.id), focus = ctxOf().state.goals.filter(x => x.status === 'focus').length, undo = commit([put('goals', setStatus(g, focus < 3 ? 'focus' : 'keep', D.today()))]); toast(`${g.title}: 다시 시작합니다.`, undo); },
  restMore(d) { const g = ctxOf().goal.get(d.id), undo = commit([put('goals', { ...g, config: { ...g.config, until: D.add(D.today(), 14) } })]); toast('2주 뒤에 다시 묻겠습니다.', undo); },
});
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.form === 'start') { const v = document.getElementById('w-title').value.trim(); document.dispatchEvent(new CustomEvent('newgoal', { detail: v })); go('new'); } });
