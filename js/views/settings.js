import * as D from '../core/dates.js';
import { html } from '../core/html.js';
import { shortcut, widget, setting, commit, exportData, restore, store, quit, enterDemo, load } from '../core/store.js';
import { on, onInput, go, render, toast, openDialog, closeDialog } from '../core/app.js';
import { seg, parseNum, icon, buddy } from '../ui/parts.js';
import { put } from '../domain/build.js';
import { sample } from '../domain/sample.js';
import { PHONE, EDITION } from '../core/place.js';
import { linkSection } from '../ui/link.js';
import { link } from '../sync/control.js';
import '../ui/slot.js';

const PALETTES = [['sticker', '스티커 다이어리', '분홍 창에 살구색 스티커, 하늘색과 노랑'], ['soda', '오렌지 소다', '살구색 벽에 주황 소다, 포도 보라와 청록'], ['comic', '토요일 만화', '회분홍 벽에 다홍, 하늘 파랑과 겨자'], ['video', '비디오 가게', '하얀 진열장에 청록 간판, 진분홍과 노랑'], ['mint', '민트 초코', '민트 벽에 초콜릿 선, 살구와 캐러멜'], ['jelly', '젤리 오락실', '연보라 벽에 분홍 간판, 포도와 소다']];
// 없어진 테마를 골라 두었다면 첫 테마로 보여 준다.
const paletteOf = l => (PALETTES.some(p => p[0] === l.palette) ? l.palette : PALETTES[0][0]);
// 화면 스타일. 고른 적이 없으면 2판의 플래너로 보여 준다. 뉴트로의 색 테마는 palette에 따로 남겨 둔다.
const skinOf = l => (l.skin === 'retro' ? 'retro' : 'planner');
const night = matchMedia('(prefers-color-scheme: dark)');
export function applyLook() { const r = document.documentElement, l = setting('look', {}); r.dataset.theme = ['light', 'dark'].includes(l.theme) ? l.theme : night.matches ? 'dark' : 'light'; r.dataset.palette = skinOf(l) === 'planner' ? 'planner' : paletteOf(l); r.dataset.size = l.size || 'm'; r.dataset.motion = l.motion || 'on'; }
night.addEventListener('change', applyLook);
const swatch = ([id, name, note], now) => html`<button type="button" class="theme" data-palette="${id}" data-act="palette" data-v="${id}" data-key="palette-${id}" aria-pressed="${`${id === now}`}"><span class="t-pic" aria-hidden="true"><span class="t-win"><i></i><span><u></u><u></u><em></em></span></span>${buddy('ok', 62)}</span><b>${name}${id === now && icon('check', 20)}</b><small>${note}</small></button>`;
let blocked = false; // Windows의 시작 앱 목록에서 꺼 두었는지
let login = null; // 컴퓨터를 켤 때 작은 창을 함께 여는지. 설정 화면을 열 때 물어본다.
const look = (k, v) => { commit([put('settings', { id: 'look', value: { ...setting('look', {}), [k]: v } })]); applyLook(); toast('설정을 저장했습니다.'); };
export const view = {
  title: '설정', nav: 'settings',
  render() {
    const l = setting('look', {}), n = store.state, can = !PHONE && 'Notification' in window;
    return html`<div class="head"><div><h1>설정</h1><p>바꾸면 바로 저장되고, 앱을 다시 켜도 그대로입니다.</p></div></div>
    ${linkSection()}
    <section class="panel"><h2>화면 스타일</h2><p class="sub">누르면 바로 바뀝니다. 목표와 기록은 그대로입니다.</p><div class="themes skins" role="group" aria-label="화면 스타일">${[['planner', 'planner', '플래너', '흰 카드와 가는 선, 선명한 다섯 색, 큰 숫자'], ['retro', paletteOf(l), '뉴트로', '굵은 선과 그림자, 컴퓨터 친구, 색 테마 여섯 가지']].map(([id, pal, name, note]) => html`<button type="button" class="theme" data-palette="${pal}" data-act="skin" data-v="${id}" data-key="skin-${id}" aria-pressed="${String(skinOf(l) === id)}"><span class="t-pic" aria-hidden="true"><span class="t-win"><i></i><span><u></u><u></u><em></em></span></span><span class="t-dots">${[1, 2, 3, 4, 5].map(n => html`<i data-hue="${n}"></i>`)}</span></span><b>${name}${skinOf(l) === id && icon('check', 20)}</b><small>${note}</small></button>`)}</div></section>
    ${skinOf(l) === 'planner' ? '' : html`<section class="panel"><h2>색 테마</h2><p class="sub">누르면 바로 바뀝니다. 테마마다 색 조합은 다르지만 색이 맡은 일은 같습니다.</p><div class="themes" role="group" aria-label="색 테마">${PALETTES.map(p => swatch(p, paletteOf(l)))}</div><ul class="meaning">${[['a', '할 일', '지금 할 일, 집중 목표'], ['s', '곁들임', '틈틈이 하는 목표'], ['p', '고른 것', '지금 고른 것, 오늘'], ['f', '창 제목', '창 윗줄에만'], ['w', '주의', '손볼 것이 있을 때만']].map(([k, n, x]) => html`<li><i class="m-${k}"></i><div><b>${n}</b><small>${x}</small></div></li>`)}</ul></section>`}
    <section class="panel"><h2>화면</h2><div class="field"><span class="label">밝기</span>${seg('theme', l.theme || 'auto', [['auto', PHONE ? '휴대폰에 맞춤' : '컴퓨터에 맞춤'], ['light', '밝게'], ['dark', '어둡게']], '밝기')}</div><div class="field"><span class="label">글자 크기</span>${seg('size', l.size || 'm', [['m', '보통'], ['l', '크게'], ['xl', '아주 크게']], '글자 크기')}</div><div class="field"><span class="label">움직임</span>${seg('motion', l.motion || 'on', [['on', '켜기'], ['off', '끄기']], '움직임')}</div></section>
    <section class="panel"><h2>실행 돕기</h2><div class="field"><span class="label">쓸 수 있는 시간과 비워 둘 때</span><button class="btn" data-act="hours">시간 정하기</button><small>적어 두면 시간표에서 빈 시간에 할 일을 제안합니다.</small></div><label class="field narrow"><span>한 주에 쓸 수 있는 시간 <em>선택</em></span><span class="with-unit"><input data-in="budget" inputmode="decimal" value="${setting('budget', 0) ? setting('budget') / 60 : ''}"><b>시간</b></span><small>정해 두면 계획이 이 시간을 넘을 때 시간표 화면에서 알려 드립니다.</small></label>${can ? html`<div class="field"><span class="label">시각 알림</span>${seg('notify', setting('notify', false) && Notification.permission === 'granted' ? 1 : 0, [[0, '끄기'], [1, '켜기']], '알림')}<small>행동에 시각을 정해 두면 알려 드립니다. 이 앱이 브라우저에 열려 있을 때만 울립니다.</small></div>` : ''}</section>
    <section class="panel"><h2>내 기록 지키기</h2><p>${PHONE ? '기록은 이 휴대폰 안에 저장됩니다.' : '기록은 이 컴퓨터의 data 폴더에 저장됩니다. 날마다 자동으로 복사본을 만들고 14개까지 보관합니다.'} ${link.on ? '연결한 GitHub의 비공개 저장소에도 올라갑니다. 다른 곳으로는 보내지 않습니다.' : '바깥으로 보내지 않습니다.'}</p>${store.demo ? html`<p class="muted">예시 화면에서는 백업을 쓸 수 없습니다.</p>` : html`<div class="row"><button class="btn" data-act="backup">백업 파일 만들기</button>${PHONE ? '' : html`<label class="btn" for="file">백업 불러오기</label><input class="sr" type="file" id="file" accept=".json,application/json" data-in="file">`}</div>`}<p class="muted">목표 ${n.goals.length}개, 기록 ${n.logs.length}개가 있습니다.</p></section>
    ${PHONE ? '' : html`<section class="panel"><h2>빠른 키</h2><dl class="keys">${[['D', '대시보드'], ['T', '오늘'], ['W', '주간 시간표'], ['M', '월 달력'], ['Y', '한 해'], ['G', '목표'], ['N', '새 목표'], ['Esc', '창 닫기']].map(([k, v]) => html`<div><dt><kbd>${k}</kbd></dt><dd>${v}</dd></div>`)}</dl></section>`}
    ${store.demo || PHONE ? '' : html`<section class="panel" id="widget"><h2>바탕화면 작은 창</h2><p>오늘 할 일만 담은 작은 창을 바탕화면에 띄웁니다. 여기에서 체크한 것은 이 화면에도 바로 나타납니다.</p><div class="field"><span class="label">컴퓨터를 켤 때</span>${seg('login', login ? 1 : 0, [[0, '열지 않기'], [1, '함께 열기']], '컴퓨터를 켤 때 작은 창')}${login && blocked ? html`<small><b>지금은 Windows가 막고 있어 열리지 않습니다.</b> 작업 관리자(Ctrl+Shift+Esc)의 시작 앱에서 Step By Step을 '사용'으로 바꿔 주세요.</small>` : html`<small>컴퓨터를 켜면 외장 하드가 연결되기를 기다렸다가 엽니다. 외장 하드 없이 켜면 열리지 않습니다.</small>`}</div><div class="row end"><button class="btn primary" data-act="openWidget">작은 창 열기</button></div></section>
    <section class="panel"><h2>바탕화면 바로가기</h2><p>바탕화면의 아이콘을 두 번 누르면 바로 켜집니다. 외장 하드가 연결되어 있어야 합니다.</p><p class="muted">아이콘을 지웠거나 열리지 않으면 다시 만들어 주세요.</p><div class="row end"><button class="btn" data-act="shortcutSmall">작은 창 바로가기 만들기</button><button class="btn" data-act="shortcut">Step By Step 바로가기 만들기</button></div></section>`}
    <section class="panel"><h2>그 밖에</h2><p class="muted">Step By Step ${EDITION}판</p><div class="row">${!store.demo && html`<button class="btn" data-act="demo">예시 화면 둘러보기</button>${PHONE ? '' : html`<button class="btn" data-act="quit">앱 끄기</button>`}`}${store.demo && html`<button class="btn primary" data-act="leaveDemo">내 목표로 돌아가기</button>`}</div></section>`;
  },
  after() { if (login == null && !store.demo && !PHONE) widget().then(r => { login = r.login; blocked = r.blocked; if (login) render(); }).catch(() => {}); },
};
let pending = null;
onInput({
  budget(el, type) { if (type !== 'change') return; const v = parseNum(el.value); commit([put('settings', { id: 'budget', value: v > 0 ? Math.round(v * 60) : 0 })]); toast(v > 0 ? `한 주 ${v}시간으로 정했습니다.` : '시간 한도를 지웠습니다.'); },
  async file(el, type) {
    if (type !== 'change' || !el.files[0]) return;
    try { pending = JSON.parse(await el.files[0].text()); } catch { pending = null; }
    el.value = '';
    if (!['stepbystep', 'kankan', 'orbit365'].includes(pending?.app) || !Array.isArray(pending.goals)) return toast('Step By Step에서 만든 백업 파일이 아닙니다.');
    openDialog('백업을 불러올까요?', html`<p>${D.fmtYear(pending.saved.slice(0, 10))}에 만든 파일입니다. 목표 ${pending.goals.length}개, 기록 ${pending.logs.length}개가 들어 있습니다.</p><p>지금 내용은 이 파일로 바뀝니다. 바꾸기 전 상태는 data 폴더 안 backups 폴더에 따로 남깁니다.</p><div class="row end"><button class="btn quiet" data-act="dropDialog">그만두기</button><button class="btn primary" data-act="doRestore">불러오기</button></div>`);
  },
});
on({
  palette: d => look('palette', d.v), skin: d => look('skin', d.v), theme: d => look('theme', d.v), size: d => look('size', d.v), motion: d => look('motion', d.v),
  async notify(d) { if (d.v === '1' && await Notification.requestPermission() !== 'granted') return toast('브라우저에서 알림을 막아 두었습니다. 주소창 왼쪽 단추에서 허용해 주세요.'); commit([put('settings', { id: 'notify', value: d.v === '1' })]); toast('설정을 저장했습니다.'); },
  backup() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(exportData(), null, 1)], { type: 'application/json' })); a.download = `Step By Step-백업-${D.today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('백업 파일을 내려받았습니다.'); },
  async doRestore() { try { await restore(pending); closeDialog(); applyLook(); toast('백업을 불러왔습니다.'); } catch (e) { closeDialog(); toast(`불러오지 못했습니다. ${e.message} 지금 내용은 그대로입니다.`); } },
  async shortcut() { try { await shortcut(); toast('바탕화면에 Step By Step 바로가기를 만들었습니다.'); } catch (e) { toast(e.message); } },
  async shortcutSmall() { try { await shortcut(true); toast('바탕화면에 작은 창 바로가기를 만들었습니다.'); } catch (e) { toast(e.message); } },
  async openWidget() { try { await widget('open'); toast('바탕화면에 작은 창을 열었습니다.'); } catch (e) { toast(e.message); } },
  async login(d) { try { ({ login, blocked } = await widget(d.v === '1' ? 'login' : 'logout')); render(); toast(login ? '컴퓨터를 켤 때 작은 창도 함께 엽니다.' : '컴퓨터를 켤 때 열지 않습니다.'); } catch (e) { toast(e.message); } },
  demo() { enterDemo(sample(D.today())); applyLook(); go('home'); },
  async leaveDemo() { await load(); applyLook(); go('home'); },
  quit() { openDialog('앱을 끌까요?', html`<p>기록은 모두 저장되어 있습니다. 다시 켜려면 바탕화면의 Step By Step이나 Step By Step.exe 파일을 두 번 누르세요.</p><div class="row end"><button class="btn quiet" data-act="dropDialog">그대로 두기</button><button class="btn primary" data-act="doQuit">끄기</button></div>`); },
  async doQuit() { await quit().catch(() => {}); closeDialog(); store.closed = true; document.body.innerHTML = '<main class="bye"><h1>앱을 껐습니다</h1><p>이 창을 닫아도 됩니다.</p></main>'; },
});
