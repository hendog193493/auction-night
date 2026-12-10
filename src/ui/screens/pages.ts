// Screens that need no store: home, how to play, custom categories.
import { loadCustom } from '../custom';
import { html } from '../html';
import type { Ui } from '../state';

export function homeScreen() {
  return html`<header class="home-title">
      <h1>Auction Night</h1>
      <p>Two drafters bid on lots from one category. Build the better roster, then let a judge decide.</p>
    </header>
    <nav class="menu" aria-label="Start a game">
      <button data-action="play-local" data-key="local">Play on one phone</button>
      <div class="secondary">
        <button class="ghost" data-action="host" data-key="host">Host a room</button>
        <button class="ghost" data-action="go" data-to="join" data-key="join">Join a room</button>
      </div>
      <button class="ghost" data-action="play-imposter" data-key="imp">Play Imposter</button>
      <div class="secondary">
        <button class="ghost" data-action="go" data-to="custom" data-key="custom">Make a category</button>
        <button class="ghost" data-action="go" data-to="howto" data-key="howto">How to play</button>
      </div>
    </nav>`;
}

export function howtoScreen() {
  return html`<article class="howto">
    <button class="back" data-action="go" data-to="home">Back</button>
    <h2>How to play</h2>
    <ol>
      <li>Pick a judge first: the AI Judge or a friend. You can't change it once the draft starts.</li>
      <li>Each drafter starts with the same budget and the same number of empty spots.</li>
      <li>A lot comes up. Take turns raising by $1 or more, or pass. When one of you passes after a bid, the other wins the lot.</li>
      <li>Before anyone bids, you can skip a lot you don't want. Skips are limited.</li>
      <li>You can spend every dollar. Once you're broke, leftover lots come to you for free.</li>
      <li>When both rosters are full, the judge picks the better one.</li>
    </ol>
    <h3>Modes</h3>
    <p><strong>Blind Draft</strong> hides the category until the showdown. <strong>Build the Best</strong> gives you a scenario to draft for.
      <strong>Custom</strong> lets you type your own category and items. <strong>Imposter</strong> is a separate game for 3 or more players.</p>
    <h3>The AI Judge</h3>
    <p>The AI Judge is a scoring formula on this device. It doesn't send anything anywhere.</p>
  </article>`;
}

export function customScreen(ui: Ui) {
  const c = ui.custom;
  const saved = loadCustom();
  const imp = ui.imported;
  return html`<button class="back" data-action="go" data-to="home">Back</button>
    ${imp
      ? html`<section><h2>Someone shared a category</h2>
          <p><strong>${imp.name}</strong>, ${imp.items.length} items.</p>
          <div class="actions"><button data-action="save-import" data-key="si">Save it to this phone</button>
          <button class="ghost" data-action="drop-import" data-key="di">No thanks</button></div></section><div class="spacer"></div>`
      : ''}
    <h2>${c.editing ? 'Edit category' : 'Make a category'}</h2>
    <p>Custom categories have no ratings, so a friend judges them. They stay on this phone until you share a link.</p>
    <form data-form="custom" novalidate>
      <label class="field">Category name<input type="text" maxlength="60" data-custom="name" value="${c.name}" placeholder="Best road trip snacks"></label>
      <label class="field">Items, one per line<textarea data-custom="items" aria-describedby="custom-msg">${c.items}</textarea></label>
      ${c.error ? html`<p class="error" id="custom-msg" role="alert">${c.error}</p>` : ''}
      ${c.note ? html`<p id="custom-msg" role="status">${c.note}</p>` : ''}
      <button class="block" type="submit" data-key="save">Save category</button>
    </form>
    ${saved.length
      ? html`<div class="spacer"></div><h3>Saved on this phone</h3><ul class="people">${saved.map(
          (s) => html`<li><span>${s.name} <span class="muted">(${s.items.length})</span></span>
            <span class="row" style="flex:0 0 auto;gap:.4rem">
              <button class="small ghost" data-action="share-custom" data-id="${s.id}" data-key="sh-${s.id}">Share link</button>
              <button class="small ghost" data-action="edit-custom" data-id="${s.id}" data-key="ed-${s.id}">Edit</button>
              <button class="small ghost" data-action="delete-custom" data-id="${s.id}" data-key="del-${s.id}">Delete</button>
            </span></li>`,
        )}</ul>`
      : ''}`;
}
