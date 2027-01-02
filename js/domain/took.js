// 실제로 한 시각과 걸린 시간. 마친 시각은 체크한 때에서, 걸린 시간은 기록한 양이나 계획에서 가져오고, 고친 것만 따로 저장한다.
// settings 표에 기록마다 한 줄(took-기록)로 둔다. value { end: '21:10' 마친 시각, mins: 45 걸린 시간(분) }. 없는 칸은 저절로 정한 값을 따른다.
import { put, del } from './build.js';
import { isTime, toMinutes } from './units.js';

const LAST = 1439, pad = n => String(n).padStart(2, '0');
export const clock = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const minute = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export const tookId = logId => `took-${logId}`;
// 체크한 때. 지난 날을 나중에 체크했으면 한 시각을 알 수 없으므로 비운다.
export function checkedAt(log) {
  if (!/T\d\d:/.test(log.created || '')) return null; const x = new Date(log.created); if (Number.isNaN(+x)) return null;
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` === log.date ? clock(x.getHours() * 60 + x.getMinutes()) : null;
}
export const byAmount = log => isTime(log.unit) && log.amount > 0; // 분이나 시간으로 재는 일은 한 양이 곧 걸린 시간이다
export function actual(c, log, usual) {
  const s = c.took.get(log.id) || {}, mins = Math.max(1, Math.min(1440, byAmount(log) ? toMinutes(log.amount, log.unit) : s.mins || usual)), end = s.end || checkedAt(log);
  return { end, mins, from: end ? clock(Math.max(0, minute(end) - mins)) : null };
}
const write = (c, log, patch) => put('settings', { id: tookId(log.id), value: { ...c.took.get(log.id), ...patch } });
export const setEnd = (c, log, end) => [write(c, log, { end })];
export function setMins(c, log, mins) {
  if (!byAmount(log)) return [write(c, log, { mins })];
  const amount = log.unit === '시간' ? Math.round(mins / 60 * 100) / 100 : mins; return [put('logs', { ...log, amount, level: log.level === 'swap' ? 'swap' : 'custom' })];
}
// 시간표에서 끌어 옮기기: 시작 시각을 받아 마친 시각으로 바꾼다.
export const moveTo = (c, log, from, mins) => setEnd(c, log, clock(Math.min(LAST, minute(from) + mins)));
export const forget = (c, logId) => (c.took.has(logId) ? [del('settings', tookId(logId))] : []);
