// 행동을 하루 중 언제 할지. 요일마다 정한 시각, 그날만 바꾼 시각, 빈 시간에 자리 제안하기를 다룬다.
// 자리는 settings 표에 행동마다 한 줄(slot-행동)로 둔다. 목표와 행동의 자료 형식은 그대로라서 1.4판으로 돌아가도 기록이 열린다.
//   week { 요일: '07:00' } 매주 그 요일의 시각 · once { 날짜: '08:00' 또는 null } 그날만. null은 그날 비움 · mins 걸리는 시간(분)
import * as D from '../core/dates.js';
import * as P from './plan.js';
import { put } from './build.js';
import { actual } from './took.js';

export const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export const toTime = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const endMin = t => toMin(t) || 1440; // 끝나는 시각의 00:00은 자정이다
export const STEP = 30, USUAL = 30;
export const minsOf = (c, a, p) => Math.max(5, Math.round(p?.minutes || c.slots.get(a.id)?.mins || USUAL));
export const slotOf = (c, a) => ({ week: {}, once: {}, ...c.slots.get(a.id) });
export const everyDay = p => P.isFlex(p) && p.perWeek === 7;

// 그날 이 행동을 하기로 했는지. 한 주에 몇 번만 정한 행동은 자리를 정한 날만 그렇다.
export function plannedOn(c, a, g, d) {
  const p = P.planAt(a, d); if (!a.active || !P.isActive(g) || !p || !P.inGoal(g, d)) return false;
  return P.fixedOn(a, g, d) || P.placedOn(c, a, p, d) || everyDay(p);
}
const before = (x, y) => (x.time || '99').localeCompare(y.time || '99');
/* 하루의 일정. time이 비어 있으면 시각을 정하지 않은 일이다. */
export function dayBlocks(c, d, today) {
  const out = [];
  for (const g of c.state.goals) for (const a of c.actions.get(g.id)) {
    const p = P.planAt(a, d), log = c.byAction.get(a.id).get(d) || null, on = plannedOn(c, a, g, d); if (!log && !on) continue;
    // 되는 날에 하는 일은 지나간 빈자리를 못 한 일로 보이지 않는다.
    if (!log && d < today && !P.fixedOn(a, g, d)) continue;
    // 한 일은 계획한 시각이 아니라 실제로 한 시각에 놓는다. 그 시각을 모르면 계획한 시각을 쓴다.
    const usual = minsOf(c, a, p), real = log?.kind === 'do' ? actual(c, log, usual) : null;
    out.push({ goal: g, action: a, plan: p, log, time: real?.from || P.timeOn(c, a, d), mins: real ? real.mins : usual, state: log ? (log.kind === 'skip' ? 'skip' : P.isSwap(log) ? 'swap' : 'do') : d < today ? 'miss' : 'plan' });
  }
  return out.sort(before);
}
/* 겹치는 일은 나란히 놓는다. 서로 이어져 겹치는 무리마다 칸 수를 따로 센다. */
export function lanes(blocks) {
  const out = []; let group = [], end = -1;
  const close = () => { const n = Math.max(0, ...group.map(x => x.lane)) + 1; for (const x of group) x.of = n; group = []; };
  for (const b of blocks.filter(x => x.time).sort(before)) {
    const from = toMin(b.time), to = Math.min(1440, from + b.mins); if (from >= end) { close(); end = -1; }
    let lane = 0; while (group.some(x => x.lane === lane && x.to > from)) lane++;
    const x = { ...b, from, to, lane, of: 1 }; group.push(x); out.push(x); end = Math.max(end, to);
  }
  close(); return out;
}
// 아직 자리를 다 정하지 않은 행동. need는 더 정할 날의 수이다.
export function unplaced(c, today) {
  const out = [];
  for (const g of P.activeGoals(c)) for (const a of c.actions.get(g.id)) {
    if (!a.active || g.end < today) continue; const d = D.max(today, g.start), p = P.nextPlan(a, d), s = slotOf(c, a); if (!p) continue;
    const row = { goal: g, action: a, plan: p, mins: minsOf(c, a, p) };
    if (P.isSpan(p)) { const x = P.spanOf(c, a, g, d, p), set = Object.entries(s.once).filter(([k, t]) => t && k >= today && k <= x.x.end).length; if (x.left > set) out.push({ ...row, kind: 'span', need: x.left - set }); } else if (P.isFlex(p)) { const n = everyDay(p) && a.time ? 7 : Object.keys(s.week).length; if (n < p.perWeek) out.push({ ...row, kind: 'flex', need: p.perWeek - n }); } else if (p.repeat !== 'month') { const n = p.days.filter(w => !(s.week[w] || a.time)).length; if (n) out.push({ ...row, kind: 'days', need: n }); }
  }
  return out;
}

/* 바꾸기. 넉 달이 지난 하루짜리 시각은 버려 한 줄이 끝없이 길어지지 않게 한다. */
function write(a, s) {
  const old = D.add(D.today(), -120), once = Object.fromEntries(Object.entries(s.once).filter(([d]) => d >= old));
  return put('settings', { id: P.slotId(a.id), value: { week: s.week, once, ...(s.mins ? { mins: s.mins } : {}) } });
}
export const setWeek = (c, a, week, mins) => { const s = slotOf(c, a); return write(a, { ...s, week, ...(mins !== undefined && { mins }) }); };
// 그날만 옮긴다. 다른 날로 옮기면 원래 날은 비운다.
export const setOnce = (c, a, from, to, time) => { const s = slotOf(c, a); return write(a, { ...s, once: { ...s.once, ...(from && from !== to && { [from]: null }), [to]: time } }); };
// 매주의 자리를 옮긴다. 옮긴 요일에 그날만 바꿔 둔 시각이 남아 있으면 함께 지운다.
export function moveWeek(c, a, from, to, time) {
  const s = slotOf(c, a), week = { ...s.week, [to]: time }, today = D.today(); if (from != null && from !== to) delete week[from];
  return write(a, { ...s, week, once: Object.fromEntries(Object.entries(s.once).filter(([d]) => d < today || ![from, to].includes(D.dow(d)))) });
}

/* 쓸 수 있는 시간. free에서 keep(비워 둘 때)을 뺀 나머지를 요일마다 [시작, 끝] 분으로 준다. */
export const NO_HOURS = { free: [], keep: [] };
export function windows(hours, dow) {
  const on = k => (hours?.[k] || []).filter(r => r.days.includes(dow)).map(r => [toMin(r.from), endMin(r.to)]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  let out = []; for (const [a, b] of on('free')) { const last = out.at(-1); if (last && a <= last[1]) last[1] = Math.max(last[1], b); else out.push([a, b]); }
  for (const [a, b] of on('keep')) out = out.flatMap(([x, y]) => (b <= x || a >= y ? [[x, y]] : [[x, a], [b, y]].filter(([p, q]) => q > p)));
  return out;
}
/* 빈 시간에 자리를 제안한다. AI가 아니라 정해진 규칙이다.
   집중 목표와 오래 걸리는 일을 먼저 놓고, 원하던 시각이나 이미 정한 시각에 가까운 자리를 고르고, 한 주에 몇 번 하는 일은 서로 떨어진 요일에 놓는다. */
const EARLY = /아침|새벽|일어나|기상|출근|모닝|morning/i, LATE = /저녁|퇴근|밤|잠|자기 전/;
export function suggest(c, hours, today) {
  const free = Array.from({ length: 7 }, (_, w) => windows(hours, w)), busy = Array.from({ length: 7 }, () => []), puts = [], fails = [];
  for (const g of P.activeGoals(c)) for (const a of c.actions.get(g.id)) {
    const p = a.active && g.end >= today && P.nextPlan(a, D.max(today, g.start)); if (!p || P.isSpan(p) || p.repeat === 'month') continue;
    const s = slotOf(c, a); for (let w = 0; w < 7; w++) { const t = s.week[w] || ((everyDay(p) || p.days.includes(w)) && a.time), on = P.isFlex(p) ? s.week[w] || everyDay(p) : p.days.includes(w); if (on && t) busy[w].push([toMin(t), toMin(t) + minsOf(c, a, p)]); }
  }
  const fit = (w, mins, want) => {
    let best = null;
    for (const [x, y] of free[w]) for (let t = x; t + mins <= y; t += STEP) { if (busy[w].some(([a, b]) => t < b && t + mins > a)) continue; const cost = want == null ? t : Math.abs(t - want); if (!best || cost < best.cost) best = { t, cost }; }
    return best;
  };
  const load = w => busy[w].reduce((n, [a, b]) => n + b - a, 0), gap = (w, l) => (l.length ? Math.min(...l.map(x => Math.min((w - x + 7) % 7, (x - w + 7) % 7))) : 7);
  const todo = unplaced(c, today).filter(x => x.kind === 'flex' || x.kind === 'days').sort((x, y) => (x.goal.status !== y.goal.status ? (x.goal.status === 'focus' ? -1 : 1) : y.mins - x.mins));
  for (const x of todo) {
    const a = x.action, s = slotOf(c, a), chosen = Object.keys(s.week).map(Number), text = `${a.cue} ${a.title}`;
    let want = a.time ? toMin(a.time) : chosen.length ? toMin(s.week[chosen[0]]) : EARLY.test(text) ? 0 : LATE.test(text) ? 1440 : null, left = x.need;
    let days = x.kind === 'days' ? x.plan.days.filter(w => !s.week[w] && !a.time) : [0, 1, 2, 3, 4, 5, 6].filter(w => !s.week[w]);
    while (left && days.length) {
      const can = days.map(w => ({ w, at: fit(w, x.mins, want) })).filter(o => o.at); if (!can.length) break;
      if (x.kind === 'flex') can.sort((p, q) => gap(q.w, chosen) - gap(p.w, chosen) || load(p.w) - load(q.w) || p.w - q.w);
      const { w, at } = can[0]; puts.push({ goal: x.goal, action: a, dow: w, time: toTime(at.t), mins: x.mins }); busy[w].push([at.t, at.t + x.mins]);
      chosen.push(w); days = days.filter(o => o !== w); left--; if (want == null || want === 0 || want === 1440) want = at.t; // 요일이 달라도 비슷한 시각에 하게 한다
    }
    if (left) fails.push({ goal: x.goal, action: a, need: left, mins: x.mins });
  }
  return { puts, fails };
}
export function applySuggest(c, puts) {
  const by = new Map(); for (const p of puts) { const o = by.get(p.action.id) || { a: p.action, week: { ...slotOf(c, p.action).week } }; o.week[p.dow] = p.time; by.set(p.action.id, o); }
  return [...by.values()].map(o => setWeek(c, o.a, o.week));
}
