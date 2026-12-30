// 한 주 돌아보기. 고른 답은 저장하는 순간 다음 주 계획에 반영된다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as G from '../domain/progress.js';
import { html, $ } from '../core/html.js';
import { ctxOf, commit, setting } from '../core/store.js';
import { on, onInput, go, render, toast } from '../core/app.js';
import { tone, formTag, icon } from '../ui/parts.js';
import { lines, whyRow } from '../ui/note.js';
import * as Note from '../domain/notes.js';
import { shows } from '../domain/periods.js';
import { CHOICES, choiceName, suggest, decide, put, uid } from '../domain/build.js';

let r = null;
const KEY = 'stepbystep.review';
const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(r)); } catch { /* 임시 저장만 건너뛴다 */ } };
const live = (c, ws) => P.activeGoals(c).filter(g => g.start <= D.add(ws, 6) && g.end >= ws);
function options(c, g, ref) { return Object.keys(CHOICES).filter(k => k === 'same' || decide(c, g, k, {}, ref, D.today())); }
export const view = {
  title: '돌아보기', nav: 'week',
  render(arg) {
    const c = ctxOf(), t = D.today(), ws = D.weekStart(/^\d{4}-\d\d-\d\d$/.test(arg || '') ? arg : t), we = D.add(ws, 6);
    if (r?.ws !== ws) { let o = null; try { o = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* 새로 시작 */ } r = o?.ws === ws ? o : { ws, pick: {} }; r.notes ||= {}; }
    const all = live(c, ws), goals = all.filter(g => G.weekly(c, g, ws)), calm = all.filter(g => !goals.includes(g)), rows = goals.map(g => { const acts = c.actions.get(g.id).filter(a => a.active), target = acts.reduce((n, a) => n + P.targetSoFar(a, g, ws, t), 0), done = acts.reduce((n, a) => n + Math.min(P.targetSoFar(a, g, ws, t), P.weekDone(c, a, ws)), 0); return { g, target, done }; });
    const T = rows.reduce((n, x) => n + x.target, 0), N = rows.reduce((n, x) => n + x.done, 0), memos = D.range(ws, we).map(d => [d, setting(`day-${d}`, ''), Note.nameOf(Note.MOODS, setting(`mood-${d}`, ''))]).filter(x => x[1] || x[2]);
    const blank = D.range(ws, D.min(we, D.add(t, -1))).flatMap(d => P.dayScore(c, d).items.filter(i => !i.log && i.kind === 'due').map(i => ({ d, i })));
    const why = D.range(ws, D.min(we, t)).flatMap(d => P.dayScore(c, d).items.filter(i => i.log?.kind === 'skip' && !c.note.get(Note.dayId(d, i.goal, i.action.id))?.body.why).map(i => ({ d, i })));
    return html`<a class="back" href="#week/${ws}">${icon('left', 18)}이번 주</a><div class="head"><div><h1>한 주 돌아보기</h1><p>${D.fmt(ws)}부터 ${D.fmt(we)}까지${we > t ? '. 아직 진행 중이라 오늘까지의 몫만 셉니다' : ''}</p></div></div>
    <section class="screen rv-sum" data-title="한 주 돌아보기"><p class="rv-n">${T ? html`<b>${N}</b> / ${T}번` : '정해진 횟수가 없습니다'}</p><p>${!T ? '단계와 약속을 중심으로 돌아봅니다.' : N / T >= 0.8 ? '계획한 만큼 해냈습니다. 지금 양이 잘 맞습니다.' : N / T >= 0.5 ? '절반 넘게 했습니다. 막힌 곳 하나만 손보면 됩니다.' : '계획이 생활보다 컸던 주입니다. 줄이는 것도 좋은 결정입니다.'}</p></section>
    ${blank.length ? html`<section class="panel"><h2>빠뜨린 기록이 있나요?</h2><p class="sub">했는데 적지 않았다면 지금 채워 주세요.</p><ul class="list flat">${blank.map(({ d, i }) => html`<li class="item" ${tone(i.goal)}><div class="item-text"><h3>${i.action.title}</h3><p>${D.fmtDow(d)}</p></div><div class="acts"><button class="btn" data-act="log" data-id="${i.action.id}" data-date="${d}">했어요</button><button class="btn quiet" data-act="swap" data-id="${i.action.id}" data-date="${d}">대신 했어요</button><button class="btn quiet" data-act="skip" data-id="${i.action.id}" data-date="${d}">안 했어요</button></div></li>`)}</ul></section>` : ''}
    ${why.length ? html`<section class="panel"><h2>못 한 날에는 무엇이 막았나요?</h2><p class="sub">고르지 않아도 됩니다. 모이면 가장 잦은 이유를 보여 드립니다.</p><ul class="list flat">${why.map(({ d, i }) => html`<li class="item" ${tone(i.goal)}><div class="item-text"><h3>${i.action.title}</h3><p>${D.fmtDow(d)}</p></div>${whyRow(i.action, i.goal, d)}</li>`)}</ul></section>` : ''}
    <section class="block"><h2>목표마다 돌아보기</h2><p class="sub">적는 칸은 비워도 됩니다. 마치기를 누르면 적은 내용과 다음 주 계획이 함께 저장됩니다.</p>${rows.map(({ g, target, done }) => {
      const s = suggest(c, g, D.min(we, t)), pick = r.pick[g.id] || { key: 'same' }, res = decide(c, g, pick.key, pick, we, t), a = c.actions.get(g.id).find(x => x.active), sum = Note.tally(c, g, ws, we), mine = r.notes[g.id] || {}, saved = Note.weekNote(c, g, ws), box = (f, label) => html`<label class="field"><span>${label} <em>선택</em></span><textarea rows="2" data-in="rvNote" data-g="${g.id}" data-f="${f}" data-key="${f}${g.id}" maxlength="1000">${mine[f] ?? saved[f] ?? ''}</textarea></label>`;
      return html`<article class="panel rv" ${tone(g)}><div class="p-head"><h3>${g.title}</h3>${formTag(g)}</div><p>${target ? `${target}번 가운데 ${done}번. ` : ''}${s.why}</p>${sum.text && html`<p class="result">${sum.text}</p>`}${sum.memos.length ? html`<ul class="notes">${sum.memos.map(({ n, b }) => html`<li><p class="n-when">${D.fmtDow(n.date)}</p><div class="n-body">${lines(b)}</div></li>`)}</ul>` : ''}<div class="pair">${box('win', '잘된 점')}${box('block', '막힌 점')}</div><p class="label">다음 주에 바꿀 것 하나</p><div class="seg wrap" role="group" aria-label="${g.title} 다음 주">${options(c, g, we).map(k => html`<button data-act="pick" data-g="${g.id}" data-k="${k}" data-key="p${g.id}${k}" aria-pressed="${String(pick.key === k)}">${choiceName(k, g, !!a)}${s.key === k && k !== 'same' ? html`<em>추천</em>` : ''}</button>`)}</div>${pick.key === 'method' ? html`<div class="pair"><label class="field"><span>${g.form === 'limit' ? '대신 할 행동' : '무엇을'}</span><input data-in="rv" data-g="${g.id}" data-f="title" data-key="m${g.id}" value="${pick.title ?? (g.form === 'limit' ? g.config.instead || '' : a?.title)}" maxlength="100"></label>${g.form !== 'limit' && html`<label class="field"><span>어떤 일 다음에</span><input data-in="rv" data-g="${g.id}" data-f="cue" data-key="n${g.id}" value="${pick.cue ?? a?.cue}" maxlength="200"></label>`}</div>` : ''}<p class="result" id="res-${g.id}">${res?.text}</p>${a && shows(g, 'week') && D.add(ws, 7) <= g.end ? html`<button class="btn quiet tiny" data-act="editGoal" data-id="${g.id}" data-tab="week" data-start="${D.max(D.add(ws, 7), g.start)}">다음 주 횟수와 양 직접 정하기</button>` : ''}</article>`;
    })}${calm.length ? html`<p class="muted">이번 주에는 돌아보지 않아도 됩니다: ${calm.map(g => g.title).join(', ')}. 주보다 긴 주기로 하는 목표라서, 기록이 있거나 기간이 끝나 갈 때 여기에 나옵니다.</p>` : ''}</section>
    <section class="panel">${memos.length ? html`<h2>이 주의 하루 평가와 메모</h2><ul class="logs">${memos.map(([d, m, f]) => html`<li><time>${D.fmt(d)}</time><span>${f && html`<b class="felt">${f}</b> `}${m}</span></li>`)}</ul>` : ''}<div class="row end"><button class="btn primary big" data-act="rvSave">돌아보기 마치기</button></div></section>`;
  },
};
onInput({
  rv(el) { const p = r.pick[el.dataset.g] ||= { key: 'method' }; p[el.dataset.f] = el.value; const c = ctxOf(), x = decide(c, c.goal.get(el.dataset.g), 'method', p, D.add(r.ws, 6), D.today()); $(`#res-${el.dataset.g}`).textContent = x?.text || ''; keep(); },
  rvNote(el) { (r.notes[el.dataset.g] ||= {})[el.dataset.f] = el.value; keep(); },
});
on({
  pick(d) { r.pick[d.g] = { key: d.k }; keep(); render(); },
  rvSave() {
    const c = ctxOf(), ops = [], decisions = [], ref = D.add(r.ws, 6);
    for (const g of live(c, r.ws)) { const p = r.pick[g.id] || { key: 'same' }, x = decide(c, g, p.key, p, ref, D.today()); if (!x) continue; ops.push(...x.ops); if (p.key !== 'same') decisions.push({ goal: g.id, title: g.title, key: p.key, text: x.text }); }
    for (const [id, patch] of Object.entries(r.notes)) { const g = c.goal.get(id); if (g) ops.push(...Note.noteOps(c, { id: Note.weekId(r.ws, g), goal_id: id, kind: 'week', date: r.ws }, patch)); }
    const old = c.state.reviews.find(x => x.week === r.ws);
    ops.push(put('reviews', { id: old?.id || uid(), week: r.ws, win: old?.win || '', block: old?.block || '', decisions: decisions.length ? decisions : old?.decisions || [], created: new Date().toISOString() }));
    const undo = commit(ops); r = null; sessionStorage.removeItem(KEY); go('week'); toast(decisions.length ? `계획 ${decisions.length}개를 바꿨습니다.` : '돌아보기를 마쳤습니다.', undo);
  },
});
