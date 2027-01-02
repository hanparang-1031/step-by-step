import { $, html } from './core/html.js';
import { load, store, sync, link, retry, setting, ctxOf, useBackend } from './core/store.js';
import { route, start, render, setShell, setupDialog, on, toast, go } from './core/app.js';
import { icon, buddy } from './ui/parts.js';
import * as D from './core/dates.js';
import * as P from './domain/plan.js';
import { uid } from './domain/build.js';
import { PHONE } from './core/place.js';
import { startLink } from './sync/control.js';
import './ui/link.js';
import { view as home } from './views/home.js';
import { view as today } from './views/today.js';
import { view as week, record } from './views/week.js';
import { view as month } from './views/month.js';
import { view as year } from './views/year.js';
import { list, detail } from './views/goals.js';
import { view as create } from './views/create.js';
import { view as review } from './views/review.js';
import { view as settings, applyLook } from './views/settings.js';

Object.entries({ home, today, week, record, month, year, goals: list, goal: detail, new: create, review, settings }).forEach(([k, v]) => route(k, v));
const NAV = [['home', '대시보드', 'home'], ['today', '오늘', 'today'], ['week', '시간표', 'week'], ['year', '한 해', 'year'], ['goals', '목표', 'goals']];
setShell(view => {
  // 메뉴는 한 번만 그리고 고른 표시만 바꾼다. 다시 그리면 펴지던 움직임과 키보드 위치가 끊긴다.
  const nav = $('#nav'); document.documentElement.dataset.page = view.nav; // 화면마다 다른 바탕 색
  if (!nav.firstChild) nav.innerHTML = html`<a class="brand" href="#home" aria-label="Step By Step 대시보드">${buddy('ok', 68)}<span>Step By Step</span></a><div class="nav-items">${[...NAV, ['settings', '설정', 'gear']].map(([k, n, i]) => html`<a href="#${k}" data-nav="${k}" class="${k === 'settings' ? 'set' : ''}">${icon(i, 24)}<span>${n}</span></a>`)}</div>`;
  nav.querySelectorAll('[data-nav]').forEach(a => { const now = a.dataset.nav === view.nav; a.classList.toggle('on', now); if (now) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('#demo').innerHTML = store.demo ? html`<div class="demo-bar"><span>예시 화면입니다. 여기에서 누른 목표와 기록은 저장되지 않습니다. 설정은 저장됩니다.</span><button class="btn tiny" data-act="leaveDemo">내 목표로 돌아가기</button></div>` : '';
});
document.addEventListener('savestatus', () => {
  $('#save').innerHTML = store.status === 'offline' ? html`<div class="save-bar" role="alert"><span>${PHONE ? '휴대폰에 저장하지 못했습니다. 저장 공간이 남아 있는지 확인해 주세요.' : '앱이 꺼져 저장을 기다리고 있습니다. 적은 내용은 브라우저에 남아 있습니다. Step By Step.exe 파일을 다시 열어 주세요.'}</span><button class="btn tiny" data-act="retry">다시 저장하기</button></div>` : '';
  if (store.status === 'rejected') toast(store.message);
});
on({ retry, skipNav: () => $('#main').focus() });
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select,dialog')) return;
  const to = { KeyD: 'home', KeyT: 'today', KeyW: 'week', KeyM: 'month', KeyY: 'year', KeyG: 'goals', KeyN: 'new' }[e.code]; if (to) { e.preventDefault(); go(to); }
});
// 칸에 적던 중에 창을 닫아도 마지막 내용까지 남긴다.
window.addEventListener('pagehide', () => { if (!store.closed) document.activeElement?.blur(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !store.closed) sync(); });

// 자정이 지나면 오늘 화면을 새 날짜로 바꾸고, 정한 시각에 한 번 알린다.
let day = D.today(); const rung = new Set();
setInterval(() => {
  if (store.closed || !store.state) return;
  const t = D.today(); if (t !== day) { day = t; rung.clear(); if (!$('#dialog').open) render(); }
  if (store.demo || !setting('notify', false) || !('Notification' in window) || Notification.permission !== 'granted') return;
  const n = new Date(), now = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
  for (const i of P.dayItems(ctxOf(), t)) if (i.kind === 'due' && !i.log && P.timeOn(ctxOf(), i.action, t) === now && !rung.has(i.key)) { rung.add(i.key); new Notification(i.action.title, { body: i.goal.title, tag: `${t}${i.key}` }); }
}, 20000);

const page = uid();
if (PHONE) useBackend((await import('./phone/backend.js')).phone);
link(page); setupDialog(); start();
try { await load(); applyLook(); render(); startLink(page); } catch (e) { $('#main').innerHTML = e.restart ? html`<div class="empty"><h1>새 버전을 받았습니다</h1><p>Step By Step 창을 모두 닫고 10초쯤 뒤에 Step By Step.exe 파일을 다시 열어 주세요. 기록은 그대로 있습니다.</p></div>` : html`<div class="empty"><h1>앱에 연결하지 못했습니다</h1><p>Step By Step.exe 파일을 다시 연 뒤 이 화면을 새로고침해 주세요.</p></div>`; }
