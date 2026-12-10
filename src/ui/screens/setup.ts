import type { DraftSettings, View } from '../../contracts';
import { makeCustom } from '../../contracts';
import { categories, groupLabel, groups, scenarios } from '../content';
import { loadCustom } from '../custom';
import { choices, html, money, stepper } from '../html';
import type { Ui } from '../state';

export const LIMITS = {
  budget: [5, 100],
  rosterSize: [3, 5],
  skips: [0, 3],
} as const satisfies Record<string, readonly [number, number]>;

/** The engine's id for a custom category, so the picker can show which one is live. */
const customId = (name: string, items: string[]) => {
  const c = makeCustom(name, items);
  return typeof c === 'string' ? '' : c.id;
};

/** The category on a catalogue card, with a picker and a random pick. */
function card(label: string, name: string, note: string, controls: unknown) {
  return html`<section class="catalogue" aria-label="${label}">
    <p class="cat-label">${label}</p>
    <p class="cat-name" aria-live="polite">${name}</p>
    ${note ? html`<p class="cat-note">${note}</p>` : ''}
    <div class="cat-controls">${controls}</div>
  </section>`;
}
// The list keeps a fixed first line so it never repeats the name shown above it.
const browse = (what: string) => html`<option value="" selected disabled>${what}</option>`;
const randomButton = html`<button type="button" class="ink" data-action="random-pick" data-key="random">Pick at random</button>`;

function categoryPicker(s: DraftSettings) {
  if (s.mode === 'build') {
    if (!scenarios.length) return html`<p class="muted">No scenarios yet. Pick another mode.</p>`;
    const sc = scenarios.find((x) => x.id === s.scenarioId) ?? scenarios[0];
    const cat = categories.find((c) => c.id === sc.categoryId);
    return card('Build the best', sc.prompt, cat ? `Lots from ${cat.name}` : '', html`
      <label><span class="sr-only">Change scenario</span><select data-setting="scenarioId">${browse(`Browse all ${scenarios.length}`)}${scenarios.map(
        (x) => html`<option value="${x.id}">${x.prompt}</option>`,
      )}</select></label>${randomButton}`);
  }
  if (s.mode === 'blind') {
    return card('Category', 'Hidden until the showdown', 'A category is drawn at random when the draft starts.', html`
      <label><span class="sr-only">Draw from</span><select data-setting="group"><option value="">Any group</option>${groups.map(
        (g) => html`<option value="${g}" ${g === s.group ? html`selected` : ''}>${groupLabel[g] ?? g}</option>`,
      )}</select></label>`);
  }
  if (s.mode === 'custom') {
    const saved = loadCustom();
    if (!saved.length) return html`<p>You have no custom categories yet. <button type="button" class="small ghost" data-action="go" data-to="custom">Make a category</button></p>`;
    const current = saved.find((c) => customId(c.name, c.items) === s.categoryId);
    return card('Your category', current?.name ?? 'Pick one below', current ? `${current.items.length} lots` : '', html`
      <label><span class="sr-only">Change category</span><select data-setting="custom">${browse(`Browse all ${saved.length}`)}${saved.map(
        (c) => html`<option value="${c.id}">${c.name}</option>`,
      )}</select></label>${saved.length > 1 ? randomButton : ''}`);
  }
  const cat = categories.find((c) => c.id === s.categoryId);
  return card('Category', cat?.name ?? 'Pick a category', cat ? (groupLabel[cat.group] ?? cat.group) : '', html`
    <label><span class="sr-only">Change category</span><select data-setting="categoryId">${browse(`Browse all ${categories.length}`)}${groups.map(
      (g) => html`<optgroup label="${groupLabel[g] ?? g}">${categories
        .filter((c) => c.group === g)
        .map((c) => html`<option value="${c.id}">${c.name}</option>`)}</optgroup>`,
    )}</select></label>${randomButton}`);
}

/** The settings form. Every change is sent to the store; the host is the source of truth. */
export function settingsForm(view: View) {
  const s = view.settings;
  const online = view.room !== null;
  return html`
    ${choices('Who judges the showdown?', 'judge', [['ai', 'AI Judge'], ['friend', 'Friend judge']], s.judge, 'two')}
    ${choices('Mode', 'mode', [
      ['standard', 'Standard'],
      ['blind', 'Blind Draft'],
      ['build', 'Build the Best'],
      ['custom', 'Custom', s.judge === 'ai'],
    ], s.mode)}
    ${s.judge === 'ai' ? html`<p class="muted">Custom categories have no ratings, so they need a Friend judge.</p>` : ''}
    ${categoryPicker(s)}
    <div class="terms">
      ${stepper('Budget each', 'budget', s.budget, money(s.budget))}
      ${stepper('Roster size', 'rosterSize', s.rosterSize)}
      ${stepper('Skips each', 'skips', s.skips)}
    </div>
    ${online
      ? html`${choices('Turn timer', 'turnSeconds', [['10', '10s'], ['20', '20s'], ['30', '30s'], ['45', '45s']], String(s.turnSeconds), 'four')}
        ${choices('Vote length', 'voteSeconds', [['15', '15s'], ['30', '30s'], ['45', '45s'], ['60', '60s']], String(s.voteSeconds), 'four')}`
      : ''}`;
}

export function setupScreen(view: View, ui: Ui) {
  return html`<header class="screen-head"><button class="back" data-action="leave">Back</button>
  <h2>Set up the draft</h2></header>
  <form data-form="local-start" novalidate>
    ${settingsForm(view)}
    <fieldset><legend>Drafters</legend>
      <div class="paddle-names">
        <label class="field paddle-name"><span><span class="dot p1"></span>Paddle 1</span><input type="text" maxlength="20" data-name="0" value="${ui.names[0]}" placeholder="Drafter 1" autocomplete="off"></label>
        <label class="field paddle-name"><span><span class="dot p2"></span>Paddle 2</span><input type="text" maxlength="20" data-name="1" value="${ui.names[1]}" placeholder="Drafter 2" autocomplete="off"></label>
      </div>
    </fieldset>
    <div class="dock"><button class="block" type="submit" data-key="start">Start the draft</button></div>
  </form>`;
}
