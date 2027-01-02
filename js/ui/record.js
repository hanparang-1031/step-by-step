// 기록하기. 어느 화면에서 눌러도 같은 규칙으로 저장된다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as G from '../domain/progress.js';
import { html, $ } from '../core/html.js';
import { ctxOf, commit } from '../core/store.js';
import { on, toast, openDialog, closeDialog } from '../core/app.js';
import { put, del, uid, cleanHelps, MAX_HELPS } from '../domain/build.js';
import { parseNum, icon } from './parts.js';
import { unitPick, unitOfPick } from './unit.js';
import { forget } from '../domain/took.js';

const now = () => new Date().toISOString();
const find = id => ctxOf().state.actions.find(a => a.id === id);
// 이미 한 기록의 양만 고칠 때는 처음 체크한 때를 지킨다. 시간표의 자리가 이 시각을 따른다.
const checked = (a, date, kind) => { const old = ctxOf().byAction.get(a.id)?.get(date); return old && old.kind === kind ? old.created : now(); };
const logRow = (a, date, kind, level, amount, note = '', unit = '') => ({ id: `${date}_${a.id}`, goal_id: a.goal_id, action_id: a.id, date, kind, level, amount, note, created: checked(a, date, kind), unit });
// 누적형은 목표의 단위를 따르므로 비워 둔다.
const unitFor = (g, m) => (g.form === 'sum' ? '' : m.unit);
const planFor = (a, date) => P.nextPlan(a, date);
export function save(actionId, date, level) {
  const c = ctxOf(), a = find(actionId), g = c.goal.get(a.goal_id), p = planFor(a, date), m = P.amountFor(c, g, a, p, date);
  const amount = level === 'min' ? m.min ?? m.base : m.base;
  told(a, date, '기록했습니다.', commit([put('logs', logRow(a, date, 'do', level, amount, '', unitFor(g, m)))]));
}
function told(a, date, text, undo) {
  const c2 = ctxOf(), g = c2.goal.get(a.goal_id), ws = D.weekStart(date), t = P.weekTarget(a, g, ws), n = P.weekDone(c2, a, ws), span = P.spanOf(c2, a, g, date);
  const s = P.dayScore(c2, date);
  const tail = span ? (span.left ? `${P.CYCLE[span.every]} ${span.done}번째입니다.` : `${P.CYCLE[span.every]}에 할 ${span.target}번을 채웠습니다.`) : s.total && s.done === s.total ? '정한 일을 모두 마쳤습니다.' : t > 1 ? (n >= t ? `이번 주 ${t}번을 채웠습니다.` : `이번 주 ${n}번째입니다.`) : '';
  toast(`${a.title}: ${text} ${tail}`, undo);
}
const swapLog = (a, date, h, more = []) => told(a, date, `대신 ${P.helpText(h)}, 기록했습니다.`, commit([...more, put('logs', logRow(a, date, 'do', 'swap', h.amount, h.title, h.amount ? h.unit : ''))]));
const row = (label, name, value, unit, hint, auto) => html`<label class="field"><span>${label}</span><span class="with-unit"><input name="${name}" id="f-${name}" inputmode="decimal" value="${value ?? ''}" ${auto ? 'autofocus' : ''} autocomplete="off">${unit && html`<b>${unit}</b>`}</span>${hint && html`<small>${hint}</small>`}</label>`;
const dateField = (d) => html`<label class="field"><span>날짜</span><input type="date" name="date" value="${d}" max="${D.today()}"></label>`;
const err = m => { $('#dlg-err').textContent = m; };
const note = v => html`<label class="field"><span>메모 <em>선택</em></span><input name="note" maxlength="500" value="${v || ''}" autocomplete="off"></label><p class="err" id="dlg-err" role="alert"></p>`;
const val = n => $(`#dialog [name=${n}]`)?.value;

on({
  log: d => save(d.id, d.date, d.level || 'base'),
  unlog(d) { const undo = commit([del('logs', `${d.date}_${d.id}`), ...forget(ctxOf(), `${d.date}_${d.id}`)]); toast('기록을 지웠습니다.', undo); },
  skip(d) { const a = find(d.id), undo = commit([put('logs', logRow(a, d.date, 'skip', null, null))]); toast(`${a.title}: 이날은 쉬기로 했습니다.`, undo); },
  custom(d) {
    const c = ctxOf(), a = find(d.id), g = c.goal.get(a.goal_id), old = c.byAction.get(a.id).get(d.date), l = P.isSwap(old) ? null : old, m = P.amountFor(c, g, a, planFor(a, d.date), d.date);
    openDialog(a.title, html`${row('얼마나 했나요?', 'amount', l?.amount ?? m.base, l?.unit || m.unit, '', true)}${note(l?.note)}<div class="row end"><button class="btn primary" data-primary data-act="customSave" data-id="${a.id}" data-date="${d.date}" data-unit="${l?.unit || unitFor(g, m)}">기록하기</button></div>`);
  },
  customSave(d) {
    const a = find(d.id), v = parseNum(val('amount')); if (v == null || v < 0) return err('0 이상의 숫자를 적어 주세요.');
    const undo = commit([put('logs', logRow(a, d.date, 'do', 'custom', v, val('note').trim(), d.unit))]); closeDialog(); toast(`${a.title}: 기록했습니다.`, undo);
  },
  // 못 하는 날에 다른 일로 대신하기. 적어 둔 것은 한 번에, 새 것은 적어서 기록한다.
  swap(d) {
    const c = ctxOf(), a = find(d.id), g = c.goal.get(a.goal_id), old = c.byAction.get(a.id).get(d.date), l = P.isSwap(old) ? old : null, more = a.helps.length < MAX_HELPS;
    openDialog(`${a.title} 대신 하기`, html`<p>${g.form === 'sum' ? '한 번 한 것으로 세고, 채운 양에는 더하지 않습니다. 못 채운 양은 남은 날에 다시 나눕니다.' : '다른 일로 대신해도 한 번 한 것으로 셉니다.'}</p>${a.helps.length ? html`<div class="picks">${a.helps.map((h, i) => html`<button class="btn" data-act="swapPick" data-id="${a.id}" data-date="${d.date}" data-i="${i}">${icon('swap', 20)}${P.helpText(h)}</button>`)}</div>` : ''}<h3>${a.helps.length ? '다른 일을 했다면' : '무엇으로 대신했나요?'}</h3><div class="help-row swap-row"><input name="title" maxlength="100" value="${l?.note || ''}" placeholder="예: 산책하기" autocomplete="off" aria-label="대신 한 일" ${!a.helps.length && 'autofocus'}><input name="amount" inputmode="decimal" value="${l?.amount ?? ''}" placeholder="양" autocomplete="off" aria-label="한 양">${unitPick(l?.unit || '분', { name: 'unit', label: '단위' })}</div>${more ? html`<label class="check"><input type="checkbox" name="keep">다음에도 고를 수 있게 남기기</label>` : ''}<p class="err" id="dlg-err" role="alert"></p><div class="row end"><button class="btn primary" data-primary data-act="swapSave" data-id="${a.id}" data-date="${d.date}">적은 일로 기록하기</button></div>`);
  },
  swapPick(d) { const a = find(d.id), h = a.helps[+d.i]; closeDialog(); swapLog(a, d.date, h); },
  swapSave(d) {
    const a = find(d.id), title = val('title').trim(), v = parseNum(val('amount')); if (!title) return err('대신 한 일을 적어 주세요.'); if ((val('amount').trim() && v == null) || v < 0) return err('양은 숫자로 적거나 비워 주세요.');
    const unit = unitOfPick('unit'); if (v && !unit) return err('단위를 적어 주세요.');
    const h = { title, amount: v || null, unit: unit || '분' }, add = $('#dialog [name=keep]')?.checked && !a.helps.some(x => x.title === title); closeDialog(); swapLog(a, d.date, h, add ? [put('actions', { ...a, helps: cleanHelps([...a.helps, h]) })] : []);
  },
  measure(d) {
    const g = ctxOf().goal.get(d.goal), last = G.lastMeasure(ctxOf(), g);
    openDialog(`${g.title}: 지금 수치`, html`${row('지금 얼마인가요?', 'amount', '', g.config.unit, last ? `지난 기록: ${D.fmt(last.date)}, ${P.num(last.amount)}${g.config.unit}` : '', true)}${dateField(d.date || D.today())}${note()}<div class="row end"><button class="btn primary" data-primary data-act="measureSave" data-goal="${g.id}">기록하기</button></div>`);
  },
  measureSave(d) {
    const g = ctxOf().goal.get(d.goal), v = parseNum(val('amount')), date = val('date');
    if (v == null) return err('숫자를 적어 주세요.'); if (!date || date > D.today()) return err('오늘이나 지난 날짜를 골라 주세요.');
    const undo = commit([put('logs', { id: `${date}_m_${g.id}`, goal_id: g.id, action_id: null, date, kind: 'measure', level: null, amount: v, note: val('note').trim(), created: now(), unit: '' })]); closeDialog();
    toast(g.form === 'keep' && !G.inRange(g, v) ? `기록했습니다. 범위를 벗어났습니다.${g.config.fix ? ` 할 일: ${g.config.fix}` : ''}` : `${P.num(v)}${g.config.unit}: 기록했습니다.`, undo);
  },
  slip(d) {
    const c = ctxOf(), g = c.goal.get(d.goal), undo = commit([put('logs', { id: uid(), goal_id: g.id, action_id: null, date: d.date, kind: 'slip', level: null, amount: 1, note: '', created: now(), unit: '' })]);
    const left = G.allowAt(g, d.date, ctxOf()) - G.slips(ctxOf(), g, D.weekStart(d.date), D.add(D.weekStart(d.date), 6)); toast(left >= 0 ? `기록했습니다. 이번 주에 ${left}번 남았습니다.` : '기록했습니다. 솔직한 기록이 다음 계획을 정확하게 만듭니다.', undo);
  },
  addAmount(d) {
    const g = ctxOf().goal.get(d.goal);
    openDialog(`${g.title}: 양 더하기`, html`${row('얼마나 더했나요?', 'amount', '', P.dayUnit(g), '정해 둔 행동 말고 따로 채운 양입니다. 잘못 더했다면 앞에 -를 붙여 빼 주세요.', true)}${dateField(D.today())}${note()}<div class="row end"><button class="btn primary" data-primary data-act="addAmountSave" data-goal="${g.id}">더하기</button></div>`);
  },
  addAmountSave(d) {
    const v = parseNum(val('amount')), date = val('date'); if (!v) return err('0이 아닌 숫자를 적어 주세요.'); if (!date || date > D.today()) return err('오늘이나 지난 날짜를 골라 주세요.');
    const undo = commit([put('logs', { id: uid(), goal_id: d.goal, action_id: null, date, kind: 'do', level: 'custom', amount: v, note: val('note').trim(), created: now(), unit: '' })]); closeDialog(); toast('더했습니다.', undo);
  },
  stepDone(d) {
    const c = ctxOf(), s = c.state.steps.find(x => x.id === d.id), g = c.goal.get(s.goal_id), date = d.date && d.date <= D.today() ? d.date : D.today();
    if (s.done_on) { const undo = commit([put('steps', { ...s, done_on: null })]); return toast('마침 표시를 지웠습니다.', undo); }
    if (g.form === 'find') return openDialog('해 보니 어땠나요?', html`<p class="muted">${s.title}</p><label class="field"><span>알게 된 점</span><textarea name="note" rows="3" maxlength="1000" autofocus>${s.note}</textarea><small>좋았던 점, 맞지 않았던 점을 적어 두면 마지막에 고르기 쉽습니다.</small></label><div class="row end"><button class="btn primary" data-act="tryDone" data-id="${s.id}" data-date="${date}">시도 마치기</button></div>`);
    const undo = commit([put('steps', { ...s, done_on: date })]), next = ctxOf().steps.get(g.id).find(x => !x.done_on);
    toast(`${s.title}: 마쳤습니다.${next && g.form === 'done' ? ` 다음은 ${next.title}입니다.` : ''}`, undo);
  },
  tryDone(d) { const s = ctxOf().state.steps.find(x => x.id === d.id), undo = commit([put('steps', { ...s, done_on: d.date, note: $('#dialog [name=note]').value.trim() })]); closeDialog(); toast('시도를 마쳤습니다.', undo); },
  promise(d) {
    openDialog('이번 약속 정하기', html`<label class="field"><span>한 주 안에 할 수 있는 작은 일</span><input name="title" maxlength="200" autofocus placeholder="예: 부모님께 먼저 전화하기" autocomplete="off"></label><p class="err" id="dlg-err" role="alert"></p><div class="row end"><button class="btn primary" data-primary data-act="promiseSave" data-goal="${d.goal}">정하기</button></div>`);
  },
  promiseSave(d) {
    const c = ctxOf(), g = c.goal.get(d.goal), title = val('title').trim(); if (!title) return err('약속을 적어 주세요.');
    const undo = commit([put('steps', { id: uid(), goal_id: g.id, title, due: D.min(g.end, D.add(D.today(), 6)), done_on: null, note: '', sort: c.steps.get(g.id).length })]); closeDialog(); toast('약속을 정했습니다.', undo);
  },
});
