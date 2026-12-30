// 목표 고치기. 기본 내용과 분기, 월, 주, 일의 계획을 한 창에서 고치고 한 번에 저장한다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as G from '../domain/progress.js';
import * as X from '../domain/periods.js';
import { html, raw, $, $$ } from '../core/html.js';
import { ctxOf, commit, store, applyTo } from '../core/store.js';
import { on, onInput, toast, openDialog, closeDialog } from '../core/app.js';
import { icon, seg, parseNum } from '../ui/parts.js';
import { formFields, bindDraft, showErrors, cycleFields, varyField } from '../ui/fields.js';
import { unitPick, readUnit } from '../ui/unit.js';
import { levelPick, levelText } from '../ui/levels.js';
import { isTime, toMinutes } from '../domain/units.js';
import { put, del, uid, actionForm, checkAction, planRow, withPlan, editDraft, configOf, check, splitOps, adjustOf, setAdjust, setLevels, fitAdjusts, levelsFor, ALL_LEVELS } from '../domain/build.js';
import { AREAS } from '../domain/forms.js';
import { val, select } from './board.js';

// 나누지 않는 기간의 탭은 보이지 않는다.
const tabs = () => [['year', '기본'], ['plan', '나누기와 주기'], ...ed.d.levels.map(l => [l, X.LEVEL_NAME[l]])];
// 숨긴 기간에 적어 둔 것까지 모두 담은 내용
const full = () => P.index(store.state, true);
// num은 적은 글자를 그대로 둔다. 적지 않은 칸은 들어 있지 않으므로 저장할 때 건드리지 않는다.
let ed = null;
const keyOf = (p, ...more) => [p.level, p.start, ...more].join('|');

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function retime(a, g, next, t) {
  const levels = ed.d.levels, b = same(levels, g.config.levels || ALL_LEVELS) ? a : setLevels(a, levels, t);
  return g.start !== next.start || g.end !== next.end ? fitAdjusts(b, g, next, t) : b;
}
/* 고친 내용을 저장할 변경으로 바꾼다. 화면의 자동 값도 이 변경을 적용해 본 결과에서 나온다. */
function plan() {
  const c = full(), { g, d } = ed, t = D.today(), ops = [], bad = {};
  const next = { ...g, title: d.title.trim(), why: d.why.trim(), area: d.area, start: d.start, end: d.end, config: configOf(d, g.config) };
  if (JSON.stringify(next) !== JSON.stringify(g)) ops.push(put('goals', next));
  const acts = new Map(c.actions.get(g.id).map(a => [a.id, retime(a, g, next, t)])), moves = new Map();
  // 단위와 평소 양은 모든 기간의 바탕이므로 기간별 조정보다 먼저 바꾼다.
  for (const [id, f] of Object.entries(ed.acts)) {
    if (JSON.stringify(f) === ed.was[id]) continue;
    // 문구와 시각만 바꾸면 계획은 그대로 둔다. 지난 기록의 이름도 함께 바뀐다.
    const a = acts.get(id), title = f.title.trim(), from = D.max(t, next.start), row = planRow(f, g.form, from);
    if (!title) bad[`word|${id}`] = '무엇을 할지 적어 주세요.';
    if (title !== a.title || f.cue.trim() !== a.cue || (f.time || null) !== (a.time || null)) acts.set(id, { ...a, title: title || a.title, cue: f.cue.trim(), time: f.time || null });
    if (same(row, planRow(JSON.parse(ed.was[id]), g.form, from))) continue;
    const e = checkAction(f, g.form); if (g.form !== 'sum' && !(f.base > 0) && !e.actBase) e.actBase = '0보다 큰 숫자를 적어 주세요.';
    for (const [k, name] of [['unit', 'actUnit'], ['base', 'actBase'], ['min', 'actMin']]) if (e[name]) bad[`act|${id}|${k}`] = e[name];
    for (const name of ['actDays', 'actMonth', 'actCount']) if (e[name]) bad[`cycle|${id}|${name}`] = e[name];
    acts.set(id, withPlan(acts.get(id), row));
  }
  for (const [key, text] of Object.entries(ed.num)) {
    const [level, start, kind, id] = key.split('|'), p = X.at(next, level, start), v = parseNum(text), blank = !text.trim();
    if (!d.levels.includes(level)) continue;
    if (!blank && (v == null || Number.isNaN(v))) { bad[key] = '숫자로 적어 주세요.'; continue; }
    if (kind === 'amount') {
      if (!blank && v < 0 && g.form !== 'reach') { bad[key] = '0 이상의 숫자를 적어 주세요.'; continue; }
      const old = X.manual(c, g, p); if (old) ops.push(del('targets', old.id)); if (!blank) ops.push(...splitOps(next, level, p.start, { amount: v }));
      continue;
    }
    const every = kind === 'times' && P.nextPlan(acts.get(id), p.start).every, most = every ? P.MAX_COUNT[every] : 7;
    if (!blank && kind === 'times' && !(Number.isInteger(v) && v >= 1 && v <= most)) { bad[key] = `1에서 ${most} 사이로 적어 주세요.`; continue; }
    if (!blank && kind === 'base' && !(v > 0)) { bad[key] = '0보다 큰 숫자를 적어 주세요.'; continue; }
    const k = keyOf(p, id); moves.set(k, { ...moves.get(k), p, id, [kind]: blank ? null : v });
  }
  for (const m of moves.values()) {
    const a = acts.get(m.id), old = adjustOf(a, m.p), { unit, every } = P.nextPlan(a, m.p.start), kept = old && old.every === every ? old.times : null;
    acts.set(m.id, setAdjust(a, m.p, { times: 'times' in m ? m.times : kept, base: 'base' in m ? m.base : old?.unit === unit ? old.base : null, unit, every }, t));
  }
  for (const a of c.actions.get(g.id)) if (acts.get(a.id) !== a) ops.push(put('actions', acts.get(a.id)));
  // 지운 중간 목표 아래에 있던 것은 한 칸 위로 옮긴다.
  let parts = c.parts.get(g.id); for (const x of parts.filter(y => ed.gone.has(y.id))) parts = parts.map(k => (k.parent_id === x.id ? { ...k, parent_id: parts.find(y => y.id === x.id).parent_id } : k));
  for (const x of parts) {
    if (ed.gone.has(x.id)) { ops.push(del('parts', x.id)); continue; }
    const title = ed.titles[x.id] ?? x.title; if (!title.trim()) { bad[`part|${x.id}`] = '이룰 것을 적거나 지워 주세요.'; continue; }
    const row = title.trim() === x.title ? x : { ...x, title: title.trim() }; if (row !== c.parts.get(g.id).find(y => y.id === x.id)) ops.push(put('parts', row));
  }
  ed.added.forEach((x, i) => { if (x.title.trim()) ops.push(put('parts', { id: x.id, goal_id: g.id, parent_id: null, level: x.level, start: x.start, title: x.title.trim(), done_on: null, sort: 100 + i, created: ed.now })); });
  return { ops, bad, next };
}
function ghost() { const { ops, next } = plan(), c = P.index(applyTo(store.state, ops)); return { c, g: c.goal.get(next.id) }; }

const err = key => html`<p class="err" data-err="${key}" role="alert">${ed.bad[key]}</p>`;
function number(key, now, auto, label, unit, off, id) {
  return html`<div class="field"><label for="e-${key}">${label}</label><span class="with-unit"><input id="e-${key}" data-in="editNum" data-k="${key}" inputmode="decimal" autocomplete="off" value="${ed.num[key] ?? now ?? ''}" placeholder="${auto}" ${off && 'disabled'}><b data-unit="${id || ''}">${unit}</b></span>${err(key)}</div>`;
}
// 비워 둔 칸이 따르는 값
function autoOf(c, g, p, kind, id) {
  if (kind === 'amount') { const own = X.manual(c, g, p), free = own ? { ...c, targets: new Map([[g.id, c.targets.get(g.id).filter(x => x !== own)]]) } : c, v = G.describe(free, g, p, D.today()).value; return `자동 ${P.num(Math.round((v ?? 0) * 10) / 10).replace(/,/g, '')}`; }
  const a = c.actions.get(g.id).find(x => x.id === id), q = P.planAt(a, D.max(p.start, D.min(D.today(), p.end)), p.level) || P.nextPlan(a, p.start);
  return kind === 'times' ? `${P.isSpan(q) ? q.count : P.isFlex(q) ? q.perWeek : q.days.length}` : q.base == null ? '' : `${q.base}`;
}
function row(c, g, p) {
  const t = D.today(), past = p.end < t, now = p.start <= t && !past, own = X.manual(c, g, p), u = X.unitOf(g, p.level).unit, parts = X.partsIn(c, g, p).filter(x => !ed.added.some(y => y.id === x.id)), mine = ed.added.filter(x => x.level === p.level && x.start === p.start);
  const nums = [], add = (kind, id, value, label, unit) => { const k = id ? keyOf(p, kind, id) : keyOf(p, kind); nums.push(number(k, value, autoOf(c, g, p, kind, id), label, unit, past, kind === 'base' && id)); };
  if (X.canSet(g, p.level)) add('amount', null, own ? val(g, p, own.amount) : '', { sum: '채울 양', reach: '끝날 때 닿을 수치', limit: '한 주에' }[g.form], g.form === 'limit' ? '번까지' : u);
  const acts = c.actions.get(g.id).filter(a => a.active), many = acts.length > 1;
  for (const a of acts) {
    const q = P.nextPlan(a, p.start), o = adjustOf(a, p), name = many ? `${a.title}: ` : '';
    if (p.level !== 'day' && q.repeat === 'week') add('times', a.id, o?.every ? null : o?.times, `${name}한 주에 할 횟수`, '번');
    if (P.isSpan(q) && q.every === p.level) add('times', a.id, o?.every === q.every ? o.times : null, `${name}${{ month: '이 달', quarter: '이 분기' }[p.level]}에 할 횟수`, '번');
    if (g.form !== 'sum') add('base', a.id, o?.unit === q.unit ? o?.base : null, `${name}한 번에 할 양`, q.unit);
  }
  return html`<section class="pe ${past ? 'past' : ''}" id="pe-${p.start}"><h3>${p.name}<small>${p.sub}</small>${now ? html`<em>지금</em>` : past ? html`<em class="old">지난 기간</em>` : ''}</h3>${nums.length ? html`<div class="pe-nums">${nums}</div>` : ''}
  <ul class="pe-parts">${parts.map(x => html`<li><input data-in="editPart" data-id="${x.id}" value="${ed.titles[x.id] ?? x.title}" maxlength="200" autocomplete="off" aria-label="${p.name} 중간 목표">${x.done_on ? html`<span class="soft">마침</span>` : ''}<button type="button" class="icon-btn small" data-act="editGone" data-id="${x.id}" aria-label="${x.title} 지우기">✕</button>${err(`part|${x.id}`)}</li>`)}${mine.map(x => html`<li><input id="new-${x.id}" data-in="editNew" data-id="${x.id}" value="${x.title}" maxlength="200" autocomplete="off" placeholder="${p.level === 'day' && ed.d.vary ? '이날 할 내용' : '이 기간이 끝날 때 이룰 것'}" aria-label="${p.name} 새 중간 목표"><button type="button" class="icon-btn small" data-act="editDrop" data-id="${x.id}" aria-label="새 중간 목표 지우기">✕</button></li>`)}</ul>
  <button type="button" class="btn quiet tiny" data-act="editAdd" data-l="${p.level}" data-s="${p.start}">${icon('plus', 16)}${p.level === 'day' && ed.d.vary ? '할 내용 더하기' : '중간 목표 더하기'}</button></section>`;
}
// 무엇으로 잴지와 평소 양. 어느 탭에서나 같은 칸이 보이고, 바꾸면 모든 기간에 적용된다.
function measure() {
  const list = ctxOf().actions.get(ed.g.id).filter(a => ed.acts[a.id]); if (!list.length || ed.g.form === 'sum') return '';
  const num = (a, k, label, hint) => { const f = ed.acts[a.id], key = `act|${a.id}|${k}`; return html`<div class="field"><label for="a-${k}-${a.id}">${label}</label><span class="with-unit"><input id="a-${k}-${a.id}" data-in="editAct" data-id="${a.id}" data-f="${k}" inputmode="decimal" autocomplete="off" value="${Number.isNaN(f[k]) ? '' : f[k]}"><b data-unit="${a.id}">${f.unit}</b></span>${hint && html`<small>${hint}</small>`}${err(key)}</div>`; };
  return html`<section class="measure">${list.map(a => html`<div class="amounts"><div class="field"><span class="label">${list.length > 1 ? `${a.title}: ` : ''}무엇으로 잴까요?</span>${unitPick(ed.acts[a.id].unit, { id: `a-unit-${a.id}`, on: 'editUnit', key: a.id, label: `${a.title}의 단위` })}${err(`act|${a.id}|unit`)}</div>${num(a, 'base', '평소에는')}${num(a, 'min', '바쁜 날에는')}</div>`)}<p class="muted">단위는 분기, 월, 주, 일에 모두 함께 바뀝니다. 이미 남긴 기록은 예전 단위 그대로 남습니다.</p></section>`;
}
// 오늘 화면의 할 일 카드에 보이는 문구와 시각
function words() {
  const list = ctxOf().actions.get(ed.g.id).filter(a => ed.acts[a.id]); if (!list.length) return '';
  const box = (a, k, label, more) => html`<label class="field"><span>${label}</span><input id="w-${k}-${a.id}" data-in="bind" data-f="acts.${a.id}.${k}" value="${ed.acts[a.id][k] || ''}" autocomplete="off" ${more}></label>`;
  return html`<section class="words"><h3>오늘 화면에 보이는 할 일</h3>${list.map(a => html`<div class="word">${box(a, 'title', '무엇을 할까요?', raw('maxlength="100"'))}${err(`word|${a.id}`)}<div class="pair">${box(a, 'cue', html`어떤 일 다음에 할까요? <em>선택</em>`, raw('maxlength="100" placeholder="예: 저녁을 먹은 뒤"'))}${box(a, 'time', html`시각 <em>선택</em>`, raw('type="time"'))}</div></div>`)}${varyField(ed.d)}</section>`;
}
function basic() {
  const { d, g } = ed;
  return html`<label class="field"><span>이루고 싶은 것</span><input data-in="bind" data-f="title" id="f-title" value="${d.title}" maxlength="100" aria-describedby="e-f-title"></label><p class="err" id="e-f-title" role="alert"></p>${words()}${measure()}${formFields(d, true)}<div class="pair"><label class="field"><span>시작하는 날</span><input type="date" data-in="bind" data-f="start" id="f-start" value="${d.start}"></label><div class="field"><label for="f-end">끝나는 날</label><input type="date" id="f-end" data-in="bind" data-f="end" value="${d.end}"><p class="err" id="e-f-end" role="alert"></p></div></div><label class="field"><span>삶의 영역</span><select id="f-area" data-in="bind" data-f="area">${[...new Set([...AREAS, g.area])].map(a => html`<option ${a === d.area && 'selected'}>${a}</option>`)}</select></label><label class="field"><span>이루고 싶은 이유 <em>선택</em></span><textarea id="f-why" data-in="bind" data-f="why" rows="2" maxlength="1000">${d.why}</textarea></label><div class="pair"><label class="field"><span>막힐 것 같은 때 <em>선택</em></span><input id="f-obWhen" data-in="bind" data-f="obWhen" value="${d.obWhen}" maxlength="200"></label><label class="field"><span>그럴 때 할 일 <em>선택</em></span><input id="f-obThen" data-in="bind" data-f="obThen" value="${d.obThen}" maxlength="200"></label></div><label class="field"><span>나만의 질문 <em>선택</em></span><input id="f-ask" data-in="bind" data-f="ask" value="${d.ask}" maxlength="60" placeholder="예: 기억에 남은 문장은?"><small>행동을 체크할 때마다 함께 묻고, 답은 노트에 모읍니다.</small></label>`;
}
const FAST = { days: 'week', flex: 'week', month: 'month', monthly: 'month' };
// 어떤 기간으로 나누고 얼마나 자주 할지. 둘이 어긋나면 알려 준다.
function planTab() {
  const { d, g } = ed, c = full(), t = D.today(), acts = c.actions.get(g.id).filter(a => ed.acts[a.id]), hidden = {};
  for (const l of ALL_LEVELS) hidden[l] = c.allParts.get(g.id).filter(x => x.level === l).length + c.targets.get(g.id).filter(x => x.level === l).length + c.actions.get(g.id).reduce((n, a) => n + a.plans.filter(p => p.to >= t && p.level === l).length, 0);
  const shape = levelsFor({ ...d, levels: null, act: acts.length === 1 ? ed.acts[acts[0].id] : { on: false } }), fit = acts.length === 1 && !FAST[ed.acts[acts[0].id].mode] && shape.length < d.levels.length;
  return html`${acts.map(a => cycleFields(ed.acts[a.id], `acts.${a.id}`, `-${a.id}`, acts.length > 1 ? `${a.title}: 얼마나 자주 할까요?` : '행동은 얼마나 자주 할까요?'))}${acts.length ? html`<p class="muted">바꾼 주기는 오늘부터 적용하고, 지난 기록은 그대로 둡니다.</p><hr>` : ''}${levelPick(d.levels, { hidden })}${fit ? html`<div class="notice"><p>행동의 주기에 맞추면 <b>${shape.length ? levelText(shape) : '나누지 않음'}</b>이 알맞습니다.</p><button type="button" class="btn tiny" data-act="levelFit" data-v="${shape.join()}">이렇게 맞추기</button></div>` : ''}`;
}
const HELP = {
  year: '비운 칸은 전체 계획을 따릅니다. 기간마다 조금씩 늘리고 싶을 때 적어 보세요.', quarter: '비운 칸은 그 분기의 계획을 따릅니다.', month: '비운 칸은 그 달의 계획을 따릅니다.', week: '비운 칸은 그 주의 계획을 따릅니다. 하루만 다르게 하고 싶을 때 적어 보세요.',
};
function periodTab(level) {
  const { c, g } = ghost(), over = X.above(g, level), up = (level === 'week' || level === 'day') && over !== 'year' && over; let list = X.periodsOf(g, level), pick = '';
  if (up) {
    const cur = X.at(g, up, ed.at), all = X.periodsOf(g, up), i = all.indexOf(cur); list = X.childrenOf(g, cur);
    pick = html`<div class="pe-pick"><button type="button" class="icon-btn" data-act="editAt" data-d="${all[i - 1]?.start}" ${!i && 'disabled'} aria-label="앞 ${X.LEVEL_NAME[up]}">${icon('left')}</button><select id="pe-at" data-in="editAt" aria-label="${X.LEVEL_NAME[up]} 고르기">${all.map(p => html`<option value="${p.start}" ${p === cur && 'selected'}>${p.year ? `${p.year}년 ` : ''}${p.name} (${p.sub})</option>`)}</select><button type="button" class="icon-btn" data-act="editAt" data-d="${all[i + 1]?.start}" ${i === all.length - 1 && 'disabled'} aria-label="다음 ${X.LEVEL_NAME[up]}">${icon('right')}</button></div>`;
  }
  return html`${measure()}<p class="muted">${HELP[over]}</p>${pick}${list.map(p => row(c, g, p))}`;
}
function draw(focus) {
  $('#edit-body').innerHTML = html`${ed.tab === 'year' ? basic() : ed.tab === 'plan' ? planTab() : periodTab(ed.tab)}`;
  $('#edit-tabs').innerHTML = html`${seg('editTab', ed.tab, tabs(), '고칠 범위')}`;
  if (focus) $(focus)?.focus({ preventScroll: true });
}
const touched = () => $('#dialog').dispatchEvent(new Event('input'));
// 기본 내용이 맞지 않으면 기간을 나눌 수 없으므로 먼저 고치게 한다.
function basicOk() { const e = check(ed.d); if (!Object.keys(e).length) return true; if (ed.tab !== 'year') { ed.tab = 'year'; draw(); } showErrors(e); return false; }

// 화면을 다시 그리지 않고 자동 값과 단위만 맞춘다. 적던 자리가 바뀌지 않는다.
function refresh() {
  const { c, g } = ghost(); $$('#dialog [data-in=editNum]').forEach(x => { const [level, start, kind, id] = x.dataset.k.split('|'); x.placeholder = autoOf(c, g, X.at(g, level, start), kind, id); });
  $$('#dialog [data-unit]').forEach(b => { if (ed.acts[b.dataset.unit]) b.textContent = ed.acts[b.dataset.unit].unit; });
}
const clearErr = key => { delete ed.bad[key]; $(`[data-err="${CSS.escape(key)}"]`)?.replaceChildren(); $('#dlg-err').textContent = ''; };
onInput({
  editUnit(el, type) {
    const id = el.dataset.id, f = ed.acts[id], was = f.unit, v = readUnit(el); f.unit = v; clearErr(`act|${id}|unit`);
    // 시간이 아닌 단위로 바꾸면 적어 둔 시간은 걸리는 시간으로 옮겨 둔다.
    if (isTime(was) && !isTime(v)) f.minutes = toMinutes(f.base, was);
    if (el.matches('select') && type === 'change') draw(`#a-unit-${id}${v || el.value !== '_own' ? '-pick' : ''}`); else refresh();
  },
  editAct(el) { const { id, f } = el.dataset; ed.acts[id][f] = parseNum(el.value) ?? (el.value.trim() || f === 'base' ? NaN : null); clearErr(`act|${id}|${f}`); refresh(); },
  editNum(el) {
    ed.num[el.dataset.k] = el.value; clearErr(el.dataset.k); refresh();
  },
  editPart(el) { ed.titles[el.dataset.id] = el.value; delete ed.bad[`part|${el.dataset.id}`]; },
  editNew(el) { ed.added.find(x => x.id === el.dataset.id).title = el.value; },
  editAt(el, type) { if (type === 'change') { ed.at = el.value; draw('#pe-at'); } },
});
on({
  editGoal(d) {
    const g = ctxOf().goal.get(d.id), t = D.today();
    ed = { g, d: editDraft(g, t), tab: d.tab || 'year', at: d.start || D.min(D.max(t, g.start), g.end), num: {}, titles: {}, gone: new Set(), added: [], bad: {}, now: new Date().toISOString() };
    ed.d.vary = ed.d.varyWas = P.varies(ctxOf(), g); ed.d.levels = [...ed.d.levels]; ed.acts = ed.d.acts = Object.fromEntries(ctxOf().actions.get(g.id).filter(a => a.active).map(a => [a.id, actionForm(a, g.form, t)])); ed.was = Object.fromEntries(Object.entries(ed.acts).map(([k, f]) => [k, JSON.stringify(f)]));
    bindDraft(() => ed.d, () => draw());
    openDialog('목표 고치기', html`<div class="edit-tabs" id="edit-tabs"></div><div id="edit-body"></div><div class="dlg-foot"><p class="err" id="dlg-err" role="alert"></p><button class="btn primary" data-primary data-act="saveGoal">저장하기</button></div>`, true);
    if (ed.tab !== 'year' && ed.tab !== 'plan' && !ed.d.levels.includes(ed.tab)) ed.tab = 'year';
    draw(); if (ed.tab === 'year') $('#f-title').focus(); else if (ed.tab === 'plan') $('#edit-body button')?.focus({ preventScroll: true }); else { const x = $(`#pe-${d.start}`); x?.scrollIntoView({ block: 'center' }); $('input:not([disabled])', x || undefined)?.focus({ preventScroll: true }); }
  },
  editTab(d) { if (d.v !== 'year' && !basicOk()) return; ed.tab = d.v; draw(); $('#dialog .dlg-body').scrollTop = 0; },
  levelFit(d) { ed.d.levels = d.v ? d.v.split(',') : []; draw('.lv button'); touched(); },
  editAt(d) { ed.at = d.d; draw('#pe-at'); },
  editAdd(d) { const x = { id: uid(), level: d.l, start: d.s, title: '' }; ed.added.push(x); draw(`#new-${x.id}`); touched(); },
  editDrop(d) { ed.added = ed.added.filter(x => x.id !== d.id); draw(); touched(); },
  editGone(d) { ed.gone.add(d.id); draw(); touched(); },
  saveGoal() {
    if (!basicOk()) return; const { ops, bad } = plan(), first = Object.keys(bad)[0];
    if (first) {
      ed.bad = bad; if (first.startsWith('act|')) { const [, id, k] = first.split('|'); draw(`#a-${k}-${id}`); $('#dialog .dlg-body').scrollTop = 0; $('#dlg-err').textContent = '표시된 칸을 확인해 주세요.'; return; }
      if (first.startsWith('word|')) { ed.tab = 'year'; draw(`#w-title-${first.slice(5)}`); $('#dlg-err').textContent = '표시된 칸을 확인해 주세요.'; return; }
      if (first.startsWith('cycle|')) { const [, id, k] = first.split('|'); ed.tab = 'plan'; draw(); showErrors({ [`${k}-${id}`]: bad[first] }); return; }
      const [level, start] = first.split('|'), x = level === 'part' && ctxOf().state.parts.find(y => y.id === start);
      ed.tab = x ? x.level : level; ed.at = x ? x.start : start; draw(`#dialog ${x ? `[data-id="${start}"]` : `[data-k="${first}"]`}`); $('#dlg-err').textContent = '표시된 칸을 확인해 주세요.'; return;
    }
    closeDialog(); if (!ops.length) return toast('바뀐 내용이 없습니다.');
    if (X.LEVELS.indexOf(ed.tab) > 0) select(ed.g.id, ed.at, ed.tab);
    toast('목표를 고쳤습니다. 남은 기간의 계획도 다시 계산했습니다.', commit(ops));
  },
});
