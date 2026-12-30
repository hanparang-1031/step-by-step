// 목표를 어떤 기간으로 나눌지 고르는 칸. 새 목표와 목표 고치기에서 함께 쓴다.
import { html } from '../core/html.js';
import { icon } from './parts.js';
import { LEVEL_NAME } from '../domain/periods.js';
import { ALL_LEVELS } from '../domain/build.js';

const USE = { quarter: '석 달마다 이룰 것', month: '달마다 이룰 것', week: '한 주에 할 몫', day: '날마다 할 몫' };
const SHOWN = { quarter: '대시보드와 오늘 화면에는 이번 분기의 목표까지만 나옵니다.', month: '대시보드와 오늘 화면에는 이번 달의 목표까지만 나옵니다.', week: '대시보드와 오늘 화면에는 이번 주의 목표까지 나옵니다.', day: '오늘 하루의 목표까지 모두 나옵니다.' };
export const levelText = levels => ['한 해', ...levels.map(l => LEVEL_NAME[l])].join(' → ');
// hidden은 고르지 않은 기간에 이미 적어 둔 내용의 개수
export const levelPick = (levels, { note = '', hidden = {} } = {}) => html`<div class="field"><span class="label" id="lv-t">어떤 기간으로 나눌까요?</span>${note && html`<small>${note}</small>`}<div class="options lv" role="group" aria-labelledby="lv-t">${ALL_LEVELS.map(l => { const on = levels.includes(l); return html`<button type="button" class="option ${on ? 'on' : ''}" data-act="level" data-v="${l}" data-key="level-${l}" aria-pressed="${String(on)}"><b>${LEVEL_NAME[l]}<i aria-hidden="true">${on ? icon('check', 16) : ''}</i></b><span>${USE[l]}</span></button>`; })}</div>
  <p class="result" aria-live="polite">${levels.length ? levelText(levels) : '나누지 않음'}</p><p class="muted">${levels.length ? SHOWN[levels.at(-1)] : '기간을 나누지 않고 목표 전체를 한 번에 봅니다.'}${levels.includes('day') ? ' 일은 주와 함께 켜집니다.' : ''}</p>${Object.entries(hidden).filter(([l, n]) => n && !levels.includes(l)).map(([l, n]) => html`<p class="muted">${LEVEL_NAME[l]}에 적어 둔 내용 ${n}개는 지우지 않고 숨깁니다. 다시 고르면 그대로 나옵니다.</p>`)}</div>`;
