import type { DraftEvent, DraftView, Seat, View } from '../../contracts';
import { html, money } from '../html';
import type { Ui } from '../state';

const SEATS: Seat[] = [0, 1];
const cls = (s: Seat) => (s === 0 ? 'p1' : 'p2');

export const timer = (deadline: number | null) =>
  deadline ? html`<span class="timer" data-deadline="${deadline}" aria-label="Time left"></span>` : '';

export function rosters(d: DraftView) {
  return html`<section class="rosters" aria-label="Rosters">${SEATS.map((s) => {
    const dr = d.drafters[s];
    const empty = Math.max(0, d.settings.rosterSize - dr.roster.length);
    return html`<div class="roster ${cls(s)}"><h3>${dr.name}</h3><ol>
      ${dr.roster.map((o) => html`<li><span>${o.item.name}</span><span class="paid">${o.price ? money(o.price) : 'Free'}</span></li>`)}
      ${Array.from({ length: empty }, () => html`<li class="empty">Open spot</li>`)}
    </ol></div>`;
  })}</section>`;
}

export const categoryLine = (d: DraftView) =>
  html`<div class="row" style="justify-content:space-between">
    <h3 style="flex:2 1 auto;margin:0">${d.category.name ?? 'Hidden category'}</h3>
    <span class="muted" style="flex:0 0 auto">${d.poolLeft} lots left</span>
  </div>
  ${d.scenarioPrompt ? html`<p>${d.scenarioPrompt}</p>` : ''}`;

export const eventKey = (e: DraftEvent | null) =>
  e ? `${e.kind}:${e.item.id}:${'seat' in e ? e.seat : ''}:${'price' in e ? e.price : ''}` : '';

export function eventText(d: DraftView, e: DraftEvent) {
  if (e.kind === 'sold') return `Sold to ${d.drafters[e.seat].name} for ${e.price ? money(e.price) : 'free'}.`;
  if (e.kind === 'skipped') return `${d.drafters[e.seat].name} skipped ${e.item.name}.`;
  return `No one bid. ${e.item.name} is out.`;
}

function lotCard(d: DraftView, ui: Ui) {
  const stamp = ui.stamp?.kind === 'sold' ? ui.stamp : null;
  if (stamp) {
    return html`<article class="lot" aria-label="Sold lot">
      <div class="lotno">Hammer down</div>
      <div class="name">${stamp.item.name}</div>
      <div class="status">${eventText(d, stamp)}</div>
      <div class="stamp ${cls(stamp.seat)}" aria-hidden="true">Sold</div>
    </article>`;
  }
  const p = d.phase;
  if (p.kind === 'showdown') return '';
  let status = html``;
  if (p.kind === 'bidding') {
    status = p.high
      ? html`High bid: ${d.drafters[p.high.seat].name} <span class="tag">${money(p.high.amount)}</span>`
      : html`No bids yet. ${d.drafters[p.opener].name} opens.`;
  } else if (p.kind === 'offer') {
    status = html`${d.drafters[p.turn].name} can buy it for <span class="tag">$1</span>`;
  } else {
    status = p.price ? html`${d.drafters[p.turn].name} gets it for <span class="tag">${money(p.price)}</span>` : html`Free to ${d.drafters[p.turn].name}`;
  }
  return html`<article class="lot" aria-label="Current lot">
    <div class="lotno">Up for auction</div>
    <div class="name">${p.item.name}</div>
    <div class="status">${status}</div>
  </article>`;
}

function bidders(d: DraftView) {
  const p = d.phase;
  const high = p.kind === 'bidding' ? p.high?.seat : undefined;
  const turn = p.kind === 'showdown' ? null : p.turn;
  return html`<div class="bidders">${SEATS.map(
    (s) => html`<div class="bidder ${cls(s)} ${turn === s ? 'turn' : ''}">
      <div class="paddle ${cls(s)} ${high === s ? 'up' : ''}" aria-hidden="true"><div class="face">${s + 1}</div><div class="handle"></div></div>
      <div class="who">${d.drafters[s].name}${high === s ? html`<span class="sr-only"> holds the high bid</span>` : ''}</div>
      <div class="left"><span class="tag">${money(d.drafters[s].money)}</span></div>
      <div class="muted">${d.drafters[s].skipsLeft} skip${d.drafters[s].skipsLeft === 1 ? '' : 's'} left</div>
    </div>`,
  )}</div>`;
}

function actions(view: View, d: DraftView, ui: Ui) {
  const p = d.phase;
  if (p.kind === 'showdown' || ui.stamp) return '';
  const me = d.drafters[p.turn];
  const mine = view.room === null || view.mySeat === p.turn;
  if (!mine) return html`<p class="muted">Waiting for ${me.name}. ${timer(view.deadline)}</p>`;
  const who = view.room === null ? html`<p><strong>${me.name}</strong>, your move. ${timer(view.deadline)}</p>` : html`<p><strong>Your move.</strong> ${timer(view.deadline)}</p>`;
  const skip = me.skipsLeft > 0
    ? html`<button class="ghost full" data-action="skip" data-key="skip">Skip this lot (${me.skipsLeft} left)</button>`
    : '';
  if (p.kind === 'offer') {
    return html`${who}<div class="actions">
      <button class="${cls(p.turn)}" data-action="take" data-key="take">Buy it for $1</button>
      <button class="ghost" data-action="pass" data-key="pass">Pass</button>${skip}</div>`;
  }
  if (p.kind === 'take') {
    return html`${who}<div class="actions">
      <button class="${cls(p.turn)} ${me.skipsLeft ? '' : 'full'}" data-action="take" data-key="take">${p.price ? `Take it for ${money(p.price)}` : 'Take it free'}</button>
      ${me.skipsLeft ? html`<button class="ghost" data-action="skip" data-key="skip">Skip it (${me.skipsLeft} left)</button>` : ''}</div>`;
  }
  const min = p.high ? p.high.amount + 1 : 1;
  const canBid = min <= me.money;
  const amount = Math.min(Math.max(ui.bid ?? min, min), me.money);
  return html`${who}<div class="actions">
    ${canBid
      ? html`<div class="full stepper" style="justify-content:space-between">
          <button class="ghost" data-action="bid-step" data-delta="-1" data-key="bid-" aria-label="Lower bid" ${amount <= min ? html`disabled` : ''}>−</button>
          <button class="${cls(p.turn)}" style="flex:1" data-action="bid" data-amount="${amount}" data-key="bid">Bid ${money(amount)}</button>
          <button class="ghost" data-action="bid-step" data-delta="1" data-key="bid+" aria-label="Raise bid" ${amount >= me.money ? html`disabled` : ''}>+</button>
        </div>`
      : html`<p class="full">You can't beat ${money(min - 1)} with ${money(me.money)} left.</p>`}
    <button class="ghost ${p.high ? 'full' : ''}" data-action="pass" data-key="pass">${p.high ? `Pass and let ${d.drafters[p.high.seat].name} have it` : 'Pass'}</button>
    ${!p.high ? skip : ''}
  </div>`;
}

export function draftScreen(view: View, d: DraftView, ui: Ui) {
  return html`${categoryLine(d)}${lotCard(d, ui)}${bidders(d)}${actions(view, d, ui)}<div class="spacer"></div>${rosters(d)}`;
}
