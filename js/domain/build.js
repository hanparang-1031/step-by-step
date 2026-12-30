// 목표를 만들고 바꾸는 규칙. 결과는 저장할 변경 목록(ops)으로 돌려준다.
import * as D from '../core/dates.js';
import * as P from './plan.js';
import { FORMS, guessArea, stepIdeas } from './forms.js';
import { rate, allowAt, slips } from './progress.js';
import { canSet, unitOf, at, LEVELS, shows } from './periods.js';
import { isTime, toMinutes } from './units.js';
import { tally } from './notes.js';

export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
export const put = (table, row) => ({ op: 'put', table, row });
export const del = (table, id) => ({ op: 'del', table, id });
const now = () => new Date().toISOString();

export function periods(today) {
  const y = +today.slice(0, 4), out = [{ key: 'year', name: '오늘부터 1년', start: today, end: D.addYear(today) }];
  const rest = D.diff(today, `${y}-12-31`);
  out.push(rest >= 60 ? { key: 'eoy', name: `${y}년 끝까지`, start: today, end: `${y}-12-31` } : { key: 'eoy', name: `${y + 1}년 끝까지`, start: today, end: `${y + 1}-12-31` });
  return out;
}
/* 나누는 기간. 고르지 않으면 행동의 주기에 맞춘다. 분기에 한 번 하는 일을 하루까지 나눌 까닭이 없기 때문이다. */
export const ALL_LEVELS = LEVELS.slice(1);
export function autoLevels(d) {
  const m = d.act.on ? d.act.mode : null;
  if (m === 'year') return [];
  if (m === 'quarter') return ['quarter'];
  if (m === 'month' || m === 'monthly') return ['quarter', 'month'];
  return m ? ALL_LEVELS : d.form === 'limit' || d.form === 'dir' ? ['quarter', 'month', 'week'] : ['quarter', 'month'];
}
export const levelsFor = d => d.levels || autoLevels(d);
// 제목에 적은 긴 주기. 예: 분기마다, 한 달에 두 번
function cycleIdea(t) {
  const n = +(t.match(/(\d+) ?(번|회)/)?.[1] || (/두 ?번/.test(t) ? 2 : /세 ?번/.test(t) ? 3 : 1));
  if (/분기(마다|별|에 ?(한|두|세|\d+) ?(번|회)|당)|매 ?분기/.test(t)) return { mode: 'quarter', count: Math.min(n, 84) };
  if (/달마다|매달|매월|(한 ?달|월)에 ?(한|두|세|\d+) ?(번|회)/.test(t)) return { mode: 'monthly', count: Math.min(n, 28) };
  return null;
}
function actionIdea(t, form) {
  const has = r => r.test(t);
  if (form === 'sum' && has(/저축|모으|만원|만 원|비상금|돈/)) return { title: '저축 계좌로 옮기기', mode: 'month', monthDay: 25, cue: '급여가 들어오면', minutes: 5 };
  if (has(/책|독서|권/)) return { title: '책 읽기', mode: 'days', days: [0, 1, 2, 3, 4], cue: '잠자리에 들기 전에', minutes: 30 };
  if (has(/영어|회화|외국어|토익/)) return { title: '영어 공부하기', mode: 'days', days: [0, 1, 2, 3, 4], cue: '아침 커피를 마신 뒤', minutes: 30 };
  if (has(/운동|체중|kg|감량|달리|근육/)) return { title: '운동하기', mode: 'days', days: [0, 2, 4], cue: '저녁을 먹기 전에', minutes: 40 };
  if (has(/명상|일기|감사/)) return { title: has(/명상/) ? '명상하기' : '일기 쓰기', mode: 'days', days: [0, 1, 2, 3, 4, 5, 6], cue: '아침에 일어나면', minutes: 10 };
  if (form === 'done') return { title: has(/자격증|시험|합격/) ? '시험 공부하기' : '이 목표를 위한 작업 시간', mode: 'days', days: [1, 3, 5], cue: '저녁을 먹은 뒤', minutes: 60 };
  const own = form === 'habit' ? t.replace(/^(매일|아침마다|저녁마다|주 ?\d+(회|번))\s*/, '') : '';
  return { title: own, mode: 'days', days: [0, 2, 4], cue: '저녁을 먹은 뒤', minutes: 30 };
}
// 못 하는 날에 대신 할 만한 일. 눌러서 더하는 보기일 뿐이며 저절로 정해지지 않는다.
export function helpIdeas(title) {
  const has = r => r.test(title), list = has(/달리|러닝|조깅|뛰/) ? [['산책하기', 30], ['실내 자전거 타기', 20], ['스트레칭하기', 10]] : has(/운동|헬스|근력|요가|수영|자전거|등산|걷/) ? [['산책하기', 30], ['스트레칭하기', 10], ['계단 오르기', 10]]
    : has(/책|독서|읽/) ? [['오디오북 듣기', 20], ['읽은 곳 다시 훑어보기', 5]] : has(/영어|회화|외국어|토익|단어/) ? [['영어 방송 듣기', 15], ['단어 복습하기', 5]]
      : has(/공부|시험|강의|자격증/) ? [['강의 영상 보기', 20], ['틀린 문제 다시 보기', 10]] : has(/명상/) ? [['천천히 숨 쉬기', 3], ['조용히 걷기', 10]] : has(/일기|글|쓰기/) ? [['한 줄만 적기', 2], ['말로 녹음하기', 3]] : [];
  return list.map(([t, amount]) => ({ title: t, amount, unit: '분' }));
}
export const MAX_HELPS = 5;
export const cleanHelps = list => (list || []).filter(h => h.title.trim()).map(h => ({ title: h.title.trim(), amount: h.amount || null, unit: (h.unit || '').trim() }));
export const hasAction = f => ['reach', 'sum', 'done', 'habit'].includes(f);

// 제목과 형식을 보고 나머지 칸의 초안을 채운다. 사용자는 고치기만 하면 된다.
export function draftFor(title, form, today) {
  const t = title.trim(), n = t.match(/([\d,.]+)\s*(만 ?원|천 ?원|억 ?원|원|권|시간|점|급|kg|km|회|번|곳|편|잔|%)/), v = n ? +n[1].replace(/,/g, '') : null, u = n ? n[2].replace(' ', '') : '';
  const wk = t.match(/주 ?(\d)/), a = actionIdea(t, form), cyc = hasAction(form) && cycleIdea(t), p = periods(today)[0], book = u === '권';
  if (wk && form === 'habit') a.days = [[0], [0], [1, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6]][Math.min(7, +wk[1])];
  if (/매일/.test(t) && form === 'habit') a.days = [0, 1, 2, 3, 4, 5, 6];
  if (cyc) { a.mode = cyc.mode; a.cue = a.cue === '저녁을 먹은 뒤' ? '' : a.cue; a.title = a.title.replace(/^(매달|매월|달마다|매 ?분기|분기마다|분기별로?)\s*/, ''); }
  return {
    title: t, form, area: guessArea(t, form), period: p.key, start: p.start, end: p.end, why: '', obWhen: '', obThen: '', ask: '',
    unit: form === 'limit' ? '번' : u || (/체중/.test(t) ? 'kg' : ''), from: null, to: form === 'reach' ? v : null, total: form === 'sum' ? v : null, already: 0, perUnit: book ? '쪽' : '', ratio: book ? 300 : null,
    allow: 5, allowEnd: 1, instead: '', low: null, high: null, fix: '', checkEvery: form === 'keep' ? 7 : 14, question: form === 'find' ? t : '',
    steps: form === 'done' || form === 'find' ? stepIdeas(t, form).map(x => ({ title: x })) : [], promise: '', split: {}, levels: null, vary: form === 'done' || form === 'find',
    act: { on: hasAction(form), title: a.title, cue: a.cue, time: null, mode: a.mode, days: a.days || [0, 2, 4], perWeek: 3, count: cyc ? cyc.count : 1, monthDay: a.monthDay || 1, unit: '분', base: form === 'sum' ? null : a.minutes, min: form === 'sum' ? null : Math.min(5, a.minutes), minutes: a.minutes, helps: [] },
  };
}
// 끝나는 날에서 거꾸로 나눈다. 긴 목표는 마지막에 여유 기간을 남긴다.
export function spreadSteps(n, start, end) {
  const days = D.diff(start, end), buffer = days > 90 ? 14 : 0;
  return Array.from({ length: n }, (_, i) => D.add(start, Math.max(0, Math.round((days - buffer) * (i + 1) / n))));
}
export function check(d) {
  const e = {}, no = v => v == null || Number.isNaN(v);
  if (!d.title.trim()) e.title = '이루고 싶은 것을 한 줄로 적어 주세요.';
  if (!d.start || !d.end || d.end <= d.start) e.end = '끝나는 날을 시작하는 날보다 뒤로 정해 주세요.';
  else if (D.diff(d.start, d.end) > 1100) e.end = '3년 안에 끝나는 날로 정해 주세요.';
  if (d.form === 'reach') { if (no(d.from)) e.from = '지금 수준을 숫자로 적어 주세요.'; if (no(d.to)) e.to = '목표 수준을 숫자로 적어 주세요.'; else if (d.to === d.from) e.to = '지금 수준과 다른 숫자를 적어 주세요.'; }
  if (d.form === 'sum') { if (no(d.total) || d.total <= 0) e.total = '채울 양을 0보다 큰 숫자로 적어 주세요.'; else if ((d.already || 0) >= d.total) e.already = '이미 채운 양은 전체 양보다 작아야 합니다.'; if (!d.unit.trim()) e.unit = '단위를 적어 주세요. 예: 권, 만원, 시간'; if (d.perUnit && !(d.ratio > 0)) e.ratio = '한 단위가 얼마인지 적어 주세요.'; }
  if (d.form === 'limit') { if (no(d.allow) || d.allow < 0) e.allow = '처음 허용할 횟수를 적어 주세요.'; if (no(d.allowEnd) || d.allowEnd < 0) e.allowEnd = '마지막에 허용할 횟수를 적어 주세요.'; else if (d.allowEnd > d.allow) e.allowEnd = '처음 횟수보다 작거나 같아야 합니다.'; }
  if (d.form === 'keep') { if (no(d.low) && no(d.high)) e.low = '아래쪽과 위쪽 가운데 하나는 적어 주세요.'; else if (!no(d.low) && !no(d.high) && d.low > d.high) e.high = '위쪽 숫자가 아래쪽보다 커야 합니다.'; }
  if ((d.form === 'done' || d.form === 'find') && !d.steps.some(s => s.title.trim())) e.steps = '첫 단계를 하나는 적어 주세요.';
  if (d.form === 'dir' && !d.promise.trim()) e.promise = '이번 주에 할 작은 일을 하나 적어 주세요.';
  Object.assign(e, checkAction(d.act, d.form));
  return e;
}
export function checkAction(a, form) {
  const e = {};
  if (!a.on) return e;
  if (!a.title.trim()) e.actTitle = '무엇을 할지 적어 주세요.';
  if (a.mode === 'days' && !a.days.length) e.actDays = '요일을 하나 이상 골라 주세요.';
  if (a.mode === 'month' && !(a.monthDay >= 1 && a.monthDay <= 31)) e.actMonth = '1에서 31 사이의 날짜를 적어 주세요.';
  if (SPAN[a.mode] && !(Number.isInteger(a.count) && a.count >= 1 && a.count <= P.MAX_COUNT[SPAN[a.mode]])) e.actCount = `1에서 ${P.MAX_COUNT[SPAN[a.mode]]} 사이의 횟수를 적어 주세요.`;
  if (Number.isNaN(a.minutes) || a.minutes < 0) e.actMinutes = '0보다 큰 숫자를 적어 주세요.';
  if (Number.isNaN(a.base) || a.base < 0) e.actBase = '0보다 큰 숫자를 적어 주세요.';
  if (form !== 'sum' && !a.unit.trim()) e.actUnit = '단위를 적어 주세요. 예: 바퀴, 접시, 통';
  if (Number.isNaN(a.min) || a.min < 0) e.actMin = '0보다 큰 숫자를 적어 주세요.';
  else if (a.min != null && a.base != null && a.min > a.base) e.actMin = '바쁜 날의 양은 평소보다 작아야 합니다.';
  (a.helps || []).forEach((h, i) => {
    if (!h.title.trim() && h.amount) e[`help${i}`] = '대신 할 일을 적거나 이 줄을 지워 주세요.';
    if (Number.isNaN(h.amount) || h.amount < 0) e[`help${i}`] = '양은 0보다 큰 숫자로 적어 주세요.';
    if (h.amount && !h.unit.trim()) e[`help${i}`] = '단위를 적어 주세요.';
  });
  return e;
}
// 화면에서 고르는 주기와 저장하는 이름
const SPAN = { monthly: 'month', quarter: 'quarter', year: 'year' };
export function planRow(a, form, from) {
  const days = a.mode === 'days' ? [...a.days].sort() : [], unit = form === 'sum' ? '' : a.unit.trim();
  return { from, repeat: SPAN[a.mode] ? 'span' : a.mode === 'month' ? 'month' : 'week', ...(SPAN[a.mode] && { every: SPAN[a.mode], count: a.count }), days, perWeek: a.mode === 'days' ? days.length : a.perWeek || 1, monthDay: a.monthDay || 1,
    unit, base: a.base ?? null, min: a.min ?? null, minutes: isTime(unit) ? toMinutes(a.base, unit) : a.minutes ?? null };
}
export function actionForm(a, form, today) {
  // 기간마다 조정한 값이 아니라 바탕 계획을 고친다.
  const p = P.basePlans(a).filter(x => x.from <= today).sort((x, y) => (x.from < y.from ? -1 : 1)).pop() || P.basePlans(a)[0], loose = form !== 'sum' && (!p.unit || p.base == null);
  return { on: true, title: a.title, cue: a.cue, time: a.time, mode: P.isSpan(p) ? Object.keys(SPAN).find(k => SPAN[k] === p.every) : p.repeat === 'month' ? 'month' : P.isFlex(p) ? 'flex' : 'days', days: p.days.length ? [...p.days] : [0, 2, 4], perWeek: p.perWeek, count: p.count || 1, monthDay: p.monthDay, unit: p.unit || '분', base: loose ? p.minutes : p.base, min: loose ? null : p.min, minutes: p.minutes, helps: a.helps.map(h => ({ ...h })) };
}
export const newAction = (gid, a, form, from) => ({ id: uid(), goal_id: gid, title: a.title.trim(), cue: a.cue.trim(), time: a.time || null, active: 1, plans: [planRow(a, form, from)], helps: cleanHelps(a.helps), created: now() });

export function configOf(d, old = {}) {
  const c = { ...old, obWhen: d.obWhen.trim(), obThen: d.obThen.trim(), unit: d.unit.trim() };
  if (d.vary !== d.varyWas) c.vary = !!d.vary;
  if (d.ask?.trim()) c.ask = d.ask.trim(); else delete c.ask;
  if (d.levels && d.levels.length < ALL_LEVELS.length) c.levels = [...d.levels]; else delete c.levels;
  if (d.form === 'reach') Object.assign(c, { from: d.from, to: d.to, checkEvery: d.checkEvery });
  if (d.form === 'sum') Object.assign(c, { total: d.total, already: d.already || 0, perUnit: d.perUnit.trim(), ratio: d.perUnit ? d.ratio : null });
  if (d.form === 'limit') Object.assign(c, { allow: d.allow, allowEnd: d.allowEnd, instead: d.instead.trim() });
  if (d.form === 'keep') Object.assign(c, { low: d.low, high: d.high, fix: d.fix.trim(), checkEvery: d.checkEvery });
  if (d.form === 'habit') c.spare = old.spare ?? 2;
  if (d.form === 'find') c.question = d.question.trim();
  return c;
}
export function build(d, state, today) {
  const id = uid(), focus = state.goals.filter(g => g.status === 'focus').length;
  const goal = { id, title: d.title.trim(), why: d.why.trim(), area: d.area, form: d.form, status: d.status || (focus < 3 ? 'focus' : 'keep'), start: d.start, end: d.end, config: { ...configOf({ ...d, levels: levelsFor(d) }), rests: [] }, sort: Date.now() / 1000, created: now() };
  if (goal.status === 'wait') goal.config.rests = [{ from: d.start, to: null }];
  const ops = [put('goals', goal)], steps = d.steps.filter(s => s.title.trim()), dues = spreadSteps(steps.length, d.start, d.end);
  steps.forEach((s, i) => ops.push(put('steps', { id: uid(), goal_id: id, title: s.title.trim(), due: s.due || dues[i], done_on: null, note: '', sort: i })));
  if (d.form === 'dir' && d.promise.trim()) ops.push(put('steps', { id: uid(), goal_id: id, title: d.promise.trim(), due: D.min(d.end, D.add(d.start, 6)), done_on: null, note: '', sort: 0 }));
  if (d.act.on) ops.push(put('actions', newAction(id, d.act, d.form, d.start)));
  if (d.form === 'reach') ops.push(put('logs', { id: `${d.start}_m_${id}`, goal_id: id, action_id: null, date: d.start, kind: 'measure', level: null, amount: d.from, note: '시작할 때', created: now(), unit: '' }));
  for (const [key, v] of Object.entries(d.split || {})) { const [level, start] = key.split('|'); if (start >= d.start && start <= d.end && shows(goal, level)) ops.push(...splitOps(goal, level, start, v)); }
  return ops;
}
// 기간 하나의 몫과 중간 목표를 저장할 변경으로 바꾼다. amount는 화면에 보이는 단위의 값이다.
export const targetId = (g, level, start) => `t_${g.id}_${level[0]}${start}`;
export function splitOps(g, level, start, v, parent = null, sort = 0) {
  const ops = [];
  if (v.amount != null && canSet(g, level)) ops.push(put('targets', { id: targetId(g, level, start), goal_id: g.id, level, start, amount: v.amount / unitOf(g, level).k }));
  if (v.title?.trim()) ops.push(put('parts', { id: uid(), goal_id: g.id, parent_id: parent, level, start, title: v.title.trim(), done_on: null, sort, created: now() }));
  return ops;
}
// 지우는 중간 목표 아래에 있던 것은 한 칸 위 목표로 옮겨 잃어버리지 않게 한다.
export const dropNode = (c, table, x) => [...c.allParts.get(x.goal_id).filter(k => k.parent_id === x.id).map(k => put('parts', { ...k, parent_id: x.parent_id || null })), del(table, x.id)];
export const editDraft = (g, today) => { const c = g.config, d = draftFor(g.title, g.form, today); return { ...d, ...Object.fromEntries(Object.entries(c).filter(([k]) => k in d)), title: g.title, area: g.area, why: g.why, start: g.start, end: g.end, period: 'own', unit: c.unit || '', perUnit: c.perUnit || '', levels: c.levels || ALL_LEVELS, steps: [{ title: '-' }], promise: '-', act: { ...d.act, on: false } }; };

/* 상태 바꾸기. 쉬거나 기다리는 기간은 계획 횟수에서 빠지므로 따로 적어 둔다. */
export function setStatus(g, status, today, extra = {}) {
  const was = P.isActive(g), will = status === 'focus' || status === 'keep';
  let rests = [...(g.config.rests || [])];
  if (was && !will) rests.push({ from: status === 'done' ? D.add(today, 1) : today, to: null });
  if (!was && will) rests = rests.map(r => (r.to ? r : { ...r, to: D.add(today, -1) })).filter(r => r.to >= r.from);
  const config = { ...g.config, rests, ...extra };
  if (will) delete config.until;
  return { ...g, status, config };
}
export function withPlan(a, plan) { return { ...a, plans: [...P.basePlans(a).filter(p => p.from < plan.from), plan, ...a.plans.filter(p => p.to)] }; }

/* 기간마다 조정하기. 분기, 월, 주, 일에 횟수나 한 번에 할 양을 따로 정한다. 비우면 바로 위 기간을 따른다. */
export const adjustOf = (a, p) => P.adjusts(a).find(o => o.level === p.level && p.start <= o.from && o.from <= p.end && o.to >= p.end) || null;
// 이미 지난 날의 기준은 바꾸지 않는다. 진행 중인 기간은 오늘부터 바뀐다.
// 나누는 기간을 바꾸면 쓰지 않는 기간의 조정을 오늘부터 끄고, 다시 고르면 되살린다. 지난 날의 기준은 그대로 둔다.
export function setLevels(a, levels, today) {
  const plans = a.plans.flatMap(o => {
    if (!o.to || o.to < today) return [o];
    if (levels.includes(o.level)) { if (!o.off) return [o]; const { off, ...on } = o; return [on]; }
    if (o.off) return [o];
    return o.from < today ? [{ ...o, to: D.add(today, -1) }, { ...o, from: today, off: true }] : [{ ...o, off: true }];
  });
  return { ...a, plans };
}
export function setAdjust(a, p, v, today) {
  const old = adjustOf(a, p), from = D.max(p.start, today), rest = a.plans.filter(x => x !== old), plans = [...rest];
  if (old && old.from < from) plans.push({ ...old, to: D.add(from, -1) });
  if (v.times != null || v.base != null) plans.push({ from, to: p.end, level: p.level, times: v.times ?? null, base: v.base ?? null, unit: v.unit, ...(v.every && { every: v.every }) });
  return { ...a, plans };
}
// 목표의 날짜를 바꾸면 분기와 월의 경계도 달라진다. 앞으로의 조정을 새 경계에 맞춘다.
export function fitAdjusts(a, was, g, today) {
  const plans = a.plans.flatMap(o => {
    if (!o.to || o.to < today) return [o];
    const old = at(was, o.level, o.from); if (o.to !== old.end) return [o];
    if (o.from > g.end || o.to < g.start) return [];
    const p = at(g, o.level, o.from); return [{ ...o, from: o.from === old.start ? p.start : D.max(o.from, p.start), to: p.end }];
  });
  return { ...a, plans };
}

export const CHOICES = { same: '그대로', less: '줄이기', more: '늘리기', method: '방법 바꾸기', rest: '2주 쉬기', drop: '놓아주기' };
// 같은 선택도 형식에 따라 뜻이 달라서 이름을 따로 붙인다.
export function choiceName(key, g, acts) {
  if (g.form === 'limit') return { less: '허용 횟수 늘리기', more: '더 줄이기', method: '대신 할 행동 바꾸기' }[key] || CHOICES[key];
  if (key === 'less' && !acts) return '한 주 미루기';
  return CHOICES[key];
}
export function suggest(c, g, today) {
  if (g.form === 'limit') {
    const ws = D.weekStart(today), n = slips(c, g, ws, today), a = allowAt(g, today, c);
    return n > a ? { key: 'method', why: `이번 주에 ${n}번 있었습니다. 대신 할 행동을 바꿔 볼 때입니다.` } : { key: 'same', why: '정한 횟수 안에서 지키고 있습니다.' };
  }
  const main = c.actions.get(g.id).find(a => a.active), span = main && P.inGoal(g, today) && P.spanOf(c, main, g, today);
  if (span) { const name = P.CYCLE[span.every]; return { key: 'same', why: !span.left ? `${name}에 ${span.target}번 하기로 한 일을 마쳤습니다.` : `${name}에 ${span.target}번 가운데 ${span.done}번 했습니다. ${D.fmt(span.x.end)}까지 하면 됩니다.` }; }
  const ws = D.weekStart(today); let t = 0, n = 0;
  for (const a of c.actions.get(g.id)) for (let i = 0; i < 2; i++) { const w = D.add(ws, -7 * i), x = i ? P.weekTarget(a, g, w) : P.targetSoFar(a, g, w, today); t += x; n += Math.min(x, P.weekDone(c, a, w)); }
  if (!t) return { key: 'same', why: c.actions.get(g.id).some(a => a.active) ? '아직 돌아볼 실행일이 없습니다.' : '정해진 횟수가 없는 목표입니다. 다음 일을 확인해 주세요.' };
  if (D.span(g.start, today) < 7) return { key: 'same', why: '시작한 지 한 주가 안 되었습니다. 조금 더 지켜봅니다.' };
  const r = n / t, long = rate(c, [g], today, 4);
  if (r < 0.5) return { key: 'less', why: `최근 계획 ${t}번 가운데 ${n}번 했습니다. 양을 줄이면 이어 가기 쉽습니다.` };
  const from = D.add(ws, -7), acts = c.actions.get(g.id), all = acts.reduce((k, a) => k + P.count(c, a, from, today), 0), swaps = c.logs.get(g.id).filter(l => P.isSwap(l) && l.date >= from && l.date <= today).length;
  if (swaps >= 3 && swaps * 2 >= all) return { key: 'method', why: `최근 ${all}번 가운데 ${swaps}번은 다른 일로 대신했습니다. 행동을 바꿔 볼 때입니다.` };
  const { feel, felt } = tally(c, g, from, today);
  if (feel.hard >= 3 && feel.hard * 2 > felt) return { key: 'less', why: `최근 ${felt}번 가운데 ${feel.hard}번이 버거웠다고 적었습니다. 조금 줄이면 오래갑니다.` };
  if (feel.easy >= 4 && feel.easy * 4 >= felt * 3 && r >= 0.8) return { key: 'more', why: `최근 ${felt}번 가운데 ${feel.easy}번이 쉬웠다고 적었습니다. 원하면 조금 늘려도 좋습니다.` };
  if (g.form === 'habit' && long && long.planned >= 8 && long.rate >= 0.95 && r >= 1) return { key: 'more', why: '4주 넘게 거의 다 지켰습니다. 원하면 조금 늘려도 좋습니다.' };
  return { key: 'same', why: `최근 계획 ${t}번 가운데 ${n}번 했습니다. 지금 양이 잘 맞습니다.` };
}
// 돌아보기에서 고른 답을 실제 계획 변경으로 바꾼다. text는 저장 전에 보여 줄 설명이다.
// ref는 돌아보는 주의 날짜이다. 바뀐 계획은 그다음 주부터, 이미 그 주라면 오늘부터 쓴다.
export function decide(c, g, key, o, ref, today = ref) {
  const from = D.max(D.max(D.add(D.weekStart(ref), 7), today), g.start), a = c.actions.get(g.id).find(x => x.active), p = a && P.nextPlan(a, from), steps = c.steps.get(g.id).filter(s => !s.done_on);
  const plan = q => { const b = { ...q, from }, cut = { ...a, plans: a.plans.map(x => (x.to && x.from <= from && from <= x.to ? { ...x, to: D.add(from, -1) } : x)).filter(x => !x.to || x.to >= x.from) }; return { ops: [put('actions', withPlan(cut, b))], text: `${a.title}: ${desc(p, g)} → ${D.fmt(from)}부터 ${desc(b, g)}` }; };
  if (key === 'rest') { const until = D.add(today, 14); return { ops: [put('goals', setStatus(g, 'rest', D.add(today, 1), { until }))], text: `내일부터 쉬고, ${D.fmt(until)}에 다시 시작할지 묻겠습니다` }; }
  if (key === 'drop') return { ops: [put('goals', setStatus(g, 'dropped', D.add(today, 1)))], text: '오늘 화면에서 뺍니다. 기록은 남고, 언제든 다시 시작할 수 있습니다' };
  if (key === 'method') {
    if (g.form === 'limit') { const v = (o.title ?? g.config.instead ?? '').trim(); return { ops: [put('goals', { ...g, config: { ...g.config, instead: v } })], text: v ? `대신 할 행동: ${v}` : '대신 할 행동을 적어 주세요' }; }
    if (!a) return null;
    const title = (o.title ?? a.title).trim() || a.title, cue = (o.cue ?? a.cue).trim();
    return { ops: [put('actions', { ...a, title, cue })], text: `${cue ? `${cue}, ` : ''}${title}` };
  }
  const k = key === 'less' ? -1 : 1;
  if (key === 'less' || key === 'more') {
    if (g.form === 'limit') { const v = Math.max(0, g.config.allow - k), w = Math.min(v, g.config.allowEnd - (k < 0 ? -1 : 1)); return { ops: [put('goals', { ...g, config: { ...g.config, allow: v, allowEnd: Math.max(0, w) } })], text: `한 주 허용 횟수: ${g.config.allow}번 → ${v}번에서 시작해 ${Math.max(0, w)}번까지` }; }
    if (g.form === 'sum') { const done = P.sumDone(c, g), total = P.nice(done + (g.config.total - done) * (k < 0 ? 0.8 : 1.2)); if (total !== g.config.total) return { ops: [put('goals', { ...g, config: { ...g.config, total } })], text: `전체 양: ${P.num(g.config.total)}${g.config.unit} → ${P.num(total)}${g.config.unit}` }; }
    if (a) {
      if (P.isSpan(p) && p.count + k >= 1 && p.count + k <= P.MAX_COUNT[p.every]) return plan({ ...p, count: p.count + k });
      if (P.isFlex(p) && p.perWeek + k >= 1 && p.perWeek + k <= 7) return plan({ ...p, perWeek: p.perWeek + k });
      if (p.repeat === 'week' && p.days.length) {
        if (k < 0 && p.days.length > 1) { const days = p.days.filter((_, i) => i !== (p.days.length > 2 ? 1 : p.days.length - 1)); return plan({ ...p, days, perWeek: days.length }); }
        if (k > 0 && p.days.length < 7) { const add = [5, 1, 3, 6, 0, 2, 4].find(x => !p.days.includes(x)), days = [...p.days, add].sort(); return plan({ ...p, days, perWeek: days.length }); }
      }
      if (p.base) { const base = Math.max(1, Math.round(p.base * (k < 0 ? 0.5 : 1.2))); return plan({ ...p, base, min: p.min == null ? null : Math.min(p.min, base), minutes: g.form === 'sum' ? p.minutes : isTime(p.unit) ? toMinutes(base, p.unit) : p.minutes }); }
    }
    if (steps.length && k < 0) { const end = steps.reduce((e, s) => (s.due ? D.max(e, D.add(s.due, 7)) : e), g.end); return { ops: [...(end > g.end ? [put('goals', { ...g, end })] : []), ...steps.filter(s => s.due).map(s => put('steps', { ...s, due: D.add(s.due, 7) }))], text: `남은 ${steps.length}개의 날짜를 한 주씩 뒤로 옮깁니다` }; }
    return null;
  }
  return { ops: [], text: '계획을 바꾸지 않고 이어 갑니다' };
}
const desc = (p, g) => `${P.when(p)}${p.base ? ` ${P.num(p.base)}${P.planUnit(g, p)}` : ''}`;
export { desc as planText, FORMS };
