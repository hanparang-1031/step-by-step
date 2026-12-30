// 하루의 할 일, 한 일, 오늘이 아니어도 되는 일을 한 가지 모양의 목록으로 정리한다. 화면은 이 순서 그대로 그린다.
import * as P from './plan.js';
import * as G from './progress.js';
import { NOW_NAME } from './periods.js';

const act = i => ({ kind: 'act', id: i.action.id, goal: i.goal, item: i, done: !!i.log, group: i.span ? `${P.CYCLE[i.span.every]} 안에 할 일` : i.kind === 'missed' ? '놓쳤지만 아직 할 수 있는 일' : '이번 주 안에 할 일' });
const part = (goal, x, late = false) => ({ kind: 'part', id: x.id, goal, part: x, done: !!x.done_on, late, group: late ? '지난 기간에 남은 목표' : `${NOW_NAME[x.level]} 중간 목표` });
const step = (goal, x) => ({ kind: 'step', id: x.id, goal, step: x, done: !!x.done_on, group: '다음 단계와 약속' });

export function dayPlan(c, d, today) {
  const future = d > today, s = P.dayScore(c, d), of = x => c.goal.get(x.goal_id);
  const mine = [...s.items.map(act), ...s.parts.map(x => part(of(x), x)), ...s.steps.map(x => step(of(x), x))], todo = mine.filter(e => !e.done), did = mine.filter(e => e.done);
  const later = future ? [] : P.dayItems(c, d).filter(i => i.kind !== 'due' && !i.log && !s.items.some(x => x.key === i.key)).map(i => act(P.varies(c, i.goal) && !s.items.some(x => x.goal === i.goal) ? { ...i, inner: [] } : i));
  // 카드가 있는 목표의 중간 목표와 단계는 그 카드를 누르면 나온다. 여기에는 카드가 없는 목표의 것만 둔다.
  const shown = new Set([...mine, ...later].map(e => e.goal.id)), bare = g => !shown.has(g.id), m = G.dayParts(c, d);
  for (const k of ['week', 'month', 'quarter']) for (const x of m[k]) if (!x.part.done_on && bare(x.goal)) later.push(part(x.goal, x.part));
  if (d === today) for (const x of m.late) if (bare(x.goal)) later.push(part(x.goal, x.part, true));
  for (const x of G.daySteps(c, d)) if (!x.done && bare(x.goal)) later.push(x.step ? step(x.goal, x.step) : { kind: 'promise', id: x.goal.id, goal: x.goal, done: false, group: '다음 단계와 약속' });
  if (!future) for (const goal of P.activeGoals(c)) {
    if (!P.inGoal(goal, d)) continue;
    if (goal.form === 'limit') later.push({ kind: 'limit', id: goal.id, goal, done: false, group: '줄이는 목표' });
    if (G.checkDue(c, goal, d)) later.push({ kind: 'check', id: goal.id, goal, done: false, group: '수치 확인' });
  }
  return { todo, did, later };
}
// 창을 열어 둔 채 기록이 바뀌어도 같은 카드를 다시 찾는다. 목록에서 빠졌으면 그 줄을 직접 만든다.
export function entryOf(c, d, today, kind, id) {
  const p = dayPlan(c, d, today), e = [...p.todo, ...p.did, ...p.later].find(x => x.kind === kind && x.id === id); if (e) return e;
  if (kind === 'part') { const x = c.state.parts.find(y => y.id === id); return x && part(c.goal.get(x.goal_id), x); }
  if (kind === 'step') { const x = c.state.steps.find(y => y.id === id); return x && step(c.goal.get(x.goal_id), x); }
  if (kind === 'act') { const a = c.state.actions.find(y => y.id === id), g = a && c.goal.get(a.goal_id), q = g && P.nextPlan(a, d); return q && act({ key: id, goal: g, action: a, plan: q, log: null, kind: 'open', span: null, target: 0, done: 0, amount: P.amountFor(c, g, a, q, d) }); }
  return null;
}
