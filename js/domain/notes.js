// 목표별 메모. 매일 남긴 느낌과 이유, 한 줄 메모, 매주 돌아본 내용을 다룬다.
import * as D from '../core/dates.js';

export const FEELS = [['easy', '쉬웠다'], ['right', '알맞았다'], ['hard', '버거웠다']];
export const WHYS = [['time', '시간이 없었다'], ['tired', '피곤했다'], ['forgot', '잊었다'], ['mood', '하기 싫었다']];
export const MOODS = [['good', '잘 보낸 하루'], ['ok', '무난한 하루'], ['hard', '힘든 하루']];
export const ASKS = ['기억에 남은 것은?', '새로 알게 된 것은?', '몸 상태는 어땠나?', '다음에는 무엇을 바꿀까?'];
export const nameOf = (list, k) => list.find(x => x[0] === k)?.[1] || '';

// 이름이 날짜와 행동(또는 목표)으로 정해지므로 같은 날에 두 줄이 생기지 않는다.
export const dayId = (date, g, actionId) => (actionId ? `${date}_${actionId}` : `${date}_n_${g.id}`);
export const weekId = (ws, g) => `${ws}_w_${g.id}`;

/* 느낌은 한 날에만, 막은 이유는 쉰 날에만 뜻이 있다. 기록을 바꾸면 맞지 않는 답은 보이지 않고 세지도 않는다. */
export function bodyOf(c, n) {
  if (!n) return {};
  if (n.kind !== 'day') return n.body;
  const kind = n.action_id && c.byAction.get(n.action_id)?.get(n.date)?.kind, { feel, why, ...rest } = n.body;
  return { ...rest, ...(feel && kind === 'do' && { feel }), ...(why && kind === 'skip' && { why }) };
}
const filled = b => Object.keys(b).some(k => k !== 'ask');
// 바꾼 칸만 합쳐 저장할 변경을 만든다. 모두 비면 줄을 지운다.
export function noteOps(c, { id, goal_id, action_id = null, kind, date }, patch) {
  const old = c.note.get(id), body = { ...old?.body, ...patch };
  for (const k of Object.keys(body)) { if (typeof body[k] === 'string') body[k] = body[k].trim(); if (!body[k]) delete body[k]; }
  if (!body.answer) delete body.ask;
  if (JSON.stringify(body) === JSON.stringify(old?.body || {})) return [];
  if (!filled(body)) return old ? [{ op: 'del', table: 'notes', id }] : [];
  return [{ op: 'put', table: 'notes', row: { id, goal_id, action_id, kind, date, body, created: old?.created || new Date().toISOString() } }];
}
// 최근 것부터. 한 주 돌아보기는 그 주에 남긴 메모 위에 놓는다. 보여 줄 내용이 없는 줄은 뺀다.
export const listOf = (c, g) => c.notes.get(g.id).map(n => ({ n, b: bodyOf(c, n) })).filter(x => filled(x.b)).reverse().sort((x, y) => (place(x.n) < place(y.n) ? 1 : place(x.n) > place(y.n) ? -1 : 0));
const place = n => (n.kind === 'week' ? `${D.add(n.date, 6)}~` : n.date);
export function tally(c, g, from, to) {
  const feel = {}, why = {}, memos = [];
  for (const n of c.notes.get(g.id)) {
    if (n.kind !== 'day' || n.date < from || n.date > to) continue;
    const b = bodyOf(c, n); if (b.feel) feel[b.feel] = (feel[b.feel] || 0) + 1; if (b.why) why[b.why] = (why[b.why] || 0) + 1;
    if (b.memo || b.answer) memos.push({ n, b });
  }
  const felt = Object.values(feel).reduce((x, y) => x + y, 0), top = Object.entries(why).sort((x, y) => y[1] - x[1])[0];
  const text = [FEELS.filter(([k]) => feel[k]).map(([k, t]) => `${t} ${feel[k]}번`).join(', '), top && `가장 잦은 이유: ${nameOf(WHYS, top[0])} ${top[1]}번`].filter(Boolean).join('. ');
  return { feel, why, memos, felt, text };
}
export const weekNote = (c, g, date) => c.note.get(weekId(D.weekStart(date), g))?.body || {};
