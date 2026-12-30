// 목표가 어디까지 왔는지 형식별로 계산한다.
import * as D from '../core/dates.js';
import * as P from './plan.js';
import { FORMS } from './forms.js';
import { periodsOf, at, manual, quota, doneIn, expectedSum, unitOf, frac, partsIn, LEVELS, topOf, lastOf, shows } from './periods.js';

// 한 해를 한 줄로 볼 때의 칸. 분기를 쓰지 않으면 월로, 둘 다 쓰지 않으면 전체를 한 칸으로 본다.
export const laneOf = g => ['quarter', 'month'].find(l => shows(g, l)) || 'year';
export const segments = g => periodsOf(g, laneOf(g));
const r1 = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10);

export const measures = (c, g) => c.logs.get(g.id).filter(l => l.kind === 'measure');
export const lastMeasure = (c, g, d = '9999-12-31') => measures(c, g).filter(l => l.date <= d).at(-1) || null;
// 도달형의 예정 수치. 직접 정한 중간 지점이 있으면 그 점들을 차례로 잇는다.
export function pointAt(g, d, c = null) {
  const { from, to } = g.config, own = (c?.targets.get(g.id) || []).map(t => [at(g, t.level, t.start).end, t.amount]).filter(x => x[0] < g.end).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const pts = [[D.add(g.start, -1), from], ...own, [g.end, to]], i = pts.findIndex(x => d <= x[0]);
  if (i < 0) return to; if (!i) return from;
  const [a, v] = pts[i - 1], [b, w] = pts[i]; return r1(a === b ? w : v + (w - v) * D.diff(a, d) / D.diff(a, b));
}
export function allowAt(g, d, c = null) {
  for (const l of c ? ['week', 'month', 'quarter'] : []) { const m = manual(c, g, at(g, l, d)); if (m) return Math.round(m.amount); }
  const l = laneOf(g) === 'month' ? 'month' : 'quarter', s = periodsOf(g, l), i = s.indexOf(at(g, l, d)), { allow, allowEnd } = g.config;
  return s.length < 2 ? allow : Math.round(allow + (allowEnd - allow) * i / (s.length - 1));
}
export const slips = (c, g, a, b) => c.logs.get(g.id).filter(l => l.kind === 'slip' && l.date >= a && l.date <= b).length;
export const inRange = (g, v) => (g.config.low == null || v >= g.config.low) && (g.config.high == null || v <= g.config.high);
export function checkDue(c, g, d) {
  if (g.form !== 'reach' && g.form !== 'keep') return false;
  const last = lastMeasure(c, g, d);
  return !last || D.diff(last.date, d) >= (g.config.checkEvery || 14);
}

// 습관형: 주마다 채웠는지 보고, 모자라면 한 달 여유분을 먼저 쓴다.
export function habitWeeks(c, g, today) {
  const out = [], used = {}, acts = c.actions.get(g.id);
  for (let ws = D.weekStart(g.start); ws <= today && ws <= g.end; ws = D.add(ws, 7)) {
    const target = acts.reduce((n, a) => n + P.weekTarget(a, g, ws), 0);
    const done = acts.reduce((n, a) => n + Math.min(P.weekDone(c, a, ws), Math.max(P.weekTarget(a, g, ws), 0)), 0);
    if (!target) continue;
    const now = D.add(ws, 6) >= today, m = ws.slice(0, 7), miss = target - done, left = (g.config.spare ?? 2) - (used[m] || 0);
    let mark = miss <= 0 ? 'kept' : now ? 'now' : miss <= left ? 'spare' : 'miss';
    if (mark === 'spare') used[m] = (used[m] || 0) + miss;
    out.push({ ws, target, done, mark });
  }
  return { weeks: out, kept: out.filter(w => w.mark === 'kept' || w.mark === 'spare').length, over: out.filter(w => w.mark !== 'now').length,
    spareLeft: Math.max(0, (g.config.spare ?? 2) - (used[D.weekStart(today).slice(0, 7)] || 0)) };
}

// 긴 주기로만 하는 목표는 주가 아니라 그 주기마다 지켰는지 본다.
const longOnly = (c, g, today) => { const l = c.actions.get(g.id).filter(a => a.active); return l.length > 0 && l.every(a => P.isSpan(P.nextPlan(a, today))); };
function cycleRuns(c, g, today) {
  const acts = c.actions.get(g.id).filter(a => a.active), every = P.nextPlan(acts[0], today).every, by = new Map();
  for (const a of acts) for (const r of P.spanRuns(c, a, g, today)) if (r.every === every) { const o = by.get(r.x.start) || { x: r.x, target: 0, done: 0, now: r.now }; o.target += r.target; o.done += r.done; by.set(r.x.start, o); }
  const runs = [...by.values()].map(r => ({ ...r, mark: r.done >= r.target ? 'kept' : r.now ? 'now' : 'miss' })), past = runs.filter(r => !r.now);
  return { every, runs, now: runs.find(r => r.now), over: past.length, kept: past.filter(r => r.mark === 'kept').length };
}
/* 이번 주에 돌아볼 것이 있는 목표인지. 분기에 한 번 하는 목표에게 매주 잘된 점을 묻지 않는다.
   그 주에 기록이 있거나 기간이 곧 끝날 때만 묻는다. */
export function weekly(c, g, ws) {
  if (g.form === 'limit' || g.form === 'dir' || shows(g, 'week')) return true;
  const we = D.add(ws, 6), acts = c.actions.get(g.id).filter(a => a.active), inWeek = d => d && d >= ws && d <= we;
  if (acts.some(a => !P.isSpan(P.nextPlan(a, we)))) return true;
  if (c.logs.get(g.id).some(l => inWeek(l.date)) || [...c.steps.get(g.id), ...c.parts.get(g.id)].some(x => inWeek(x.done_on))) return true;
  const d = D.min(D.max(ws, g.start), g.end);
  return acts.some(a => P.spanOf(c, a, g, d)?.soon) || inWeek(at(g, topOf(g), d).end);
}

// 지난 몇 주 동안 계획한 횟수 가운데 실제로 한 비율
export function rate(c, goals, today, weeks = 4) {
  let t = 0, n = 0;
  for (let i = 1; i <= weeks; i++) {
    const ws = D.add(D.weekStart(today), -7 * i);
    for (const g of goals) for (const a of c.actions.get(g.id)) { const x = P.weekTarget(a, g, ws); t += x; n += Math.min(x, P.weekDone(c, a, ws)); }
  }
  return t ? { planned: t, done: n, rate: n / t } : null;
}

// 기간 하나(연, 분기, 월, 주, 일)의 몫과 한 만큼. 어느 화면에서나 같은 계산을 쓴다.
// pct가 null이면 아직 잴 것이 없는 기간이다.
export function describe(c, g, p, today) {
  const cf = g.config, own = manual(c, g, p), { k, unit } = unitOf(g, p.level), begun = p.start <= today, past = p.end < today;
  const parts = partsIn(c, g, p), steps = c.steps.get(g.id).filter(x => p.level === 'year' || (p.level === topOf(g) && x.due && at(g, p.level, x.due).start === p.start));
  const o = { ...p, own: !!own || c.actions.get(g.id).some(a => a.active && P.adjusts(a).some(x => x.level === p.level && p.start <= x.from && x.from <= p.end && x.to >= p.end)), pct: null, value: null, text: '', sub: '', ok: false, unit, parts, steps, items: { n: parts.length + steps.length, done: [...parts, ...steps].filter(x => x.done_on).length } };
  o.vary = p.level === 'day' && P.varies(c, g); // 이 목표의 하루 목표는 행동 안에 담긴 내용이다
  const n = v => P.num(Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10);
  // 분기에 한 번 하는 일을 한 달이나 한 주의 몫으로 쪼개지 않는다.
  const acts = c.actions.get(g.id), longer = a => { const q = P.planAt(a, D.max(p.start, g.start)); return q && P.isSpan(q) && LEVELS.indexOf(q.every) < LEVELS.indexOf(p.level); };
  const plan = acts.filter(a => !longer(a)).reduce((x, a) => x + P.timesOf(a, g, p.start, p.end, true), 0), slow = acts.some(a => a.active && longer(a)), times = Math.ceil(plan - 1e-9), did = acts.reduce((x, a) => x + P.count(c, a, p.start, p.end), 0);
  if (g.form === 'sum') {
    const now = p.level === 'day' && p.start === today && P.dayItems(c, today).find(i => i.goal.id === g.id && i.kind === 'due'), t = now ? now.amount.base / P.ratio(g) : quota(c, g, p, today), v = doneIn(c, g, p.start, p.end); o.value = t == null ? null : t * k; o.done = v * k;
    o.text = t == null ? `${n(v * k)}${unit}` : begun ? `${n(v * k)} / ${n(t * k)}${unit}` : `${n(t * k)}${unit}`; o.pct = t == null ? (v > 0 ? 1 : null) : t > 0 ? Math.min(1, v / t) : v > 0 ? 1 : null; o.ok = v > 0 && (t == null || v >= t - 1e-9);
    o.sub = past && t == null && v ? '채운 양' : ''; if (!t && !v) o.text = p.level === 'day' ? '쉬는 날' : past ? '기록 없음' : '정한 날 없음';
  } else if (g.form === 'reach') {
    const t = pointAt(g, p.end, c), m = lastMeasure(c, g, p.end), hit = m && m.date >= p.start && m.date > g.start ? m : null, base = p.level === 'year' ? cf.from : pointAt(g, D.add(p.start, -1), c), up = cf.to >= cf.from;
    o.value = t; o.text = `${P.num(t)}${unit}`; o.sub = hit ? `기록 ${P.num(hit.amount)}${unit}` : ''; o.ok = !!hit && (up ? hit.amount >= t : hit.amount <= t); o.pct = hit ? (t === base ? +o.ok : Math.max(0, Math.min(1, (hit.amount - base) / (t - base)))) : null;
    if (p.level === 'day') { o.text = times ? `${did}/${times}번` : slow ? '정한 날 없음' : '쉬는 날'; o.pct = times ? Math.min(1, did / times) : null; o.ok = !!times && did >= times; }
  } else if (g.form === 'limit') {
    const a = allowAt(g, p.level === 'week' ? p.start : p.end, c), x = slips(c, g, p.start, p.end), weeks = periodsOf(g, 'week').filter(w => w.start >= p.start && w.start <= D.min(p.end, today)), good = weeks.filter(w => slips(c, g, w.start, w.end) <= allowAt(g, w.start, c)).length;
    o.value = a; o.text = p.level === 'day' ? (begun ? `${x}번 함` : '') : p.level === 'week' && begun ? `${x} / ${a}번까지` : p.level === 'year' ? `주 ${cf.allow}번 → ${cf.allowEnd}번` : `주 ${a}번까지`; o.sub = begun && p.level !== 'week' && p.level !== 'day' ? `모두 ${x}번` : '';
    o.pct = p.level === 'week' ? (begun ? +(x <= a) : null) : weeks.length ? good / weeks.length : null; if (p.level === 'day') o.pct = null; o.ok = begun && o.pct === 1;
  } else if (g.form === 'keep') {
    const m = measures(c, g).filter(l => l.date >= p.start && l.date <= p.end), good = m.filter(l => inRange(g, l.amount)).length;
    o.text = p.level === 'day' ? (m.length ? `${P.num(m.at(-1).amount)}${unit}` : '') : rangeText(g); o.sub = m.length && p.level !== 'day' ? `${m.length}번 확인, ${good}번 범위 안` : ''; o.pct = m.length ? good / m.length : null; o.ok = m.length > 0 && good === m.length;
  } else if (g.form === 'habit') {
    const a = acts.find(x => x.active), q = a && P.planAt(a, D.max(p.start, g.start)); if (q?.base) o.sub = `한 번에 ${P.num(q.base)}${q.unit}`;
    o.value = times; o.text = !acts.some(a => a.active) ? '행동 정하기' : !times && slow ? (did ? `${did}번 함` : '정한 날 없음') : !times && !did ? '쉬는 날' : begun ? `${did} / ${Math.max(times, 0)}번` : `${times}번`; o.pct = times ? Math.min(1, did / times) : null; o.ok = !!times && did >= times;
  } else {
    const list = o.vary && times ? [] : [...steps, ...parts], name = { done: '단계', find: '시도', dir: '약속' }[g.form];
    if (list.length) { o.pct = list.reduce((x, y) => x + frac(c, y), 0) / list.length; o.text = `${o.items.done} / ${list.length}${steps.length && !parts.length ? ` ${name}` : '개 마침'}`; o.ok = o.pct === 1; }
    else if (times) { o.pct = Math.min(1, did / times); o.text = begun ? `${did} / ${times}번` : `${times}번`; o.sub = acts.find(a => a.active)?.title || ''; o.ok = did >= times; }
    else o.text = slow ? (did ? `${did}번 함` : '정한 날 없음') : p.level === 'day' ? '쉬는 날' : g.form === 'dir' ? '약속 정하기' : '비어 있음';
  }
  if (o.pct == null && o.items.n) { o.pct = [...steps, ...parts].reduce((x, y) => x + frac(c, y), 0) / o.items.n; }
  return o;
}
export function route(c, g, today) {
  const cur = at(g, laneOf(g), today);
  return segments(g).map(p => ({ ...describe(c, g, p, today), state: p.end < cur.start ? 'past' : p === cur ? 'now' : 'next', now: p === cur }));
}

// 성취율: 지금까지 해냈어야 할 몫 가운데 실제로 해낸 비율. 여덟 형식을 같은 뜻으로 견줄 수 있다.
// 아직 견줄 것이 없으면 null이다.
export function score(c, g, today) {
  const cap = v => Math.max(0, Math.min(1, v)), steps = c.steps.get(g.id), cf = g.config, yes = D.add(today, -1);
  if (today < g.start) return null;
  if (g.form === 'sum') { const e = expectedSum(c, g, yes), v = doneIn(c, g, g.start, today); return e > 0 ? cap(v / e) : v > 0 ? 1 : null; }
  if (g.form === 'reach') { const m = lastMeasure(c, g, today); if (!m || m.date <= g.start) return null; const e = pointAt(g, m.date, c) - cf.from, v = m.amount - cf.from; return e ? cap(v / e) : null; }
  if (['done', 'find', 'dir'].includes(g.form)) { const l = steps.filter(x => x.done_on || (x.due && x.due < today)); return l.length ? l.reduce((n, x) => n + frac(c, x), 0) / l.length : null; }
  if (g.form === 'keep') { const m = measures(c, g).filter(l => l.date <= today); return m.length ? m.filter(l => inRange(g, l.amount)).length / m.length : null; }
  let t = 0, n = 0;
  for (let ws = D.weekStart(g.start); ws <= today && ws <= g.end; ws = D.add(ws, 7)) {
    if (g.form === 'limit') { const d = D.max(ws, g.start), ok = slips(c, g, ws, D.add(ws, 6)) <= allowAt(g, d, c); if (P.inGoal(g, d) && (!ok || D.add(ws, 6) < today)) { t++; if (ok) n++; } continue; }
    for (const a of c.actions.get(g.id)) { const done = P.weekDone(c, a, ws), all = P.weekTarget(a, g, ws), x = D.add(ws, 6) < today ? all : Math.max(ws <= yes ? P.targetSoFar(a, g, ws, yes) : 0, Math.min(all, done)); t += x; n += Math.min(x, done); }
  }
  // 긴 주기는 끝난 기간만 못 한 것으로 세고, 진행 중인 기간은 한 만큼만 센다.
  if (g.form === 'habit') for (const a of c.actions.get(g.id)) for (const r of P.spanRuns(c, a, g, today)) { t += r.now ? r.done : r.target; n += r.done; }
  return t ? n / t : null;
}
export function overall(c, goals, today) { const s = goals.map(g => score(c, g, today)).filter(x => x != null); return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null; }
// 끝이 있는 목표가 오늘 어디까지 와 있어야 하는지. 막대의 표시선으로 쓴다.
export function expectedPct(c, g, today) {
  const cf = g.config; if (today < g.start) return null;
  if (g.form === 'sum') return Math.min(1, ((cf.already || 0) + expectedSum(c, g, D.add(today, -1))) / cf.total);
  if (g.form === 'reach') return cf.to === cf.from ? 1 : (pointAt(g, today, c) - cf.from) / (cf.to - cf.from);
  if (g.form === 'done' || g.form === 'find') { const s = c.steps.get(g.id); return s.length ? s.filter(x => x.due && x.due < today).length / s.length : null; }
  return null;
}
export const LAMP = { good: '순조로움', slow: '조금 부족', fix: '손볼 때', new: '시작 단계' };
export const lamp = s => (s == null ? 'new' : s >= 0.85 ? 'good' : s >= 0.6 ? 'slow' : 'fix');
export const rangeText = g => { const { low, high, unit } = g.config; return low != null && high != null ? `${P.num(low)}에서 ${P.num(high)}${unit} 사이` : low != null ? `${P.num(low)}${unit} 이상` : `${P.num(high)}${unit} 이하`; };

// 목표 카드에 보일 진행 상태. pct가 null이면 완료율로 재지 않는 목표다.
export function progress(c, g, today) {
  const cf = g.config, u = cf.unit || '', begun = today >= g.start;
  const o = { pct: null, big: '', text: '', tone: 'plain' };
  if (g.form === 'reach') {
    const m = lastMeasure(c, g, today), v = m ? m.amount : cf.from, want = pointAt(g, today, c), up = cf.to >= cf.from;
    o.pct = cf.to === cf.from ? 1 : Math.max(0, Math.min(1, (v - cf.from) / (cf.to - cf.from)));
    o.big = `${P.num(v)}${u}`; const good = up ? v >= want : v <= want;
    o.text = o.pct >= 1 ? '목표한 수준에 닿았습니다' : !m || D.span(g.start, today) < 14 ? `${P.num(cf.to)}${u}까지 갑니다` : good ? `오늘 예정한 ${P.num(want)}${u}보다 앞서 있습니다` : `오늘 예정은 ${P.num(want)}${u}입니다. 다음 확인 때 다시 봅니다`;
    o.tone = o.pct >= 1 || (m && good) ? 'good' : m && D.span(g.start, today) >= 14 ? 'watch' : 'plain';
  } else if (g.form === 'sum') {
    const v = P.sumDone(c, g, today), want = (cf.already || 0) + expectedSum(c, g, D.add(today, -1));
    o.pct = Math.min(1, v / cf.total); o.big = `${P.num(r1(v))}${u}`;
    const gap = v - want, slack = cf.total * 0.03, left = Math.max(0, cf.total - v);
    o.text = !left ? '목표한 양을 모두 채웠습니다' : gap < -slack ? `${P.num(r1(left))}${u} 남았습니다. 남은 기간에 맞춰 다시 나눴습니다` : gap > slack ? `예정보다 ${P.num(r1(gap))}${u} 앞서 있습니다` : `${P.num(r1(left))}${u} 남았습니다`;
    o.tone = !left || gap >= -slack && begun && v > (cf.already || 0) ? 'good' : gap < -slack ? 'watch' : 'plain';
  } else if (g.form === 'done' || g.form === 'find') {
    const s = c.steps.get(g.id), k = s.filter(x => x.done_on).length, next = s.find(x => !x.done_on), late = next?.due && next.due < today;
    o.pct = s.length ? s.reduce((n, x) => n + frac(c, x), 0) / s.length : 0; o.big = `${k}/${s.length}${g.form === 'done' ? '단계' : '번 시도'}`;
    o.text = !s.length ? '첫 단계를 정해 주세요' : next ? `다음: ${next.title}` : g.form === 'done' ? '모든 단계를 마쳤습니다' : '이제 답을 정할 차례입니다';
    o.tone = !next && s.length ? 'good' : late ? 'watch' : k ? 'good' : 'plain';
  } else if (g.form === 'habit' && longOnly(c, g, today)) {
    const h = cycleRuns(c, g, today), r = h.now, name = P.CYCLE[h.every], unit = { month: '달', quarter: '분기', year: '기간' }[h.every];
    o.big = r ? `${name} ${r.done}/${r.target}` : begun ? '기간 끝' : '곧 시작'; o.weeks = h.runs; o.ratio = r ? r.done / r.target : 0;
    o.text = r && r.done >= r.target ? `${name}에 할 일을 마쳤습니다` : r ? `${D.fmt(r.x.end)}까지 하면 됩니다${h.over ? `. 지난 ${unit} ${h.over}번 가운데 ${h.kept}번 지켰습니다` : ''}` : `${D.fmt(g.start)}부터 시작합니다`;
    o.tone = h.over && h.kept / h.over < 0.5 ? 'watch' : h.kept || r?.done ? 'good' : 'plain';
  } else if (g.form === 'habit') {
    const h = habitWeeks(c, g, today), w = h.weeks.at(-1);
    o.big = w ? `이번 주 ${w.done}/${w.target}` : '곧 시작'; o.weeks = h.weeks; o.ratio = w ? Math.min(1, w.done / w.target) : 0;
    o.text = h.over ? `지난 ${h.over}주 가운데 ${h.kept}주를 지켰습니다` : '첫 주를 채우는 중입니다';
    o.tone = h.over && h.kept / h.over < 0.5 ? 'watch' : h.kept || (w && w.done) ? 'good' : 'plain';
  } else if (g.form === 'limit') {
    const ws = D.weekStart(today), a = allowAt(g, today, c), n = slips(c, g, ws, today);
    o.big = `이번 주 ${n}/${a}번`; o.used = n; o.allow = a; o.ratio = a ? Math.min(1, n / a) : n ? 1 : 0; o.text = n > a ? '정한 횟수를 넘었습니다. 다음 주는 다시 0번에서 시작합니다' : n === a ? '이번 주에 허용한 횟수를 다 썼습니다' : `이번 주에 ${a - n}번 남았습니다`; o.tone = n > a ? 'watch' : 'good';
  } else if (g.form === 'keep') {
    const m = lastMeasure(c, g, today); o.last = m;
    o.big = m ? `${P.num(m.amount)}${u}` : '확인 전'; const ok = m && inRange(g, m.amount);
    o.text = !m ? `${rangeText(g)}를 지킵니다` : ok ? '괜찮은 범위 안에 있습니다' : `범위를 벗어났습니다${cf.fix ? `. 할 일: ${cf.fix}` : ''}`; o.tone = !m ? 'plain' : ok ? 'good' : 'watch';
  } else {
    const s = c.steps.get(g.id), k = s.filter(x => x.done_on).length, now = s.find(x => !x.done_on && x.due >= today);
    o.big = `지킨 약속 ${k}개`; o.text = now ? `이번 약속: ${now.title}` : '이번 주 약속을 정해 주세요'; o.tone = k ? 'good' : 'plain';
  }
  return o;
}
export const headline = g => {
  const { unit: u = '' } = g.config, cf = g.config;
  return { reach: `${P.num(cf.from)}${u}에서 ${P.num(cf.to)}${u}까지`, sum: `모두 ${P.num(cf.total)}${u}`, done: '단계를 모두 마치기', habit: '정한 횟수 채우기',
    limit: `한 주에 ${cf.allow}번에서 ${cf.allowEnd}번으로`, keep: g.form === 'keep' ? rangeText(g) : '', dir: '매주 약속 하나 지키기', find: cf.question || '작은 시도로 답 찾기' }[g.form] || FORMS[g.form].name;
};

// 오늘 볼 중간 목표. 오늘 것, 이번 주 것, 지난 기간에 마치지 못한 것으로 나눈다.
// 월이나 분기까지만 나눈 목표는 주와 일이 없으므로 이번 달 것과 이번 분기 것을 보여 준다.
export function dayParts(c, d) {
  const o = { day: [], week: [], month: [], quarter: [], late: [] }, ws = D.weekStart(d);
  for (const g of P.activeGoals(c)) if (P.inGoal(g, d)) for (const x of c.parts.get(g.id)) {
    const e = { goal: g, part: x };
    if (x.level === 'day') { if (x.start === d) o.day.push(e); else if (!x.done_on && x.start < d && x.start >= D.add(d, -14)) o.late.push(e); }
    if (x.level === 'week') { const w = D.weekStart(x.start); if (w === ws) o.week.push(e); else if (!x.done_on && w < ws && w >= D.add(ws, -21)) o.late.push(e); }
    if ((x.level === 'month' || x.level === 'quarter') && x.level === lastOf(g)) { const p = at(g, x.level, x.start), cur = at(g, x.level, d); if (p === cur) o[x.level].push(e); else if (!x.done_on && p.end === D.add(cur.start, -1)) o.late.push(e); }
  }
  return o;
}
// 오늘 함께 챙길 단계와 약속
export function daySteps(c, d) {
  const out = [], end = D.add(D.weekStart(d), 6);
  for (const g of P.activeGoals(c)) {
    if (!P.inGoal(g, d)) continue;
    const s = c.steps.get(g.id), doneToday = s.filter(x => x.done_on === d);
    doneToday.forEach(x => out.push({ goal: g, step: x, done: true }));
    const next = s.find(x => !x.done_on);
    if (next && (g.form !== 'dir' || (next.due && next.due <= D.add(end, 7)))) out.push({ goal: g, step: next, done: false, late: !!next.due && next.due < d, soon: !!next.due && next.due <= end });
    else if (g.form === 'dir' && !next && !doneToday.length) out.push({ goal: g, step: null });
  }
  return out;
}
