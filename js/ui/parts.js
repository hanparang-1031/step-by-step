// 여러 화면이 함께 쓰는 그림과 조각
import { hue } from './hue.js';
import { html, raw } from '../core/html.js';
import { FORMS } from '../domain/forms.js';

const I = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M5.6 18.4l1.5-1.5M16.9 7.1l1.5-1.5"/>',
  week: '<rect x="3.5" y="5" width="17" height="14" rx="4"/><path d="M8.5 5v14M15.5 5v14"/>',
  year: '<path d="M4 6h10M8 12h12M4 18h7"/><path d="M4 3v18" opacity=".5"/>',
  home: '<path d="M5 20V10M10 20V4M15 20v-7M20 20V7"/>', split: '<path d="M4 12h5M9 12c4 0 3-6 8-6h3M9 12h11M9 12c4 0 3 6 8 6h3"/>',
  goals: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  gear: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>', swap: '<path d="M4 8.5h14M14 4.5l4 4-4 4M20 15.5H6M10 11.5l-4 4 4 4"/>',
  pin: '<path d="M9 4h6l-.8 6 3.3 3.5h-11L9.8 10z"/><path d="M12 13.5V20"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', down: '<path d="M5.5 9.5L12 16l6.5-6.5"/>', left: '<path d="M14.5 5.5L8 12l6.5 6.5"/>', right: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  reach: '<path d="M4 19l5-6 4 3 7-10"/><path d="M15 6h5v5"/>', sum: '<rect x="6" y="4" width="12" height="16" rx="4"/><path d="M6 12h12M6 16h12"/>', done: '<path d="M6 21V4M6 5h11l-2.5 3.5L17 12H6"/>',
  habit: '<path d="M5 12a7 7 0 0112-5l2 2M19 12a7 7 0 01-12 5l-2-2"/><path d="M19 5v4h-4M5 19v-4h4"/>', limit: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/>',
  keep: '<path d="M3 8h18M3 16h18"/><circle cx="12" cy="12" r="2"/>', dir: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>', find: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
};
export const icon = (n, size = 22) => raw(`<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`);
// 목표의 순위. 집중 목표만 강조색을 받고 나머지는 차분한 색이 된다.
// 목표의 순위와 색. 뉴트로는 순위로, 플래너는 목표의 색으로 칠한다.
export const tone = g => raw(`data-rank="${g.status === 'focus' ? 'focus' : g.status === 'keep' ? 'keep' : 'rest'}" ${hue(g)}`);
export const formTag = g => html`<span class="tag">${icon(g.form, 15)}${FORMS[g.form].name}</span>`;
// 불빛 칸 막대. want를 주면 오늘까지 와 있을 자리에 선을 긋는다.
export const bar = (v, label, want = null) => html`<div class="bar" role="img" aria-label="${label}"><span><i style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></i></span>${want != null && html`<u style="left:${Math.round(Math.min(1, want) * 100)}%"></u>`}</div>`;

// 화면에 사는 컴퓨터 친구. 표정으로 지금 상태를 말한다: joy 잘 됨, ok 괜찮음, try 기운 내기, nap 아직 기록 없음
const FACE = {
  joy: '<path class="b-face" d="M33 41q5-7 10 0M57 41q5-7 10 0"/><path class="b-mouth" d="M42 48h16q-1 10-8 10t-8-10z"/>',
  ok: '<circle class="b-eye" cx="38" cy="39" r="3.6"/><circle class="b-eye" cx="62" cy="39" r="3.6"/><path class="b-face" d="M43 49q7 7 14 0"/>',
  try: '<circle class="b-eye" cx="38" cy="41" r="3.6"/><circle class="b-eye" cx="62" cy="41" r="3.6"/><path class="b-face" d="M32 33l8 2M68 33l-8 2M45 52h10"/>',
  nap: '<path class="b-face" d="M33 40q5 5 10 0M57 40q5 5 10 0M47 51h6"/>',
};
export const mood = s => (s == null ? 'nap' : s >= 0.85 ? 'joy' : s >= 0.6 ? 'ok' : 'try');
export const buddy = (m = 'ok', size = 96) => raw(`<svg class="buddy ${m === 'joy' ? 'hop' : ''}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><path class="b-drop" d="M20 13h68a7 7 0 017 7v50a7 7 0 01-7 7H20zM16 82h76v14H16z"/><path class="b-case" d="M36 72h28v10H36z"/><rect class="b-case" x="10" y="7" width="80" height="66" rx="11"/><rect class="b-glass" x="20" y="17" width="60" height="46" rx="8"/>${FACE[m]}<ellipse class="b-cheek" cx="30" cy="49" rx="4.5" ry="3"/><ellipse class="b-cheek" cx="70" cy="49" rx="4.5" ry="3"/><rect class="b-case" x="10" y="79" width="80" height="14" rx="6"/><circle class="b-lamp" cx="21" cy="86" r="2.6"/><path class="b-face" d="M58 86h22"/></svg>`);
export const leds = (done, total) => html`<div class="leds" role="img" aria-label="할 일 ${total}개 가운데 ${done}개 마침">${Array.from({ length: Math.min(20, Math.max(total, 1)) }, (_, i) => html`<i class="${i < done ? 'on' : ''}"></i>`)}</div>`;
export const seg = (name, value, options, extra = '') => html`<div class="seg" role="group" aria-label="${extra}">${options.map(([v, t]) => html`<button type="button" data-act="${name}" data-v="${v}" data-key="${name}-${v}" aria-pressed="${`${String(v) === String(value)}`}">${t}</button>`)}</div>`;
export const empty = (title, text, btn) => html`<div class="empty">${buddy('nap', 96)}<h3>${title}</h3><p>${text}</p>${btn}</div>`;
// 기록이 두 번 이상일 때 보여 주는 선 그래프
export function lineChart(points, o) {
  const W = 640, H = 200, L = 46, R = 14, T = 14, B = 26, vs = points.map(p => p.v).concat(o.lines.flatMap(l => l.v)), lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo || 1) * 0.12;
  const y = v => T + (H - T - B) * (1 - (v - lo + pad) / (hi - lo + pad * 2)), x = t => L + (W - L - R) * t;
  const lab = [lo, (lo + hi) / 2, hi].map(v => `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(1)}</text><path class="grid" d="M${L} ${y(v)}H${W - R}"/>`).join('');
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.label}">${raw(lab)}${o.lines.map(l => raw(`<path class="guide" d="M${x(0)} ${y(l.v[0])}L${x(1)} ${y(l.v[1])}"/>`))}${raw(`<path class="line" d="M${points.map(p => `${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('L')}"/>`)}${points.map(p => html`<circle cx="${x(p.t)}" cy="${y(p.v)}" r="4.5" class="dot"><title>${p.name}</title></circle>`)}<text x="${L}" y="${H - 6}">${o.from}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${o.to}</text></svg>`;
}
export const parseNum = v => { const s = String(v).replace(/[,\s]/g, ''); return s === '' || !Number.isFinite(+s) ? null : +s; };
