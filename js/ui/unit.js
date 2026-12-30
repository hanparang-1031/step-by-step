// 단위 고르기. 보기에서 고르고, 없으면 기타를 골라 직접 적는다.
import { html, raw, $ } from '../core/html.js';
import { UNITS, MAX_UNIT, isListed } from '../domain/units.js';

const OWN = '_own';
// o.f는 초안에서 값을 둘 자리, o.name은 작은 창에서 값을 읽을 이름이다. o.on을 주면 그 입력 처리에 o.key와 함께 알린다.
export function unitPick(value, o) {
  const own = !isListed(value), id = o.id || `u-${(o.f || o.name).replace(/\W/g, '-')}`, to = o.f ? raw(`data-in="unit" data-f="${o.f}"`) : raw(`data-in="${o.on || 'unit'}" data-id="${o.key || ''}"`);
  return html`<span class="unit ${own ? 'own' : ''}"><select id="${id}-pick" ${to} name="${o.name ? `${o.name}-pick` : ''}" aria-label="${o.label}">${UNITS.map(([name, list]) => html`<optgroup label="${name}">${list.map(u => html`<option value="${u}" ${u === value && 'selected'}>${u}</option>`)}</optgroup>`)}<optgroup label="기타"><option value="${OWN}" ${own && 'selected'}>직접 입력</option></optgroup></select><input id="${id}" ${to} name="${o.name || ''}" maxlength="${MAX_UNIT}" value="${own ? value : ''}" placeholder="예: 바퀴" autocomplete="off" aria-label="${o.label} 직접 입력" ${!own && 'hidden'}></span>`;
}
// 고른 값을 돌려주고, 직접 입력 칸을 열거나 닫는다. 바꾸는 중이면 null이다.
export function readUnit(el) {
  const box = el.closest('.unit'), pick = $('select', box), own = $('input', box), mine = pick.value === OWN;
  box.classList.toggle('own', mine); own.hidden = !mine;
  if (el === pick && mine) own.focus();
  return mine ? own.value.trim() : pick.value;
}
export const unitOfPick = name => readUnit($(`#dialog [name="${name}-pick"]`));
