// 화면 글자를 안전하게 만드는 도구. 넣는 값은 모두 자동으로 글자 처리된다.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = v => String(v).replace(/[&<>"']/g, c => ESC[c]);
const one = v => (v == null || v === false || v === true ? '' : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(one).join('') : esc(v));
export const html = (parts, ...vals) => new Safe(parts.reduce((o, p, i) => o + p + (i < vals.length ? one(vals[i]) : ''), ''));
export const raw = s => new Safe(s);
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
