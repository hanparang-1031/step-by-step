// 두 기기의 기록을 한 줄씩 견주어 합친다. 화면, 인터넷, 저장 방법은 모른다.
// 줄마다 고친 시각(t)을 붙이고, 같은 줄을 둘 다 고쳤으면 나중 것을 남긴다. 지운 줄은 row가 null인 채로 남겨 다른 기기에도 지워지게 한다.
// 목표와 행동은 예외로 지운 쪽이 이긴다. 지운 줄 모르고 고친 것 때문에 기록 없는 빈 목표가 되살아나지 않게 한다.
// 지운 것을 알고 되돌렸으면 z에 지운 시각을 적어 살아남게 한다.
export const ORDER = ['goals', 'actions', 'steps', 'targets', 'parts', 'reviews', 'settings', 'logs', 'notes'];
const OWN = new Set(['look', 'notify']); // 기기마다 따로 두는 설정
const monthly = new Set(['logs', 'notes']); // 계속 쌓이는 표는 달마다 파일을 나눈다
const tidy = v => (Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, tidy(v[k])])) : v);
export const text = v => JSON.stringify(tidy(v));
export const split = key => { const i = key.indexOf('/'); return [key.slice(0, i), key.slice(i + 1)]; };
const fileOf = (table, row) => (monthly.has(table) ? `records/${table}-${row.date.slice(0, 7)}.json` : `records/${table}.json`);
export function rowsOf(state) {
  const out = new Map();
  for (const t of ORDER) for (const r of state[t]) if (t !== 'settings' || !OWN.has(r.id)) out.set(`${t}/${r.id}`, r);
  return out;
}

/* 지난번에 맞춘 뒤로 이 기기에서 바뀐 줄에 시각을 붙인다. gone은 사라진 줄이다. d: 아직 올리지 않음, h: 이 기기에 넣지 못해 미뤄 둔 줄 */
export function changed(entries, state, now) {
  const rows = rowsOf(state), put = [], gone = [];
  for (const [key, row] of rows) { const e = entries[key]; if (e?.row === row) continue; if (e?.row && text(e.row) === text(row)) e.row = row; else put.push([key, { t: Math.max(now, (e?.t || 0) + 1), f: e?.f || fileOf(split(key)[0], row), row, d: 1, ...(e && !e.row ? { z: e.t } : e?.z && { z: e.z }) }]); }
  for (const key in entries) if (entries[key].row && !entries[key].h && !rows.has(key)) gone.push(key);
  return { put, gone };
}
export const drop = (e, now) => ({ t: Math.max(now, e.t + 1), f: e.f, row: null, d: 1 });
/* 한꺼번에 많이 사라졌다면 지운 것이 아니라 파일을 잃은 것일 수 있다. 지운 목표에 딸린 줄은 세지 않는다. */
export function suspicious(entries, gone) {
  const lost = new Set(gone), under = r => r && (lost.has(`goals/${r.goal_id}`) || lost.has(`actions/${r.action_id}`)), goals = gone.filter(k => k.startsWith('goals/')).length;
  return goals > 1 || gone.filter(k => !k.startsWith('goals/') && !under(entries[k].row)).length > 20;
}

const newer = (a, b, strict) => {
  if (strict && !a.row !== !b.row) { const dead = a.row ? b : a, live = a.row ? a : b; return ((live.z || 0) >= dead.t ? live : dead) === a; }
  return a.t !== b.t ? a.t > b.t : text(a.row) > text(b.row);
};
/* 받은 줄을 합친다. 이 기기의 것이 더 새것이면 올릴 것으로 표시한다. */
export function take(entries, remote) {
  for (const key in remote) {
    const [table] = split(key), r = remote[key], e = entries[key];
    if (!ORDER.includes(table)) continue;
    const strict = table === 'goals' || table === 'actions';
    if (!e || newer(r, e, strict)) entries[key] = { t: r.t, f: r.f, row: r.row, ...(r.z && { z: r.z }) };
    else { e.f = r.f; if (newer(e, r, strict)) e.d = 1; else delete e.d; }
  }
}
/* 지운 목표나 행동에 딸린 줄은 함께 지운다. 다른 기기가 그 사이에 더한 기록도 마찬가지다. */
export function cascade(entries) {
  const dead = k => entries[k] && !entries[k].row;
  for (const step of [['actions', 'steps', 'targets', 'parts', 'logs', 'notes'], ['logs', 'notes']]) for (const key in entries) {
    const e = entries[key], [table] = split(key); if (!e.row || !step.includes(table)) continue;
    const by = [`goals/${e.row.goal_id}`, `actions/${e.row.action_id}`].find(dead); if (by) entries[key] = drop(e, entries[by].t);
  }
  // 같은 주의 돌아보기를 두 기기에서 따로 적었으면 나중 것을 남기고, 비어 있는 칸은 먼저 것으로 채운다.
  const weeks = new Map();
  for (const key of Object.keys(entries).filter(k => k.startsWith('reviews/') && entries[k].row).sort((a, b) => entries[b].t - entries[a].t || (a < b ? -1 : 1))) {
    const e = entries[key], first = weeks.get(e.row.week); if (!first) { weeks.set(e.row.week, key); continue; }
    const top = entries[first], row = { ...top.row, win: top.row.win || e.row.win, block: top.row.block || e.row.block, decisions: top.row.decisions.length ? top.row.decisions : e.row.decisions };
    if (text(row) !== text(top.row)) entries[first] = { ...top, t: top.t + 1, row, d: 1 };
    entries[key] = drop(e, 0);
  }
}
/* 이 기기의 상태를 합친 결과와 같게 만드는 변경. 지우기를 먼저, 목표를 먼저 넣는다. */
export function opsFor(entries, state) {
  const rows = rowsOf(state), del = [], put = [], has = k => !!entries[k]?.row;
  for (const key in entries) {
    const e = entries[key], [table, id] = split(key), now = rows.get(key);
    if (!e.row) { if (now) del.push({ op: 'del', table, id }); continue; }
    if (e.row.goal_id && !has(`goals/${e.row.goal_id}`) || e.row.action_id && !has(`actions/${e.row.action_id}`)) { e.h = 1; continue; }
    delete e.h; if (!now || text(now) !== text(e.row)) put.push({ op: 'put', table, row: e.row });
  }
  return [...del, ...put.sort((a, b) => ORDER.indexOf(a.table) - ORDER.indexOf(b.table))];
}

/* 저장소에 올리는 파일. 한 줄에 하나씩, 이름 순서로 적어 무엇이 바뀌었는지 GitHub에서도 읽을 수 있다. */
export function filesFor(entries) {
  const want = new Set(), out = {};
  for (const key in entries) if (entries[key].d) want.add(entries[key].f);
  for (const f of want) out[f] = [];
  for (const key of Object.keys(entries).sort()) { const e = entries[key]; if (want.has(e.f)) out[e.f].push(`${JSON.stringify(key)}:${text({ t: e.t, row: e.row, ...(e.z && { z: e.z }) })}`); }
  return Object.fromEntries(Object.entries(out).map(([f, l]) => [f, `{\n${l.join(',\n')}\n}\n`]));
}
export function readFile(f, body) {
  const data = JSON.parse(body), out = {};
  for (const key in data) { const e = data[key]; if (Number.isFinite(e?.t) && (e.row === null || e.row?.id === split(key)[1])) out[key] = { t: e.t, row: e.row, f, ...(e.z && { z: e.z }) }; }
  return out;
}
