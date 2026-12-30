// 맞추기의 순서: 저장된 기록 읽기 → 바뀐 줄 찾기 → 받은 것과 합치기 → 저장하기 → 올리기.
// 화면이 아니라 저장된 기록을 견준다. 그래서 글을 적는 중이거나 창이 가려져 있어도 맞출 수 있다.
// base에는 지난번에 맞춘 모든 줄이 있어, 인터넷이 끊긴 동안 무엇이 바뀌었는지 알 수 있다.
import { changed, suspicious, drop, take, cascade, opsFor, filesFor, readFile, rowsOf, split } from './merge.js';
import { blobSha } from './github.js';

const fresh = () => ({ entries: {}, files: {}, head: '', old: '' });
/* local: read() 저장된 기록과 rev, apply(ops, rev) rev 뒤로 바뀐 것이 없을 때만 저장하고 { moved } 또는 { bad: 저장하지 못한 줄의 이름 }, load()와 keep(base) */
export function engine({ remote, local, now = Date.now, rest = ms => new Promise(r => setTimeout(r, ms)) }) {
  let base = null;
  const open = async () => { base ||= (await local.load()) || fresh(); };
  /* 기록을 먼저 저장하고 base를 나중에 남긴다. 거꾸로 되면 꺼졌다 켰을 때 넣지 못한 줄을 지운 줄로 알게 된다. */
  const keep = () => local.keep(base);
  const blank = () => !base.head;
  function stamp(state, answer) {
    const { put, gone } = changed(base.entries, state, now());
    if (gone.length && suspicious(base.entries, gone) && answer !== 'drop') { if (answer !== 'bring') return { ask: 'gone', count: gone.length }; } // 되살리기: 합친 결과를 넣을 때 다시 들어간다
    else for (const k of gone) base.entries[k] = drop(base.entries[k], now());
    for (const [k, e] of put) base.entries[k] = e;
    return { n: put.length + gone.length };
  }
  async function run(answer) {
    await remote.open(); let pulled = 0;
    for (let turn = 0; turn < 8; turn++) {
      await open(); const first = blank();
      let head = await remote.head(); if (head === base.old && base.head) head = base.head; // GitHub이 방금 올린 것을 아직 모를 때가 있다
      const list = head === base.head ? base.files : await remote.files(head), got = {};
      for (const part of await Promise.all(Object.keys(list).filter(f => list[f] !== base.files[f]).map(async f => readFile(f, await remote.read(list[f]))))) Object.assign(got, part);
      const state = await local.read();
      if (first && state.goals.length && Object.keys(list).length && !answer) return { ask: 'first' };
      const s = stamp(state, answer); if (s.ask) { base = null; return s; }
      if (first) for (const k in base.entries) if (got[k]) base.entries[k].t = 0; // 처음 만날 때 겹치는 줄은 GitHub의 것을 따른다
      take(base.entries, got); cascade(base.entries);
      let ops = opsFor(base.entries, state);
      if (first && answer === 'remote') {
        for (const k in base.entries) if (!got[k]) delete base.entries[k];
        ops = [...[...rowsOf(state).keys()].filter(k => !base.entries[k]).map(k => { const [table, id] = split(k); return { op: 'del', table, id }; }), ...ops.filter(o => o.op === 'del' || base.entries[`${o.table}/${o.row.id}`])];
      }
      if (ops.length) {
        const r = await local.apply(ops, state.rev);
        if (r.moved) { base = null; continue; } // 읽은 뒤에 사용자가 고쳤다. 덮어쓰지 않고 처음부터 다시 한다.
        for (const k of r.bad) if (base.entries[k]) base.entries[k].h = 1;
        pulled += ops.length;
      }
      if (head !== base.head) { base.old = ''; base.head = head; }
      base.files = { ...list }; await keep();
      const files = filesFor(base.entries), names = Object.keys(files); if (!names.length) return { pulled, pushed: 0 };
      const sent = Object.entries(base.entries).filter(([, e]) => e.d);
      const to = await remote.write(head, files, `${local.name}: ${sent.length}개 바뀜`);
      if (to) {
        for (const [, e] of sent) delete e.d;
        for (const f of names) base.files[f] = await blobSha(files[f]);
        base.old = head; base.head = to; await keep(); return { pulled, pushed: sent.length };
      }
      await rest(200 + Math.random() * 600); // 다른 기기와 겹쳤다. 다시 받아 합친다.
    }
    return { pulled, pushed: 0, again: true };
  }
  return {
    /* 고친 때를 바로 적어 둔다. 인터넷이 없어도 된다. */
    async touch() { await open(); if (blank()) return 0; const s = stamp(await local.read()); if (s.ask) return 1; if (s.n) await keep(); return this.pending(); },
    /* answer: 물음의 답. 처음 만날 때(first)는 merge|remote, 많이 사라졌을 때(gone)는 bring|drop */
    async run(answer) { try { return await run(answer); } catch (e) { base = null; throw e; } },
    pending: () => (base ? Object.values(base.entries).filter(e => e.d).length : 0),
    reset() { base = null; },
  };
}
