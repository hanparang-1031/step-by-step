// 시각을 정하는 창들: 행동 하나의 시각, 빈 곳에 넣을 일 고르기, 쓸 수 있는 시간, 자리 제안받기
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as S from '../domain/slots.js';
import { html, $ } from '../core/html.js';
import { ctxOf, commit, setting } from '../core/store.js';
import { on, toast, openDialog, closeDialog, run } from '../core/app.js';
import { put } from '../domain/build.js';
import { icon, parseNum } from './parts.js';
import { hue } from './hue.js';
import './timetable.js';

const act = (c, id) => c.state.actions.find(a => a.id === id), err = m => { $('#dlg-err').textContent = m; }, all = s => [...document.querySelectorAll(`#dialog ${s}`)];
const oops = html`<p class="err" id="dlg-err" role="alert"></p>`;
const listDays = l => l.map(w => D.DAYS[w]).join('·');

/* 아직 자리를 정하지 않은 일의 목록 */
const LEFT = { flex: x => `한 주에 ${x.plan.perWeek}번 가운데 ${x.need}번`, days: x => `${listDays(x.plan.days)}요일의 시각`, span: x => `${P.CYCLE[x.plan.every]} 안에 ${x.need}번` };
export function tray() {
  const c = ctxOf(), list = S.unplaced(c, D.today()); if (!list.length) return '';
  const can = list.some(x => x.kind === 'flex' || x.kind === 'days');
  return html`<section class="panel tray"><div class="p-head"><div><h2>시간을 아직 정하지 않은 일</h2></div>${can ? html`<button class="btn primary" data-act="suggest">빈 시간에 자리 제안받기</button>` : ''}</div><ul class="tray-list">${list.map(x => html`<li ${hue(x.goal)}><i class="dot"></i><div><b>${x.action.title}</b><small>${LEFT[x.kind](x)}</small></div><button class="btn tiny" data-act="slotEdit" data-id="${x.action.id}">시간 정하기</button></li>`)}</ul></section>`;
}

on({
  /* 행동 하나의 시각. date가 있으면 그날만 바꾸는 칸을 먼저 보인다. */
  slotEdit({ id, date }) {
    const c = ctxOf(), a = act(c, id), g = c.goal.get(a.goal_id), t = D.today(), p = P.nextPlan(a, D.max(date || t, g.start)), s = S.slotOf(c, a), span = P.isSpan(p), month = p.repeat === 'month', flex = P.isFlex(p), daily = S.everyDay(p), x = span && P.spanOf(c, a, g, D.max(date || t, g.start), p), rows = flex ? [0, 1, 2, 3, 4, 5, 6] : p.days;
    const done = date && c.byAction.get(id).get(date), one = (span || month || date) && !done, move = span || (flex && !daily), day = date || t;
    openDialog(`${a.title}: 언제 할까요?`, html`<p class="muted">${g.title} · ${P.when(p)}</p>
    ${one ? html`<section class="slot-one"><h3>${span ? '할 날 정하기' : month ? '이번에 할 시각' : '이날만 바꾸기'}</h3><div class="pair">${move ? html`<label class="field"><span>날짜</span><input type="date" name="to" value="${day}" min="${span ? D.max(x.x.start, t) : D.max(D.weekStart(day), t)}" max="${span ? x.x.end : D.add(D.weekStart(day), 6)}"></label>` : html`<p class="field"><span class="label">날짜</span>${D.fmtDow(day)}</p>`}<label class="field"><span>시작 시각</span><input type="time" name="once" value="${P.timeOn(c, a, day) || ''}"></label></div><div class="row end"><button class="btn ${span || month ? 'primary' : ''}" data-act="slotOnce" data-id="${id}" data-date="${date || ''}">${span || month ? '정하기' : '이날만 바꾸기'}</button></div></section>` : ''}
    ${month ? html`<p class="muted">매달 같은 시각은 <button class="link" data-act="editAction" data-goal="${g.id}" data-id="${id}">문구와 시각 고치기</button>에서 정합니다.</p>` : ''}
    ${span || month ? oops : html`<h3>${one ? '매주 하는 시각' : flex && !daily ? '무슨 요일, 몇 시에 할까요?' : '요일마다 몇 시에 할까요?'}</h3>${flex && !daily ? html`<p class="muted">한 주에 ${p.perWeek}번 하기로 한 일입니다. 시각을 적은 요일에 놓입니다.</p>` : ''}<div class="slot-week">${rows.map(w => html`<label><span>${D.DAYS[w]}요일</span><input type="time" data-dow="${w}" value="${s.week[w] || (!flex || daily ? a.time : '') || ''}"></label>`)}</div><button class="btn quiet" data-act="slotSame">맨 위 시각을 ${flex && !daily ? '적은 요일에' : '모든 요일에'} 똑같이 넣기</button>
    ${p.minutes ? html`<p class="muted">한 번에 ${P.hours(p.minutes)} 걸리는 것으로 놓습니다.</p>` : html`<label class="field narrow"><span>한 번에 걸리는 시간</span><span class="with-unit"><input name="mins" inputmode="numeric" value="${s.mins || S.USUAL}"><b>분</b></span></label>`}${oops}
    <div class="row end"><button class="btn primary" data-act="slotWeek" data-id="${id}">매주 이렇게 하기</button></div>`}`);
  },
  slotSame() { const l = all('[data-dow]'), first = l.find(x => x.value), some = l.filter(x => x.value).length > 1 || l.length < 7; if (!first) return err('먼저 한 요일의 시각을 적어 주세요.'); for (const x of l) if (x.value || !some) x.value = first.value; },
  slotOnce({ id, date }) {
    const c = ctxOf(), a = act(c, id), to = $('#dialog [name=to]'), time = $('#dialog [name=once]').value, day = to ? to.value : date || D.today(); if (!day) return err('날짜를 골라 주세요.'); if (!time) return err('시작 시각을 적어 주세요.'); if (to && ((to.min && day < to.min) || (to.max && day > to.max))) return err(`${D.fmt(to.min)}부터 ${D.fmt(to.max)} 사이에서 골라 주세요.`);
    if (date !== day && c.byAction.get(id).get(day)) return err('그날은 이미 기록이 있습니다. 다른 날을 골라 주세요.');
    const undo = commit([S.setOnce(c, a, date || null, day, time)]); closeDialog(); toast(`${a.title}: ${D.fmtDow(day)} ${time}로 정했습니다.`, undo);
  },
  slotWeek({ id }) {
    const c = ctxOf(), a = act(c, id), box = $('#dialog [name=mins]'), mins = box ? parseNum(box.value) : undefined, week = Object.fromEntries(all('[data-dow]').filter(x => x.value).map(x => [x.dataset.dow, x.value])); if (box && !(mins >= 5 && mins <= 1440)) return err('걸리는 시간은 5분에서 1,440분 사이로 적어 주세요.');
    const p = P.nextPlan(a, D.today()), ops = [S.setWeek(c, a, week, mins && Math.round(mins))]; if (a.time && !Object.keys(week).length) ops.push(put('actions', { ...a, time: null }));
    const undo = commit(ops), n = Object.keys(week).length; closeDialog(); toast(`${a.title}: ${!n ? '시각을 비웠습니다.' : P.isFlex(p) && n !== p.perWeek ? `${n}일에 놓았습니다. 정한 횟수는 한 주에 ${p.perWeek}번입니다.` : '시간표에 놓았습니다.'}`, undo);
  },
  slotMove({ id, date, to, time, when }) {
    const c = ctxOf(), a = act(c, id), undo = commit([when === 'once' ? S.setOnce(c, a, date, to, time) : S.moveWeek(c, a, P.isFlex(P.nextPlan(a, date)) ? D.dow(date) : null, D.dow(to), time)]); closeDialog();
    toast(`${a.title}: ${when === 'once' ? D.fmtDow(to) : `매주 ${D.DAYS[D.dow(to)]}요일`} ${time}로 옮겼습니다.`, undo);
  },
  /* 빈 곳을 눌렀을 때 */
  slotPick({ date, time }) {
    const c = ctxOf(), t = D.today(), w = D.dow(date); if (date < t) return toast('지난 날에는 새로 놓을 수 없습니다.');
    const list = S.unplaced(c, t).filter(x => P.inGoal(x.goal, date) && (x.kind === 'flex' ? !S.slotOf(c, x.action).week[w] : x.kind === 'days' ? x.plan.days.includes(w) && !P.timeOn(c, x.action, date) : x.kind === 'span' ? date <= P.spanOf(c, x.action, x.goal, t)?.x.end : false));
    openDialog(`${D.fmtDow(date)} ${time}`, list.length ? html`<p>이때 할 일을 골라 주세요.</p><div class="picks">${list.map(x => html`<button class="btn" data-act="slotPut" data-id="${x.action.id}" data-date="${date}" data-time="${time}" ${hue(x.goal)}><i class="dot"></i>${x.action.title}<small>${x.kind === 'span' ? '이날 한 번' : `매주 ${D.DAYS[w]}요일`}, ${P.hours(x.mins)}</small></button>`)}</div><p class="muted">이미 놓은 일은 끌어서 옮기거나, 눌러서 시각을 바꿉니다.</p>` : html`<p>이날 새로 놓을 일이 없습니다. 이미 놓은 일은 끌어서 옮기거나, 눌러서 시각을 바꿉니다.</p><div class="row end"><button class="btn" data-act="slotGoal">새 목표 만들기</button></div>`);
  },
  slotGoal() { closeDialog(); run('go', { to: 'new' }); },
  slotPut({ id, date, time }) {
    const c = ctxOf(), a = act(c, id), span = P.isSpan(P.nextPlan(a, date)), undo = commit([span ? S.setOnce(c, a, null, date, time) : S.moveWeek(c, a, null, D.dow(date), time)]); closeDialog();
    toast(`${a.title}: ${span ? D.fmtDow(date) : `매주 ${D.DAYS[D.dow(date)]}요일`} ${time}에 놓았습니다.`, undo);
  },
});

/* 쓸 수 있는 시간과 비워 둘 때 */
let draft = null, after = null;
const range = (k, r, i) => html`<li class="hr"><div class="daypick" role="group" aria-label="요일">${D.DAYS.map((n, w) => html`<button type="button" data-act="hoursDay" data-k="${k}" data-i="${i}" data-w="${w}" data-key="h${k}${i}${w}" aria-pressed="${String(r.days.includes(w))}">${n}</button>`)}</div><div class="hr-time"><input type="time" data-hr="${k}-${i}-from" value="${r.from}" aria-label="시작"><span>부터</span><input type="time" data-hr="${k}-${i}-to" value="${r.to}" aria-label="끝"><span>까지</span><button class="icon-btn small" data-act="hoursDel" data-k="${k}" data-i="${i}" aria-label="이 시간 지우기">${icon('close', 16)}</button></div></li>`;
const hoursBody = () => html`<section><h3>쓸 수 있는 시간</h3><p class="muted">목표에 쓸 수 있는 때를 적어 주세요. 이 안에서만 자리를 제안합니다.</p><ul class="hrs">${draft.free.map((r, i) => range('free', r, i))}</ul><button class="btn tiny" data-act="hoursAdd" data-k="free">${icon('plus', 16)}시간 더하기</button></section><section><h3>비워 둘 때 <small>선택</small></h3><p class="muted">약속이나 휴식처럼 아무 일도 놓지 않을 때입니다.</p><ul class="hrs">${draft.keep.map((r, i) => range('keep', r, i))}</ul><button class="btn tiny" data-act="hoursAdd" data-k="keep">${icon('plus', 16)}비워 둘 때 더하기</button></section>${oops}<div class="row end"><button class="btn primary" data-act="hoursSave">${after ? '저장하고 제안받기' : '저장하기'}</button></div>`;
const grab = () => { for (const x of all('[data-hr]')) { const [k, i, f] = x.dataset.hr.split('-'); draft[k][+i][f] = x.value; } }, again = key => { $('#hours').innerHTML = hoursBody(); if (key) $(`#hours [data-key="${key}"]`)?.focus(); };
function openHours(next) {
  const old = setting('hours', null); after = next; draft = old ? JSON.parse(JSON.stringify(old)) : { free: [{ days: [0, 1, 2, 3, 4], from: '19:00', to: '22:00' }, { days: [5, 6], from: '10:00', to: '18:00' }], keep: [] };
  openDialog('내가 쓸 수 있는 시간', html`<div id="hours">${hoursBody()}</div>`, true);
}
on({
  hours: () => openHours(null),
  hoursDay({ k, i, w }, el) { grab(); const r = draft[k][+i], n = +w; r.days = r.days.includes(n) ? r.days.filter(x => x !== n) : [...r.days, n].sort(); again(el.dataset.key); },
  hoursAdd({ k }) { grab(); draft[k].push(k === 'free' ? { days: [0, 1, 2, 3, 4], from: '07:00', to: '08:00' } : { days: [], from: '19:00', to: '22:00' }); again(); },
  hoursDel({ k, i }) { grab(); draft[k].splice(+i, 1); again(); },
  hoursSave() {
    grab(); for (const r of [...draft.free, ...draft.keep]) { if (!r.days.length) return err('요일을 하나 이상 골라 주세요.'); if (!r.from || !r.to) return err('시작과 끝 시각을 모두 적어 주세요.'); if ((S.toMin(r.to) || 1440) <= S.toMin(r.from)) return err('끝나는 시각은 시작하는 시각보다 뒤여야 합니다. 자정을 넘는 시간은 둘로 나눠 적어 주세요.'); }
    if (after && !draft.free.length) return err('쓸 수 있는 시간을 하나 이상 적어 주세요.');
    const next = after, undo = commit([put('settings', { id: 'hours', value: draft })]); closeDialog(); if (next) run('suggest'); else toast('쓸 수 있는 시간을 저장했습니다.', undo);
  },
  suggest() {
    const hours = setting('hours', null); if (!hours?.free.length) return openHours('suggest');
    const c = ctxOf(), { puts, fails } = S.suggest(c, hours, D.today()), by = new Map(); for (const p of puts) { const l = by.get(p.action.id) || []; l.push(p); by.set(p.action.id, l); }
    openDialog('이렇게 놓으면 어떨까요?', html`${puts.length ? html`<p class="muted">쓸 수 있는 시간 안에서 겹치지 않게 골랐습니다. 놓은 뒤에도 끌어서 옮길 수 있습니다.</p><ul class="tray-list">${[...by.values()].map(l => html`<li ${hue(l[0].goal)}><i class="dot"></i><div><b>${l[0].action.title}</b>${[...l].sort((x, y) => x.dow - y.dow).map(p => html`<small>매주 ${D.DAYS[p.dow]}요일 ${p.time}~${S.toTime(S.toMin(p.time) + p.mins)}</small>`)}</div></li>`)}</ul>` : ''}${fails.length ? html`<div class="notice"><div><p><b>들어갈 자리가 모자란 일</b></p>${fails.map(f => html`<p>${f.action.title}: 한 번에 ${P.hours(f.mins)}, ${f.need}번 더 필요합니다.</p>`)}<p class="muted">쓸 수 있는 시간을 늘리거나 한 번에 할 양을 줄이면 들어갑니다.</p></div></div>` : ''}<div class="row end"><button class="btn ${puts.length ? 'quiet' : 'primary'}" data-act="hoursAgain">쓸 수 있는 시간 바꾸기</button>${puts.length ? html`<button class="btn primary" data-act="suggestOk">이대로 놓기</button>` : ''}</div>`);
  },
  hoursAgain() { closeDialog(); openHours('suggest'); },
  suggestOk() { const c = ctxOf(), { puts } = S.suggest(c, setting('hours'), D.today()), undo = commit(S.applySuggest(c, puts)); closeDialog(); toast(`시간표에 ${puts.length}개를 놓았습니다.`, undo); },
});
