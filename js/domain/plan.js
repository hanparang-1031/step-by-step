// 실행 계획 계산. 저장된 상태를 읽기만 하고 바꾸지 않는다.
import * as D from '../core/dates.js';
import { at, manual, quota, doneIn, shows, near, periodsOf } from './periods.js';
import { isTime, toMinutes } from './units.js';

// 기록을 목표별, 행동별로 찾기 쉽게 정리한다. 목표에서 쓰지 않는 기간에 적어 둔 몫과 중간 목표는 빼 두고, 지우지는 않는다.
// all을 주면 빼지 않고 모두 담는다.
export function index(state, all = false) {
  const c = { state, goal: new Map(), actions: new Map(), steps: new Map(), logs: new Map(), byAction: new Map(), targets: new Map(), parts: new Map(), allParts: new Map(), notes: new Map(), note: new Map(), slots: new Map(), took: new Map() };
  for (const x of state.settings || []) if (x.id.startsWith('slot-') && x.value) c.slots.set(x.id.slice(5), x.value); else if (x.id.startsWith('took-') && x.value) c.took.set(x.id.slice(5), x.value);
  for (const g of state.goals) { c.goal.set(g.id, g); c.actions.set(g.id, []); c.steps.set(g.id, []); c.logs.set(g.id, []); c.targets.set(g.id, []); c.parts.set(g.id, []); c.allParts.set(g.id, []); c.notes.set(g.id, []); }
  const used = x => all || shows(c.goal.get(x.goal_id), x.level);
  for (const t of state.targets || []) if (c.goal.has(t.goal_id) && used(t)) c.targets.get(t.goal_id).push(t);
  for (const x of [...(state.parts || [])].sort((a, b) => (a.start === b.start ? a.sort - b.sort : a.start < b.start ? -1 : 1))) if (c.goal.has(x.goal_id)) { c.allParts.get(x.goal_id).push(x); if (used(x)) c.parts.get(x.goal_id).push(x); }
  for (const a of state.actions) { c.actions.get(a.goal_id)?.push(a); c.byAction.set(a.id, new Map()); }
  for (const s of [...state.steps].sort((a, b) => a.sort - b.sort)) c.steps.get(s.goal_id)?.push(s);
  for (const l of [...state.logs].sort((a, b) => (a.date + a.created < b.date + b.created ? -1 : 1))) {
    c.logs.get(l.goal_id)?.push(l);
    if (l.action_id) c.byAction.get(l.action_id)?.set(l.date, l);
  }
  for (const n of [...(state.notes || [])].sort((a, b) => (a.date + a.created < b.date + b.created ? -1 : 1))) { c.notes.get(n.goal_id)?.push(n); c.note.set(n.id, n); }
  return c;
}

export const isActive = g => g.status === 'focus' || g.status === 'keep';
export const activeGoals = c => c.state.goals.filter(isActive).sort((a, b) => (a.status === b.status ? a.sort - b.sort : a.status === 'focus' ? -1 : 1));
export const resting = (g, d) => (g.config.rests || []).some(r => r.from <= d && (!r.to || d <= r.to));
export const inGoal = (g, d) => g.start <= d && d <= g.end && !resting(g, d);
/* 실행 계획. to가 없는 줄은 바탕 계획이고, to가 있는 줄은 그 기간에만 횟수나 양을 바꾸는 조정이다.
   조정이 겹치면 더 작은 기간에 정한 것을 쓴다. 목표에서 쓰지 않기로 한 기간의 조정은 off로 남겨 두고 셈에서 뺀다. */
const DEPTH = { quarter: 1, month: 2, week: 3, day: 4 };
export const basePlans = a => a.plans.filter(p => !p.to);
export const adjusts = a => a.plans.filter(p => p.to && !p.off);
export function adjusted(p, o) {
  const out = { ...p };
  if (o.times && isSpan(p) && o.every === p.every) out.count = o.times;
  if (o.times && !o.every && p.repeat === 'week' && o.times !== p.days.length) { out.days = []; out.perWeek = o.times; }
  // 단위를 바꾸기 전에 정한 양은 지금 단위로 읽을 수 없으므로 쓰지 않는다.
  if (o.base != null && o.unit === p.unit) { out.base = o.base; if (p.min != null) out.min = Math.min(p.min, o.base); out.minutes = isTime(p.unit) ? toMinutes(o.base, p.unit) : p.minutes; }
  return out;
}
// below를 주면 그보다 큰 기간에서 정한 것까지만 본다. 화면에서 비워 둔 칸이 무엇을 따르는지 보여 줄 때 쓴다.
export function planAt(a, d, below = null) {
  const p = basePlans(a).sort((x, y) => (x.from < y.from ? -1 : 1)).filter(x => x.from <= d).pop();
  if (!p) return null;
  return adjusts(a).filter(o => o.from <= d && d <= o.to && (!below || DEPTH[o.level] < DEPTH[below])).sort((x, y) => DEPTH[x.level] - DEPTH[y.level]).reduce(adjusted, p);
}
export const nextPlan = (a, d) => planAt(a, d) || basePlans(a)[0];
export const isFlex = p => p.repeat === 'week' && !p.days.length;

/* 긴 주기: 한 달, 한 분기, 목표 기간 전체에 몇 번. 날을 정하지 않고 그 기간이 끝나기 전에 하면 된다.
   그래서 한 주의 횟수에는 넣지 않고, 기간이 끝나야 못 한 것으로 센다. */
export const isSpan = p => p.repeat === 'span';
export const CYCLE = { month: '이번 달', quarter: '이번 분기', year: '목표 기간' };
export const MAX_COUNT = { month: 28, quarter: 84, year: 365 };
// 같은 주기로 정한 첫날. 매주 하던 때의 기록이 새 주기의 횟수에 섞이지 않게 한다.
function cycleFrom(a, d, every) {
  const l = basePlans(a).filter(p => p.from <= d).sort((x, y) => (x.from < y.from ? 1 : -1)); let from = d;
  for (const p of l) { if (!isSpan(p) || p.every !== every) break; from = p.from; }
  return from;
}
export function spanOf(c, a, g, d, p = planAt(a, d)) {
  if (!p || !isSpan(p)) return null;
  const x = at(g, p.every, d), done = count(c, a, D.max(x.start, cycleFrom(a, d, p.every)), x.end), left = Math.max(0, p.count - done), days = D.span(d, x.end);
  return { x, every: p.every, target: p.count, done, left, days, soon: left > 0 && days <= (p.every === 'month' ? 7 : 14) };
}
// 시작한 기간마다 몇 번 하기로 했고 몇 번 했는지
export function spanRuns(c, a, g, today) {
  const out = []; if (!a.active) return out;
  for (const every of Object.keys(CYCLE)) for (const x of periodsOf(g, every)) {
    if (x.start > today) break;
    const d = D.min(x.end, today), p = planAt(a, d); if (!p || !isSpan(p) || p.every !== every || !inGoal(g, d)) continue;
    const s = spanOf(c, a, g, d, p); out.push({ x, every, target: s.target, done: Math.min(s.done, s.target), now: x.end >= today });
  }
  return out.sort((x, y) => (x.x.start < y.x.start ? -1 : 1));
}

const monthDate = (p, d) => D.min(d.slice(0, 8) + String(p.monthDay).padStart(2, '0'), D.monthEnd(d));

// 그날이 정해진 실행일인지 확인한다.
export function fixedOn(a, g, d) {
  const p = planAt(a, d);
  if (!a.active || !p || !inGoal(g, d)) return false;
  return p.repeat === 'month' ? d === monthDate(p, d) : p.days.includes(D.dow(d));
}

/* 하루 중 언제 할지. 그날만 바꾼 시각, 요일마다 정한 시각, 행동에 정한 시각 순으로 따른다. 자세한 규칙은 slots.js에 있다. */
export const slotId = id => `slot-${id}`;
export function timeOn(c, a, d) { const s = c.slots.get(a.id); return s?.once && d in s.once ? s.once[d] : s?.week?.[D.dow(d)] || a.time || null; }
// 되는 날에 하는 행동을 그날 하기로 자리를 정했는지
export function placedOn(c, a, p, d) { const s = c.slots.get(a.id); if (!s || !(isFlex(p) || isSpan(p))) return false; return s.once && d in s.once ? !!s.once[d] : isFlex(p) && !!s.week?.[D.dow(d)]; }

// 한 주에 해야 하는 횟수. 주 중간에 시작하거나 쉬는 날이 있으면 그만큼 줄인다.
export function weekTarget(a, g, ws) {
  let fixed = 0, flex = 0;
  if (!a.active) return 0;
  for (let i = 0; i < 7; i++) {
    const d = D.add(ws, i), p = planAt(a, d);
    if (!p || !inGoal(g, d)) continue;
    if (isFlex(p)) flex += p.perWeek / 7; else if (fixedOn(a, g, d)) fixed++;
  }
  return fixed + Math.ceil(flex - 1e-9);
}
// 아직 끝나지 않은 주는 지나간 날의 몫만 센다.
export function targetSoFar(a, g, ws, today) {
  const all = weekTarget(a, g, ws), p = planAt(a, today), days = Math.max(0, Math.min(7, D.diff(ws, today) + 1));
  if (days === 7 || !p) return all;
  if (isSpan(p)) return Math.min(all, D.range(ws, today).filter(d => fixedOn(a, g, d)).length);
  return isFlex(p) ? Math.floor(all * days / 7) : D.range(ws, today).filter(d => fixedOn(a, g, d)).length;
}
export function count(c, a, from, to, kind = 'do') {
  let n = 0;
  for (const [d, l] of c.byAction.get(a.id) || []) if (d >= from && d <= to && l.kind === kind) n++;
  return n;
}
export const weekDone = (c, a, ws) => count(c, a, ws, D.add(ws, 6));

// 하루 화면에 보일 행동. due 오늘 할 일, open 이번 주(긴 주기는 이번 달이나 분기) 안에 할 일, missed 놓쳤지만 오늘 해도 되는 일
export function dayItems(c, d) {
  const out = [], ws = D.weekStart(d);
  for (const g of activeGoals(c)) {
    if (!inGoal(g, d)) continue;
    for (const a of c.actions.get(g.id)) {
      const p = planAt(a, d);
      if (!a.active || !p) continue;
      const log = c.byAction.get(a.id).get(d) || null, span = spanOf(c, a, g, d, p), target = span ? span.target : weekTarget(a, g, ws), done = span ? span.done : weekDone(c, a, ws);
      let kind = null;
      if (span) { if (span.left) kind = span.left >= span.days || placedOn(c, a, p, d) ? 'due' : 'open'; }
      else if (p.repeat === 'month') {
        const m = monthDate(p, d);
        if (d === m) kind = 'due';
        else if (d > m && inGoal(g, m) && planAt(a, m) && !count(c, a, D.monthStart(d), D.add(d, -1)) && !count(c, a, m, D.add(d, -1), 'skip')) kind = 'missed';
      } else if (isFlex(p)) {
        const left = target - done;
        if (left > 0) kind = left >= D.span(d, D.min(D.add(ws, 6), g.end)) || placedOn(c, a, p, d) ? 'due' : 'open';
      } else if (fixedOn(a, g, d)) kind = 'due';
      else {
        const before = D.range(ws, D.add(d, -1)).filter(x => fixedOn(a, g, x)).length;
        if (before > count(c, a, ws, D.add(d, -1)) + count(c, a, ws, D.add(d, -1), 'skip')) kind = 'missed';
      }
      if (log && !kind) kind = 'due';
      if (kind) out.push({ key: a.id, goal: g, action: a, plan: p, log, kind, span, target, done, amount: amountFor(c, g, a, p, d) });
    }
  }
  const order = { due: 0, open: 1, missed: 2 };
  return out.sort((x, y) => order[x.kind] - order[y.kind] || !!y.span?.soon - !!x.span?.soon || (timeOn(c, x.action, d) || '99').localeCompare(timeOn(c, y.action, d) || '99'));
}
/* 할 때마다 내용이 달라지는 목표인지. 고르지 않은 옛 목표는 하루 단위로 적어 둔 것이 있는 완성형과 탐색형만 그렇게 본다. */
export const varies = (c, g) => g.config.vary ?? ((g.form === 'done' || g.form === 'find') && c.allParts.get(g.id).some(x => x.level === 'day'));
// 지난 두 주 안에 적었지만 끝내지 못한 내용
export const leftOver = (c, g, d) => c.allParts.get(g.id).filter(x => x.level === 'day' && !x.done_on && x.start < d && x.start >= D.add(d, -14));
// d 다음에 이 행동을 할 날. 날을 정하지 않은 행동은 바로 다음 날로 본다.
export function nextDay(a, g, d) {
  for (let x = D.add(d, 1), n = 0; x <= g.end && n < 92; x = D.add(x, 1), n++) {
    const p = inGoal(g, x) && planAt(a, x); if (!p) continue;
    if (p.repeat === 'month' ? x === monthDate(p, x) : isFlex(p) || isSpan(p) || fixedOn(a, g, x)) return x;
  }
  return null;
}
export function dayScore(c, d) {
  const all = dayItems(c, d), items = all.filter(i => i.kind === 'due' || i.log), inner = new Map();
  // 그날 하기로 한 것과, 날을 정하지 않았어도 그날 마친 것을 함께 센다.
  const goals = activeGoals(c).filter(g => inGoal(g, d));
  // 내용이 날마다 다른 목표는 그날 할 내용을 행동 안에 담고 따로 세지 않는다. 내용을 적은 날은 그날 할 일이 된다.
  for (const g of goals) if (varies(c, g)) {
    const list = c.allParts.get(g.id).filter(x => x.level === 'day' && (x.start === d || x.done_on === d)); let host = items.findIndex(i => i.goal === g);
    if (host < 0 && list.some(x => x.start === d)) { const open = all.find(i => i.goal === g); if (open) host = items.push(open) - 1; }
    if (host >= 0) { items[host] = { ...items[host], inner: list }; inner.set(g.id, list); }
  }
  const parts = goals.flatMap(g => c.parts.get(g.id).filter(x => !(x.level === 'day' && inner.has(g.id)) && ((x.level === 'day' && x.start === d) || x.done_on === d))), steps = goals.flatMap(g => c.steps.get(g.id).filter(x => (x.due === d && (!x.done_on || x.done_on >= d)) || x.done_on === d));
  const more = [...parts, ...steps];
  return { total: items.filter(i => i.log?.kind !== 'skip').length + more.length, done: items.filter(i => i.log?.kind === 'do').length + more.filter(x => x.done_on).length, items, parts, steps };
}

/* 대신 하기: 횟수는 한 번으로 세지만 하는 일이 달라서 누적형의 양에는 더하지 않는다. 한 일의 이름은 note, 양은 amount, 단위는 unit에 둔다. */
export const isSwap = l => l?.level === 'swap';
export const adds = l => l.kind === 'do' && !isSwap(l);
export const helpText = h => `${h.title}${h.amount ? ` ${num(h.amount)}${h.unit}` : ''}`;
export const swapText = l => helpText({ title: l.note, amount: l.amount, unit: l.unit });

/* 누적형: 남은 양을 남은 횟수로 나눈다. */
export const ratio = g => (g.config.perUnit && g.config.ratio > 0 ? g.config.ratio : 1);
export const dayUnit = g => g.config.perUnit || g.config.unit || '';
// 행동의 단위. 누적형은 목표의 단위로 채우고, 나머지는 행동마다 정한 단위를 쓴다.
export const planUnit = (g, p) => (g.form === 'sum' ? dayUnit(g) : p.unit);
// 기록할 때의 단위를 함께 남기므로, 나중에 단위를 바꿔도 지난 기록의 뜻은 변하지 않는다.
export const logAmount = (g, l) => (l.amount == null ? '' : `${num(l.amount)}${l.unit || dayUnit(g)}`);
export function sumDone(c, g, upto = '9999-12-31') {
  let n = 0;
  for (const l of c.logs.get(g.id)) if (adds(l) && l.date <= upto) n += l.amount || 0;
  return (g.config.already || 0) + n / ratio(g);
}
// 긴 주기의 행동은 이번 기간에 남은 횟수와 다음 기간부터의 횟수를 더한다.
export const timesLeft = (c, g, d) => c.actions.get(g.id).reduce((n, a) => {
  const from = D.max(d, g.start), s = a.active && spanOf(c, a, g, from);
  return n + (s ? Math.max(0, s.target - count(c, a, s.x.start, D.add(from, -1))) + timesOf(a, g, D.add(s.x.end, 1), g.end) : timesOf(a, g, from, g.end));
}, 0);
// 행동 하나를 그동안 몇 번 하는지. 긴 주기는 기간에 고르게 펴고, due이면 기간의 마지막 날에 모두 센다.
export function timesOf(a, g, from, to, due = false) {
  let n = 0; if (!a.active || from > to) return 0;
  for (const x of D.range(from, to)) {
    const p = planAt(a, x);
    if (!p || !inGoal(g, x)) continue;
    if (isSpan(p)) { const q = at(g, p.every, x); n += due ? (q.end === x ? p.count : 0) : p.count / D.span(q.start, q.end); } else n += isFlex(p) ? p.perWeek / 7 : fixedOn(a, g, x) ? 1 : 0;
  }
  return n;
}
export const timesIn = (c, g, from, to, due = false) => c.actions.get(g.id).reduce((n, a) => n + timesOf(a, g, from, to, due), 0);
export function nice(v) {
  if (v <= 0) return 0;
  const step = v >= 100 ? 10 ** (Math.floor(Math.log10(v)) - 1) : v >= 5 ? 1 : v >= 1 ? 0.5 : 0.1;
  return Math.round(Math.ceil(v / step - 1e-9) * step * 1000) / 1000;
}
export function amountFor(c, g, a, p, d) {
  if (g.form !== 'sum') return { base: p.base, min: p.min, unit: p.unit, auto: false };
  const own = shows(g, 'day') && manual(c, g, at(g, 'day', d)), k = ratio(g);
  if (own) { const base = Math.round(own.amount * k * 1000) / 1000; return { base, min: p.min != null && p.min < base ? p.min : nice(base / 4), unit: dayUnit(g), auto: false, set: true }; }
  if (p.base != null) return { base: p.base, min: p.min, unit: dayUnit(g), auto: false };
  const left = Math.max(0, g.config.total - sumDone(c, g, D.add(d, -1))) * ratio(g), n = timesLeft(c, g, d);
  let base = n > 0 ? nice(left / Math.max(1, n)) : nice(left);
  // 분기, 월, 주의 몫을 직접 정했다면 오늘 몫도 그 계획에서 나온다.
  if (c.targets.get(g.id).length) {
    const x = at(g, near(g, isSpan(p) ? p.every : p.repeat === 'month' ? 'month' : 'week'), d), span = spanOf(c, a, g, d, p), rest = Math.max(0, (quota(c, g, x, d) ?? 0) - (d > x.start ? doneIn(c, g, x.start, D.add(d, -1)) : 0)) * k;
    base = nice(Math.min(left, rest) / Math.max(1, span && span.x.end === x.end ? span.target - count(c, a, span.x.start, D.add(d, -1)) : timesIn(c, g, d, x.end)));
  }
  return { base, min: p.min != null && p.min < base ? p.min : nice(base / 4), unit: dayUnit(g), auto: true };
}

export const num = v => (v == null ? '' : Number(v).toLocaleString('ko-KR', { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 1 }));
export const josa = (w, a, b) => { const x = (w || '').trim().charCodeAt((w || '').trim().length - 1); return x >= 0xac00 && x <= 0xd7a3 ? ((x - 0xac00) % 28 ? a : b) : b; };
export function when(p) {
  if (isSpan(p)) return `${{ month: '한 달', quarter: '한 분기', year: '목표 기간 동안' }[p.every]}${p.every === 'year' ? '' : '에'} ${p.count}번, 되는 날에`;
  if (p.repeat === 'month') return `매달 ${p.monthDay}일`;
  if (isFlex(p)) return p.perWeek === 7 ? '매일' : `한 주에 ${p.perWeek}번, 되는 날에`;
  if (p.days.length === 7) return '매일';
  const s = [...p.days].sort().join('');
  if (s === '01234') return '평일마다';
  if (s === '56') return '주말마다';
  return `매주 ${[...p.days].sort().map(d => D.DAYS[d]).join('·')}요일`;
}
export const hours = m => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h}시간${r ? ` ${r}분` : ''}` : `${r}분`; };
export function weekMinutes(c, ws) {
  const days = Array(7).fill(0); let flex = 0;
  for (const g of activeGoals(c)) for (const a of c.actions.get(g.id)) {
    let any = 0;
    for (let i = 0; i < 7; i++) {
      const d = D.add(ws, i), p = planAt(a, d);
      if (fixedOn(a, g, d)) days[i] += p.minutes || 0;
      else if (p && a.active && isFlex(p) && inGoal(g, d)) any = p.minutes || 0;
    }
    if (any) flex += any * weekTarget(a, g, ws);
  }
  return { days, flex, total: days.reduce((x, y) => x + y, 0) + flex };
}
