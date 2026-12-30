// 행동의 양을 재는 단위. 드롭다운의 보기는 모두 이 표에서 나오고, 없는 단위는 직접 적는다.
export const UNITS = [
  ['시간', ['분', '시간']],
  ['횟수', ['번', '세트', '개']],
  ['분량', ['페이지', '장', '권', '문제', '단어', '강의']],
  ['거리', ['km', 'm', '걸음']],
  ['그 밖의 수량', ['잔', '곡', '명', '원', '만원']],
];
export const MAX_UNIT = 10;
const ALL = UNITS.flatMap(([, l]) => l), MINUTES = { 분: 1, 시간: 60 };
export const isListed = u => ALL.includes(u);
export const isTime = u => u in MINUTES;
// 시간으로 재는 양은 걸리는 시간을 따로 묻지 않고 바로 분으로 바꾼다.
export const toMinutes = (v, u) => (v == null || !isTime(u) ? null : Math.round(v * MINUTES[u]));
