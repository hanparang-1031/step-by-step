// 목표를 알아보는 색. 플래너에서는 모든 화면에서, 뉴트로에서는 시간표와 기록 그림에서만 쓴다. 만든 순서대로 다섯 색을 돌려 쓴다.
import { html, raw } from '../core/html.js';
import { ctxOf } from '../core/store.js';

export const COLORS = 5;
export function hue(g) { const l = [...ctxOf().state.goals].sort((a, b) => (a.created < b.created ? -1 : a.created > b.created ? 1 : (a.sort || 0) - (b.sort || 0) || (a.id < b.id ? -1 : 1))); return raw(`data-hue="${(Math.max(0, l.findIndex(x => x.id === g.id)) % COLORS) + 1}"`); }
// 하루의 일을 한 칸씩. 마친 일은 그 목표의 색으로 찬다.
export const segs = (c, day) => html`<div class="segs" aria-hidden="true">${[...day.items.map(i => ({ g: i.goal, done: !!i.log })), ...[...day.parts, ...day.steps].map(x => ({ g: c.goal.get(x.goal_id), done: !!x.done_on }))].sort((x, y) => y.done - x.done).slice(0, 16).map(x => html`<i class="${x.done ? 'on' : ''}" ${hue(x.g)}></i>`)}</div>`;
