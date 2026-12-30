// 날짜 계산. 날짜는 항상 'YYYY-MM-DD' 글자로 다뤄 시간대 때문에 하루가 밀리는 일을 막는다.
const p2 = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => iso(new Date());
export const add = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
export const diff = (a, b) => Math.round((day(b) - day(a)) / 864e5);
export const span = (a, b) => (b < a ? 0 : diff(a, b) + 1);
export const dow = s => (day(s).getDay() + 6) % 7; // 0 = 월요일
export const weekStart = s => add(s, -dow(s));
export const monthStart = s => s.slice(0, 8) + '01';
export const monthEnd = s => { const d = day(s); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); };
export const quarter = s => {
  const y = +s.slice(0, 4), q = Math.floor((+s.slice(5, 7) - 1) / 3), a = `${y}-${p2(q * 3 + 1)}-01`;
  return { key: `${y}Q${q + 1}`, year: y, q: q + 1, start: a, end: monthEnd(`${y}-${p2(q * 3 + 3)}-01`) };
};
export const min = (a, b) => (a < b ? a : b);
export const max = (a, b) => (a > b ? a : b);
export const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
export const fmt = s => `${+s.slice(5, 7)}월 ${+s.slice(8)}일`;
export const fmtDow = s => `${fmt(s)} ${DAYS[dow(s)]}요일`;
export const fmtYear = s => `${s.slice(0, 4)}년 ${fmt(s)}`;
export const range = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 4000; d = add(d, 1)) out.push(d); return out; };
export const addYear = s => { const d = day(s); d.setFullYear(d.getFullYear() + 1); return add(iso(d), -1); };
