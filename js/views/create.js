// 새 목표 만들기. 답할 때마다 오른쪽에 한 해가 오늘로 나뉘는 모습을 보여 준다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import { html, $ } from '../core/html.js';
import { ctxOf, commit } from '../core/store.js';
import { on, go, render, toast } from '../core/app.js';
import { icon, seg } from '../ui/parts.js';
import { FORMS, ENDS, endOf, guessForm, EXAMPLES, AREAS } from '../domain/forms.js';
import { draftFor, build, check, periods, spreadSteps, hasAction, levelsFor } from '../domain/build.js';
import { field, formFields, actionFields, bindDraft, showErrors } from '../ui/fields.js';
import { chain, chainView } from './goals.js';
import { splitTable, bindSplit } from './board.js';
import { periodsOf, childrenOf, at, above, LEVEL_NAME } from '../domain/periods.js';
import { levelPick } from '../ui/levels.js';

const KEY = 'stepbystep.draft', STEPS = [['what', '목표'], ['form', '형식'], ['size', '기준'], ['act', '행동'], ['split', '나누기'], ['why', '막힐 때']];
let s = load();
function load() { try { const o = JSON.parse(localStorage.getItem(KEY)); return o?.d?.act && o.d.act.unit != null ? o : o ? older(o) : fresh(); } catch { return fresh(); } }
// 단위를 고를 수 없던 때 쓰다 만 내용을 이어받는다.
function older(o) { const a = o.d.act; if (o.d.form !== 'sum') a.base = a.minutes; a.unit = '분'; a.helps = (a.helps || []).map(h => ({ title: h.title, amount: h.minutes, unit: '분' })); return o; }
function fresh() { return { at: 0, d: draftFor('', 'habit', D.today()), touched: false }; }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 임시 저장만 건너뛴다 */ } };
document.addEventListener('newgoal', e => { if (typeof e.detail === 'string') { s = fresh(); if (e.detail) { s.d = draftFor(e.detail, guessForm(e.detail), D.today()); s.at = 1; } } else s = { at: e.detail.title ? 2 : 0, d: e.detail, touched: true }; keep(); });
document.addEventListener('draft', () => { if (!$('.wizard') || $('#dialog').open) return; keep(); preview(); });

const has = { what: ['title'], form: [], size: ['from', 'to', 'unit', 'total', 'already', 'ratio', 'allow', 'allowEnd', 'low', 'high', 'end', 'steps', 'promise'], act: ['actTitle', 'actDays', 'actMonth', 'actCount', 'actUnit', 'actBase', 'actMinutes', 'actMin', 'help0', 'help1', 'help2', 'help3', 'help4'], split: [], why: [] };
const errs = i => Object.fromEntries(Object.entries(check(s.d)).filter(([k]) => has[STEPS[i][0]].includes(k)));

const screens = {
  what: d => html`<h1>무엇을 이루고 싶나요?</h1><p class="lead">한 줄이면 됩니다. 숫자가 있으면 그대로 적어 주세요.</p>${field('이루고 싶은 것', 'title', d.title, { ph: '예: 책 24권 읽기', max: 100, cls: 'xl' })}<div class="chips">${EXAMPLES.map(([t]) => html`<button class="chip" data-act="example" data-t="${t}">${t}</button>`)}</div>`,
  form: d => {
    const e = s.end || endOf(d.form);
    return html`<h1>이 목표에 끝이 있나요?</h1><p class="lead">답에 따라 한 해를 나누는 방법이 달라집니다. 적어 준 내용으로 미리 골라 두었습니다.</p>${seg('ends', e, [['end', '끝이 있어요'], ['on', '계속 이어 가요'], ['no', '아직 모르겠어요']], '끝이 있는지')}<h2>${{ end: '무엇이 되면 끝인가요?', on: '어떻게 이어 가고 싶나요?', no: '이렇게 시작합니다' }[e]}</h2><div class="options">${ENDS[e].map(f => html`<button class="option ${d.form === f ? 'on' : ''}" data-act="form" data-f="${f}" data-key="form-${f}" aria-pressed="${String(d.form === f)}">${icon(f, 26)}<b>${FORMS[f].ask}</b><span>${FORMS[f].split}.</span><small>예: ${FORMS[f].eg}</small></button>`)}</div>`;
  },
  size: d => {
    const ps = periods(D.today()), dues = spreadSteps(d.steps.length, d.start, d.end);
    return html`<h1>${{ reach: '어디에서 어디까지 갈까요?', sum: '얼마나 채울까요?', done: '어떤 단계를 거치나요?', habit: '언제까지 이어 갈까요?', limit: '얼마나 줄일까요?', keep: '어느 범위를 지킬까요?', dir: '이번 주에 무엇을 할까요?', find: '무엇을 해 볼까요?' }[d.form]}</h1><p class="lead">${{ reach: '중간 지점은 자동으로 나눕니다.', sum: '남은 양은 날마다 자동으로 다시 나눕니다.', done: '초안을 넣어 두었습니다. 맞게 고쳐 주세요. 날짜는 끝나는 날에서 거꾸로 정합니다.', habit: '기본은 1년입니다. 습관은 몇 주에서 몇 달까지 사람마다 다르게 걸립니다.', limit: '한 번에 끊지 않고 분기마다 조금씩 줄입니다.', keep: '날마다 할 일이 아니라, 벗어날 때만 움직이면 되는 목표입니다.', dir: '큰 마음을 한 주에 지킬 작은 약속으로 바꿉니다. 다음 약속은 마친 뒤에 정합니다.', find: '작게 해 보고 하나씩 지워 가면 답이 좁혀집니다.' }[d.form]}</p>${formFields(d)}
    ${d.form === 'dir' ? field('이번 주에 지킬 약속 하나', 'promise', d.promise, { ph: '예: 부모님께 먼저 전화하기' }) : ''}
    ${d.form === 'done' || d.form === 'find' ? html`<ol class="edit-steps">${d.steps.map((x, i) => html`<li><span>${i + 1}</span><input data-in="bind" data-f="steps.${i}.title" id="${i ? `st-${i}` : 'f-steps'}" value="${x.title}" maxlength="200" aria-label="${i + 1}번째"><small>${D.fmt(x.due || dues[i])}까지</small><button class="icon-btn small" data-act="rmStep" data-i="${i}" aria-label="${i + 1}번째 지우기">✕</button></li>`)}</ol><p class="err" id="e-f-steps" role="alert"></p><button class="btn quiet" data-act="addStep">${icon('plus', 16)}하나 더하기</button>` : ''}
    <div class="field"><span class="label">기간</span>${seg('period', d.period, [...ps.map(p => [p.key, p.name]), ['own', '직접 정하기']], '기간')}<p class="muted">${D.fmtYear(d.start)}부터 ${D.fmtYear(d.end)}까지</p></div>${d.period === 'own' ? html`<div class="pair">${field('시작하는 날', 'start', d.start, { type: 'date' })}${field('끝나는 날', 'end', d.end, { type: 'date' })}</div>` : html`<p class="err" id="e-f-end" role="alert"></p>`}`;
  },
  act: d => html`<h1>평소에 무엇을 할까요?</h1><p class="lead">${hasAction(d.form) ? '오늘 화면에 나올 행동입니다. 쉬울 만큼 작게 시작하는 편이 오래갑니다.' : '이 형식은 행동을 정하지 않아도 됩니다. 돕는 행동이 있을 때만 더하세요.'}</p>${!hasAction(d.form) ? seg('actOn', d.act.on ? 1 : 0, [[0, '행동 없이 시작'], [1, '행동 더하기']], '행동') : ''}${d.act.on ? actionFields(d) : ''}`,
  split: d => {
    const x = ghost(), levels = levelsFor(d), l = levels.includes(s.level) && s.level !== 'day' ? s.level : levels[0]; if (!x) return html`<h1>한 해를 나눠 볼까요?</h1><p class="lead">앞 단계의 빈칸을 채우면 여기에서 나눌 수 있습니다.</p>`;
    const why = d.levels ? '' : !d.act.on ? '이 형식에 알맞게 골라 두었습니다. 바꿔도 됩니다.' : `행동을 ${{ quarter: '분기마다', month: '매달', monthly: '매달', year: '목표 기간 동안 몇 번만' }[d.act.mode] || '매주'} 하기로 해서 이렇게 골라 두었습니다. 바꿔도 됩니다.`;
    const head = html`<h1>한 해를 나눠 볼까요?</h1><p class="lead">필요한 기간만 고르세요. 고르지 않은 기간은 어느 화면에도 나오지 않습니다.</p>${levelPick(levels, { note: why })}`; if (!l) return head;
    const up = above(x.g, 'week'), list = l === 'week' ? childrenOf(x.g, at(x.g, up, x.g.start)) : periodsOf(x.g, l), vals = (d.split ||= {}); bindSplit({ vals, changed: () => { keep(); preview(); }, get: () => ({ ...ghost(), list, t: D.today() }) });
    return html`${head}<h2>기간마다 이룰 것 <em class="soft">선택</em></h2><p class="sub">비운 칸은 자동으로 나누고, 만든 뒤에도 바꿀 수 있습니다.</p>${levels.length > 1 ? seg('splitLevel', l, levels.filter(k => k !== 'day').map(k => [k, k === 'week' && up !== 'year' ? `첫 ${up === 'month' ? '달' : LEVEL_NAME[up]}의 주` : LEVEL_NAME[k]]), '적을 기간') : ''}${splitTable(x.c, x.g, list, vals, D.today())}`;
  },
  why: d => html`<h1>막힐 때를 미리 정해 둘까요?</h1><p class="lead">비워 두고 시작해도 됩니다. 장애물과 대처를 미리 정해 두면 실행에 도움이 됩니다.</p><div class="pair">${field('막힐 것 같은 때', 'obWhen', d.obWhen, { opt: 1, ph: '예: 야근하고 늦게 온 날' })}${field('그럴 때 할 일', 'obThen', d.obThen, { opt: 1, ph: '예: 바쁜 날 양만 하고 자기' })}</div>${field('나만의 질문', 'ask', d.ask, { opt: 1, ph: '예: 기억에 남은 문장은?', max: 60, hint: '행동을 체크할 때마다 함께 묻고, 답은 노트에 모읍니다.' })}${field('이 목표를 이루고 싶은 이유', 'why', d.why, { opt: 1, ph: '예: 아이에게 책 읽는 모습을 보여 주고 싶어서', max: 1000 })}<div class="field"><span class="label">삶의 영역</span>${seg('area', d.area, AREAS.map(a => [a, a]), '영역')}</div>${roleField(d)}`,
};
function roleField(d) {
  const n = ctxOf().state.goals.filter(g => g.status === 'focus').length, v = d.status || (n < 3 ? 'focus' : 'keep');
  return n ? html`<div class="field"><span class="label">얼마나 힘을 쏟을까요?</span>${seg('role', v, [['focus', '집중'], ['keep', '틈틈이'], ['wait', '나중에']], '힘을 쏟는 정도')}<p class="muted">지금 집중하는 목표가 ${n}개입니다.${n >= 3 ? ' 셋을 넘으면 서로 시간을 빼앗기 쉬워서 틈틈이로 골라 두었습니다.' : ' 셋까지가 좋습니다.'}</p></div>` : '';
}
function ghost() {
  const d = structuredClone(s.d); if (Object.keys(check(d)).length) return null;
  const ops = build(d, { goals: [], steps: [], actions: [], logs: [] }, D.today()), st = { goals: [], steps: [], actions: [], logs: [], targets: [], parts: [], reviews: [], settings: [] };
  ops.forEach(o => st[o.table].push(o.row)); if (d.status === 'wait') { st.goals[0].status = 'focus'; st.goals[0].config.rests = []; }
  return { c: P.index(st), g: st.goals[0] };
}
function preview() {
  const box = $('#preview'); if (!box) return;
  const x = s.d.title.trim() ? ghost() : null, t = D.today();
  box.innerHTML = html`<p class="eyebrow">이렇게 나뉩니다</p>${x ? html`<h2>${x.g.title}</h2>${chainView(chain(x.c, x.g, t))}` : html`<h2>${s.d.title.trim() || '아직 비어 있습니다'}</h2><p class="hint">${s.d.title.trim() ? '빈칸을 채우면 한 해가 고른 기간으로 나뉘어 보입니다.' : '이루고 싶은 것을 적으면 여기에 한 해의 길이 그려집니다.'}</p>`}`;
}
export const view = {
  title: '새 목표', nav: 'goals',
  render() {
    const d = s.d, [k] = STEPS[s.at], last = s.at === STEPS.length - 1, ready = d.title.trim() && !Object.keys(check(d)).length;
    return html`<div class="wizard"><div class="wz-main"><ol class="dots" aria-label="진행">${STEPS.map(([, n], i) => html`<li class="${i === s.at ? 'on' : i < s.at ? 'past' : ''}">${i < s.at ? html`<button data-act="wzGo" data-i="${i}">${n}</button>` : html`<span ${i === s.at && html`aria-current="step"`}>${n}</span>`}</li>`)}</ol><div class="wz-body">${screens[k](d)}</div><div class="wz-foot">${s.at ? html`<button class="btn quiet" data-act="wzBack">이전</button>` : html`<button class="btn quiet" data-act="wzLeave">그만두기</button>`}<div class="row">${!last && s.at >= 1 && ready ? html`<button class="btn" data-act="wzSave">이대로 시작하기</button>` : ''}<button class="btn primary big" data-act="${last ? 'wzSave' : 'wzNext'}">${last ? '시작하기' : '다음'}</button></div></div><p class="muted">적은 내용은 자동으로 남습니다. 나갔다 와도 이어서 쓸 수 있습니다.</p></div><aside class="screen preview" data-title="미리 보기" id="preview" aria-live="polite" aria-label="미리 보기"></aside></div>`;
  },
  after() {
    bindDraft(() => s.d, () => { keep(); render(); }); preview();
    const f = $('.wz-body input'); if (f && s.at === 0 && matchMedia('(min-width:800px)').matches) f.focus({ preventScroll: true });
    if (f) $('.wz-body').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input') && !e.isComposing) { e.preventDefault(); $('.wz-foot .primary').click(); } });
  },
};
const move = i => { s.at = i; keep(); render(); window.scrollTo(0, 0); $('#main').focus({ preventScroll: true }); };
// 제목이나 형식이 바뀌면, 손대지 않은 칸만 새 초안으로 채운다.
function redraft(form) { const o = s.d, n = draftFor(o.title, form, D.today()); s.d = { ...n, why: o.why, obWhen: o.obWhen, obThen: o.obThen, status: o.status, period: o.period, start: o.start, end: o.end }; s.from = o.title; }
on({
  example(d) { s.d = draftFor(d.t, guessForm(d.t), D.today()); s.from = d.t; s.end = null; s.touched = false; move(1); },
  wzNext() {
    const e = errs(s.at); if (Object.keys(e).length) return showErrors(e);
    if (s.at === 0 && s.d.title !== s.from) { redraft(s.touched ? s.d.form : guessForm(s.d.title)); s.end = null; }
    move(s.at + 1);
  },
  wzBack() { move(s.at - 1); }, wzGo(d) { move(+d.i); }, wzLeave() { go(ctxOf().state.goals.length ? 'goals' : 'today'); },
  ends(d) { s.end = d.v; if (!ENDS[d.v].includes(s.d.form)) { redraft(ENDS[d.v].includes(guessForm(s.d.title)) ? guessForm(s.d.title) : ENDS[d.v][0]); s.touched = true; } keep(); render(); },
  form(d) { if (s.d.form !== d.f) redraft(d.f); s.touched = true; keep(); render(); },
  period(d) { s.d.period = d.v; const p = periods(D.today()).find(x => x.key === d.v); if (p) Object.assign(s.d, { start: p.start, end: p.end }); keep(); render(); },
  area(d) { s.d.area = d.v; keep(); render(); }, role(d) { s.d.status = d.v; keep(); render(); },
  splitLevel(d) { s.level = d.v; keep(); render(); },
  addStep() { s.d.steps.push({ title: '' }); keep(); render(); $('.edit-steps li:last-child input')?.focus(); },
  rmStep(d) { s.d.steps.splice(+d.i, 1); keep(); render(); },
  wzSave() {
    const e = check(s.d); if (Object.keys(e).length) { const i = STEPS.findIndex((_, n) => Object.keys(errs(n)).length); if (i !== s.at) move(i); return showErrors(e); }
    const d = s.d, ops = build(d, ctxOf().state, D.today()), undo = commit(ops); s = fresh(); localStorage.removeItem(KEY);
    go(`goal/${ops[0].row.id}`); toast(`${d.title.trim()}: 만들었습니다. 나누는 기간은 여기에서 언제든 바꿀 수 있습니다.`, undo);
  },
});
