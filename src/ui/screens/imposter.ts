import type { ImposterSecret, ImposterView, View } from '../../contracts';
import { html } from '../html';
import type { Ui } from '../state';
import { timer } from './draft';

export const MAX_PLAYERS = 12;

function secretCard(s: ImposterSecret | null) {
  if (!s) return html`<div class="secret"><p>No secret for you this round.</p></div>`;
  if (!s.imposter) return html`<div class="secret"><p>Your word</p><div class="word">${s.word}</div><p>Describe it without saying it.</p></div>`;
  return html`<div class="secret"><p>You are</p><div class="word">The imposter</div>
    <p>${s.hint ? html`Your hint: <strong>${s.hint}</strong>` : 'No hint this time. Listen closely and blend in.'}</p></div>`;
}

export function imposterSetup(ui: Ui) {
  const n = ui.imposterPlayers.length;
  return html`<button class="back" data-action="leave">Back</button>
    <h2>Imposter</h2>
    <p>Everyone gets the same secret word except one player. Describe it, then vote out the imposter.</p>
    <form data-form="imposter-start" novalidate>
      <fieldset><legend>Players (${n})</legend>
      ${ui.imposterPlayers.map(
        (p, i) => html`<div class="row" style="margin-bottom:.5rem">
          <label style="flex:3"><span class="sr-only">Player ${i + 1} name</span><input type="text" maxlength="20" data-player="${i}" value="${p}" placeholder="Player ${i + 1}" autocomplete="off"></label>
          ${n > 3 ? html`<button type="button" class="small ghost" style="flex:0 0 auto" data-action="drop-player" data-i="${i}" data-key="drop-${i}">Remove</button>` : ''}
        </div>`,
      )}
      ${n < MAX_PLAYERS ? html`<button type="button" class="ghost block" data-action="add-player" data-key="add">Add a player</button>` : ''}
      </fieldset>
      <label class="row" style="gap:.75rem;margin-bottom:1.25rem"><input type="checkbox" data-hint ${ui.imposterHint ? html`checked` : ''} style="flex:0 0 1.5rem;height:1.5rem">
        <span style="flex:1">Give the imposter a hint</span></label>
      <button class="block" type="submit" data-key="start">Deal the secrets</button>
    </form>`;
}

const myIndex = (iv: ImposterView) => iv.secrets.findIndex((s) => s !== null);

function revealStep(iv: ImposterView, ui: Ui) {
  const i = ui.reveal.index;
  if (!ui.reveal.shown) {
    return html`<h2>Pass the phone to ${iv.players[i]}</h2>
      <p>Only ${iv.players[i]} should look at the next screen.</p>
      <button class="block" data-action="reveal" data-key="reveal">Show my secret</button>`;
  }
  // Only the revealed secret is ever put in the page.
  return html`<h2>${iv.players[i]}</h2>${secretCard(iv.secrets[i])}<div class="spacer"></div>
    <button class="block" data-action="hide" data-key="hide">${i + 1 < iv.players.length ? `Hide it and pass to ${iv.players[i + 1]}` : 'Hide it and start'}</button>`;
}

function describe(view: View, iv: ImposterView, ui: Ui) {
  const local = view.room === null;
  const speaker = iv.players[iv.speaker];
  const mine = local || view.room!.isHost || myIndex(iv) === iv.speaker;
  return html`<p class="muted">Round ${iv.round} of 2</p>
    <h2>${speaker}, describe it</h2>
    <p>One short clue. Don't say the word.</p>
    ${mine ? html`<button class="block" data-action="imp-next" data-key="next">${speaker} is done</button>` : ''}
    ${local ? '' : html`<div class="spacer"></div>
      <button class="ghost block" data-action="toggle-secret" data-key="sec">${ui.showSecret ? 'Hide my secret' : 'Show my secret'}</button>
      ${ui.showSecret ? secretCard(iv.secrets[myIndex(iv)] ?? null) : ''}`}`;
}

function vote(view: View, iv: ImposterView, ui: Ui) {
  const local = view.room === null;
  const voter = local ? ui.voter : myIndex(iv);
  if (voter < 0) return html`<h2>Voting</h2><p>You joined after the secrets were dealt, so you're watching this round. ${timer(view.deadline)}</p>`;
  if (!local && iv.voted[voter]) return html`<h2>Vote cast</h2><p>Waiting for everyone else. ${timer(view.deadline)}</p>`;
  if (local && voter >= iv.players.length) return html`<h2>Counting the votes</h2>`;
  return html`<h2>${local ? `${iv.players[voter]}, who is the imposter?` : 'Who is the imposter?'}</h2>
    <p class="muted">${local ? 'Vote in secret, then pass the phone on.' : ''} ${timer(view.deadline)}</p>
    <div class="menu">${iv.players.map((p, t) =>
      t === voter ? '' : html`<button class="ghost" data-action="imp-vote" data-voter="${voter}" data-target="${t}" data-key="vote-${t}">${p}</button>`,
    )}</div>`;
}

function result(view: View, iv: ImposterView) {
  const r = iv.result!;
  const name = iv.players[r.imposter];
  const host = view.room === null || view.room.isHost;
  return html`<h1>${r.caught ? `${name} was caught.` : `${name} got away with it.`}</h1>
    <p>${name} was the imposter. The word was <strong>${r.word}</strong>.</p>
    <div class="actions">
      ${host ? html`<button data-action="reset" data-key="again">Play again</button>` : ''}
      <button class="ghost ${host ? '' : 'full'}" data-action="leave" data-key="home">Back to home</button>
    </div>`;
}

export function imposterScreen(view: View, iv: ImposterView, ui: Ui) {
  if (iv.phase === 'result') return result(view, iv);
  if (iv.phase === 'vote') return vote(view, iv, ui);
  if (view.room === null && ui.reveal.index < iv.players.length) return revealStep(iv, ui);
  return describe(view, iv, ui);
}
