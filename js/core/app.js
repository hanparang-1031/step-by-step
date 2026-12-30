// 주소와 화면 연결, 누르기와 입력 처리
import { $, html } from './html.js';
import { subscribe, store } from './store.js';

const routes = new Map(), acts = {}, inputs = {};
export const route = (name, view) => routes.set(name, view);
export const on = o => Object.assign(acts, o);
export const onInput = o => Object.assign(inputs, o);
export const go = (hash) => { if (location.hash === `#${hash}`) render(); else location.hash = hash; };
export const where = () => { const [name, ...rest] = location.hash.slice(1).split('/'); return { name: name || 'home', args: rest.map(decodeURIComponent) }; };
/* 적는 도중에 화면을 다시 그리면 한글 조합이 끊긴다. 그래서 다른 곳을 누르거나 창을 닫을 때 저장한다. */
let waiting = null, pressed = false, late = false;
// 다른 단추를 누르는 순간에 다시 그리면 그 단추가 바뀌어 눌리지 않는다. 손을 뗀 뒤에 저장한다.
export function lazy(type, save) { waiting = save; if (type !== 'change') return; if (pressed) late = true; else flushInput(); }
const flushInput = () => { const f = waiting; waiting = null; f?.(); };
export const run = (name, data = {}, el = null) => acts[name]?.(data, el);

let last = '', shell = null;
export const setShell = f => { shell = f; };
export function render() {
  if (!store.state) return;
  const w = where(), view = routes.get(w.name) || routes.get('home'), main = $('#main'), moved = last !== location.hash, f = document.activeElement;
  const mark = !moved && f && main.contains(f) ? { key: f.dataset.key || f.id, s: f.selectionStart, e: f.selectionEnd } : null;
  main.innerHTML = view.render(...w.args); shell?.(view, w); view.after?.(...w.args);
  document.title = `${view.title} · Step By Step`;
  if (moved) { last = location.hash; window.scrollTo(0, 0); if (document.body.dataset.ready) main.focus({ preventScroll: true }); }
  else if (mark?.key) { const t = $(`[data-key="${CSS.escape(mark.key)}"], #${CSS.escape(mark.key)}`, main); if (t) { t.focus({ preventScroll: true }); if (mark.s != null && t.setSelectionRange) try { t.setSelectionRange(mark.s, mark.e); } catch { /* 글자 칸이 아니면 넘어간다 */ } } }
  document.body.dataset.ready = '1';
}
export function start() {
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled || el.matches('input,select,textarea')) return;
    e.preventDefault(); run(el.dataset.act, el.dataset, el);
  });
  document.addEventListener('pointerdown', () => { pressed = true; }, true);
  for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => setTimeout(() => { pressed = false; if (late) { late = false; flushInput(); } }), true);
  const feed = e => { const el = e.target.closest('[data-in]'); if (el) inputs[el.dataset.in]?.(el, e.type); };
  document.addEventListener('input', feed); document.addEventListener('change', feed);
  window.addEventListener('pagehide', flushInput); document.addEventListener('visibilitychange', () => { if (document.hidden) flushInput(); });
  window.addEventListener('hashchange', render); subscribe(render);
}

/* 알림줄: 저장 결과를 알리고 바로 되돌릴 수 있게 한다. */
let toastTimer, undoFn;
export function toast(text, undo) {
  undoFn = undo; clearTimeout(toastTimer);
  $('#toast').innerHTML = html`<div class="toast"><span>${text}</span>${undo && html`<button class="btn tiny" data-act="undo">되돌리기</button>`}</div>`;
  toastTimer = setTimeout(() => { $('#toast').innerHTML = ''; undoFn = null; }, undo ? 9000 : 4000);
}
on({ undo() { const f = undoFn; $('#toast').innerHTML = ''; undoFn = null; f?.(); }, go: d => go(d.to) });

/* 작은 창: 적은 내용이 있으면 실수로 닫히지 않는다. */
let dirty = false;
export function openDialog(title, body, wide = false) {
  const d = $('#dialog'); dirty = false;
  d.className = wide === true ? 'wide' : wide || '';
  d.innerHTML = html`<div class="dlg-head"><h2 id="dlg-title">${title}</h2><button class="icon-btn" data-act="closeDialog" aria-label="창 닫기">✕</button></div><div class="dlg-body">${body}</div><div class="dlg-keep" hidden role="alert"><p>아직 저장하지 않은 내용이 있습니다.</p><div class="row"><button class="btn" data-act="keepDialog">계속 쓰기</button><button class="btn quiet" data-act="dropDialog">저장하지 않고 닫기</button></div></div>`;
  if (!d.open) d.showModal();
  ($('[autofocus]', d) || $('input,textarea,select,.dlg-body button', d))?.focus();
}
export const closeDialog = () => { dirty = false; const d = $('#dialog'); if (d.open) d.close(); };
const tryClose = () => { if (!dirty) return closeDialog(); const k = $('.dlg-keep'); k.hidden = false; $('button', k).focus(); };
export function setupDialog() {
  const d = $('#dialog');
  d.addEventListener('input', e => { if (!e.target.closest?.('[data-auto]')) dirty = true; }); // 저절로 저장되는 칸은 묻지 않는다
  d.addEventListener('close', () => flushInput());
  d.addEventListener('cancel', e => { e.preventDefault(); tryClose(); });
  d.addEventListener('click', e => { if (e.target === d) tryClose(); });
  d.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input') && !e.isComposing) { e.preventDefault(); if (e.target.closest('[data-auto]')) return e.target.blur(); $('[data-primary]', d)?.click(); } });
}
on({ closeDialog: tryClose, keepDialog() { $('.dlg-keep').hidden = true; $('.dlg-body input,.dlg-body textarea')?.focus(); }, dropDialog: closeDialog });
