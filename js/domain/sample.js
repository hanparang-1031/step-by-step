// 둘러보기용 예시. 저장되지 않으며 실제 기록과 섞이지 않는다.
import * as D from '../core/dates.js';
import { draftFor, build, put } from './build.js';
import { index, dayItems } from './plan.js';
import { at, parentOf } from './periods.js';

export function sample(today) {
  const start = D.add(today, -80), s = { goals: [], steps: [], actions: [], logs: [], targets: [], parts: [], reviews: [], settings: [], notes: [] };
  const run = ops => ops.forEach(o => { s[o.table] = s[o.table].filter(r => r.id !== o.row.id); s[o.table].push(o.row); });
  const add = (title, form, patch = {}, act = {}, status = 'focus') => { const d = draftFor(title, form, start); Object.assign(d, patch, { status }); Object.assign(d.act, act); run(build(d, s, start)); const g = s.goals.at(-1); g.sort = s.goals.length; return g; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const book = add('책 24권 읽기', 'sum', { why: '좋은 질문을 던지는 사람이 되고 싶어서', obWhen: '피곤해서 눈이 감기는 날', obThen: '한 쪽만 읽고 덮기' }, { title: '책 읽기', cue: '잠자리에 들기 전에', days: [0, 1, 2, 3, 4], helps: [{ title: '오디오북 듣기', amount: 20, unit: '분' }] });
  const gym = add('주 3회 근력 운동', 'habit', {}, { title: '근력 운동', cue: '퇴근하고 집에 오면', time: '19:30', days: [0, 2, 4], base: 40, min: 10, helps: [{ title: '산책하기', amount: 30, unit: '분' }, { title: '스트레칭하기', amount: 10, unit: '분' }] });
  const cert = add('데이터 자격증 따기', 'done', { obWhen: '야근한 날', obThen: '기출문제 다섯 개만 풀기' }, { title: '시험 공부', cue: '저녁을 먹은 뒤', days: [1, 3, 5], unit: '문제', base: 20, min: 5, minutes: 60 });
  add('비상금 600만원 모으기', 'sum', {}, { title: '저축 계좌로 옮기기', mode: 'month', monthDay: 25 }, 'keep');
  const late = add('야식 줄이기', 'limit', { allow: 4, allowEnd: 1, instead: '따뜻한 차 마시기' }, {}, 'keep');
  const w = add('체중 유지하기', 'keep', { low: 68, high: 71, unit: 'kg', fix: '사흘 동안 저녁 산책하기' }, {}, 'keep');
  const fam = add('부모님과 더 가깝게 지내기', 'dir', { promise: '주말에 함께 점심 먹기' }, {}, 'keep');
  const quarterly = add('분기마다 가계부 결산하기', 'habit', {}, { title: '석 달 지출 정리하기', unit: '시간', base: 2, min: 1 }, 'keep');
  const checkedAt = (d, name) => { const [h, m] = { '책 읽기': [22, 30], '근력 운동': [20, 20], '시험 공부': [20, 30] }[name] || [21, 0], x = new Date(`${d}T00:00`); x.setMinutes(h * 60 + m + Math.round(rnd() * 8 - 4) * 10); return x.toISOString(); };
  const log = (g, date, kind, amount, id, note = '') => put('logs', { id, goal_id: g.id, action_id: null, date, kind, level: null, amount, note, created: date, unit: '' });
  for (const d of D.range(start, today)) {
    const last = d === today;
    for (const i of dayItems(index(s), d)) {
      if (i.span) continue;
      if (i.kind !== 'due' && rnd() > 0.35) continue;
      const x = rnd(); if (last ? i.action.title !== '근력 운동' : x > 0.8) continue;
      const min = x > 0.68, h = !last && x > 0.58 && !min && i.action.helps[0]; run([put('logs', { id: `${d}_${i.action.id}`, goal_id: i.goal.id, action_id: i.action.id, date: d, kind: 'do', level: h ? 'swap' : min ? 'min' : 'base', amount: h ? h.amount : min ? i.amount.min : i.amount.base, note: h ? h.title : '', created: checkedAt(d, i.action.title), unit: h ? h.unit : i.goal.form === 'sum' ? '' : i.amount.unit })]);
    }
    if (rnd() < 0.5 && !last) run([log(late, d, 'slip', 1, `s${d}`)]);
    if (D.diff(start, d) % 7 === 0 && d < D.add(today, -6)) run([log(w, d, 'measure', Math.round((69.6 + Math.sin(D.diff(start, d) / 14) * 1.7 + rnd() * 0.4) * 10) / 10, `w${d}`)]);
  }
  s.steps.filter(x => x.goal_id === cert.id).slice(0, 1).forEach(x => run([put('steps', { ...x, done_on: D.add(start, 62) })]));
  // 분기에 한 번 하는 목표: 지난 분기는 마쳤고 이번 분기는 아직 남았다.
  const act = s.actions.find(x => x.goal_id === quarterly.id), q0 = at(quarterly, 'quarter', start), qd = D.min(D.add(q0.end, -5), D.add(today, -8));
  if (at(quarterly, 'quarter', today) !== q0) run([put('logs', { id: `${qd}_${act.id}`, goal_id: quarterly.id, action_id: act.id, date: qd, kind: 'do', level: 'base', amount: 2, note: '', created: qd, unit: '시간' })]);
  // 중간 목표 예시: 분기에서 하루까지 이어진 모습
  let n = 0; const part = (g, level, d, title, parent, done) => { const p = at(g, level, d), id = `q${n++}`; run([put('parts', { id, goal_id: g.id, parent_id: parent || null, level, start: p.start, title, done_on: done ? D.min(p.end, today) : null, sort: n, created: start })]); return id; };
  const ago = k => D.add(today, k), b0 = part(book, 'quarter', today, '과학책 3권 끝내기'), b1 = part(book, 'month', today, '첫 번째 과학책 끝까지 읽기', b0, true), b2 = part(book, 'month', today, '두 번째 과학책 절반 읽기', b0);
  part(book, 'week', today, '3장까지 읽기', b2); part(book, 'day', today, '읽은 곳 한 문단으로 정리하기', `q${n - 1}`); part(book, 'quarter', ago(60), '역사책으로 넓히기');
  const stage = s.steps.filter(x => x.goal_id === cert.id)[1], m = part(cert, 'month', today, '교재 앞 절반 보기', stage.id); part(cert, 'week', ago(-7), '1과부터 3과까지', m, true); const w4 = part(cert, 'week', today, '4과와 5과', m); part(cert, 'day', today, '4과 연습문제 풀기', w4); part(cert, 'day', ago(2), '5과 읽기', w4);
  const g0 = part(gym, 'quarter', today, '스쿼트 40kg 들기'); part(gym, 'month', today, '바른 자세 익히기', g0, true);
  part(quarterly, 'quarter', today, '한 해 예산표 새로 쓰기');
  const next = parentOf(book, at(book, 'month', ago(60))); run([put('targets', { id: 'tq', goal_id: book.id, level: 'quarter', start: next.start, amount: 7 })]);
  const first = s.steps.find(x => x.goal_id === fam.id), titles = ['먼저 안부 전화하기', '옛날 사진 함께 보기', '주말에 함께 점심 먹기'];
  s.steps = s.steps.filter(x => x !== first).concat(titles.map((title, i) => ({ ...first, id: `p${i}`, title, sort: i, due: i < 2 ? D.add(start, 7 + i * 30) : D.add(today, 5), done_on: i < 2 ? D.add(start, 5 + i * 30) : null })));
  // 시간표 예시: 책과 시험 공부는 요일마다 시각을 정했고, 가계부 정리는 아직 정하지 않았다.
  const slot = (g, week) => run([put('settings', { id: `slot-${s.actions.find(x => x.goal_id === g.id).id}`, value: { week, once: {} } })]); slot(book, { 0: '22:00', 1: '22:00', 2: '22:30', 3: '22:00', 4: '21:30' }); slot(cert, { 1: '19:30', 3: '19:30', 5: '10:00' });
  run([put('settings', { id: 'hours', value: { free: [{ days: [0, 1, 2, 3, 4], from: '19:00', to: '23:00' }, { days: [5, 6], from: '09:00', to: '18:00' }], keep: [] } })]);
  // 노트 예시
  const say = (g, back, body) => { const a = s.actions.find(x => x.goal_id === g.id), l = s.logs.filter(x => x.action_id === a.id && x.date < today).sort((x, y) => (x.date < y.date ? 1 : -1))[back]; if (l) run([put('notes', { id: l.id, goal_id: g.id, action_id: a.id, kind: 'day', date: l.date, body, created: l.date })]); };
  book.config.ask = '기억에 남은 문장은?';
  say(book, 0, { feel: 'right', ask: book.config.ask, answer: '좋은 질문은 답보다 오래 남는다.' }); say(book, 1, { feel: 'easy' }); say(book, 2, { feel: 'right', memo: '자기 전보다 저녁 먹고 바로 읽으니 덜 졸렸다.' });
  say(gym, 0, { feel: 'hard', memo: '스쿼트 마지막 세트에서 무릎이 안쪽으로 모였다.' }); say(gym, 1, { feel: 'right' });
  const lw = D.add(D.weekStart(today), -7); run([put('notes', { id: `${lw}_w_${book.id}`, goal_id: book.id, action_id: null, kind: 'week', date: lw, body: { win: '책을 식탁 위에 두니 바로 펼치게 됐다.', block: '주말에는 휴대폰을 먼저 봤다.' }, created: today })]);
  return s;
}
