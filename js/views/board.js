// 세분화 판. 연, 분기, 월, 주, 일을 나란히 놓고, 고른 기간의 몫과 중간 목표를 바로 정한다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as G from '../domain/progress.js';
import * as X from '../domain/periods.js';
import { html, $, $$ } from '../core/html.js';
import { ctxOf, commit } from '../core/store.js';
import { on, onInput, render, toast, openDialog, closeDialog } from '../core/app.js';
import { bar, icon, parseNum } from '../ui/parts.js';
import { put, del, uid, splitOps, targetId, dropNode } from '../domain/build.js';

let sel = { id: null, d: null, level: null };
export const select = (id, d, level) => { sel = { id, d, level }; };
const ro = v => Math.round(v * 10) / 10;
export const val = (g, p, v) => (v == null ? '' : ro(v * (g.form === 'sum' ? X.unitOf(g, p.level).k : 1)));

function node(c, g, p, t, on, focus) {
  const x = G.describe(c, g, p, t), now = p.start <= t && t <= p.end;
  return html`<li><button class="node ${on ? 'on' : ''} ${focus ? 'focus' : ''} ${p.end < t ? 'past' : ''} ${x.ok ? 'ok' : ''}" data-act="node" data-l="${p.level}" data-d="${now ? t : p.start}" data-key="n${p.level}${p.start}" aria-pressed="${String(on)}"><span class="n-top"><b>${p.name}</b>${now && p.level !== 'year' ? html`<em>지금</em>` : ''}</span><strong>${x.text}${x.own && html`<i title="직접 정한 몫">직접</i>`}</strong>${x.pct != null && bar(x.pct, `${Math.round(x.pct * 100)}%`)}${x.items.n ? html`<small>${x.vary ? '할 내용' : '중간 목표'} ${x.items.done}/${x.items.n}</small>` : x.sub ? html`<small>${x.sub}</small>` : ''}</button></li>`;
}
export function board(c, g, t) {
  if (sel.id !== g.id) sel = { id: g.id, d: t, level: X.topOf(g) };
  if (!X.shows(g, sel.level)) sel = { ...sel, level: X.near(g, sel.level) };
  const levels = X.levelsOf(g);
  const path = X.pathOf(g, sel.d), focus = X.at(g, sel.level, sel.d) || path.year, line = X.pathOf(g, sel.level !== 'day' && focus.level !== 'year' ? (focus.mid || (focus.start <= sel.d && sel.d <= focus.end ? sel.d : focus.start)) : sel.d);
  if (focus.level !== 'year') line[focus.level] = focus; const cols = levels.map(l => (l === 'year' ? [line.year] : X.childrenOf(g, line[X.above(g, l)])));
  return html`<section class="panel map"><div class="p-head"><div><h2>목표 나누기</h2><p class="sub">${levels.length > 1 ? '왼쪽에서 고르면 오른쪽에 더 작은 기간이 열립니다. 고른 칸은 아래에서 정합니다.' : '이 목표는 기간을 나누지 않고 한 번에 봅니다.'}</p></div><div class="row"><button class="btn tiny" data-act="editGoal" data-id="${g.id}" data-tab="plan">나누는 기간 바꾸기</button>${levels.length > 1 ? html`<button class="btn tiny" data-act="nodeNow">지금으로</button>` : ''}</div></div>
  <div class="cols" id="cols" style="--n:${levels.length}">${levels.map((l, i) => html`<div class="col ${l === focus.level ? 'cur' : ''}"><h3>${X.LEVEL_NAME[l]}</h3><ol>${cols[i].map(p => node(c, g, p, t, p === line[l], p === focus))}</ol></div>`)}</div>${editor(c, g, focus, t)}</section>`;
}
function editor(c, g, p, t) {
  const x = G.describe(c, g, p, t), low = X.below(g, p.level), past = p.end < t, set = X.canSet(g, p.level) && !past, m = X.manual(c, g, p), u = X.unitOf(g, p.level).unit, list = [...x.steps, ...x.parts];
  const q = g.form === 'sum' && low && !past ? X.quotas(c, g, p, t) : null;
  return html`<div class="edit" id="edit"><div class="e-num"><p class="eyebrow">${X.LEVEL_NAME[p.level]} 목표${past ? ' · 지난 기간' : ''}</p><h3>${p.name}</h3><p class="muted">${p.sub}</p><p class="big">${x.text}</p>${x.pct != null && bar(x.pct, `${Math.round(x.pct * 100)}%`)}
  ${set ? html`<label class="field"><span>${{ sum: '이 기간에 채울 양', reach: '끝날 때 닿을 수치', limit: '한 주에 몇 번까지' }[g.form]}</span><span class="with-unit"><input id="tgt" data-in="tgt" data-l="${p.level}" data-s="${p.start}" inputmode="decimal" autocomplete="off" value="${m ? val(g, p, m.amount) : ''}" placeholder="자동 ${g.form === 'sum' ? ro(x.value ?? 0) : x.value}"><b>${g.form === 'limit' ? '번' : u}</b></span><small>${m ? '직접 정한 몫입니다. 비우면 자동으로 돌아갑니다.' : '비워 두면 남은 몫을 자동으로 나눕니다.'}</small></label>` : ''}
  <button class="btn tiny" data-act="editGoal" data-id="${g.id}" data-tab="${p.level}" data-start="${p.start}">${p.level === 'year' ? '전체 목표' : X.LEVEL_NAME[p.level]} 자세히 고치기</button>
  ${q?.gap ? html`<p class="warn">${X.LEVEL_NAME[low]}마다 정한 양이 ${P.num(ro(Math.abs(q.gap) * X.unitOf(g, p.level).k))}${u} ${q.gap > 0 ? '모자랍니다' : '많습니다'}.</p>` : ''}</div>
  <div class="e-list"><div class="p-head"><h3>${p.level === 'year' ? '큰 단계' : `${p.name}에 ${x.vary ? '할 내용' : '이룰 중간 목표'}`}</h3>${low ? html`<button class="btn" data-act="split" data-g="${g.id}" data-l="${p.level}" data-s="${p.start}">${icon('split', 18)}${X.LEVEL_NAME[low]}로 나누기</button>` : ''}</div>
  ${list.length ? html`<ul class="parts">${list.map(n => partRow(c, g, n, p))}</ul>` : html`<p class="muted">${p.level === 'year' ? (low ? `${X.LEVEL_NAME[low]}로 나누면 기간마다 이룰 것을 정할 수 있습니다.` : '기간마다 이룰 것을 정하고 싶다면 위의 나누는 기간 바꾸기에서 분기나 월을 고르세요.') : x.vary ? '아직 없습니다. 오늘 화면의 카드에서도 적을 수 있습니다.' : '아직 없습니다. 이 기간이 끝날 때 무엇이 되어 있으면 좋을까요?'}</p>`}
  ${p.level !== 'year' ? html`<form class="add" data-form="part" data-g="${g.id}" data-l="${p.level}" data-s="${p.start}"><input id="add-part" aria-label="새 중간 목표" maxlength="200" autocomplete="off" placeholder="${{ quarter: '예: 기초 과정 끝내기', month: '예: 교재 1권 마치기', week: '예: 1과부터 3과까지', day: '예: 1과 연습문제 풀기' }[p.level]}">${parentSelect(c, g, p)}<button class="btn primary">더하기</button></form>` : ''}</div></div>`;
}
// 위쪽 기간에 있는 목표들. 이어 붙이면 작은 목표가 끝날 때 위 목표의 막대가 함께 찬다.
function uppers(c, g, p) {
  const out = []; for (let q = X.parentOf(g, p); q; q = X.parentOf(g, q)) { const d = G.describe(c, g, q, D.today()); if (q.level !== 'year') out.push(...[...d.parts, ...d.steps].map(n => ({ n, name: q.name }))); } return out;
}
// 새로 적은 것을 이어 붙일 위 목표. 가장 가까운 기간의 아직 마치지 않은 것이다.
export const parentFor = (c, g, p) => uppers(c, g, p).find(x => !x.n.done_on)?.n.id || null;
function parentSelect(c, g, p, cur) {
  const up = uppers(c, g, p); if (!up.length) return '';
  const def = cur !== undefined ? cur : up.find(x => !x.n.done_on)?.n.id;
  return html`<select id="add-parent" aria-label="위 목표와 잇기"><option value="">위 목표와 잇지 않기</option>${up.map(({ n, name }) => html`<option value="${n.id}" ${n.id === def && 'selected'}>${name}: ${n.title}</option>`)}</select>`;
}
const stepNote = (c, n) => (n.due ? `${D.fmt(n.due)}까지` : '');
function partRow(c, g, n, p) {
  const step = !n.level, kids = X.kidsOf(c, n), up = step ? [] : X.lineage(c, n), f = X.frac(c, n);
  return html`<li class="${n.done_on ? 'done' : ''}"><button class="tick" data-act="${step ? 'stepDone' : 'partDone'}" data-id="${n.id}" data-key="t${n.id}" aria-pressed="${String(!!n.done_on)}" aria-label="${n.title} 마침">${icon('check', 18)}</button><div class="pt"><b>${n.title}</b>${step ? html`<span>${{ done: '단계', find: '시도', dir: '약속' }[g.form]} · ${stepNote(c, n)}</span>` : up.length ? html`<span>↑ ${up.at(-1).title}</span>` : ''}${kids.length ? html`${!n.done_on && bar(f, `${Math.round(f * 100)}%`)}<ul class="kids">${kids.map(k => html`<li class="${k.done_on ? 'done' : ''}"><button data-act="node" data-l="${k.level}" data-d="${k.start}">${k.done_on ? '✓ ' : ''}${X.at(g, k.level, k.start).name} · ${k.title}</button></li>`)}</ul>` : ''}</div><div class="row">${X.below(g, p.level) && p.level !== 'year' && !n.done_on ? html`<button class="btn quiet tiny" data-act="split" data-g="${g.id}" data-l="${p.level}" data-s="${p.start}" data-parent="${n.id}">작게 나누기</button>` : ''}<button class="btn quiet tiny" data-act="${step ? 'editStep' : 'editPart'}" data-goal="${g.id}" data-id="${n.id}" aria-label="${n.title} 고치기">고치기</button></div></li>`;
}

/* 나누기 표. 새 목표 만들기와 작은 창에서 함께 쓴다. */
const withVals = (c, g, vals) => {
  const own = [...(c.targets.get(g.id) || [])], keys = Object.entries(vals);
  for (const [k, v] of keys) { const [level, start] = k.split('|'), i = own.findIndex(t => t.level === level && t.start === start); if (i >= 0) own.splice(i, 1); if (v.amount != null) own.push({ level, start, amount: v.amount / X.unitOf(g, level).k }); }
  return { ...c, targets: new Map([[g.id, own]]) };
};
export function splitTable(c, g, list, vals, t) {
  const level = list[0].level, set = X.canSet(g, level), u = X.unitOf(g, level).unit, c2 = withVals(c, g, vals);
  return html`<div class="split ${set ? '' : 'no-num'}"><div class="s-head"><span>기간</span>${set && html`<span>${{ sum: '채울 양', reach: '닿을 수치', limit: '한 주에' }[g.form]}</span>`}<span>이룰 중간 목표</span></div>${list.map(p => {
    const k = `${p.level}|${p.start}`, v = vals[k] || {}, x = G.describe(c2, g, p, t), past = p.end < t;
    return html`<div class="s-row"><div><b>${p.name}</b><small>${p.sub}</small></div>${set && html`<span class="with-unit"><input data-in="split" data-k="${k}" data-f="amount" inputmode="decimal" autocomplete="off" ${past && 'disabled'} aria-label="${p.name} ${u}" value="${v.amount ?? ''}" placeholder="${past ? x.text : `자동 ${ro(x.value ?? 0)}`}"><b>${g.form === 'limit' ? '번' : u}</b></span>`}<div><input data-in="split" data-k="${k}" data-f="title" maxlength="200" autocomplete="off" aria-label="${p.name} 중간 목표" value="${v.title || ''}" placeholder="${set ? '선택' : `${x.text && x.value != null ? `${x.text}. ` : ''}이때 이룰 것`}">${x.parts.length ? html`<small>이미 있음: ${x.parts.map(q => q.title).join(', ')}</small>` : ''}</div></div>`;
  })}<p class="s-sum" id="s-sum" aria-live="polite">${sumLine(c2, g, list, t)}</p></div>`;
}
function sumLine(c, g, list, t) {
  if (g.form !== 'sum') return '';
  const par = X.parentOf(g, list[0]), q = X.quotas(c, g, par, t), k = X.unitOf(g, list[0].level).k, u = X.unitOf(g, list[0].level).unit, f = v => `${P.num(ro(v * k))}${u}`;
  return q.gap > 0 ? `정한 양을 더하면 ${f(q.gap)} 모자랍니다. 한 칸을 비우면 나머지를 자동으로 채웁니다.` : q.gap < 0 ? `정한 양을 더하면 ${f(-q.gap)} 많습니다.` : `모두 더하면 ${f(q.all ?? 0)}입니다. 비운 칸은 남은 양을 나눠 갖습니다.`;
}
let sp = null;
// 숫자를 하나 바꾸면 비워 둔 칸의 자동 몫이 바로 다시 나뉜다.
export function bindSplit(o) { sp = o; }
// 좁은 화면에서는 고른 기간의 줄이 보이도록 옆으로 밀어 준다.
export function showCol() { const b = $('#cols'), k = $('.col.cur', b || document); if (b && k && b.scrollWidth > b.clientWidth) b.scrollLeft = k.offsetLeft - b.offsetLeft - 60; }
onInput({
  split(el, type) {
    if (!sp) return; const v = (sp.vals[el.dataset.k] ||= {}); v[el.dataset.f] = el.dataset.f === 'amount' ? parseNum(el.value) : el.value; sp.changed?.();
    if (el.dataset.f !== 'amount') return; const { c, g, list, t } = sp.get(), c2 = withVals(c, g, sp.vals);
    $$('[data-in=split][data-f=amount]').forEach(i => { const p = list.find(x => `${x.level}|${x.start}` === i.dataset.k); if (p && p.end >= t) i.placeholder = `자동 ${ro(G.describe(c2, g, p, t).value ?? 0)}`; }); const s = $('#s-sum'); if (s) s.textContent = sumLine(c2, g, list, t);
  },
  tgt(el, type) {
    if (type !== 'change') return; const c = ctxOf(), g = c.goal.get(sel.id), p = X.at(g, el.dataset.l, el.dataset.s), old = X.manual(c, g, p), v = parseNum(el.value);
    if (el.value.trim() && (v == null || (g.form !== 'reach' && v < 0))) return toast('0 이상의 숫자를 적어 주세요.');
    if (v == null && !old) return; const ops = old ? [del('targets', old.id)] : []; if (v != null) ops.push(...splitOps(g, p.level, p.start, { amount: v }));
    const undo = commit(ops); toast(v == null ? `${p.name}: 자동으로 나눕니다.` : `${p.name}: 직접 정했습니다. 나머지 기간의 몫도 다시 나눴습니다.`, undo);
  },
});
let ed = null;
const parts = () => ctxOf().state.parts;
on({
  node(d) { sel = { ...sel, d: d.d, level: d.l }; render(); if (matchMedia('(max-width:800px)').matches) $('#edit')?.scrollIntoView({ block: 'nearest' }); },
  nodeNow() { sel = { ...sel, d: D.today(), level: X.lastOf(ctxOf().goal.get(sel.id)) }; render(); },
  split(d) {
    const c = ctxOf(), g = c.goal.get(d.g), p = X.at(g, d.l, d.s), list = X.childrenOf(g, p), t = D.today(), vals = {}, up = d.parent && (parts().find(x => x.id === d.parent) || c.state.steps.find(x => x.id === d.parent));
    if (!up) for (const x of list) { const m = X.manual(c, g, x); if (m) vals[`${x.level}|${x.start}`] = { amount: val(g, x, m.amount), old: m.id }; }
    ed = { g, list, vals, p, parent: up?.id || null }; bindSplit({ vals, get: () => ({ c: ctxOf(), g, list, t }) });
    openDialog(up ? `${up.title}: ${X.LEVEL_NAME[X.below(g, p.level)]}로 나누기` : `${p.name}: ${X.LEVEL_NAME[X.below(g, p.level)]}로 나누기`, html`<p class="muted">${up ? '적은 목표를 마칠 때마다 위 목표의 막대가 함께 찹니다.' : '필요한 칸만 적어도 됩니다.'}</p>${splitTable(c, up ? { ...g, form: 'plain' } : g, list, vals, t)}<p class="err" id="dlg-err" role="alert"></p><div class="row end"><button class="btn primary" data-act="splitSave">저장하기</button></div>`, true);
  },
  splitSave() {
    const c = ctxOf(), { g, list, vals, p } = ed, ops = [];
    for (const x of list) {
      const v = vals[`${x.level}|${x.start}`]; if (!v) continue;
      if (v.amount != null && v.amount < 0 && g.form !== 'reach') { $('#dlg-err').textContent = '0 이상의 숫자를 적어 주세요.'; return; }
      const old = c.state.targets.find(m => m.id === v.old), same = old && v.amount === val(g, x, old.amount);
      if (old && !same) ops.push(del('targets', old.id));
      ops.push(...splitOps(g, x.level, x.start, same ? { title: v.title } : v, ed.parent, X.partsIn(c, g, x).length));
    }
    closeDialog(); if (!ops.length) return; sel = { ...sel, level: p.level }; const undo = commit(ops); toast('나눈 목표를 저장했습니다.', undo);
  },
  partDone(d) {
    const x = parts().find(y => y.id === d.id), undo = commit([put('parts', { ...x, done_on: x.done_on ? null : D.min(d.date || D.today(), D.today()) })]); if (x.done_on) return toast('마침 표시를 지웠습니다.', undo);
    const c = ctxOf(), up = X.lineage(c, x).at(-1), sib = up && X.kidsOf(c, up);
    toast(!up ? `${x.title}: 마쳤습니다.` : sib.every(k => k.done_on) ? `${up.title}: 나눈 목표를 모두 마쳤습니다. 이 목표도 마침으로 표시해 보세요.` : `${x.title}: 마쳤습니다. ${up.title} ${sib.filter(k => k.done_on).length}/${sib.length}`, undo);
  },
  partMove(d) { const x = parts().find(y => y.id === d.id), undo = commit([put('parts', { ...x, start: D.today() })]); toast(`${x.title}: ${X.NOW_NAME[x.level]}로 옮겼습니다.`, undo); },
  editPart(d) {
    const c = ctxOf(), x = parts().find(y => y.id === d.id), g = c.goal.get(x.goal_id), p = X.at(g, x.level, x.start); ed = { g, x };
    openDialog(x.level === 'day' && P.varies(c, g) ? '할 내용 고치기' : '중간 목표 고치기', html`<label class="field"><span>이룰 것</span><input name="title" value="${x.title}" maxlength="200" autofocus autocomplete="off"></label><label class="field"><span>언제 (${X.LEVEL_NAME[x.level]})</span><select name="start">${X.periodsOf(g, x.level).map(q => html`<option value="${q.start}" ${q === p && 'selected'}>${q.name}${q.sub ? ` (${q.sub})` : ''}</option>`)}</select></label><label class="field"><span>위 목표</span>${parentSelect(c, g, p, x.parent_id) || html`<small>위 기간에 아직 중간 목표가 없습니다.</small>`}</label><p class="err" id="dlg-err" role="alert"></p><div class="row between"><button class="btn quiet danger" data-act="delPart">지우기</button><button class="btn primary" data-primary data-act="savePart">저장하기</button></div>`);
  },
  savePart() {
    const f = n => $(`#dialog [name=${n}]`).value, title = f('title').trim(), up = $('#dialog #add-parent'); if (!title) { $('#dlg-err').textContent = '이룰 것을 적어 주세요.'; return; }
    const undo = commit([put('parts', { ...ed.x, title, start: f('start'), parent_id: up ? up.value || null : ed.x.parent_id })]); closeDialog(); toast('저장했습니다.', undo);
  },
  delPart() { const undo = commit(dropNode(ctxOf(), 'parts', ed.x)); closeDialog(); toast('지웠습니다.', undo); },
});
document.addEventListener('submit', e => {
  const f = e.target; if (f.dataset.form !== 'part') return; e.preventDefault();
  const c = ctxOf(), g = c.goal.get(f.dataset.g), p = X.at(g, f.dataset.l, f.dataset.s), title = $('#add-part', f).value.trim(); if (!title) return $('#add-part', f).focus();
  const undo = commit([put('parts', { id: uid(), goal_id: g.id, parent_id: $('#add-parent', f)?.value || null, level: p.level, start: p.start, title, done_on: null, sort: X.partsIn(c, g, p).length, created: new Date().toISOString() })]);
  toast(`${p.name}에 더했습니다.`, undo); $('#add-part')?.focus({ preventScroll: true });
});
