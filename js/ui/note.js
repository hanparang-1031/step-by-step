// 목표별 메모를 적고 보여 주는 조각. 적는 칸은 다른 곳을 누르거나 창을 닫을 때 저장한다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as N from '../domain/notes.js';
import { html, $ } from '../core/html.js';
import { ctxOf, commit } from '../core/store.js';
import { on, onInput, lazy, render, toast, openDialog, closeDialog } from '../core/app.js';
import { icon, seg } from './parts.js';
import { put } from '../domain/build.js';
import { at } from '../domain/periods.js';
import { tookRow } from './took.js';

const keyed = (g, date, a) => ({ id: N.dayId(date, g, a), goal_id: g.id, action_id: a || null, kind: 'day', date });
const save = (id, date, patch) => { const c = ctxOf(), a = c.state.actions.find(x => x.id === id); return a && commit(N.noteOps(c, keyed(c.goal.get(a.goal_id), date, id), patch)); };
const pick = (list, act, now, id, date, label) => html`<div class="seg mini" role="group" aria-label="${label}">${list.map(([k, t]) => html`<button type="button" data-act="${act}" data-id="${id}" data-date="${date}" data-v="${k}" data-key="${act}${id}${date}${k}" aria-pressed="${String(now === k)}">${t}</button>`)}</div>`;
const why = (a, date, b) => pick(N.WHYS, 'noteWhy', b.why, a.id, date, `${a.title} 못 한 이유`);

// 체크한 직후 그 자리에서 남기는 칸. 비워 두어도 된다.
export function jot(a, g, date, log) {
  if (!log) return '';
  const c = ctxOf(), n = c.note.get(N.dayId(date, g, a.id)), b = N.bodyOf(c, n), ask = b.ask || g.config.ask, box = (f, v, ph) => html`<input data-in="note" data-auto data-f="${f}" data-id="${a.id}" data-date="${date}" data-key="${f}${a.id}${date}" value="${v || ''}" maxlength="1000" placeholder="${ph}" aria-label="${a.title}: ${ph}" autocomplete="off">`;
  return html`<div class="jot">${tookRow(a, date, log)}${log.kind === 'do' ? pick(N.FEELS, 'noteFeel', b.feel, a.id, date, `${a.title} 느낌`) : why(a, date, b)}<div class="jot-in">${ask && log.kind === 'do' ? box('answer', b.answer, ask) : ''}${box('memo', b.memo, '한 줄 메모 (선택)')}</div></div>`;
}
export const whyRow = (a, g, date) => why(a, date, N.bodyOf(ctxOf(), ctxOf().note.get(N.dayId(date, g, a.id))));

export const lines = b => html`${b.feel || b.why ? html`<b class="felt">${N.nameOf(N.FEELS, b.feel) || N.nameOf(N.WHYS, b.why)}</b>` : ''}${b.answer ? html`<span class="q"><small>${b.ask}</small>${b.answer}</span>` : ''}${b.memo ? html`<span>${b.memo}</span>` : ''}${b.win ? html`<span><small>잘된 점</small>${b.win}</span>` : ''}${b.block ? html`<span><small>막힌 점</small>${b.block}</span>` : ''}`;
let more = '';
export function notePanel(c, g, t) {
  const list = N.listOf(c, g), all = more === g.id, sum = N.tally(c, g, D.add(t, -27), t), title = id => c.state.actions.find(a => a.id === id)?.title;
  return html`<section class="panel" id="notes"><div class="p-head"><h2>노트</h2><button class="btn tiny" data-act="noteDay" data-goal="${g.id}" data-date="${t}">${icon('plus', 16)}오늘 메모 적기</button></div>
  <div class="ask"><p>${g.config.ask ? html`<small>나만의 질문</small><b>${g.config.ask}</b>` : html`<b>나만의 질문</b>을 정하면 행동을 체크할 때마다 함께 묻습니다.`}</p><button class="btn quiet tiny" data-act="askEdit" data-goal="${g.id}">${g.config.ask ? '고치기' : '질문 정하기'}</button></div>
  ${sum.text && html`<p class="result">최근 4주: ${sum.text}</p>`}
  ${list.length ? html`<ul class="notes">${list.slice(0, all ? 400 : 6).map(({ n, b }) => html`<li class="${n.kind}"><p class="n-when">${n.kind === 'week' ? `${at(g, 'week', D.min(D.max(n.date, g.start), g.end)).name} 돌아보기` : D.fmtDow(n.date)}${n.action_id ? html`<small>${title(n.action_id)}</small>` : ''}</p><div class="n-body">${lines(b)}</div>${n.kind === 'week' ? html`<button class="btn quiet tiny" data-act="go" data-to="review/${n.date}">고치기</button>` : html`<button class="btn quiet tiny" data-act="noteDay" data-goal="${g.id}" data-id="${n.action_id || ''}" data-date="${n.date}" aria-label="${D.fmt(n.date)} 메모 고치기">고치기</button>`}</li>`)}</ul>${list.length > 6 && !all ? html`<button class="btn quiet" data-act="moreNotes" data-goal="${g.id}">노트 ${list.length}개 모두 보기</button>` : ''}` : html`<p class="muted">행동을 체크한 뒤에 남긴 느낌과 메모, 매주 돌아본 내용이 여기에 날짜순으로 모입니다.</p>`}</section>`;
}

let ed = null;
onInput({ note(el, type) { const { id, date, f } = el.dataset; lazy(type, () => { const c = ctxOf(), g = c.goal.get(c.state.actions.find(a => a.id === id)?.goal_id); if (g) save(id, date, { [f]: el.value, ...(f === 'answer' && { ask: c.note.get(N.dayId(date, g, id))?.body.ask || g.config.ask }) }); }); } });
const toggle = f => d => { const c = ctxOf(), old = N.bodyOf(c, c.note.get(`${d.date}_${d.id}`))[f]; save(d.id, d.date, { [f]: old === d.v ? '' : d.v }); };
on({
  noteFeel: toggle('feel'), noteWhy: toggle('why'),
  moreNotes(d) { more = d.goal; render(); },
  noteDay(d) {
    const c = ctxOf(), g = c.goal.get(d.goal), a = d.id && c.state.actions.find(x => x.id === d.id), log = a && c.byAction.get(a.id).get(d.date), key = keyed(g, d.date, a ? a.id : null), b = N.bodyOf(c, c.note.get(key.id)), ask = b.ask || g.config.ask;
    ed = { key, ask, pick: log?.kind === 'do' ? 'feel' : log?.kind === 'skip' ? 'why' : '', v: b.feel || b.why || '' };
    openDialog(`${D.fmtDow(d.date)} 메모`, html`<p class="muted">${a ? a.title : g.title}</p>${ed.pick ? html`<div class="field"><span class="label">${ed.pick === 'feel' ? '어땠나요?' : '왜 못 했나요?'}</span>${seg('notePick', ed.v, ed.pick === 'feel' ? N.FEELS : N.WHYS, '고르기')}</div>` : ''}${ask && ed.pick !== 'why' ? html`<label class="field"><span>${ask}</span><textarea name="answer" rows="2" maxlength="1000">${b.answer}</textarea></label>` : ''}<label class="field"><span>메모</span><textarea name="memo" rows="3" maxlength="1000" autofocus>${b.memo}</textarea></label><div class="row end"><button class="btn primary" data-act="noteSave">저장하기</button></div>`);
  },
  notePick(d) { ed.v = ed.v === d.v ? '' : d.v; document.querySelectorAll('#dialog [data-act=notePick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === ed.v))); $('#dialog').dispatchEvent(new Event('input')); },
  noteSave() {
    const q = n => $(`#dialog [name=${n}]`)?.value, patch = { memo: q('memo'), ...(ed.pick && { [ed.pick]: ed.v }), ...(q('answer') != null && { answer: q('answer'), ask: ed.ask }) };
    const ops = N.noteOps(ctxOf(), ed.key, patch); closeDialog(); if (ops.length) toast('노트에 저장했습니다.', commit(ops));
  },
  askEdit(d) {
    const g = ctxOf().goal.get(d.goal);
    openDialog('나만의 질문', html`<label class="field"><span>이 목표를 할 때마다 스스로에게 물을 것</span><input name="ask" maxlength="60" value="${g.config.ask || ''}" autofocus autocomplete="off"><small>한 문장으로 답할 수 있는 질문이 오래갑니다. 비우면 묻지 않습니다.</small></label><div class="chips">${N.ASKS.map(q => html`<button type="button" class="chip" data-act="askPick" data-v="${q}">${q}</button>`)}</div><div class="row end"><button class="btn primary" data-primary data-act="askSave" data-goal="${g.id}">저장하기</button></div>`);
  },
  askPick(d) { const i = $('#dialog [name=ask]'); i.value = d.v; i.focus(); i.dispatchEvent(new Event('input', { bubbles: true })); },
  askSave(d) { const g = ctxOf().goal.get(d.goal), ask = $('#dialog [name=ask]').value.trim(); closeDialog(); if (ask !== (g.config.ask || '')) toast(ask ? '이제 행동을 체크하면 이 질문도 함께 나옵니다.' : '질문을 지웠습니다.', commit([put('goals', { ...g, config: { ...g.config, ask } })])); },
});
