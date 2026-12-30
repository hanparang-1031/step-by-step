// 목표를 연 → 분기 → 월 → 주 → 일로 나누고, 기간마다의 몫을 계산한다.
// 직접 정한 몫은 그대로 지키고, 정하지 않은 기간은 남은 양을 자동으로 나눠 갖는다.
import * as D from '../core/dates.js';
import * as P from './plan.js';

export const LEVELS = ['year', 'quarter', 'month', 'week', 'day'];
export const LEVEL_NAME = { year: '연', quarter: '분기', month: '월', week: '주', day: '일' };
export const NOW_NAME = { year: '전체 기간', quarter: '이번 분기', month: '이번 달', week: '이번 주', day: '오늘' };
/* 목표마다 나누는 기간을 고른다. 고르지 않은 기간은 건너뛰고 위와 아래를 바로 잇는다. 정하지 않은 목표는 모두 쓴다. */
const rank = l => LEVELS.indexOf(l);
export const levelsOf = g => (g.config?.levels ? LEVELS.filter(l => l === 'year' || g.config.levels.includes(l)) : LEVELS);
export const shows = (g, level) => levelsOf(g).includes(level);
export const below = (g, level) => levelsOf(g).find(l => rank(l) > rank(level));
export const above = (g, level) => levelsOf(g).filter(l => rank(l) < rank(level)).at(-1);
export const topOf = g => levelsOf(g)[1] || 'year';
export const lastOf = g => levelsOf(g).at(-1);
// 그 기간을 쓰면 그대로, 쓰지 않으면 바로 위에서 쓰는 기간
export const near = (g, level) => (shows(g, level) ? level : above(g, level));
// 일은 주 안에서 고르므로 둘은 함께 움직인다.
export function toggleLevel(list, level) {
  const s = new Set(list);
  if (s.has(level)) { s.delete(level); if (level === 'week') s.delete('day'); } else { s.add(level); if (level === 'day') s.add('week'); }
  return LEVELS.filter(l => s.has(l));
}
const short = d => `${+d.slice(5, 7)}.${+d.slice(8)}`;
const clamp = (g, d) => D.min(D.max(d, g.start), g.end);
const len = p => D.span(p.start, p.end);

// 앞뒤에 남는 짧은 조각은 옆 기간에 붙인다.
function join(out, min) {
  if (out.length > 1 && len(out[0]) < min) { out[1].start = out[0].start; out.shift(); }
  if (out.length > 1 && len(out.at(-1)) < min) { out.at(-2).end = out.at(-1).end; out.pop(); }
  return out;
}
function cut(g, endOf) { const out = []; for (let d = g.start; d <= g.end;) { const e = D.min(endOf(d), g.end); out.push({ start: d, end: e }); d = D.add(e, 1); } return out; }
const memo = new WeakMap();
export function periodsOf(g, level) {
  let m = memo.get(g); if (!m) memo.set(g, m = {});
  return (m[level] ||= make(g, level));
}
function make(g, level) {
  const sub = p => `${short(p.start)} ~ ${short(p.end)}`;
  if (level === 'year') return [{ level, start: g.start, end: g.end, name: '전체', sub: `${D.fmtYear(g.start)} ~ ${D.fmtYear(g.end)}` }];
  if (level === 'quarter') return join(cut(g, d => D.quarter(d).end), 28).map(p => { const q = D.quarter(D.add(p.start, Math.floor(len(p) / 2))); return { level, ...p, name: `${q.q}분기`, year: q.year, sub: sub(p) }; });
  if (level === 'month') return join(cut(g, D.monthEnd), 7).map(p => { const mid = D.add(p.start, Math.floor(len(p) / 2)); return { level, ...p, name: `${+mid.slice(5, 7)}월`, sub: sub(p) }; });
  if (level === 'week') {
    const n = {}, months = periodsOf(g, 'month');
    return cut(g, d => D.add(D.weekStart(d), 6)).map(p => { const mid = clamp(g, D.add(D.weekStart(p.start), 3)), m = months.find(x => mid <= x.end); n[m.start] = (n[m.start] || 0) + 1; return { level, ...p, mid, name: `${m.name} ${n[m.start]}주`, sub: sub(p) }; });
  }
  return D.range(g.start, g.end).map(d => ({ level, start: d, end: d, name: `${D.fmt(d)} ${D.DAYS[D.dow(d)]}`, sub: '' }));
}
const anchor = p => p.mid || p.start;
const holds = (p, d) => p.start <= d && d <= p.end;
export const at = (g, level, d) => { const x = clamp(g, d); return periodsOf(g, level).find(p => holds(p, x)); };
export const parentOf = (g, p) => (p.level === 'year' ? null : at(g, above(g, p.level), anchor(p)));
export function childrenOf(g, p) {
  const l = below(g, p.level); if (!l) return [];
  return periodsOf(g, l).filter(x => holds(p, anchor(x)));
}
// 날짜 하나에서 연, 분기, 월, 주, 일을 한 줄로 찾는다. 아래 기간에서 위로 올라가므로 항상 이어진다.
export function pathOf(g, d, level = lastOf(g)) {
  const out = {}; let p = at(g, level, d);
  while (p) { out[p.level] = p; p = parentOf(g, p); }
  return out;
}
export const partsIn = (c, g, p) => (c.parts.get(g.id) || []).filter(x => x.level === p.level && holds(p, clamp(g, x.start)));
export const manual = (c, g, p) => (c?.targets.get(g.id) || []).filter(t => t.level === p.level && holds(p, clamp(g, t.start))).at(-1) || null;

/* 누적형의 몫 */
export function doneIn(c, g, a, b) { let n = 0; for (const l of c.logs.get(g.id)) if (P.adds(l) && l.date >= a && l.date <= b) n += l.amount || 0; return n / P.ratio(g); }
const goalTotal = g => Math.max(0, g.config.total - (g.config.already || 0));
function weights(c, g, list) { const w = list.map(p => P.timesIn(c, g, p.start, p.end)); return w.some(x => x > 0) ? w : list.map(len); }
export function quotas(c, g, parent, today) {
  const kids = childrenOf(g, parent), all = parent.level === 'year' ? goalTotal(g) : quota(c, g, parent, today);
  const info = kids.map(p => { const m = manual(c, g, p), past = p.end < today, done = doneIn(c, g, p.start, p.end); return { p, past, done, set: m ? m.amount : null }; });
  // 지금 기간은 이번 주 전까지 한 양에 앞으로의 몫을 더한다. 밀린 양을 분기 끝 며칠에 몰지 않고 남은 기간 전체로 고르게 편다.
  const now = D.weekStart(today); info.forEach(x => { x.from = D.max(x.p.start, D.min(now, x.p.end)); x.had = x.past ? x.done : x.from > x.p.start ? doneIn(c, g, x.p.start, D.add(x.from, -1)) : 0; });
  const used = info.reduce((n, x) => n + (x.past || x.set == null ? x.had : Math.max(x.set, x.had)), 0), left = (all ?? 0) - used, autos = info.filter(x => !x.past && x.set == null), w = weights(c, g, autos.map(x => ({ start: x.from, end: x.p.end }))), own = w.reduce((a, b) => a + b, 0) || 1;
  // 달의 끝이 주 중간이면 그 며칠은 다음 달 첫 주에 들어 있다. 마지막 주 하나에 몰리지 않도록 그 날들도 나눌 때 센다.
  const spill = kids[0]?.level === 'week' && !manual(c, g, parent) ? P.timesIn(c, g, D.max(now, parent.start), parent.end) - info.reduce((n, x) => n + (x.past || x.set == null ? 0 : P.timesIn(c, g, x.from, x.p.end)), 0) : 0, sum = Math.max(own, spill);
  autos.forEach((x, i) => { x.auto = x.had + Math.max(0, left) * w[i] / sum; });
  // 모두 직접 정했는데 합이 맞지 않으면 gap으로 알린다. 양수는 모자람, 음수는 넘침이다.
  const gap = all == null ? 0 : autos.length ? Math.min(0, left) : info.some(x => !x.past) ? left : 0;
  return { all, info, gap: Math.abs(gap) < Math.max(1e-6, (all || 0) * 0.005) ? 0 : gap };
}
export function quota(c, g, p, today) {
  if (p.level === 'year') return goalTotal(g);
  const x = quotas(c, g, parentOf(g, p), today).info.find(i => i.p.start === p.start);
  return x?.set ?? x?.auto ?? null;
}
// 그날까지 채웠어야 하는 양. 가장 크게 나눈 기간(보통 분기)마다 정한 몫을 따르고, 나머지는 실행 횟수대로 나눈다.
export function expectedSum(c, g, d) {
  if (d < g.start) return 0;
  const qs = periodsOf(g, topOf(g)), set = qs.map(q => manual(c, g, q)?.amount ?? null), rest = Math.max(0, goalTotal(g) - set.reduce((a, b) => a + (b || 0), 0));
  const autos = qs.filter((_, i) => set[i] == null), w = weights(c, g, autos), sum = w.reduce((a, b) => a + b, 0) || 1; let n = 0;
  qs.forEach((q, i) => {
    if (q.start > d) return;
    const share = set[i] ?? rest * w[autos.indexOf(q)] / sum; if (q.end <= d) { n += share; return; }
    const t = P.timesIn(c, g, q.start, q.end, true); n += share * (t ? P.timesIn(c, g, q.start, d, true) / t : D.span(q.start, d) / len(q));
  });
  return n;
}
// 책은 권으로 정하고 쪽으로 기록한다. 한 주와 하루는 작은 단위로 보여 준다.
export function unitOf(g, level) {
  const fine = g.form === 'sum' && P.ratio(g) !== 1 && (level === 'week' || level === 'day');
  return { k: fine ? P.ratio(g) : 1, unit: fine ? g.config.perUnit : g.config.unit || '' };
}
export const canSet = (g, level) => level !== 'year' && (g.form === 'sum' || ((g.form === 'reach' || g.form === 'limit') && level !== 'day'));

// 바로 아래에 나눈 목표. 쓰지 않는 기간에 적은 것은 건너뛰고 그 아래에서 찾는다.
export const kidsOf = (c, node) => (c.allParts.get(node.goal_id) || []).filter(x => x.parent_id === node.id).flatMap(x => (shows(c.goal.get(x.goal_id), x.level) ? [x] : kidsOf(c, x)));
/* 중간 목표가 얼마나 되었는지. 아래에 나눈 목표가 있으면 그만큼 위로 모인다. */
export function frac(c, node) {
  if (node.done_on) return 1;
  const kids = kidsOf(c, node);
  return kids.length ? Math.min(0.95, kids.reduce((n, x) => n + frac(c, x), 0) / kids.length) : 0;
}
export function lineage(c, part) {
  const out = [], g = c.goal.get(part.goal_id), all = c.allParts.get(part.goal_id) || [], steps = c.steps.get(part.goal_id) || [];
  for (let id = part.parent_id, i = 0; id && i < 6; i++) { const x = all.find(y => y.id === id) || steps.find(y => y.id === id); if (!x) break; if (!x.level || shows(g, x.level)) out.unshift(x); id = x.parent_id; }
  return out;
}
