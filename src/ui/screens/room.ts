import type { RoomInfo, View } from '../../contracts';
import { html } from '../html';
import type { Ui } from '../state';
import { settingsForm } from './setup';

export const joinUrl = (code: string) => `${location.origin}${location.pathname}#join=${code}`;

function people(room: RoomInfo, me: string | null) {
  return html`<ul class="people">${room.players.map((p) => {
    const role = p.seat === null ? 'Audience' : `Drafter ${p.seat + 1}`;
    return html`<li>
      <span><span class="dot ${p.seat === null ? '' : p.seat === 0 ? 'p1' : 'p2'}" aria-hidden="true"></span><span class="who">${p.name}</span>${p.id === me ? ' (you)' : ''}<span class="muted">, ${role}${p.connected ? '' : ', away'}</span></span>
      ${room.isHost && p.id !== me ? html`<button class="small ghost" data-action="kick" data-id="${p.id}" data-key="kick-${p.id}">Remove ${p.name}</button>` : ''}
    </li>`;
  })}</ul>`;
}

export function hostLobby(view: View, ui: Ui) {
  const room = view.room!;
  const drafters = room.players.filter((p) => p.seat !== null && p.connected).length;
  const canDraft = drafters === 2;
  const canImposter = room.players.filter((p) => p.connected).length >= 3;
  return html`<button class="back" data-action="leave">Close the room</button>
    <h2>Your room</h2>
    <p class="muted">Friends open this page and join with the code, or scan it.</p>
    <section class="ticket">
      <div><span class="label">Room code</span>
        <div class="code" aria-label="Room code ${room.code.split('').join(' ')}">${room.code.split('').map((c) => html`<span>${c}</span>`)}</div></div>
      <div class="qr" data-qr="${joinUrl(room.code)}" role="img" aria-label="QR code to join room ${room.code}"></div>
    </section>
    <span class="section-label">In the room (${room.players.length})</span>
    ${people(room, view.me)}
    <h2>Settings</h2>
    <form data-form="host-start" novalidate>
      ${settingsForm(view)}
      <button class="block" type="submit" data-key="start" ${canDraft ? '' : html`disabled aria-describedby="need2"`}>Start the draft</button>
      ${canDraft ? '' : html`<p id="need2" class="muted">You need two drafters in the room to start.</p>`}
    </form>
    <div class="spacer"></div>
    <label class="check"><input type="checkbox" data-hint ${ui.imposterHint ? html`checked` : ''}>
      <span>Give the imposter a hint</span></label>
    <button class="ghost block" data-action="start-imposter-online" data-key="imp" ${canImposter ? '' : html`disabled`}>Play Imposter instead</button>
    ${canImposter ? '' : html`<p class="muted">Imposter needs at least 3 people in the room.</p>`}`;
}

export function guestLobby(view: View) {
  const room = view.room!;
  const me = room.players.find((p) => p.id === view.me);
  const role = me?.seat == null ? 'You are in the audience. You can vote at the showdown.' : `You are Drafter ${me.seat + 1}.`;
  return html`<button class="back" data-action="leave">Leave the room</button>
    <h2>Room ${room.code}</h2>
    <p>${role}</p>
    <p class="muted">Waiting for the host to start.</p>
    ${people(room, view.me)}`;
}

export function statusScreen(view: View) {
  const room = view.room!;
  const msg = {
    connecting: [`Joining room ${room.code}`, 'Hang on while we reach the host.'],
    'host-left': ['The host left', 'This room has closed. Start a new room or join another one.'],
    removed: ['You were removed', 'The host took you out of this room. Join another room or play on one phone.'],
    error: ['Something went wrong', view.error ?? 'Check the code and your connection, then try again.'],
  }[room.status as 'connecting' | 'host-left' | 'removed' | 'error'];
  return html`<h2>${msg[0]}</h2><p>${msg[1]}</p>
    ${room.status === 'connecting' ? '' : html`<div class="menu"><button data-action="go-join" data-key="join">Join a room</button><button class="ghost" data-action="leave" data-key="home">Back to home</button></div>`}`;
}

export function joinScreen(ui: Ui) {
  const j = ui.join;
  return html`<button class="back" data-action="go" data-to="home">Back</button>
    <h2>Join a room</h2>
    <form data-form="join" novalidate>
      <label class="field">Room code
        <input type="text" inputmode="numeric" autocomplete="off" maxlength="4" pattern="[0-9]{4}" data-join="code" value="${j.code}" aria-describedby="join-err">
      </label>
      <label class="field">Your name
        <input type="text" maxlength="20" autocomplete="nickname" data-join="name" value="${j.name}" aria-describedby="join-err">
      </label>
      ${j.error ? html`<p class="error" id="join-err" role="alert">${j.error}</p>` : ''}
      <button class="block" type="submit" data-key="join">Join the room</button>
    </form>`;
}

export function hostScreen(ui: Ui) {
  const j = ui.join;
  return html`<button class="back" data-action="go" data-to="home">Back</button>
    <h2>Host a room</h2>
    <p>You get a 4-digit code to share. You play as Drafter 1 and run the settings.</p>
    <form data-form="host" novalidate>
      <label class="field">Your name
        <input type="text" maxlength="20" autocomplete="nickname" data-join="name" value="${j.name}" aria-describedby="host-err">
      </label>
      ${j.error ? html`<p class="error" id="host-err" role="alert">${j.error}</p>` : ''}
      <button class="block" type="submit" data-key="open">Open the room</button>
    </form>`;
}

export function validateJoin(code: string, name: string): string | null {
  if (!/^\d{4}$/.test(code)) return "Enter the 4-digit code from the host's screen.";
  if (!name.trim()) return 'Enter a name so the room knows who you are.';
  return null;
}
