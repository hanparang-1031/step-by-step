// 체크한 일 아래에 나오는 마친 시각과 걸린 시간 칸. 고치면 시간표의 자리도 함께 바뀐다.
import * as P from '../domain/plan.js';
import * as T from '../domain/took.js';
import { minsOf } from '../domain/slots.js';
import { html } from '../core/html.js';
import { ctxOf, commit } from '../core/store.js';
import { on, onInput, lazy, toast } from '../core/app.js';
import { parseNum } from './parts.js';

const logOf = (c, id, date) => c.byAction.get(id)?.get(date);
export function tookRow(a, date, log) {
  if (log?.kind !== 'do') return '';
  const c = ctxOf(), x = T.actual(c, log, minsOf(c, a, P.planAt(a, date))), box = f => html`data-in="took" data-auto data-f="${f}" data-id="${a.id}" data-date="${date}" data-key="took${f}${a.id}${date}"`;
  return html`<div class="took"><label><span>걸린 시간</span><input ${box('mins')} inputmode="numeric" value="${x.mins}" autocomplete="off" aria-label="${a.title}: 걸린 시간(분)"><b>분</b></label><label><span>마친 시각</span><input type="time" ${box('end')} value="${x.end || ''}" aria-label="${a.title}: 마친 시각"></label></div>`;
}
function save({ id, date, f }, value) {
  const c = ctxOf(), log = logOf(c, id, date), a = c.state.actions.find(x => x.id === id); if (!log || log.kind !== 'do') return;
  const now = T.actual(c, log, minsOf(c, a, P.planAt(a, date)));
  if (f === 'end') { if (value && value !== now.end) commit(T.setEnd(c, log, value)); return; }
  const v = Math.round(parseNum(value)); if (v >= 1 && v <= 1440) { if (v !== now.mins) commit(T.setMins(c, log, v)); } else { toast('걸린 시간은 1분에서 1,440분 사이로 적어 주세요.'); commit([]); document.querySelectorAll(`[data-key="tookmins${id}${date}"]`).forEach(i => { i.value = now.mins; }); }
}
// 시각 칸은 시와 분을 따로 적으므로, 칸을 떠난 뒤에 저장한다.
onInput({ took(el) { const d = { ...el.dataset }; lazy('input', () => save(d, el.value)); } });
document.addEventListener('focusout', e => { const el = e.target; if (!el.matches?.('[data-in=took]')) return; const d = { ...el.dataset }, v = el.value, was = el.defaultValue; if (v !== was) setTimeout(() => lazy('change', () => save(d, v))); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('[data-in=took]')) { e.preventDefault(); e.target.blur(); } });
on({
  tookMove({ id, date, time }) {
    const c = ctxOf(), log = logOf(c, id, date), a = c.state.actions.find(x => x.id === id), { mins } = T.actual(c, log, minsOf(c, a, P.planAt(a, date)));
    toast(`${a.title}: ${time}에 시작한 것으로 고쳤습니다.`, commit(T.moveTo(c, log, time, mins)));
  },
});
