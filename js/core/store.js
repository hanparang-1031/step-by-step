// 상태 보관과 저장. 화면은 먼저 바꾸고, 저장은 순서대로 보낸다.
// 저장에 실패하면 변경 목록을 브라우저에 남겨 두고 다시 보내므로 기록이 사라지지 않는다.
import { index } from '../domain/plan.js';

export const TABLES = ['goals', 'steps', 'actions', 'logs', 'targets', 'parts', 'reviews', 'settings', 'notes'], KIDS = ['steps', 'actions', 'logs', 'targets', 'parts', 'notes'], OF_ACTION = ['logs', 'notes'], QUEUE = 'stepbystep.queue';
export const VERSION = 5;
// 앱을 쓰는 방법에 대한 설정. 목표나 기록이 아니므로 예시를 둘러보는 중에 바꿔도 저장한다.
const OWN = ['look', 'budget', 'notify'], isOwn = o => o.table === 'settings' && OWN.includes(o.op === 'put' ? o.row.id : o.id);
const listeners = new Set();
let ctx = null, queue = [], sending = false, timer = null, rev = 0, refusals = 0;
export const store = { state: null, demo: false, status: 'ok' };
export const subscribe = f => listeners.add(f);
const emit = () => { ctx = null; listeners.forEach(f => f()); };
export const ctxOf = () => (ctx ||= index(store.state));
export const setting = (id, fallback = null) => store.state?.settings.find(s => s.id === id)?.value ?? fallback;

async function http(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: JSON.stringify(body).length < 15000 } : undefined);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || '저장하지 못했습니다.'), { status: r.status });
  return data;
}
// 휴대폰에서는 서버 대신 phone/backend.js가 답한다.
let call = http;
export const useBackend = f => { call = f; };
export const api = (path, body) => call(path, body);
export function applyTo(state, ops) {
  const next = { ...state };
  for (const o of ops) {
    const id = o.op === 'put' ? o.row.id : o.id;
    const rows = next[o.table].filter(r => r.id !== id);
    if (o.op === 'put') rows.push(o.row);
    next[o.table] = rows;
    if (o.op === 'del' && o.table === 'goals') for (const t of KIDS) next[t] = next[t].filter(r => r.goal_id !== id);
    if (o.op === 'del' && o.table === 'actions') for (const t of OF_ACTION) next[t] = next[t].filter(r => r.action_id !== id);
  }
  return next;
}
// 되돌리기에 쓸 반대 변경을 만든다.
function inverse(state, ops) {
  const out = [];
  for (const o of ops) {
    const id = o.op === 'put' ? o.row.id : o.id, old = state[o.table].find(r => r.id === id);
    if (o.op === 'put') out.unshift(old ? { op: 'put', table: o.table, row: old } : { op: 'del', table: o.table, id });
    else if (old) {
      const kids = o.table === 'goals' ? KIDS.flatMap(t => state[t].filter(r => r.goal_id === id).map(row => ({ op: 'put', table: t, row })))
        : o.table === 'actions' ? OF_ACTION.flatMap(t => state[t].filter(r => r.action_id === id).map(row => ({ op: 'put', table: t, row }))) : [];
      out.unshift({ op: 'put', table: o.table, row: old }, ...kids);
    }
  }
  return out;
}
export function commit(ops) {
  if (!ops.length) return () => {};
  const undo = inverse(store.state, ops);
  store.state = applyTo(store.state, ops);
  const send = store.demo ? ops.filter(isOwn) : ops;
  if (send.length) { queue.push(send); keep(); flush(); }
  emit();
  return () => commit(undo);
}
const keep = () => { try { queue.length ? localStorage.setItem(QUEUE, JSON.stringify(queue)) : localStorage.removeItem(QUEUE); } catch { /* 저장 공간이 없어도 서버 저장은 계속한다 */ } };
async function flush() {
  if (sending) return;
  sending = true; clearTimeout(timer);
  while (queue.length) {
    try {
      const r = await call('/api/apply', { ops: queue[0] });
      const other = r.rev !== rev + 1; rev = r.rev;
      queue.shift(); keep(); setStatus('ok');
      if (other && !queue.length) await refresh();
    } catch (e) {
      if (e.status && e.status < 500) { // 서버가 받지 않는 변경은 버리고 저장된 상태로 돌아간다.
        queue = []; keep(); refusals++; await refresh().catch(() => {}); sending = false; setStatus('rejected', e.message); if (queue.length) flush(); return;
      }
      setStatus('offline'); timer = setTimeout(flush, 3000); break;
    }
  }
  sending = false;
}
export const retry = () => flush();
// 연동에서 쓴다: 저장이 모두 끝났는지, 서버가 받지 않은 묶음이 몇 번 있었는지
export async function settled() { flush(); while (sending) await new Promise(r => setTimeout(r, 30)); return !queue.length; }
export const refused = () => refusals;
function setStatus(s, message = '') { if (store.status === s && s !== 'rejected') return; store.status = s; store.message = message; document.dispatchEvent(new CustomEvent('savestatus')); }
async function refresh() { const s = await call('/api/state'); if (store.demo || queue.length || s.rev < rev) return; rev = s.rev; store.state = s; emit(); }
export async function load() {
  while (sending) await new Promise(r => setTimeout(r, 30)); // 보내던 변경이 끝난 뒤의 상태를 읽는다.
  const s = await call('/api/state');
  // 새 파일로 바꾼 뒤 예전 앱이 켜져 있으면 저장 형식이 맞지 않으므로 다시 켜게 한다.
  if (s.version !== VERSION) throw Object.assign(new Error('restart'), { restart: true });
  rev = s.rev; store.state = s; store.demo = false;
  try { queue = JSON.parse(localStorage.getItem(QUEUE)) || []; } catch { queue = []; }
  for (const ops of queue) store.state = applyTo(store.state, ops);
  emit(); if (queue.length) flush();
}
// 다른 창에서 바꾼 내용을 화면에 돌아올 때 맞춘다.
export const sync = () => { if (!store.demo && store.state && !queue.length && !sending) refresh().catch(() => setStatus('offline')); };
// 열려 있는 화면을 서버에 알리고, 다른 창에서 바뀐 것이 있으면 바로 맞춘다. 마지막 화면이 닫히면 앱도 함께 꺼진다.
// 글자를 적거나 작은 창을 연 동안에는 맞추지 않고 기다린다. 화면을 다시 그리면 적던 글이 끊긴다.
// 커서만 놓아둔 빈 칸은 10초 뒤부터 적는 중으로 보지 않는다.
let typed = 0; if (globalThis.document) for (const n of ['focusin', 'input', 'keydown', 'compositionupdate']) document.addEventListener(n, () => { typed = Date.now(); }, true);
export const writing = () => { const f = document.activeElement; return !!(document.querySelector('#dialog[open]') || (f?.matches('input,textarea,select') && (f.value || Date.now() - typed < 10000))); };
export function link(id) {
  const tell = (path, how) => call !== http ? call(path, { id }) : fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }), ...how }).catch(() => {});
  let away = false, lost = 0;
  window.addEventListener('pageshow', () => { away = false; tell('/api/hello'); });
  window.addEventListener('pagehide', () => { away = true; if (!store.closed) tell('/api/bye', { keepalive: true }); });
  const ask = async () => {
    if (!store.closed && !away && !document.hidden && store.state) try {
      const r = await call(`/api/rev?id=${id}`); lost = 0;
      if (!r.known && !away) tell('/api/hello');
      if (store.status === 'offline' && !queue.length) setStatus('ok');
      if (r.rev !== rev && !store.demo && !queue.length && !sending && !writing()) await refresh();
    } catch { if (!store.closed && ++lost > 1) setStatus('offline'); }
    setTimeout(ask, 2000);
  };
  setTimeout(ask, 2000);
}
export function enterDemo(state) { store.demo = true; store.state = { ...state, settings: [...state.settings, ...store.state.settings.filter(s => OWN.includes(s.id))] }; emit(); }
export async function restore(data) { const s = await call('/api/restore', { data }); rev = s.rev; store.state = s; emit(); }
export const exportData = () => ({ app: 'stepbystep', saved: new Date().toISOString(), ...Object.fromEntries(TABLES.map(t => [t, store.state[t]])) });
export const quit = () => call('/api/quit', { ok: true });
export const shortcut = widget => call('/api/shortcut', { ok: true, widget });
export const widget = what => call('/api/widget', what && { do: what });
