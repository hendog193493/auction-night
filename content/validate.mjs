// Checks content/ against docs/SPEC.md. Usage: node content/validate.mjs [--final]
// --final also enforces the spec totals (150 categories, 12 scenarios, 200 imposter pairs).
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const GROUPS = ["sports", "films", "games", "food", "animation", "fantasy", "fast-food", "trivia"];
const final = process.argv.includes("--final");
const errors = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const key = (s) => s.trim().toLowerCase();
const isStr = (s) => typeof s === "string" && s.trim() !== "";
const sumsToOne = (w) =>
  Array.isArray(w) && w.length === 4 && w.every((n) => typeof n === "number" && n > 0) &&
  Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9;

function load(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    err(path, `cannot read JSON (${e.message})`);
    return null;
  }
}

function checkItems(where, items) {
  if (!Array.isArray(items) || items.length < 24) return err(where, `needs at least 24 items, has ${items?.length ?? 0}`);
  const names = new Set(), before = errors.length;
  for (const [i, it] of items.entries()) {
    const at = `${where} item ${i + 1}`;
    if (!Array.isArray(it) || it.length !== 6) { err(at, "must be [name, r1, r2, r3, r4, [tags]]"); continue; }
    const [name, ...rest] = it;
    const ratings = rest.slice(0, 4), tags = rest[4];
    if (!isStr(name)) err(at, "name missing");
    else if (names.has(key(name))) err(at, `duplicate name "${name}"`);
    else names.add(key(name));
    if (!ratings.every((r) => Number.isInteger(r) && r >= 1 && r <= 10)) err(at, `ratings must be whole numbers 1-10 (${name})`);
    if (!Array.isArray(tags) || tags.length > 2 || !tags.every(isStr) || new Set(tags).size !== tags.length)
      err(at, `0-2 distinct tags (${name})`);
  }
  if (errors.length > before) return;
  // Spread rules: full range used, every stat varies, nobody is top at everything.
  const all = items.flatMap((it) => it.slice(1, 5));
  if (Math.max(...all) < 9 || Math.min(...all) > 2) err(where, "use the full 1-10 range (need a 9+ and a 2-)");
  for (let s = 0; s < 4; s++) {
    const col = items.map((it) => it[s + 1]);
    if (Math.max(...col) - Math.min(...col) < 5) err(where, `stat ${s + 1} barely varies`);
  }
  const best = [1, 2, 3, 4].map((s) => Math.max(...items.map((it) => it[s])));
  for (const it of items) if ([1, 2, 3, 4].every((s, k) => it[s] === best[k])) err(where, `"${it[0]}" is best at everything`);
  const scores = items.map((it) => it[1] + it[2] + it[3] + it[4]);
  const stars = scores.filter((t) => t >= 30).length, duds = scores.filter((t) => t <= 16).length;
  if (stars < 2 || duds < 2) err(where, `needs a few stars (${stars}) and some duds (${duds})`);
  for (const [tag, n] of tagCounts(items)) {
    if (n < 2) err(where, `tag "${tag}" is used once, so it links nothing`);
    if (n > 6) err(where, `tag "${tag}" is on ${n} items; keep tags to real, small groups (max 6)`);
  }
}

function tagCounts(items) {
  const m = new Map();
  for (const it of items) for (const t of it[5]) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}

const catIds = new Set(), catNames = new Set(), catWeights = new Map();
let catCount = 0, itemCount = 0;
const catDir = join(dir, "categories");
const files = existsSync(catDir) ? readdirSync(catDir).filter((f) => f.endsWith(".json")) : [];
for (const f of files) {
  const group = f.replace(/\.json$/, "");
  if (!GROUPS.includes(group)) err(f, "not a known group");
  const cats = load(join(catDir, f));
  if (!Array.isArray(cats)) { if (cats) err(f, "must be an array"); continue; }
  for (const c of cats) {
    const where = `${f} ${c?.id}`;
    if (!isStr(c?.id) || !/^[a-z0-9-]+$/.test(c.id)) err(where, "id must be lowercase letters, digits, dashes");
    else if (catIds.has(c.id)) err(where, "duplicate id");
    else catIds.add(c.id);
    if (!isStr(c?.name)) err(where, "name missing");
    else if (catNames.has(key(c.name))) err(where, `duplicate category name "${c.name}"`);
    else catNames.add(key(c.name));
    if (!Array.isArray(c?.stats) || c.stats.length !== 4 || !c.stats.every(isStr) || new Set(c.stats.map(key)).size !== 4)
      err(where, "needs 4 distinct stat names");
    if (!sumsToOne(c?.weights)) err(where, "weights must be 4 positive numbers adding to 1");
    catWeights.set(c?.id, String(c?.weights));
    checkItems(where, c?.items);
    catCount++;
    itemCount += c?.items?.length ?? 0;
  }
}
if (final) for (const g of GROUPS) if (!files.includes(`${g}.json`)) err(g, "group file missing");

let scenCount = 0;
if (existsSync(join(dir, "scenarios.json"))) {
  const scen = load(join(dir, "scenarios.json")) ?? [];
  const ids = new Set();
  for (const s of scen) {
    const where = `scenarios ${s?.id}`;
    if (!isStr(s?.id) || ids.has(s.id)) err(where, "id missing or duplicate");
    ids.add(s?.id);
    if (!isStr(s?.prompt)) err(where, "prompt missing");
    if (!catIds.has(s?.categoryId)) err(where, `unknown categoryId "${s?.categoryId}"`);
    if (!sumsToOne(s?.weights)) err(where, "weights must be 4 positive numbers adding to 1");
    else if (catWeights.get(s.categoryId) === String(s.weights)) err(where, "weights must differ from the category's own");
  }
  scenCount = scen.length;
} else if (final) err("scenarios.json", "missing");

let impCount = 0;
if (existsSync(join(dir, "imposter.json"))) {
  const imp = load(join(dir, "imposter.json")) ?? [];
  const words = new Set();
  for (const [i, p] of imp.entries()) {
    const where = `imposter ${i + 1}`;
    if (!isStr(p?.word) || !isStr(p?.hint)) { err(where, "word and hint required"); continue; }
    if (words.has(key(p.word))) err(where, `duplicate word "${p.word}"`);
    words.add(key(p.word));
    if (key(p.hint).includes(key(p.word))) err(where, `hint gives away "${p.word}"`);
  }
  impCount = imp.length;
} else if (final) err("imposter.json", "missing");

if (final) {
  if (catCount !== 150) err("totals", `need 150 categories, have ${catCount}`);
  if (scenCount !== 12) err("totals", `need 12 scenarios, have ${scenCount}`);
  if (impCount !== 200) err("totals", `need 200 imposter pairs, have ${impCount}`);
}

console.log(`${catCount} categories, ${itemCount} items, ${scenCount} scenarios, ${impCount} imposter pairs`);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("OK");
