// 오늘 화면의 카드 한 장과, 카드를 누르면 열리는 창. 창에서 이어진 중간 목표와 다음 단계까지 챙긴다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as G from '../domain/progress.js';
import * as X from '../domain/periods.js';
import { html, $ } from '../core/html.js';
import { ctxOf, commit, subscribe } from '../core/store.js';
import { on, onInput, go, toast, openDialog, closeDialog } from '../core/app.js';
import { icon, tone, formTag } from '../ui/parts.js';
import { entryOf } from '../domain/day.js';
import { jot } from '../ui/note.js';
import { put, uid } from '../domain/build.js';
import { parentFor } from './board.js';
import '../ui/slot.js';

const amt = (v, u) => (v ? `${P.num(v)}${u}` : ''), cueOf = (a, d) => [P.timeOn(ctxOf(), a, d), a.cue].filter(Boolean).join(' · ');
const titleOf = e => ({ act: () => e.item.action.title, part: () => e.part.title, step: () => e.step.title, promise: () => '이번 주에 지킬 약속 정하기', limit: () => e.goal.title, check: () => `${e.goal.title}: 수치 확인` }[e.kind]());
const doneText = i => (i.log.kind === 'skip' ? '쉬기로 함' : P.isSwap(i.log) ? `대신 ${P.swapText(i.log)}` : `${amt(i.log.amount, i.log.unit || i.amount.unit)} 했어요`.trim());
const countOf = i => (i.span ? `${P.CYCLE[i.span.every]} ${i.done}/${i.target}${i.span.left ? `, ${D.fmt(i.span.x.end)}까지` : ''}` : i.target > 1 ? `이번 주 ${i.done}/${i.target}` : '');
const slipText = (e, d) => { const c = ctxOf(), ws = D.weekStart(d); return `이번 주 ${G.slips(c, e.goal, ws, D.add(ws, 6))}번 / ${G.allowAt(e.goal, d, c)}번까지`; };

// 누르면 바로 기록되는 네모 칸
function tick(e, d, off) {
  const l = e.item?.log, name = e.kind === 'act' ? (e.done ? 'unlog' : 'log') : `${e.kind}Done`, mark = l?.kind === 'skip' ? 'skip' : P.isSwap(l) ? 'swap' : 'check';
  return html`<button class="tick" data-act="${name}" data-id="${e.id}" data-date="${d}" data-key="t${e.kind}${e.id}" aria-pressed="${String(e.done)}" aria-label="${titleOf(e)} ${e.done ? '기록 취소' : e.kind === 'act' ? '했어요' : '마쳤어요'}" ${off && 'disabled'}>${mark === 'skip' ? '쉼' : icon(mark, 22)}</button>`;
}
const quick = (e, d) => (e.kind === 'limit' ? html`<button class="btn tiny" data-act="slip" data-goal="${e.id}" data-date="${d}">한 번 했어요</button>` : e.kind === 'check' ? html`<button class="btn tiny" data-act="measure" data-goal="${e.id}" data-date="${d}">수치 적기</button>` : e.kind === 'promise' ? html`<button class="btn tiny" data-act="promise" data-goal="${e.id}">정하기</button>` : '');
function metaOf(e, d) {
  if (e.kind === 'act') {
    return [cueOf(e.item.action, d), countOf(e.item)];
  }
  if (e.kind === 'step') return [e.done ? '단계' : e.step.due ? `${D.fmt(e.step.due)}까지${e.step.due < D.today() ? '. 날짜가 지났습니다' : ''}` : '다음 단계'];
  if (e.kind === 'part') return [e.late ? `${X.at(e.goal, e.part.level, e.part.start).name}에 남은 목표` : '중간 목표'];
  return [e.kind === 'limit' ? slipText(e, d) : e.kind === 'check' ? (e.goal.form === 'keep' ? `괜찮은 범위: ${G.rangeText(e.goal)}` : `오늘 예정: ${P.num(G.pointAt(e.goal, d, ctxOf()))}${e.goal.config.unit}`) : ''];
}
/* 그날 할 내용. 행동의 네모는 했는지를, 작은 네모는 내용을 끝냈는지를 말한다. */
const typed = {}; // 적다가 다른 곳을 눌러도 남아 있게 한다
function agenda(e, d) {
  const c = ctxOf(), g = e.goal, i = e.item, t = D.today(), list = i.inner, open = list.filter(x => !x.done_on && x.start === d), old = d === t && !i.log ? P.leftOver(c, g, d) : [], next = i.log && d <= t && open.length ? P.nextDay(i.action, g, D.max(d, D.add(t, -1))) : null, k = `${g.id}${d}`;
  return html`<div class="agenda"><p>${d === t ? '오늘' : '이날'} 할 내용</p>${list.length ? html`<ul>${list.map(x => html`<li class="${x.done_on ? 'on' : ''}"><button class="tick" data-act="partDone" data-id="${x.id}" data-date="${d}" data-key="g${x.id}" aria-pressed="${String(!!x.done_on)}" aria-label="${x.title} ${x.done_on ? '마침 취소' : '마쳤어요'}" ${d > t && 'disabled'}>${icon('check', 16)}</button><b>${x.title}</b><button class="btn quiet tiny" data-act="editPart" data-id="${x.id}" aria-label="${x.title} 고치기">고치기</button></li>`)}</ul>` : ''}
  <form data-form="agenda" data-goal="${g.id}" data-date="${d}"><input data-in="agenda" data-k="${k}" data-key="n${k}" value="${typed[k] || ''}" maxlength="200" autocomplete="off" placeholder="＋ 할 내용 적기" aria-label="${i.action.title}: 할 내용 적기"><button class="btn tiny">더하기</button></form>
  ${old.length ? html`<button class="btn tiny" data-act="agendaPull" data-goal="${g.id}" data-date="${d}">지난번에 남은 내용 ${old.length}개 가져오기</button>` : ''}${next ? html`<button class="btn tiny" data-act="agendaNext" data-goal="${g.id}" data-date="${d}" data-to="${next}">남은 내용 ${open.length}개를 ${next === t ? '오늘' : D.fmtDow(next)}로 옮기기</button>` : ''}</div>`;
}
export function card(e, d, future) {
  const i = e.item, plain = !['act', 'part', 'step'].includes(e.kind), title = titleOf(e), skip = i?.log?.kind === 'skip';
  return html`<li class="day-card ${e.done ? 'is-done' : ''} ${skip ? 'is-skip' : ''}" ${tone(e.goal)}>${plain ? html`<span class="d-ico">${icon(e.goal.form, 22)}</span>` : tick(e, d, future)}<button class="d-open" data-act="dayCard" data-kind="${e.kind}" data-id="${e.id}" data-date="${d}" data-key="o${e.kind}${e.id}" aria-haspopup="dialog">${title !== e.goal.title && e.kind !== 'check' ? html`<small>${e.goal.title}</small>` : ''}<b>${title}${i && !i.log && i.amount.base ? html` <em>${amt(i.amount.base, i.amount.unit)}</em>` : ''}</b><span>${metaOf(e, d).filter(Boolean).map(x => html`<i>${x}</i>`)}</span></button>${e.done ? html`<span class="d-tag">${i ? doneText(i) : '마쳤어요'}</span>` : quick(e, d)}<span class="d-go" aria-hidden="true">${icon('right', 18)}</span>${i?.inner ? agenda(e, d) : ''}${i?.log ? jot(i.action, e.goal, d, i.log) : ''}</li>`; // 마친 카드에서 바로 난이도와 한 줄 메모를 남긴다
}

/* 창 */
function actButtons(i, d) {
  const { base, min, unit } = i.amount, id = i.action.id, tag = (act, text, more = '', cls = 'quiet') => html`<button class="btn ${cls}" data-act="${act}" data-id="${id}" data-date="${d}" data-key="d${act}${more}" ${more && html`data-level="${more}"`}>${text}</button>`;
  if (d > D.today()) return html`<p class="muted">그날이 되면 기록할 수 있습니다.</p>`;
  if (i.log) return html`<div class="acts"><span class="stamp">${icon(i.log.kind === 'skip' ? 'limit' : P.isSwap(i.log) ? 'swap' : 'check', 20)}${doneText(i)}</span>${tag('unlog', '기록 취소')}${i.log.kind === 'do' ? tag(P.isSwap(i.log) ? 'swap' : 'custom', '기록 고치기') : ''}</div>`;
  return html`<div class="acts">${tag('log', html`${icon('check', 20)}${amt(base, unit)} 했어요`, '', 'primary')}${min && min < base ? tag('log', `${amt(min, unit)}만 했어요`, 'min', '') : ''}${tag('custom', '다른 양')}${tag('swap', '대신 하기')}${i.kind === 'open' && i.span ? '' : tag('skip', '쉬기')}</div>`;
}
const partRow = (g, x, d, late) => html`<li class="${x.done_on ? 'done' : ''}"><button class="tick" data-act="partDone" data-id="${x.id}" data-date="${d}" data-key="p${x.id}" aria-pressed="${String(!!x.done_on)}" aria-label="${x.title} 마침">${icon('check', 18)}</button><b>${x.title}</b>${late ? html`<button class="btn quiet tiny" data-act="partMove" data-id="${x.id}">${X.NOW_NAME[x.level]}로 옮기기</button>` : ''}</li>`;
// 이 목표에서 오늘 일이 어디로 이어지는지. 큰 기간부터 작은 기간 순서다.
function linked(c, g, d) {
  const t = D.today(), at = X.levelsOf(g).filter(l => l !== 'year').map(l => { const p = X.at(g, l, d), x = G.describe(c, g, p, t); return { l, name: x.vary ? (d === t ? '오늘 할 내용' : '이날 할 내용') : d === t ? X.NOW_NAME[l] : p.name, x }; }).filter(r => r.x.parts.length || (r.x.value != null && r.l !== 'day'));
  const steps = G.daySteps(c, d).filter(x => x.goal.id === g.id && x.step), late = d === t ? G.dayParts(c, d).late.filter(x => x.goal.id === g.id) : [];
  return html`${at.length ? html`<section class="d-sec"><h3>이어진 중간 목표</h3><ol class="way">${at.map(r => html`<li><p><b>${r.name}</b>${r.x.value != null && r.x.text ? html`<span>${r.x.text}</span>` : ''}</p>${r.x.parts.length ? html`<ul class="d-parts">${r.x.parts.map(x => partRow(g, x, d))}</ul>` : ''}</li>`)}</ol></section>` : ''}
  ${steps.length ? html`<section class="d-sec"><h3>${g.form === 'dir' ? '약속' : g.form === 'find' ? '다음 시도' : '다음 단계'}</h3><ul class="d-parts">${steps.map(({ step: s, done }) => html`<li class="${done ? 'done' : ''}"><button class="tick" data-act="stepDone" data-id="${s.id}" data-date="${d}" data-key="s${s.id}" aria-pressed="${String(done)}" aria-label="${s.title} 마침">${icon('check', 18)}</button><b>${s.title}${s.due && !done ? html`<small>${D.fmt(s.due)}까지${s.due < t ? '. 날짜가 지났습니다' : ''}</small>` : ''}</b></li>`)}</ul></section>` : ''}
  ${late.length ? html`<section class="d-sec"><h3>지난 기간에 남은 목표</h3><ul class="d-parts">${late.map(x => partRow(g, x.part, d, true))}</ul></section>` : ''}`;
}
let open = null;
function body() {
  const c = ctxOf(), { kind, id, date: d } = open, e = entryOf(c, d, D.today(), kind, id); if (!e) return null;
  const g = e.goal, i = e.item, cf = g.config, live = d <= D.today();
  return html`<p class="d-goal">${formTag(g)}<b>${g.title}</b></p>
  ${i ? html`<div class="d-cue"><p>${cueOf(i.action, d) || html`<span class="muted">시작할 때를 아직 정하지 않았습니다</span>`}${countOf(i) && html`<small>${countOf(i)}</small>`}</p><span class="row"><button class="btn tiny" data-act="slotEdit" data-id="${id}" data-date="${D.max(d, D.today())}">시간 바꾸기</button><button class="btn quiet tiny" data-act="editAction" data-goal="${g.id}" data-id="${id}">문구 고치기</button></span></div>${actButtons(i, d)}${i.log ? html`<div class="d-note"><h3>${i.log.kind === 'skip' ? '왜 못 했나요?' : '어땠나요?'}</h3>${jot(i.action, g, d, i.log)}</div>` : html`${i.action.helps.length ? html`<p class="ifthen">못 하는 날에는 대신 <b>${i.action.helps.map(P.helpText).join(', ')}</b></p>` : ''}${cf.obWhen && cf.obThen ? html`<p class="ifthen"><b>${cf.obWhen}</b> 그럴 때는 <b>${cf.obThen}</b></p>` : ''}${i.amount.auto && i.amount.base ? html`<p class="hint">남은 양을 남은 횟수로 나눈 오늘 몫입니다.</p>` : ''}`}` : ''}
  ${(kind === 'part' || kind === 'step') && live ? html`<div class="acts">${e.done ? html`<span class="stamp">${icon('check', 20)}마쳤어요</span>` : ''}<button class="btn ${e.done ? 'quiet' : 'primary'}" data-act="${kind}Done" data-id="${id}" data-date="${d}" data-key="d${kind}">${e.done ? '마침 취소' : html`${icon('check', 20)}마쳤어요`}</button>${e.late ? html`<button class="btn quiet" data-act="partMove" data-id="${id}">${X.NOW_NAME[e.part.level]}로 옮기기</button>` : ''}</div>` : ''}
  ${kind === 'limit' ? html`<div class="d-cue"><p>${slipText(e, d)}${cf.instead ? html`<small>생각나면 대신: ${cf.instead}</small>` : ''}</p></div><div class="acts"><button class="btn" data-act="slip" data-goal="${g.id}" data-date="${d}" data-key="dslip">한 번 했어요</button></div>` : ''}
  ${kind === 'check' || (i && live && G.checkDue(c, g, d)) ? html`<div class="d-cue"><p>수치를 확인할 때입니다<small>${metaOf({ kind: 'check', goal: g }, d)}</small></p><button class="btn ${kind === 'check' ? 'primary' : ''}" data-act="measure" data-goal="${g.id}" data-date="${d}">수치 적기</button></div>` : ''}
  ${kind === 'promise' ? html`<div class="acts"><button class="btn primary" data-act="promise" data-goal="${g.id}">약속 정하기</button></div>` : ''}
  ${linked(c, g, d)}<div class="row end d-foot"><button class="btn quiet" data-act="editGoal" data-id="${g.id}">목표 고치기</button><button class="btn" data-act="dayGoal" data-id="${g.id}">목표 화면 열기</button></div>`;
}
const moveAll = (list, to, text) => toast(text, commit(list.map(x => put('parts', { ...x, start: to }))));
onInput({ agenda(el) { typed[el.dataset.k] = el.value; } });
document.addEventListener('submit', e => {
  const f = e.target; if (f.dataset.form !== 'agenda') return; e.preventDefault();
  const c = ctxOf(), g = c.goal.get(f.dataset.goal), d = f.dataset.date, box = $('input', f), title = box.value.trim(); if (!title) return box.focus();
  delete typed[box.dataset.k];
  const undo = commit([put('parts', { id: uid(), goal_id: g.id, parent_id: parentFor(c, g, X.at(g, 'day', d)), level: 'day', start: d, title, done_on: null, sort: c.allParts.get(g.id).filter(x => x.level === 'day' && x.start === d).length, created: new Date().toISOString() })]);
  toast(`${title}: 할 내용에 더했습니다.`, undo); $(`[data-key="${CSS.escape(box.dataset.key)}"]`)?.focus({ preventScroll: true });
});
on({
  agendaPull({ goal, date }) { const c = ctxOf(), l = P.leftOver(c, c.goal.get(goal), date); moveAll(l, date, `남은 내용 ${l.length}개를 가져왔습니다.`); },
  agendaNext({ goal, date, to }) { const l = ctxOf().allParts.get(goal).filter(x => x.level === 'day' && x.start === date && !x.done_on); moveAll(l, to, `남은 내용 ${l.length}개를 ${D.fmtDow(to)}로 옮겼습니다.`); },
  dayCard({ kind, id, date }) {
    open = { kind, id, date }; const e = entryOf(ctxOf(), date, D.today(), kind, id); if (!e) return;
    openDialog(titleOf(e), html`<div id="day-card">${body()}</div>`, true);
  },
  dayGoal(d) { closeDialog(); go(`goal/${d.id}`); },
});
// 창 안에서 체크하면 닫지 않고 내용만 새로 그린다.
subscribe(() => {
  const box = $('#dialog[open] #day-card'); if (!box) return;
  const now = body(), f = document.activeElement, key = box.contains(f) && f.dataset.key; if (!now) return closeDialog();
  box.innerHTML = now; if (key) ($(`[data-key="${CSS.escape(key)}"]`, box) || $('.acts button', box) || $('button', box))?.focus({ preventScroll: true });
});
