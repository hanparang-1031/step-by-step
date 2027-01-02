// 기록이 쌓이는 그림. 목표의 형식에 맞는 그림 하나로 어디까지 왔는지 보인다.
import * as D from '../core/dates.js';
import * as P from '../domain/plan.js';
import * as G from '../domain/progress.js';
import { html } from '../core/html.js';
import { hue } from './hue.js';

const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const big = (v, unit = '', sub = '') => html`<p class="pic-n"><b>${v}</b><span>${unit}</span>${sub && html`<small>${sub}</small>`}</p>`;
// 동전: 한 닢이 전체의 50분의 1
const coins = pct => html`<div class="coins">${times(50, i => html`<i class="${i < Math.floor(pct * 50 + 1e-9) ? 'on' : ''}"></i>`)}</div>`;
// 계단: 한 칸이 전체의 10분의 1. 오른쪽으로 갈수록 높다.
const stairs = (on, n) => html`<div class="stairs">${times(n, i => html`<i class="${i < on ? 'on' : ''}" style="height:${Math.round(18 + 82 * (i + 1) / n)}%"></i>`)}</div>`;
// 기둥: 이번 주 날마다 한 양
function columns(c, g, t) {
  const ws = D.weekStart(t), days = D.range(ws, D.add(ws, 6)), acts = c.actions.get(g.id), v = days.map(d => acts.reduce((n, a) => { const l = c.byAction.get(a.id).get(d); return n + (l && l.kind === 'do' ? l.amount || 1 : 0); }, 0)), usual = Math.max(1, ...acts.map(a => P.planAt(a, t)?.base || 0)), top = Math.max(usual * 1.5, ...v);
  return html`<div class="columns">${days.map((d, i) => { const n = v[i] ? Math.max(1, Math.round(v[i] / top * 6)) : 0; return html`<div class="${d === t ? 'now' : ''}"><span>${times(6, k => html`<i class="${6 - k <= n ? 'on' : ''}"></i>`)}</span><small>${D.DAYS[i]}</small></div>`; })}</div>`;
}
const beads = (on, n, over = 0) => html`<div class="beads">${times(Math.min(24, n), i => html`<i class="${i < on ? 'on' : ''}"></i>`)}${times(Math.min(6, over), () => html`<i class="over"></i>`)}</div>`;

function draw(c, g, t) {
  const p = G.progress(c, g, t), cf = g.config, pct = Math.round((p.pct || 0) * 100);
  if (g.form === 'sum') { const v = P.sumDone(c, g, t); return [coins(v / cf.total), big(P.num(Math.round(v * 10) / 10), cf.unit, `${P.num(cf.total)}${cf.unit} 가운데 ${pct}%`), `${pct}% 모음`]; }
  if (g.form === 'habit') {
    const acts = c.actions.get(g.id).filter(a => a.active), a = acts[0], q = a && P.planAt(a, t), ws = D.weekStart(t), logs = acts.flatMap(x => D.range(ws, D.add(ws, 6)).map(d => c.byAction.get(x.id).get(d)).filter(l => l?.kind === 'do')), same = q && !P.isSpan(q) && acts.length === 1, n = logs.filter(l => !P.isSwap(l)).reduce((s, l) => s + (l.amount || 0), 0);
    if (q && P.isSpan(q)) { const s = P.spanOf(c, a, g, t, q); return [beads(s.done, s.target), big(s.done, `/${s.target}번`, P.CYCLE[s.every]), `${P.CYCLE[s.every]} ${s.done}번`]; }
    return [columns(c, g, t), same && q.unit !== '번' ? big(P.num(n), q.unit, `이번 주 ${logs.length}번`) : big(logs.length, '번', '이번 주'), `이번 주 ${logs.length}번`];
  }
  if (g.form === 'reach') { const m = G.lastMeasure(c, g, t), now = m ? m.amount : cf.from; return [stairs(Math.floor((p.pct || 0) * 10 + 1e-9), 10), big(P.num(now), cf.unit, `${P.num(cf.to)}${cf.unit}까지`), `${pct}% 왔음`]; }
  if (g.form === 'done' || g.form === 'find') { const s = c.steps.get(g.id), k = s.filter(x => x.done_on).length, name = g.form === 'done' ? '단계' : '번 시도'; return [g.form === 'done' ? stairs(k, Math.max(1, Math.min(12, s.length))) : beads(k, Math.max(1, s.length)), big(k, `/${s.length}${name}`, s.find(x => !x.done_on)?.title || '모두 마침'), `${s.length} 가운데 ${k} 마침`]; }
  if (g.form === 'limit') { const a = G.allowAt(g, t, c), ws = D.weekStart(t), n = G.slips(c, g, ws, D.add(ws, 6)), left = Math.max(0, a - n); return [beads(left, a, Math.max(0, n - a)), big(left, '번 남음', `이번 주 ${n}번 함`), `이번 주 ${left}번 남음`]; }
  if (g.form === 'keep') { const l = G.measures(c, g).slice(-12), m = l.at(-1); return [html`<div class="beads">${l.length ? l.map(x => html`<i class="${G.inRange(g, x.amount) ? 'on' : 'over'}"></i>`) : html`<i></i>`}</div>`, big(m ? P.num(m.amount) : '–', m ? cf.unit : '', G.rangeText(g)), m ? `지금 ${P.num(m.amount)}${cf.unit}` : '확인 전']; }
  const k = c.steps.get(g.id).filter(x => x.done_on).length; return [beads(k, Math.max(8, k)), big(k, '개', '지킨 약속'), `지킨 약속 ${k}개`];
}
/* 집중 목표는 카드 전체에 색을 칠하고, 틈틈이 하는 목표는 흰 카드에 그림만 색을 쓴다. */
export const picture = (c, g, t) => { const [pic, num, say] = draw(c, g, t); return html`<a class="pic ${g.status === 'focus' ? 'solid' : ''}" ${hue(g)} href="#goal/${g.id}" aria-label="${g.title}, ${say}"><h3>${g.title}</h3><div class="pic-in"><div class="pic-draw" aria-hidden="true">${pic}</div>${num}</div></a>`; };

/* 삶의 균형: 영역마다 부채꼴 하나. 길이가 성취율이다. 목표가 없는 영역은 빈 칸으로 남긴다. */
export function rose(areas) {
  const R = 92, X = 170, Y = 138, n = areas.length, at = (r, k) => { const w = 2 * Math.PI * k / n; return `${(X + r * Math.sin(w)).toFixed(1)} ${(Y - r * Math.cos(w)).toFixed(1)}`; }, pct = s => Math.round(s * 100);
  const known = areas.filter(x => x.s != null), low = known.length > 1 && known.reduce((a, b) => (b.s < a.s ? b : a)), even = known.length > 1 && known.every(x => pct(x.s) === pct(low.s)), say = x => (!x.n ? '목표 없음' : x.s == null ? '기록 전' : `${pct(x.s)}%`);
  const wedge = (x, i) => { const r = R * Math.max(0.04, Math.min(1, x.s)); return html`<path class="r-w" data-hue="${i % 5 + 1}" d="M${X} ${Y}L${at(r, i)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${at(r, i + 1)}Z"><title>${x.a} ${say(x)}</title></path>`; };
  const label = (x, i) => { const w = 2 * Math.PI * (i + 0.5) / n, s = Math.sin(w), y = Y - (R + 14) * Math.cos(w); return html`<text class="${x.n ? '' : 'none'}" x="${(X + (R + 12) * s).toFixed(1)}" y="${(y - 2).toFixed(1)}" text-anchor="${s > 0 ? 'start' : 'end'}">${x.a}${x.n ? html`<tspan x="${(X + (R + 12) * s).toFixed(1)}" dy="20">${say(x)}</tspan>` : ''}</text>`; };
  return html`<section class="panel"><h2>삶의 균형</h2><p class="sub">${!known.length ? '하루 이틀 기록하면 영역마다 칸이 찹니다.' : even ? '영역마다 성취율이 고릅니다.' : low ? html`가장 낮은 곳은 <b>${low.a}</b>입니다.` : '영역마다 지금까지의 성취율입니다.'}</p><svg class="rose" viewBox="0 0 340 280" role="img" aria-label="삶의 영역별 성취율. ${areas.map(x => `${x.a} ${say(x)}`).join(', ')}">${[0.25, 0.5, 0.75, 1].map(k => html`<circle class="r-g" cx="${X}" cy="${Y}" r="${R * k}"/>`)}${areas.map((_, i) => html`<path class="r-g" d="M${X} ${Y}L${at(R, i)}"/>`)}${areas.map((x, i) => (x.n && x.s != null ? wedge(x, i) : ''))}${areas.map(label)}</svg>${areas.some(x => !x.n) ? html`<p class="sub">흐린 이름은 아직 목표가 없는 영역입니다.</p>` : ''}</section>`;
}
