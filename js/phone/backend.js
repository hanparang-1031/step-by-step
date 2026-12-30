// 휴대폰에서는 server/app.py 대신 이 파일이 저장을 맡는다. 기록은 휴대폰의 IndexedDB에 둔다.
// 같은 이름의 요청에 같은 모양으로 답하므로 화면과 store.js는 어디에서 켜졌는지 몰라도 된다.
import { applyTo, TABLES, VERSION, writing } from '../core/store.js';

const opened = new Promise((ok, no) => {
  const r = indexedDB.open('stepbystep', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('box');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
/* 읽고 고쳐 쓰는 일을 한 묶음으로 한다. 중간에 꺼지면 모두 취소된다. */
async function box(mode, work) {
  const db = await opened;
  return new Promise((ok, no) => {
    const t = db.transaction('box', mode, mode === 'readwrite' ? { durability: 'strict' } : undefined), s = t.objectStore('box'); let out;
    work({ get: (k, f) => { s.get(k).onsuccess = e => f(e.target.result); }, put: (k, v) => s.put(v, k), del: k => s.delete(k) }, v => { out = v; });
    t.oncomplete = () => ok(out); t.onabort = t.onerror = () => no(t.error || new Error('저장하지 못했습니다.'));
  });
}
const empty = () => ({ ...Object.fromEntries(TABLES.map(t => [t, []])), rev: 0, version: VERSION });
let holder = '', seen = 0, note = null;
const sync = {
  turn: b => box('readonly', (s, ok) => s.get('key', key => {
    if (b.force || !holder || holder === b.id || Date.now() - seen > 12000) { holder = b.id; seen = Date.now(); }
    const lead = holder === b.id; if (lead && b.note) note = b.note; ok({ lead, on: !!key, note, ...(lead && { key: key || '' }) });
  })),
  key: b => box('readwrite', (s, ok) => { note = null; s.del('base'); if (b.key) s.put('key', b.key.trim()); else s.del('key'); ok({ ok: true }); }),
  load: () => box('readonly', (s, ok) => s.get('base', base => ok({ base: base || null }))),
  keep: b => box('readwrite', (s, ok) => { s.put('base', b.base); ok({ ok: true }); }),
};
export async function phone(path, body) {
  const [at] = path.split('?');
  if (at === '/api/state') return box('readonly', (s, ok) => s.get('state', v => ok(v || empty())));
  if (at === '/api/rev') return box('readonly', (s, ok) => s.get('rev', rev => ok({ rev: rev || 0, known: true })));
  if (at === '/api/apply') return box('readwrite', (s, ok) => s.get('state', v => {
    const old = v || empty(); if (body.seen != null && body.seen !== old.rev) return ok(null);
    const next = applyTo(old, body.ops); next.rev += 1; s.put('state', next); s.put('rev', next.rev); ok({ rev: next.rev });
  })).then(r => { if (!r) throw Object.assign(new Error('그 사이 다른 변경이 저장되었습니다.'), { status: 409 }); return r; });
  if (at === '/api/sync') return { ...await sync[body.do](body), rev: (await phone('/api/rev')).rev };
  return { ok: true };
}
// 저장 공간이 모자랄 때 브라우저가 기록을 먼저 지우지 않도록 부탁한다.
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => {
  // 새 화면을 받으면 글을 적지 않을 때 다시 연다.
  const wait = setInterval(() => { if (!writing()) { clearInterval(wait); location.reload(); } }, 1000);
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
