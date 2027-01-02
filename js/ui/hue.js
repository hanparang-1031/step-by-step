// 목표를 알아보는 색. 시간표, 달력, 횟수를 나타내는 동그라미와 기록 그림에서만 쓴다. 만든 순서대로 다섯 색을 돌려 쓴다.
import { raw } from '../core/html.js';
import { ctxOf } from '../core/store.js';

export const COLORS = 5;
export function hue(g) { const l = [...ctxOf().state.goals].sort((a, b) => (a.created < b.created ? -1 : a.created > b.created ? 1 : (a.sort || 0) - (b.sort || 0) || (a.id < b.id ? -1 : 1))); return raw(`data-hue="${(l.findIndex(x => x.id === g.id) % COLORS) + 1}"`); }
