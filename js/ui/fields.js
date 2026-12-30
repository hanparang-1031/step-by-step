// 목표를 만들 때와 고칠 때 함께 쓰는 입력 칸
import * as D from '../core/dates.js';
import { html, $, $$ } from '../core/html.js';
import { on, onInput } from '../core/app.js';
import { helpIdeas, MAX_HELPS, levelsFor } from '../domain/build.js';
import { toggleLevel } from '../domain/periods.js';
import { helpText } from '../domain/plan.js';
import { parseNum, icon } from './parts.js';
import { unitPick, readUnit } from './unit.js';
import { isTime, toMinutes } from '../domain/units.js';

let get = () => null, changed = null;
export const bindDraft = (g, f) => { get = g; changed = f; };
const pathGet = path => path.split('.').reduce((x, y) => x[y], get());
const set = (path, v) => { const k = path.split('.'), last = k.pop(), o = k.reduce((x, y) => x[y], get()); o[last] = v; };
onInput({ bind(el, type) { set(el.dataset.f, el.dataset.num ? parseNum(el.value) : el.value === '' && el.type === 'time' ? null : el.value); $(`#e-${CSS.escape(el.id)}`)?.replaceChildren(); el.removeAttribute('aria-invalid'); document.dispatchEvent(new CustomEvent('draft', { detail: type })); },
  unit(el, type) {
    const v = readUnit(el), path = el.dataset.f; if (!path) return;
    const a = get().act, was = a.unit; set(path, v); $(`#e-${CSS.escape(el.id)}`)?.replaceChildren();
    // 시간이 아닌 단위로 바꾸면 적어 둔 시간은 걸리는 시간으로 옮겨 둔다.
    if (path === 'act.unit' && isTime(was) && !isTime(v)) a.minutes = toMinutes(a.base, was);
    if (el.matches('select') && type === 'change') { changed?.(); const t = $(`#${CSS.escape(el.id)}`), own = t?.closest('.unit').querySelector('input'); (own && !own.hidden ? own : t)?.focus({ preventScroll: true }); }
    document.dispatchEvent(new CustomEvent('draft', { detail: type }));
  } });
on({
  actEvery(d) { const a = pathGet(d.p); a.mode = { week: 'days', month: 'monthly' }[d.v] || d.v; again(`actEvery-${d.p}-${d.v}`); },
  actMode(d) { pathGet(d.p).mode = d.v; again(`actMode-${d.p}-${d.v}`); },
  actDay(d) { const a = pathGet(d.p), n = +d.v; a.days = a.days.includes(n) ? a.days.filter(x => x !== n) : [...a.days, n].sort(); again(`actDay-${d.p}-${n}`); },
  level(d) { const x = get(); x.levels = toggleLevel(levelsFor(x), d.v); again(`level-${d.v}`); },
  actTimes(d) { pathGet(d.p).perWeek = +d.v; again(`actTimes-${d.p}-${d.v}`); },
  addHelp(d) { const h = get().act.helps, blank = h.findIndex(x => !x.title.trim()), row = { title: d.v || '', amount: +d.m || null, unit: '분' }; if (d.v && blank >= 0) h[blank] = row; else h.push(row); changed?.(); (d.v ? $('[data-act=addHelp]') : $(`#f-help${h.length - 1}`))?.focus({ preventScroll: true }); touched(); },
  rmHelp(d) { get().act.helps.splice(+d.i, 1); again('addHelp'); },
  vary(d) { get().vary = d.v === '1'; again(`vary-${d.v}`); },
  actOn(d) { get().act.on = d.v === '1'; again(`actOn-${d.v}`); },
});
function again(key) { changed?.(); $(`[data-key="${key}"]`)?.focus({ preventScroll: true }); touched(); }
// 단추로 바꾼 내용도 적은 것과 같이 다룬다. 창을 실수로 닫아도 묻게 한다.
const touched = () => { $('#dialog[open]')?.dispatchEvent(new Event('input')); document.dispatchEvent(new CustomEvent('draft', { detail: 'change' })); };

export function field(label, f, value, o = {}) {
  const id = `f-${(o.err || f).replace('.', '-')}`;
  return html`<div class="field ${o.cls || ''}"><label for="${id}">${label}${o.opt && html` <em>선택</em>`}</label><span class="with-unit"><input id="${id}" data-in="bind" data-f="${f}" ${o.num && html`data-num="1" inputmode="decimal"`} type="${o.type || 'text'}" value="${value ?? ''}" placeholder="${o.ph || ''}" maxlength="${o.max || 200}" autocomplete="off" aria-describedby="e-${id}">${o.unit && html`<b>${o.unit}</b>`}</span>${o.hint && html`<small>${o.hint}</small>`}<p class="err" id="e-${id}" role="alert"></p></div>`;
}
export function showErrors(e) {
  $$('.err').forEach(x => x.replaceChildren());
  let first = null;
  for (const [k, m] of Object.entries(e)) { const box = $(`#e-f-${k}`), el = $(`#f-${k}`); if (box) box.textContent = m; if (el) { el.setAttribute('aria-invalid', 'true'); first ||= el; } }
  const loose = Object.entries(e).filter(([k]) => !$(`#e-f-${k}`)).map(([, m]) => m); const g = $('#dlg-err'); if (g) g.textContent = loose.join(' ');
  first?.focus();
}
export function formFields(d, editing = false) {
  const u = d.unit, unitField = (ph) => field('단위', 'unit', d.unit, { ph, max: 10 });
  if (d.form === 'reach') return html`<div class="trio">${field('지금', 'from', d.from, { num: 1, ph: '예: 620' })}${field('목표', 'to', d.to, { num: 1, ph: '예: 800' })}${unitField('예: 점')}</div><p class="muted">지금 수준을 정확히 모르면 짐작으로 적어도 됩니다. 나중에 고칠 수 있습니다.</p>`;
  if (d.form === 'sum') return html`<div class="trio">${field('모두 얼마나', 'total', d.total, { num: 1, ph: '예: 24' })}${unitField('예: 권')}${field('이미 채운 양', 'already', d.already || '', { num: 1, ph: '0', opt: 1 })}</div><div class="pair">${field('날마다 세는 단위가 다르면', 'perUnit', d.perUnit, { ph: '예: 쪽', opt: 1, max: 10, hint: '책은 권으로 정하고 쪽으로 기록할 수 있습니다.' })}${d.perUnit || editing ? field(`1${u || '단위'}은 몇 ${d.perUnit || '개'}인가요?`, 'ratio', d.ratio, { num: 1, ph: '예: 300' }) : ''}</div>`;
  if (d.form === 'limit') return html`<div class="pair">${field('처음에는 한 주에 몇 번까지', 'allow', d.allow, { num: 1, unit: '번', hint: '지금 하는 횟수와 비슷하게 시작하세요.' })}${field('마지막에는 한 주에 몇 번까지', 'allowEnd', d.allowEnd, { num: 1, unit: '번', hint: '끊고 싶다면 0을 적으세요.' })}</div>${field('하고 싶어질 때 대신 할 행동', 'instead', d.instead, { opt: 1, ph: '예: 따뜻한 차 마시기' })}`;
  if (d.form === 'keep') return html`<div class="trio">${field('아래쪽', 'low', d.low, { num: 1, ph: '예: 68', opt: 1 })}${field('위쪽', 'high', d.high, { num: 1, ph: '예: 71', opt: 1 })}${unitField('예: kg')}</div><p class="muted">이 범위 안에 있으면 잘 지키는 것으로 봅니다. 한쪽만 정해도 됩니다.</p>${field('범위를 벗어나면 할 일', 'fix', d.fix, { opt: 1, ph: '예: 3일 동안 저녁 산책하기' })}`;
  if (d.form === 'find') return field('알고 싶은 질문', 'question', d.question, { ph: '예: 오래 즐길 취미는 무엇일까?', opt: 1 });
  return '';
}
// 못 하는 날에 대신 할 일. 여러 개를 적어 두고 그날 하나를 고른다.
function helpFields(a, sum) {
  const list = (a.helps ||= []), ideas = helpIdeas(a.title).filter(x => !list.some(h => h.title.trim() === x.title)), more = list.length < MAX_HELPS;
  return html`<div class="field helps" role="group" aria-labelledby="helps-t"><span class="label" id="helps-t">못 하는 날에는 무엇으로 대신할까요? <em>선택</em></span><small>적어 두면 그날 <b>대신 하기</b>에서 골라 기록합니다. ${sum ? '한 번 한 것으로 세고, 채운 양에는 더하지 않습니다.' : '대신 한 날도 한 번 한 것으로 셉니다.'}</small>
  ${list.map((h, i) => html`<div class="help-row"><input id="f-help${i}" data-in="bind" data-f="act.helps.${i}.title" value="${h.title}" maxlength="100" placeholder="예: 산책하기" autocomplete="off" aria-label="대신 할 일 ${i + 1}" aria-describedby="e-f-help${i}"><input data-in="bind" data-num="1" inputmode="decimal" id="f-helpMin${i}" data-f="act.helps.${i}.amount" value="${h.amount ?? ''}" placeholder="양" autocomplete="off" aria-label="대신 할 일 ${i + 1}의 양">${unitPick(h.unit, { f: `act.helps.${i}.unit`, label: `대신 할 일 ${i + 1}의 단위` })}<button type="button" class="icon-btn small" data-act="rmHelp" data-i="${i}" aria-label="대신 할 일 ${i + 1} 지우기">✕</button><p class="err" id="e-f-help${i}" role="alert"></p></div>`)}
  ${more ? html`<div class="chips"><button type="button" class="btn tiny" data-act="addHelp" data-key="addHelp">${icon('plus', 16)}직접 적기</button>${ideas.map(h => html`<button type="button" class="chip" data-act="addHelp" data-v="${h.title}" data-m="${h.amount}">${helpText(h)}</button>`)}</div>` : ''}</div>`;
}
/* 얼마나 자주 할지. path는 고칠 행동이 놓인 자리이고, tail은 여러 행동을 한 창에서 고칠 때 칸의 이름을 구분한다. */
export const everyOf = a => ({ days: 'week', flex: 'week', month: 'month', monthly: 'month' }[a.mode] || a.mode);
export function cycleFields(a, path = 'act', tail = '', label = '얼마나 자주 할까요?') {
  const every = everyOf(a), pick = (act, now, list, name) => html`<div class="seg" role="group" aria-label="${name}">${list.map(([v, t]) => html`<button type="button" data-act="${act}" data-p="${path}" data-v="${v}" data-key="${act}-${path}-${v}" aria-pressed="${String(String(v) === String(now))}">${t}</button>`)}</div>`;
  const count = (name, hint) => field(name, `${path}.count`, a.count, { num: 1, err: `actCount${tail}`, unit: '번', cls: 'narrow', hint });
  return html`<div class="field"><span class="label">${label}</span>${pick('actEvery', every, [['week', '매주'], ['month', '매달'], ['quarter', '분기마다'], ['year', '목표 기간 동안']], '주기')}</div>
  ${every === 'week' ? html`<div class="field">${pick('actMode', a.mode, [['days', '요일 정하기'], ['flex', '되는 날에']], '매주 하는 방법')}</div>` : every === 'month' ? html`<div class="field">${pick('actMode', a.mode, [['monthly', '되는 날에'], ['month', '날짜 정하기']], '매달 하는 방법')}</div>` : ''}
  ${a.mode === 'days' ? html`<div class="field"><div class="daypick" role="group" aria-label="요일" id="f-actDays${tail}" tabindex="-1">${D.DAYS.map((x, i) => html`<button type="button" data-act="actDay" data-p="${path}" data-v="${i}" data-key="actDay-${path}-${i}" aria-pressed="${String(a.days.includes(i))}" aria-label="${x}요일">${x}</button>`)}</div><p class="err" id="e-f-actDays${tail}" role="alert"></p></div>`
    : a.mode === 'flex' ? html`<div class="field"><span class="label">한 주에 몇 번</span>${pick('actTimes', a.perWeek, [1, 2, 3, 4, 5, 6, 7].map(n => [n, `${n}번`]), '주간 횟수')}</div>`
      : a.mode === 'month' ? field('매달 며칠', `${path}.monthDay`, a.monthDay, { num: 1, err: `actMonth${tail}`, unit: '일', cls: 'narrow', hint: '그 날짜가 없는 달은 마지막 날에 합니다.' })
        : a.mode === 'monthly' ? count('한 달에 몇 번', '날을 정하지 않습니다. 그 달이 끝나기 전에 하면 됩니다.') : a.mode === 'quarter' ? count('한 분기에 몇 번', '날을 정하지 않습니다. 분기가 끝나기 전에 하면 됩니다.') : count('목표 기간 동안 모두 몇 번', '날을 정하지 않습니다. 목표가 끝나기 전에 하면 됩니다.')}`;
}
// 내용이 늘 같은 일인지, 날마다 다른 일인지. 다른 일이면 오늘 카드 안에 그날 할 내용을 적는다.
export const varyField = d => html`<div class="field vary"><span class="label">할 때마다 내용이 같은가요?</span><div class="options" role="group" aria-label="할 때마다 내용이 같은가요?">${[['0', '늘 같아요', '책 읽기, 운동처럼 체크 한 번이면 끝나는 일'], ['1', '날마다 달라요', '사업, 시험 준비처럼 그날 할 내용을 카드에 적는 일']].map(([v, t, s]) => html`<button type="button" class="option ${!!d.vary === (v === '1') ? 'on' : ''}" data-act="vary" data-v="${v}" data-key="vary-${v}" aria-pressed="${String(!!d.vary === (v === '1'))}"><b>${t}</b><span>${s}</span></button>`)}</div></div>`;
export function actionFields(d) {
  const a = d.act, sum = d.form === 'sum', u = d.perUnit || d.unit || '';
  return html`${field(sum ? '무엇을 할까요?' : '무엇을 할까요?', 'act.title', a.title, { err: 'actTitle', ph: '예: 책 읽기', max: 100 })}<div class="pair">${field('어떤 일 다음에 할까요?', 'act.cue', a.cue, { ph: '예: 저녁을 먹은 뒤', opt: 1, hint: '이미 하는 일 뒤에 붙이면 잊지 않고 하기 쉽습니다.' })}${field('시각', 'act.time', a.time, { type: 'time', opt: 1 })}</div>${d.vary === undefined ? '' : varyField(d)}
  ${cycleFields(a)}
  ${sum ? html`<div class="trio">${field('한 번에 할 양', 'act.base', a.base, { num: 1, err: 'actBase', unit: u, opt: 1, ph: '자동', hint: '비워 두면 남은 양을 나눠 정합니다.' })}${field('걸리는 시간', 'act.minutes', a.minutes, { num: 1, err: 'actMinutes', unit: '분' })}${field('바쁜 날에는', 'act.min', a.min, { num: 1, err: 'actMin', unit: u, opt: 1, ph: '자동' })}</div>`
    : html`<div class="amounts"><div class="field"><label for="f-actUnit-pick">무엇으로 잴까요?</label>${unitPick(a.unit, { f: 'act.unit', id: 'f-actUnit', label: '단위' })}<p class="err" id="e-f-actUnit" role="alert"></p></div>${field('평소에는', 'act.base', a.base, { num: 1, err: 'actBase', unit: a.unit })}${field('바쁜 날에는', 'act.min', a.min, { num: 1, err: 'actMin', unit: a.unit, hint: '이만큼만 해도 한 것으로 셉니다.' })}${isTime(a.unit) ? '' : field('걸리는 시간', 'act.minutes', a.minutes, { num: 1, err: 'actMinutes', unit: '분', opt: 1, hint: '한 주에 쓰는 시간을 셈할 때 씁니다.' })}</div>`}${helpFields(a, sum)}`;
}
