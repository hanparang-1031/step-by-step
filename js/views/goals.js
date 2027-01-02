import { forget } from '../domain/took.js';
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as G from '../domain/progress.js';
import { html } from '../core/html.js';
import { ctxOf, commit } from '../core/store.js';
import { on, toast, go, openDialog, closeDialog } from '../core/app.js';
import { icon, tone, empty, formTag, bar, lineChart } from '../ui/parts.js';
import { put, del, uid, setStatus, checkAction, actionForm, planRow, withPlan, newAction, cleanHelps, draftFor, hasAction, planText, dropNode } from '../domain/build.js';
import { STATUS, FORMS } from '../domain/forms.js';
import { board, showCol } from './board.js';
import { at, pathOf, levelsOf, NOW_NAME, shows } from '../domain/periods.js';
import { actionFields, bindDraft, showErrors } from '../ui/fields.js';
import { notePanel } from '../ui/note.js';
import './edit.js';

export function meter(p, g) {
  if (p.pct != null) return bar(p.pct, `${Math.round(p.pct * 100)}%`);
  if (p.weeks) return html`<div class="weeks" role="img" aria-label="${p.text}">${p.weeks.slice(-16).map(w => html`<i class="${w.mark}"></i>`)}</div>`;
  if (g.form === 'limit') return html`<span class="pips" aria-hidden="true">${Array.from({ length: Math.min(14, Math.max(p.allow, p.used)) }, (_, i) => html`<i class="${i < p.used ? (i < p.allow ? 'on' : 'over') : ''}"></i>`)}</span>`;
  if (g.form === 'keep') { const { low, high } = g.config, v = p.last?.amount, a = low ?? high * 0.8, b = high ?? low * 1.2, w = (b - a) || 1, x = v == null ? null : Math.max(3, Math.min(97, 25 + (v - a) / w * 50)); return html`<div class="zone" aria-hidden="true"><i></i>${x != null && html`<b style="left:${x}%"></b>`}</div>`; }
  return '';
}
const card = (c, g, t) => { const p = G.progress(c, g, t); return html`<a class="card ${g.status === 'done' ? 'is-done' : ''}" href="#goal/${g.id}" ${tone(g)}><div class="card-top">${formTag(g)}<span class="soft">${g.area}</span></div><h3>${g.title}</h3><p class="big">${p.big}</p>${meter(p, g)}<p class="${p.tone}">${g.status === 'rest' ? (g.config.until ? `${D.fmt(g.config.until)}까지 쉬는 중` : '쉬는 중') : p.text}</p></a>`; };
const group = (c, t, list, title, sub) => (list.length ? html`<section class="block"><h2>${title}</h2><p class="sub">${sub}</p><div class="cards">${list.map(g => card(c, g, t))}</div></section>` : '');

export const list = {
  title: '목표', nav: 'goals',
  render() {
    const c = ctxOf(), t = D.today(), by = s => c.state.goals.filter(g => g.status === s).sort((a, b) => a.sort - b.sort), old = [...by('done'), ...by('dropped')];
    return html`<div class="head"><div><h1>목표</h1><p>큰 목표는 해마다 바뀌어도 됩니다. 한 번에 집중하는 목표는 셋까지가 좋습니다.</p></div><button class="btn primary" data-act="go" data-to="new">${icon('plus', 20)}새 목표</button></div>
    ${c.state.goals.length ? '' : empty('아직 목표가 없습니다', '이루고 싶은 것 하나를 적으면 초안을 만들어 드립니다.', html`<button class="btn primary" data-act="go" data-to="new">첫 목표 만들기</button>`)}
    ${group(c, t, by('focus'), '집중', '오늘 화면 맨 앞에 나옵니다.')}${group(c, t, by('keep'), '틈틈이', '오늘 화면에 집중 목표 다음으로 나옵니다.')}${group(c, t, by('rest'), '쉬는 중', '쉬는 동안은 못 한 날로 세지 않습니다.')}${group(c, t, by('wait'), '대기', '아직 시작하지 않은 목표입니다. 오늘 화면에 나오지 않습니다.')}
    ${old.length ? html`<section class="block"><h2>지나온 목표</h2><ul class="list">${old.map(g => html`<li class="item" ${tone(g)}><div class="item-text"><a class="goal-link strong" href="#goal/${g.id}">${g.title}</a><p>${STATUS[g.status]}. ${D.fmtYear(g.start)}에 시작</p></div></li>`)}</ul></section>` : ''}`;
  },
};

// 한 해, 분기, 월, 주, 오늘이 어떻게 이어지는지 보여 준다. 새 목표 미리 보기에 쓴다.
export function chain(c, g, t) {
  const d = D.min(D.max(t, g.start), g.end), p = pathOf(g, d), name = { ...NOW_NAME, year: '한 해', day: t < g.start ? '첫날' : '오늘' }, acts = c.actions.get(g.id).filter(a => a.active);
  const rows = levelsOf(g).map(l => {
    const x = G.describe(c, g, p[l], t), i = l === 'day' && P.dayItems(c, d).find(z => z.goal.id === g.id), mine = [...x.parts, ...x.steps].map(z => z.title).join(', ');
    return [name[l], l === 'year' ? G.headline(g) : i ? `${i.action.title}${i.amount.base ? ` ${P.num(i.amount.base)}${i.amount.unit}` : ''}` : x.text, mine || (l === 'year' ? `${D.fmtYear(g.end)}까지` : p[l].name)];
  });
  // 하루까지 나누지 않는 목표는 무엇을 얼마나 자주 하는지로 끝맺는다.
  if (!shows(g, 'day')) for (const a of acts) { const q = P.nextPlan(a, d), m = P.amountFor(c, g, a, q, d); rows.push(['할 일', `${a.title}${m.base ? ` ${P.num(m.base)}${m.unit}` : ''}`, P.when(q)]); }
  return rows;
}
export const chainView = items => html`<ol class="chain">${items.map(([k, v, s]) => html`<li><small>${k}</small><b>${v}</b><span>${s}</span></li>`)}</ol>`;

function records(c, g, t) {
  if (g.form === 'reach' || g.form === 'keep') {
    const m = G.measures(c, g), n = D.span(g.start, g.end), cf = g.config;
    const pts = m.map(l => ({ t: Math.max(0, Math.min(1, D.diff(g.start, l.date) / n)), v: l.amount, name: `${D.fmt(l.date)}: ${P.num(l.amount)}${cf.unit}` }));
    return html`${m.length > 1 ? lineChart(pts, { label: '수치 변화', lines: g.form === 'reach' ? [{ v: [cf.from, cf.to] }] : [cf.low, cf.high].filter(v => v != null).map(v => ({ v: [v, v] })), from: D.fmtYear(g.start), to: D.fmtYear(g.end) }) : html`<p class="muted">수치를 두 번 이상 적으면 변화가 그래프로 나옵니다.${g.form === 'reach' ? ' 점선은 예정한 길입니다.' : ''}</p>`}${m.length > 1 && html`<p class="muted">점선은 ${g.form === 'reach' ? '예정한 길' : '정해 둔 범위'}입니다.</p>`}`;
  }
  return '';
}
const logText = (l, g, c) => { const a = c.state.actions.find(x => x.id === l.action_id); return l.kind === 'measure' ? `${P.num(l.amount)}${g.config.unit}` : l.kind === 'slip' ? '한 번 했음' : l.kind === 'skip' ? `${a?.title || ''} 쉼` : P.isSwap(l) ? `${a?.title || ''} 대신 ${P.swapText(l)}` : `${a?.title || '따로 더함'} ${P.logAmount(g, l)}`; };
let showAll = false;
export const detail = {
  title: '목표 자세히', nav: 'goals', after: showCol,
  render(id) {
    const c = ctxOf(), g = c.goal.get(id), t = D.today();
    if (!g) return empty('찾는 목표가 없습니다', '지웠거나 주소가 바뀐 목표입니다.', html`<button class="btn" data-act="go" data-to="goals">목표 보기</button>`);
    const p = G.progress(c, g, t), cf = g.config, acts = c.actions.get(g.id), steps = c.steps.get(g.id), logs = c.logs.get(g.id).slice().reverse(), stepName = { done: '단계', find: '작은 시도', dir: '약속' }[g.form], over = t > g.end && P.isActive(g), full = p.pct >= 1 && P.isActive(g), rt = G.rate(c, [g], t);
    return html`<a class="back" href="#goals">${icon('left', 18)}목표</a><div ${tone(g)} class="detail"><header class="screen g-head" data-title="목표" ${tone(g)}><div><div class="card-top">${formTag(g)}<span>${g.area}</span><span>${STATUS[g.status]}</span></div><h1>${g.title}</h1>${g.why && html`<p class="why">${g.why}</p>`}</div><div class="g-now"><p class="big">${p.big}</p>${meter(p, g)}<p>${p.text}</p></div></header>
    ${full || over ? html`<div class="notice"><p><b>${full ? '목표에 닿았습니다.' : '정한 기간이 끝났습니다.'}</b> 어떻게 이어 갈지 정해 주세요.</p><div class="row"><button class="btn primary" data-act="finish" data-id="${g.id}">이룬 목표로 옮기기</button>${['reach', 'sum', 'habit'].includes(g.form) ? html`<button class="btn" data-act="follow" data-id="${g.id}" data-form="${g.form === 'reach' ? 'keep' : 'habit'}">${g.form === 'reach' ? '이 수준 유지하기' : '습관으로 이어 가기'}</button>` : g.form === 'find' ? html`<button class="btn" data-act="follow" data-id="${g.id}" data-form="habit">찾은 답으로 새 목표 만들기</button>` : ''}${over ? html`<button class="btn" data-act="editGoal" data-id="${g.id}">기간 늘리기</button>` : ''}</div></div>` : ''}
    <div class="row quick">${g.form === 'reach' || g.form === 'keep' ? html`<button class="btn" data-act="measure" data-goal="${g.id}">수치 적기</button>` : ''}${g.form === 'sum' ? html`<button class="btn" data-act="addAmount" data-goal="${g.id}">양 더하기</button>` : ''}${g.form === 'limit' ? html`<button class="btn" data-act="slip" data-goal="${g.id}" data-date="${t}">한 번 했어요</button>` : ''}<button class="btn" data-act="editGoal" data-id="${g.id}">목표 고치기</button><button class="btn" data-act="manage" data-id="${g.id}">상태 바꾸기</button></div>
    ${board(c, g, t)}
    <div class="two">    <section class="panel"><div class="p-head"><h2>되풀이할 행동</h2><button class="btn tiny" data-act="editAction" data-goal="${g.id}">${icon('plus', 16)}더하기</button></div>${acts.filter(a => a.active).length ? html`<ul class="list flat">${acts.filter(a => a.active).map(a => { const q = P.nextPlan(a, t), m = P.amountFor(c, g, a, q, t), later = P.basePlans(a).find(x => x.from > t && x !== q), own = P.adjusts(a).filter(x => x.to >= t).length; return html`<li class="item"><div class="item-text"><h3>${a.title}</h3><p>${[a.time, a.cue].filter(Boolean).join(' · ')}</p><p>${P.when(q)}${m.base ? `, ${P.num(m.base)}${m.unit}` : ''}${m.min && m.min < m.base ? `. 바쁜 날은 ${P.num(m.min)}${m.unit}` : ''}</p>${a.helps.length ? html`<p>못 하는 날에는 ${a.helps.map(P.helpText).join(', ')}</p>` : ''}${later && html`<p class="soft">${D.fmt(later.from)}부터 ${planText(later, g)}</p>`}${own ? html`<p class="soft">기간마다 따로 정한 계획 ${own}개</p>` : ''}</div><button class="btn quiet" data-act="editAction" data-goal="${g.id}" data-id="${a.id}">고치기</button></li>`; })}</ul>` : html`<p class="muted">${hasAction(g.form) ? '행동을 더하면 오늘 화면에 할 일이 생깁니다.' : '이 형식은 행동이 없어도 됩니다. 원하면 더할 수 있습니다.'}</p>`}${acts.map(a => [a, P.inGoal(g, t) && P.spanOf(c, a, g, t)]).filter(x => x[0].active && x[1]).map(([a, s]) => html`<p class="muted">${acts.length > 1 ? `${a.title}: ` : ''}${P.CYCLE[s.every]}에 ${s.target}번 가운데 ${s.done}번 했습니다. ${s.left ? `${D.fmt(s.x.end)}까지 하면 됩니다.` : ''}</p>`)}${rt && html`<p class="muted">지난 4주 동안 계획한 ${rt.planned}번 가운데 ${rt.done}번 했습니다.</p>`}${g.form === 'habit' && acts.some(a => a.active && !P.isSpan(P.nextPlan(a, t))) && html`<p class="muted">한 달에 ${cf.spare}번은 못 해도 지킨 주로 셉니다.</p>`}${cf.obWhen && cf.obThen ? html`<p class="ifthen"><b>${cf.obWhen}</b> 그럴 때는 <b>${cf.obThen}</b></p>` : ''}${cf.instead && html`<p class="ifthen">대신 할 행동: <b>${cf.instead}</b></p>`}${cf.fix && html`<p class="ifthen">벗어나면 할 일: <b>${cf.fix}</b></p>`}</section>
    ${stepName && html`<section class="panel"><div class="p-head"><h2>${stepName}</h2><button class="btn tiny" data-act="${g.form === 'dir' ? 'promise' : 'editStep'}" data-goal="${g.id}">${icon('plus', 16)}더하기</button></div>${steps.length ? html`<ol class="steps">${steps.map(s => html`<li class="${s.done_on ? 'on' : ''}"><button class="tick" data-act="stepDone" data-id="${s.id}" aria-pressed="${String(!!s.done_on)}" aria-label="${s.title} 마침">${icon('check', 18)}</button><div><b>${s.title}</b><span>${s.done_on ? `${D.fmt(s.done_on)}에 마침` : s.due ? `${D.fmtYear(s.due)}까지${s.due < t ? '. 날짜가 지났습니다' : ''}` : ''}</span>${s.note && html`<p>${s.note}</p>`}</div><button class="btn quiet tiny" data-act="editStep" data-goal="${g.id}" data-id="${s.id}" aria-label="${s.title} 고치기">고치기</button></li>`)}</ol>` : html`<p class="muted">아직 없습니다.</p>`}</section>`}</div>
    ${notePanel(c, g, t)}
    <section class="panel"><h2>기록</h2>${records(c, g, t)}${logs.length ? html`<ul class="logs">${logs.slice(0, showAll ? 400 : 8).map(l => html`<li><time>${D.fmt(l.date)}</time><span>${logText(l, g, c)}${l.note && !P.isSwap(l) && html`<em>${l.note}</em>`}</span><button class="btn quiet tiny" data-act="delLog" data-id="${l.id}" aria-label="${D.fmt(l.date)} 기록 지우기">지우기</button></li>`)}</ul>${logs.length > 8 && !showAll ? html`<button class="btn quiet" data-act="moreLogs">기록 ${logs.length}개 모두 보기</button>` : ''}` : g.form === 'reach' || g.form === 'keep' ? '' : html`<p class="muted">아직 기록이 없습니다.</p>`}</section></div>`;
  },
};

let ed = null; // 작은 창에서 고치는 중인 내용
const btns = (act, more = '') => html`<p class="err" id="dlg-err" role="alert"></p><div class="row between">${more || html`<span></span>`}<button class="btn primary" data-primary data-act="${act}">저장하기</button></div>`;
on({
  moreLogs() { showAll = true; go(location.hash.slice(1)); },
  delLog(d) { const undo = commit([del('logs', d.id), ...forget(ctxOf(), d.id)]); toast('기록을 지웠습니다.', undo); },
  finish(d) { const g = ctxOf().goal.get(d.id), undo = commit([put('goals', setStatus(g, 'done', D.today()))]); toast(`${g.title}: 이룬 목표로 옮겼습니다.`, undo); },
  follow(d) {
    const g = ctxOf().goal.get(d.id), cf = g.config, n = draftFor(g.title, d.form, D.today()); n.area = g.area; n.why = g.why;
    if (d.form === 'keep') { const gap = Math.abs(cf.to - cf.from) * 0.1 || 1, r = v => Math.round(v * 10) / 10; n.unit = cf.unit; n.low = r(cf.to - gap); n.high = r(cf.to + gap); }
    const a = ctxOf().actions.get(g.id).find(x => x.active); if (a && d.form === 'habit') { n.act = actionForm(a, 'habit', D.today()); const p = P.nextPlan(a, D.today()); if (g.form === 'sum' && p.base != null) Object.assign(n.act, { unit: P.dayUnit(g), base: p.base, min: p.min }); }
    if (g.form === 'find') n.title = '';
    const undo = commit([put('goals', setStatus(g, 'done', D.today()))]); document.dispatchEvent(new CustomEvent('newgoal', { detail: n })); go('new'); toast('지난 목표는 이룬 목표로 옮겼습니다.', undo);
  },
  manage(d) {
    const g = ctxOf().goal.get(d.id), why = { focus: '오늘 화면 맨 앞에 나옵니다', keep: '오늘 화면에 집중 목표 다음으로 나옵니다', wait: '오늘 화면에서 빼고 나중에 시작합니다', rest: '2주 쉬고 다시 시작할지 묻습니다', done: '기록과 함께 지나온 목표로 옮깁니다', dropped: '그만둡니다. 기록은 남습니다' };
    openDialog('상태 바꾸기', html`<div class="options">${Object.entries(why).map(([k, v]) => html`<button class="option ${g.status === k ? 'on' : ''}" data-act="setStatus" data-id="${g.id}" data-s="${k}" aria-pressed="${String(g.status === k)}"><b>${STATUS[k]}</b><span>${v}</span></button>`)}</div><div class="row end"><button class="btn quiet danger" data-act="askDel" data-id="${g.id}">목표 지우기</button></div>`);
  },
  setStatus(d) { const g = ctxOf().goal.get(d.id); closeDialog(); if (g.status === d.s) return; const undo = commit([put('goals', setStatus(g, d.s, D.today(), d.s === 'rest' ? { until: D.add(D.today(), 14) } : {}))]); toast(`${g.title}: ${STATUS[d.s]} 상태로 바꿨습니다.`, undo); },
  askDel(d) { const g = ctxOf().goal.get(d.id), n = ctxOf().logs.get(g.id).length; openDialog('목표를 지울까요?', html`<p><b>${g.title}</b> 목표와 기록 ${n}개를 함께 지웁니다. 기록을 남기고 싶다면 상태를 놓아줌으로 바꾸면 됩니다.</p><div class="row end"><button class="btn quiet" data-act="dropDialog">그대로 두기</button><button class="btn danger" data-act="delGoal" data-id="${g.id}">지우기</button></div>`); },
  delGoal(d) { const g = ctxOf().goal.get(d.id); closeDialog(); const undo = commit([del('goals', g.id)]); go('goals'); toast(`${g.title}: 지웠습니다.`, undo); },
  editAction(d) {
    const c = ctxOf(), g = c.goal.get(d.goal), a = c.state.actions.find(x => x.id === d.id), t = D.today();
    ed = { g, a, act: a ? actionForm(a, g.form, t) : { ...draftFor(g.title, g.form, t).act, on: true } };
    const box = { form: g.form, unit: g.config.unit, perUnit: g.config.perUnit, act: ed.act }; bindDraft(() => box, () => { const h = document.querySelector('#act-fields'); if (h) h.innerHTML = actionFields(box); });
    openDialog(a ? '행동 고치기' : '행동 더하기', html`<div id="act-fields">${actionFields(box)}</div>${a ? html`<p class="muted">바꾼 횟수와 양은 오늘부터 적용됩니다. 지난 기록은 그대로입니다. 기간마다 다르게 하거나 나누는 기간을 바꾸려면 목표 고치기에서 정합니다.</p>` : ''}${btns('saveAction', a ? html`<button class="btn quiet danger" data-act="stopAction">이 행동 그만하기</button>` : '')}`, true);
  },
  saveAction() {
    const { g, a, act } = ed, e = checkAction(act, g.form); if (Object.keys(e).length) return showErrors(e);
    const from = D.max(D.today(), g.start), next = planRow(act, g.form, from), row = a ? { ...withPlan(a, next), title: act.title.trim(), cue: act.cue.trim(), time: act.time || null, helps: cleanHelps(act.helps) } : newAction(g.id, act, g.form, from);
    const undo = commit([put('actions', row)]); closeDialog(); toast(a ? '행동을 고쳤습니다.' : '행동을 더했습니다.', undo);
  },
  stopAction() { const undo = commit([put('actions', { ...ed.a, active: 0 })]); closeDialog(); toast(`${ed.a.title}: 그만하기로 했습니다. 지난 기록은 남아 있습니다.`, undo); },
  editStep(d) {
    const c = ctxOf(), g = c.goal.get(d.goal), s = c.state.steps.find(x => x.id === d.id); ed = { g, s };
    openDialog(s ? '고치기' : '더하기', html`<label class="field"><span>할 일</span><input name="title" value="${s?.title || ''}" maxlength="200" autofocus autocomplete="off"></label><label class="field"><span>언제까지</span><input type="date" name="due" value="${s?.due || g.end}"></label>${s && html`<label class="field"><span>메모 <em>선택</em></span><textarea name="note" rows="2" maxlength="1000">${s.note}</textarea></label>`}${btns('saveStep', s ? html`<button class="btn quiet danger" data-act="delStep">지우기</button>` : '')}`);
  },
  saveStep() {
    const q = n => document.querySelector(`#dialog [name=${n}]`)?.value ?? '', title = q('title').trim(); if (!title) { document.querySelector('#dlg-err').textContent = '할 일을 적어 주세요.'; return; }
    const { g, s } = ed, all = ctxOf().steps.get(g.id), row = { ...(s || { id: uid(), goal_id: g.id, done_on: null, sort: 0 }), title, due: q('due') || null, note: q('note').trim() };
    // 날짜 순서대로 놓아서 다음에 할 단계가 항상 맞게 나오도록 한다.
    const rest = all.filter(x => x.id !== row.id), at = rest.findIndex(x => row.due && x.due && x.due > row.due), order = [...rest]; order.splice(at < 0 ? rest.length : at, 0, row);
    const undo = commit(order.map((x, i) => put('steps', { ...x, sort: i }))); closeDialog(); toast('저장했습니다.', undo);
  },
  delStep() { const undo = commit(dropNode(ctxOf(), 'steps', ed.s)); closeDialog(); toast('지웠습니다.', undo); },
});
