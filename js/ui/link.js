// 기록 연동: 설정 화면의 칸, 화면 위의 알림줄, 물어보는 창
import { html, $ } from '../core/html.js';
import { on, toast, render, go, openDialog, closeDialog, where } from '../core/app.js';
import { store } from '../core/store.js';
import { PHONE, LOOSE } from '../core/place.js';
import { REPO } from '../sync/github.js';
import { link, onLink, connect, disconnect, syncNow, reply } from '../sync/control.js';

const HERE = PHONE ? '휴대폰' : '컴퓨터';
const MAKE = `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent(`step-by-step ${PHONE ? 'phone' : 'pc'}`)}&description=${encodeURIComponent('Step By Step이 기록을 읽고 쓰는 열쇠')}&expires_in=366&contents=write`;
const ago = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`; };
const bad = () => link.on && !['ok', 'work', 'ask', 'net', 'busy'].includes(link.kind);
const says = () => (link.kind === 'work' && !link.at ? '처음으로 맞추고 있습니다. 창을 닫지 말아 주세요.' : link.kind === 'ask' ? '맞추기 전에 정할 것이 있습니다.' : link.text || (link.at ? `${ago(link.at)}에 맞췄습니다.` : '곧 맞춥니다.'));
export function linkSection() {
  if (store.demo) return '';
  return html`<section class="panel" id="link"><h2>휴대폰과 컴퓨터 맞추기</h2>${!link.on ? html`<p>내 GitHub의 비공개 저장소 <b>${REPO}</b>를 거쳐 휴대폰과 컴퓨터의 기록을 같게 맞춥니다. 인터넷이 없을 때 적은 것은 다시 연결되면 맞춥니다.</p>
    <p>이 ${HERE}만 쓰는 접속 열쇠를 만들어 아래에 붙여 넣어 주세요. 열쇠는 이 ${HERE}에만 저장됩니다.</p>
    <div class="row"><a class="btn" href="${MAKE}" target="_blank" rel="noopener noreferrer">GitHub에서 열쇠 만들기</a></div>
    <label class="field"><span>접속 열쇠</span><input id="link-key" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"><small>열쇠를 만들 때 Repository access에서 Only select repositories를 누르고 ${REPO}만 골라 주세요.</small></label>
    <div class="row end"><button class="btn primary" data-act="linkOn">연결하기</button></div>`
    : html`<p class="link-now" data-kind="${link.kind}" role="status">${says()}</p>${link.left ? html`<p class="muted">아직 올리지 않은 변경이 ${link.left}개 있습니다.</p>` : ''}
    <div class="row">${link.kind === 'ask' ? html`<button class="btn primary" data-act="linkAsk">정하기</button>` : html`<button class="btn" data-act="linkNow">지금 맞추기</button>`}<button class="btn quiet" data-act="linkOff">연결 끊기</button></div>`}</section>`;
}
const bar = (text, button, act) => html`<div class="save-bar" role="status"><span>${text}</span><button class="btn tiny" data-act="${act}">${button}</button></div>`;
function draw() {
  const el = $('#sync'); if (!el) return; const here = where().name === 'settings';
  const now = store.demo || !link.ready ? '' : LOOSE ? html`<div class="save-bar" role="status"><span>먼저 이 화면을 홈 화면에 추가해 주세요. Safari의 공유 단추를 누르고 홈 화면에 추가를 고른 뒤, 홈 화면의 Step By Step을 열어 쓰면 됩니다.</span></div>`
    : link.kind === 'ask' ? bar('기록을 맞추기 전에 정할 것이 있습니다.', '정하기', 'linkAsk') : bad() && !here ? bar(link.text, '설정 열기', 'linkSet') : PHONE && !link.on && !here ? bar('이 휴대폰은 아직 컴퓨터와 연결되지 않았습니다.', '연결하기', 'linkSet') : '';
  if (el.dataset.now !== String(now)) { el.dataset.now = String(now); el.innerHTML = now; }
}
const typing = () => $('#dialog')?.open || document.activeElement?.matches('input,textarea,select');
onLink(() => { draw(); if (where().name === 'settings' && !typing()) render(); });
window.addEventListener('hashchange', draw); setInterval(() => { if (link.on && where().name === 'settings') { const p = $('.link-now'); if (p) p.textContent = says(); } }, 20000);

const choice = (act, v, name, what) => html`<button class="option" data-act="${act}" data-v="${v}"><b>${name}</b><small>${what}</small></button>`;
on({
  async linkOn(d, el) {
    const input = $('#link-key'), key = input.value.trim(); if (!key) { toast('접속 열쇠를 붙여 넣어 주세요.'); return input.focus(); }
    el.disabled = true; input.blur();
    try { await connect(key); render(); toast(link.kind === 'ok' ? '연결했습니다.' : link.kind === 'ask' ? '연결했습니다. 정할 것이 하나 있습니다.' : link.text || '연결했습니다.'); } catch (e) { el.disabled = false; toast(e.message); }
  },
  async linkNow() { await syncNow(); render(); if (link.kind === 'ok') toast('맞췄습니다.'); else if (link.text) toast(link.text); },
  linkSet: () => { go('settings'); setTimeout(() => $('#link')?.scrollIntoView(), 50); },
  linkOff() { openDialog('연결을 끊을까요?', html`<p>이 ${HERE}의 기록과 GitHub의 기록은 모두 그대로 남습니다. 이 ${HERE}에서 새로 적은 것만 올라가지 않습니다.</p><p>다시 연결하려면 접속 열쇠를 새로 붙여 넣어야 합니다.</p><div class="row end"><button class="btn quiet" data-act="dropDialog">그대로 두기</button><button class="btn primary" data-act="linkOffYes">연결 끊기</button></div>`); },
  async linkOffYes() { closeDialog(); await disconnect(); render(); toast('연결을 끊었습니다.'); },
  linkAsk() {
    if (link.ask?.what === 'first') return openDialog('두 곳에 모두 기록이 있습니다', html`<p>이 ${HERE}와 GitHub에 각각 목표가 있습니다. 어떻게 맞출까요?</p><div class="options">${choice('linkSay', 'merge', '둘 다 남기기', '양쪽의 목표와 기록을 모두 모읍니다. 같은 것이 다르게 적혀 있으면 GitHub의 것을 씁니다.')}${choice('linkSay', 'remote', 'GitHub의 기록만 쓰기', `이 ${HERE}에만 있는 목표와 기록은 지웁니다.`)}</div>`);
    openDialog('기록이 많이 사라졌습니다', html`<p>지난번에 맞춘 뒤로 이 ${HERE}에서 ${link.ask?.count || ''}개가 한꺼번에 없어졌습니다. 직접 지운 것이 아니라면 되살려 주세요.</p><div class="options">${choice('linkSay', 'bring', '되살리기', 'GitHub에 있는 내용을 이 기기에 다시 넣습니다.')}${choice('linkSay', 'drop', '그대로 지우기', '다른 기기와 GitHub에서도 지웁니다. 직접 지웠거나 백업을 불러왔을 때 고릅니다.')}</div>`);
  },
  async linkSay(d) { closeDialog(); await reply(d.v); render(); if (link.kind === 'ok') toast('맞췄습니다.'); else if (link.text) toast(link.text); },
});
