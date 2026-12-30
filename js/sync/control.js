// 언제 맞출지 정한다. 고친 뒤 잠깐 기다렸다가 올리고, 그 밖에는 때때로 새 내용이 있는지 묻는다.
import { store, api } from '../core/store.js';
import { PHONE } from '../core/place.js';
import { engine } from './engine.js';
import { github } from './github.js';

const SOON = 800, OFTEN = 5000, WAIT = { net: 30000, busy: 120000 };
// kind: off 연동 안 함, ok 맞음, work 맞추는 중, ask 물어볼 것이 있음, 그 밖은 오류의 이름
export const link = { ready: false, on: false, kind: 'off', text: '', at: 0, left: 0, ask: null };
const listeners = new Set(); export const onLink = f => listeners.add(f);
const set = o => { const old = JSON.stringify(link); Object.assign(link, o); if (JSON.stringify(link) !== old) listeners.forEach(f => f()); };
let me = '', eng = null, key = '', due = 0, seen = null, running = null;

const talk = (what, more) => api('/api/sync', { do: what, id: me, ...more });
const local = {
  name: PHONE ? '휴대폰' : '컴퓨터', read: () => api('/api/state'),
  load: async () => (await talk('load')).base, keep: base => talk('keep', { base }),
  async apply(ops, seen) {
    try { await api('/api/apply', { ops, seen }); return { bad: [] }; } catch (e) { if (e.status === 409) return { moved: true }; if (e.status !== 400) throw e; }
    const bad = []; // 받아 주지 않는 줄이 섞여 있으면 하나씩 넣어 그 줄만 미뤄 둔다
    for (const o of ops) try { await api('/api/apply', { ops: [o] }); } catch (e) { if (e.status !== 400) throw e; if (o.op === 'put') bad.push(`${o.table}/${o.row.id}`); }
    return { bad };
  },
};
async function work(answer) {
  set({ kind: 'work' });
  try {
    const r = await eng.run(answer);
    if (r.ask) { set({ kind: 'ask', ask: { what: r.ask, count: r.count || 0 } }); due = Infinity; return; }
    if (r.again) { set({ kind: 'ok' }); due = Date.now() + 5000; return; }
    set({ kind: 'ok', text: '', at: Date.now(), left: eng.pending(), ask: null }); due = Date.now() + OFTEN;
  } catch (e) { set({ kind: e.kind || 'other', text: e.kind ? e.message : '맞추다가 문제가 생겼습니다. 기록은 이 기기에 그대로 있습니다. 조금 뒤에 다시 맞춥니다.' }); if (!e.kind) console.error(e); due = Date.now() + (WAIT[e.kind] || (e.kind ? 60000 : 15000)); }
}
async function step({ force = false, answer } = {}) {
  if (store.closed || !store.state) return;
  const r = await talk('turn', { force, note: link.on && eng ? { kind: link.kind, text: link.text, at: link.at, left: link.left, ask: link.ask } : null });
  set({ ready: true });
  if (!r.on) { eng = null; key = ''; return set({ on: false, kind: 'off', ask: null, text: '', at: 0, left: 0 }); }
  if (!r.lead) { eng = null; key = ''; return set({ on: true, ...(r.note || { kind: 'ok' }) }); }
  if (r.key !== key) { key = r.key; eng = engine({ remote: github(key), local }); due = 0; seen = null; set({ on: true, kind: 'ok', ask: null }); }
  // 어느 창에서 고쳤든 저장된 기록의 rev가 바뀐다.
  const rev = r.rev ?? (await api(`/api/rev?id=${me}`)).rev;
  if (rev !== seen) { const left = await eng.touch(); seen = rev; set({ left }); if (left && (link.kind === 'ok' || link.kind === 'work')) due = Math.min(due, Date.now() + SOON); }
  if (answer || Date.now() >= due) await work(answer);
}
/* 한 번에 하나씩만 한다. */
const turn = how => { const next = (running || Promise.resolve()).then(() => step(how)).catch(() => { eng?.reset(); }); running = next; next.then(() => { if (running === next) running = null; }); return next; };
export function startLink(id) {
  me = id;
  const beat = () => { if (!running && !(PHONE && document.hidden)) turn(); }; beat();
  new Worker(new URL('./clock.js', import.meta.url)).onmessage = beat;
  document.addEventListener('visibilitychange', () => { if (link.on && link.kind !== 'ask' && (!document.hidden || link.left || PHONE)) { due = 0; turn(); } });
  window.addEventListener('online', () => { due = 0; turn(); });
}
export const syncNow = () => { due = 0; return turn({ force: true }); };
export const reply = answer => turn({ force: true, answer });
export async function connect(newKey) { await github(newKey).open(); await talk('key', { key: newKey }); eng = null; key = ''; await syncNow(); }
export async function disconnect() { await (running || Promise.resolve()); await talk('key', { key: '' }); await turn({ force: true }); }
