// 맞추기의 순서: 이 기기에서 바뀐 줄 찾기 → 받기 → 합치기 → 이 기기에 넣기 → 올리기.
// base에는 지난번에 맞춘 모든 줄이 있어, 인터넷이 끊긴 동안 무엇이 바뀌었는지 알 수 있다.
import { changed, suspicious, drop, take, cascade, opsFor, filesFor, readFile, rowsOf, split } from './merge.js';
import { blobSha } from './github.js';

const fresh = () => ({ entries: {}, files: {}, head: '', old: '' });
/* local: state() 지금 상태, busy() 글을 적는 중인지, apply(ops) 넣고 저장이 끝나기를 기다려 넣지 못한 줄의 이름을 준다,
   settle() 저장이 모두 끝났는지, load()와 keep(base) */
export function engine({ remote, local, now = Date.now, rest = ms => new Promise(r => setTimeout(r, ms)) }) {
  let base = null;
  const open = async () => { base ||= (await local.load()) || fresh(); };
  /* 기록이 먼저, base가 나중이다. 거꾸로 되면 꺼졌다 켰을 때 넣지 못한 줄을 지운 줄로 알게 된다. */
  const keep = async () => { if (!(await local.settle())) throw Object.assign(new Error('이 기기에 저장하지 못해 맞추기를 멈췄습니다.'), { kind: 'save' }); await local.keep(base); };
  const blank = () => !base.head;
  function stamp(answer) {
    const { put, gone } = changed(base.entries, local.state(), now());
    if (gone.length && suspicious(base.entries, gone) && answer !== 'drop') { if (answer !== 'bring') return { ask: 'gone', count: gone.length }; } // 되살리기: 합친 결과를 넣을 때 다시 들어간다
    else for (const k of gone) base.entries[k] = drop(base.entries[k], now());
    for (const [k, e] of put) base.entries[k] = e;
    return { n: put.length + gone.length };
  }
  async function run(answer) {
    await open(); await remote.open();
    let first = blank(), pulled = 0;
    for (let turn = 0; turn < 6; turn++) {
      let head = await remote.head(); if (head === base.old && base.head) head = base.head; // GitHub이 방금 올린 것을 아직 모를 때가 있다
      const list = head === base.head ? base.files : await remote.files(head), got = {};
      if (first && local.state().goals.length && Object.keys(list).length && !answer) return { ask: 'first' };
      for (const part of await Promise.all(Object.keys(list).filter(f => list[f] !== base.files[f]).map(async f => readFile(f, await remote.read(list[f]))))) Object.assign(got, part);
      if (first && local.busy()) { base = null; return { wait: true, pushed: 0 }; }
      // 여기부터 local.apply까지는 한 번에 이어져, 그 사이 사용자가 고친 것을 덮어쓰지 않는다.
      const s = stamp(answer); if (s.ask) { base = null; return s; }
      if (first) for (const k in base.entries) if (got[k]) base.entries[k].t = 0; // 처음 만날 때 겹치는 줄은 GitHub의 것을 따른다
      take(base.entries, got); cascade(base.entries);
      let ops = opsFor(base.entries, local.state());
      if (first && answer === 'remote') {
        for (const k in base.entries) if (!got[k]) delete base.entries[k];
        ops = [...[...rowsOf(local.state()).keys()].filter(k => !base.entries[k]).map(k => { const [table, id] = split(k); return { op: 'del', table, id }; }), ...ops.filter(o => o.op === 'del' || base.entries[`${o.table}/${o.row.id}`])];
      }
      if (ops.length && local.busy()) {
        // 글을 적는 중이면 화면은 그대로 두고 이 기기의 것만 올린다. base를 남기지 않으므로 받은 것은 다음에 다시 합친다.
        const files = filesFor(base.entries), n = Object.values(base.entries).filter(e => e.d).length; base = null;
        const to = n && await remote.write(head, files, `${local.name}: ${n}개 바뀜`); return { wait: true, pushed: to ? n : 0 };
      }
      if (ops.length) { for (const k of await local.apply(ops)) if (base.entries[k]) base.entries[k].h = 1; pulled += ops.length; }
      if (head !== base.head) { base.old = ''; base.head = head; }
      base.files = { ...list }; first = false; answer = answer === 'drop' || answer === 'bring' ? answer : undefined; await keep();
      const files = filesFor(base.entries), names = Object.keys(files); if (!names.length) return { pulled, pushed: 0 };
      const sent = Object.entries(base.entries).filter(([, e]) => e.d).map(([k, e]) => [k, e]);
      const to = await remote.write(head, files, `${local.name}: ${sent.length}개 바뀜`);
      if (to) {
        for (const [k, e] of sent) if (base.entries[k] === e) delete e.d;
        for (const f of names) base.files[f] = await blobSha(files[f]);
        base.old = head; base.head = to; await keep(); return { pulled, pushed: sent.length };
      }
      await rest(200 + Math.random() * 600); // 다른 기기와 겹쳤다. 다시 받아 합친다.
    }
    return { pulled, pushed: 0, again: true };
  }
  return {
    /* 고친 때를 바로 적어 둔다. 인터넷이 없어도 된다. */
    async touch() { await open(); if (blank()) return 0; const s = stamp(); if (s.n) await keep(); return this.pending(); },
    /* answer: 물음의 답. 처음 만날 때(first)는 merge|remote, 많이 사라졌을 때(gone)는 bring|drop */
    async run(answer) { try { return await run(answer); } catch (e) { base = null; throw e; } },
    pending: () => (base ? Object.values(base.entries).filter(e => e.d).length : 0),
    reset() { base = null; },
  };
}
