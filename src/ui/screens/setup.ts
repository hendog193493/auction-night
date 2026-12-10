import type { DraftSettings, View } from '../../contracts';
import { categories, groupLabel, scenarios } from '../content';
import { loadCustom } from '../custom';
import { choices, html, money, stepper } from '../html';
import type { Ui } from '../state';

export const LIMITS = {
  budget: [5, 100],
  rosterSize: [3, 5],
  skips: [0, 3],
} as const satisfies Record<string, readonly [number, number]>;

function categoryPicker(s: DraftSettings) {
  if (s.mode === 'build') {
    if (!scenarios.length) return html`<p class="muted">No scenarios yet. Pick another mode.</p>`;
    return html`<label class="field">Scenario
      <select data-setting="scenarioId">${scenarios.map(
        (sc) => html`<option value="${sc.id}" ${sc.id === s.scenarioId ? html`selected` : ''}>${sc.prompt}</option>`,
      )}</select></label>`;
  }
  if (s.mode === 'custom') {
    const saved = loadCustom();
    if (!saved.length) return html`<p>You have no custom categories yet. <button type="button" class="small ghost" data-action="go" data-to="custom">Make a category</button></p>`;
    return html`<label class="field">Your category
      <select data-setting="categoryId">${saved.map(
        (c) => html`<option value="custom:${c.id}" ${`custom:${c.id}` === s.categoryId ? html`selected` : ''}>${c.name}</option>`,
      )}</select></label>`;
  }
  const groups = [...new Set(categories.map((c) => c.group))];
  return html`<label class="field">Category
    <select data-setting="categoryId">${groups.map(
      (g) => html`<optgroup label="${groupLabel[g] ?? g}">${categories
        .filter((c) => c.group === g)
        .map((c) => html`<option value="${c.id}" ${c.id === s.categoryId ? html`selected` : ''}>${c.name}</option>`)}</optgroup>`,
    )}</select></label>`;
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
    ${stepper('Budget', 'budget', s.budget, money(s.budget))}
    ${stepper('Roster size', 'rosterSize', s.rosterSize)}
    ${stepper('Skips each', 'skips', s.skips)}
    ${online
      ? html`${choices('Turn timer', 'turnSeconds', [['10', '10s'], ['20', '20s'], ['30', '30s'], ['45', '45s']], String(s.turnSeconds), 'four')}
        ${choices('Vote length', 'voteSeconds', [['15', '15s'], ['30', '30s'], ['45', '45s'], ['60', '60s']], String(s.voteSeconds), 'four')}`
      : ''}`;
}

export function setupScreen(view: View, ui: Ui) {
  return html`<button class="back" data-action="leave">Back</button>
  <h2>Set up the draft</h2>
  <form data-form="local-start" novalidate>
    ${settingsForm(view)}
    <fieldset><legend>Drafters</legend>
      <div class="row">
        <label class="field"><span class="sr-only">Drafter 1 name</span><input type="text" maxlength="20" data-name="0" value="${ui.names[0]}" placeholder="Drafter 1" autocomplete="off"></label>
        <label class="field"><span class="sr-only">Drafter 2 name</span><input type="text" maxlength="20" data-name="1" value="${ui.names[1]}" placeholder="Drafter 2" autocomplete="off"></label>
      </div>
    </fieldset>
    <button class="block" type="submit" data-key="start">Start the draft</button>
  </form>`;
}
