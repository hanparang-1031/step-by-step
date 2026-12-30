// 실행 기록판의 계산. 하루에 목표마다 무엇을 했는지 한 가지 표시로 정리한다.
import * as D from '../core/dates.js';
import * as P from './plan.js';

// 표시의 뜻. 화면의 설명과 그림이 모두 이 이름을 쓴다.
export const MARKS = { d: '했음', p: '일부만 함', s: '대신 했음', n: '못 한 날', r: '쉼', w: '줄이는 일을 한 날', t: '예정', z: '정한 일 없음', f: '기간 아님' };
const DID = ['d', 'p', 's'], cache = new WeakMap();

const lineOf = (i, d, today) => {
  const l = i.log, name = i.action.title;
  if (!l) return `${name}: ${d >= today ? '아직 기록 전' : '기록 없음'}`;
  if (l.kind === 'skip') return `${name}: 쉼`;
  return P.isSwap(l) ? `${name} 대신 ${P.swapText(l)}` : `${name}${l.amount ? ` ${P.logAmount(i.goal, l)}` : ''}: 했음`;
};
function markOf(c, g, score, d, today) {
  if (d > today || !P.inGoal(g, d)) return { k: 'f', lines: [] };
  const items = score.items.filter(i => i.goal.id === g.id), parts = score.parts.filter(x => x.goal_id === g.id), logs = c.logs.get(g.id).filter(l => l.date === d && !l.action_id);
  const extra = [
    ...items.flatMap(i => i.inner || []).filter(x => x.done_on === d).map(x => `${x.title}: 마침`),
    ...logs.filter(l => l.kind === 'measure').map(l => `수치 ${P.num(l.amount)}${g.config.unit || ''} 기록`),
    ...logs.filter(l => l.kind === 'do').map(l => `따로 더함 ${P.num(l.amount)}${P.dayUnit(g)}`),
    ...c.steps.get(g.id).filter(x => x.done_on === d).map(x => `${x.title}: 마침`),
  ];
  const slips = logs.filter(l => l.kind === 'slip').length, lines = [...items.map(i => lineOf(i, d, today)), ...parts.map(x => `${x.title}: ${x.done_on ? '마침' : d >= today ? '아직 마치기 전' : '마치지 못함'}`), ...extra, ...(slips ? [`${slips}번 했음`] : [])];
  const todo = items.filter(i => i.log?.kind !== 'skip'), total = todo.length + parts.length, did = todo.filter(i => i.log).length + parts.filter(x => x.done_on).length;
  let k = 'z';
  if (total && did === total) k = !parts.length && todo.every(i => P.isSwap(i.log)) ? 's' : 'd';
  else if (did || (total && extra.length)) k = 'p';
  else if (total) k = d === today ? 't' : 'n';
  else if (extra.length) k = 'd';
  else if (slips) k = 'w';
  else if (items.length) k = 'r';
  return { k, lines };
}
// 하루치 표시를 목표 id로 찾는다. 상태가 바뀌면 c도 새로 만들어지므로 그동안은 다시 계산하지 않는다.
export function marks(c, d, today) {
  let days = cache.get(c); if (!days) cache.set(c, days = new Map());
  const key = `${d}|${today}`; if (days.has(key)) return days.get(key);
  const score = d > today ? { items: [], parts: [] } : P.dayScore(c, d), out = new Map(P.activeGoals(c).map(g => [g.id, markOf(c, g, score, d, today)]));
  days.set(key, out); return out;
}
export function tally(c, g, from, to, today) {
  const n = { did: 0, missed: 0, slips: 0 };
  for (const d of D.range(from, D.min(to, today))) { const { k } = marks(c, d, today).get(g.id); if (DID.includes(k)) n.did++; else if (k === 'n') n.missed++; else if (k === 'w') n.slips++; }
  return n;
}
export const tallyText = (n, g) => (g.form === 'limit' ? `한 날 ${n.slips}일` : `실행 ${n.did}일${n.missed ? `, 못 한 날 ${n.missed}일` : ''}`);
