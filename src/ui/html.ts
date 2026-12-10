// Tiny escaping template: every interpolated value is escaped unless it is already Html.
export class Html {
  constructor(readonly s: string) {}
  toString() {
    return this.s;
  }
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);

function show(v: unknown): string {
  if (v instanceof Html) return v.s;
  if (Array.isArray(v)) return v.map(show).join('');
  if (v === null || v === undefined || v === false) return '';
  return esc(v);
}

export function html(strings: TemplateStringsArray, ...vals: unknown[]): Html {
  let out = strings[0];
  vals.forEach((v, i) => (out += show(v) + strings[i + 1]));
  return new Html(out);
}

export const money = (n: number) => `$${n}`;

/** A labelled radio group. */
export function choices(legend: string, name: string, opts: [string, string, boolean?][], value: string, cls = '') {
  return html`<fieldset><legend>${legend}</legend><div class="choices ${cls}">${opts.map(
    ([v, label, disabled]) =>
      html`<label class="choice ${cls.includes('two') ? 'big' : ''}"><input type="radio" name="${name}" value="${v}" ${
        v === value ? html`checked` : ''
      } ${disabled ? html`disabled` : ''}><span>${label}</span></label>`,
  )}</div></fieldset>`;
}

/** A − value + stepper. data-step carries the setting name. */
export function stepper(label: string, key: string, value: number, display = String(value)) {
  return html`<div class="term" role="group" aria-labelledby="term-${key}"><span class="term-label" id="term-${key}">${label}</span><div class="stepper">
    <button type="button" class="ghost" data-action="step" data-step="${key}" data-delta="-1" data-key="${key}-" aria-label="Less ${label.toLowerCase()}">−</button>
    <output aria-live="polite">${display}</output>
    <button type="button" class="ghost" data-action="step" data-step="${key}" data-delta="1" data-key="${key}+" aria-label="More ${label.toLowerCase()}">+</button>
  </div></div>`;
}
