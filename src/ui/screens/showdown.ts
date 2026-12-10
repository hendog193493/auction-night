import type { DraftView, View } from '../../contracts';
import { html } from '../html';
import { rosters, timer } from './draft';

function decide(view: View, d: DraftView) {
  const [a, b] = d.drafters;
  if (d.settings.judge === 'ai') return html`<p>The AI Judge is weighing the rosters.</p>`;
  if (view.room === null) {
    return html`<div class="judge-pick"><h3>Who built the better roster?</h3></div>
      <p class="muted">Hand the phone to a friend and let them pick.</p>
      <div class="actions">
        <button class="p1" data-action="judge" data-seat="0" data-key="j0">${a.name} wins</button>
        <button class="p2" data-action="judge" data-seat="1" data-key="j1">${b.name} wins</button>
        <button class="ghost full" data-action="judge" data-seat="tie" data-key="jt">Call it a tie</button>
      </div>`;
  }
  const v = view.vote;
  if (v?.mine != null) return html`<p>You voted for ${d.drafters[v.mine].name}. Waiting for the rest of the room. ${timer(view.deadline)}</p>`;
  if (v?.canVote) {
    return html`<div class="judge-pick"><h3>Vote for the better roster</h3></div>
      <p class="muted">${timer(view.deadline)}</p>
      <div class="actions">
        <button class="p1" data-action="vote" data-seat="0" data-key="v0">${a.name}</button>
        <button class="p2" data-action="vote" data-seat="1" data-key="v1">${b.name}</button>
      </div>`;
  }
  return html`<p>The room is voting. ${timer(view.deadline)}</p>`;
}

function verdict(view: View, d: DraftView) {
  const r = d.result!;
  const w = r.winner;
  const by = r.by === 'ai' ? 'The AI Judge' : 'The room';
  const host = view.room === null || view.room.isHost;
  return html`<section class="verdict" aria-live="polite">
    <div class="verdict-card">
      <p class="by">${by} has decided.</p>
      <h1>${w === null ? "It's a tie." : html`<span class="${w === 0 ? 'p1' : 'p2'}">${d.drafters[w].name}</span> wins.`}</h1>
      ${w === null ? '' : html`<div class="stamp ${w === 0 ? '' : 'p2'}" aria-hidden="true">Sold</div>`}
    </div>
    <div class="lines">${r.lines.map((l) => html`<p>${l}</p>`)}</div>
  </section>
  <div class="actions">
    ${host ? html`<button data-action="reset" data-key="again">Play again</button>` : ''}
    <button class="ghost ${host ? '' : 'full'}" data-action="leave" data-key="home">Back to home</button>
  </div>`;
}

export function showdownScreen(view: View, d: DraftView) {
  return html`<header class="showdown-head"><h2>Showdown</h2>
    <h3>${d.category.name ?? 'Hidden category'}</h3>
    ${d.scenarioPrompt ? html`<p class="muted">Build the best ${d.scenarioPrompt}.</p>` : ''}</header>
    ${d.result ? verdict(view, d) : decide(view, d)}
    <div class="spacer"></div>${rosters(d)}`;
}
