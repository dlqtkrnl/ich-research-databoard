// How to read a leakage warning when identifiers may be wrong (reviewer request, SOFTX-D-26-01381 third round).
// The validator (app.sampleLeakage) warns as soon as one key value occurs in both partitions. In the "wrong entity"
// condition of leakage_robustness.bench.js such warnings also reach most objects that do not leak. This script applies
// the triage rule described in benchmarks/README.md to the same collections: a warning is "corroborated" if one
// training row and one evaluation row share at least two of the recorded keys. It reports how many leaking objects a
// corroborated warning still reaches, and how many non-leaking objects it reaches wrongly. A second condition, in
// which a row receives all identifiers of one other object at once, shows where the rule cannot help.
// The rule is a reading aid for the curator; the application itself refuses or flags on a single shared key.
// Run: node benchmarks/leakage_corroboration.bench.js [--json out.json]
"use strict";
const fs = require("node:fs");
const app = require("../test/env-shim");
const { rng, makeCollection } = require("./synthetic");

const OBJECTS = 2000, LEAK_FRACTION = 0.10, SEEDS = [1, 2, 3, 4, 5], RATES = [0.1, 0.3, 0.5]; // as in leakage_robustness.bench.js
const KEY_SETS = {
  "object + event + session": ["object_id", "event_id", "capture_session_id"],
  "all five keys": ["object_id", "event_id", "capture_session_id", "duplicate_group_id", "phash"],
};
const ALL_KEYS = KEY_SETS["all five keys"];

// Same collection, split and injected leakage as scenario() in leakage_robustness.bench.js.
function scenario(seed) {
  const { samples, datasetIds } = makeCollection({ objects: OBJECTS, perObject: 10, objectsPerDataset: 10, seed });
  const rand = rng(seed * 7919);
  const evalSets = new Set(datasetIds.filter((_, i) => i % 4 === 3));
  samples.forEach((s) => { s.split = evalSets.has(s.dataset_id) ? "eval" : "train"; s.phash = `p:${s.duplicate_group_id}`; });
  const trainObjects = [...new Set(samples.filter((s) => s.split === "train").map((s) => s.object_id))];
  const leaking = new Set(trainObjects.filter(() => rand() < LEAK_FRACTION));
  const moved = new Set();
  samples.forEach((s) => { if (leaking.has(s.object_id) && !moved.has(s.object_id)) { s.split = "eval"; moved.add(s.object_id); } });
  return { samples, leaking, rand };
}
function identifiersOf(other) {
  return { object_id: `SYN-OBJ-${other}`, event_id: `SYN-EVT-${Math.floor(other / 5)}`, capture_session_id: `SYN-CAP-${other}`,
    duplicate_group_id: `dup-${other}-0`, phash: `p:dup-${other}-0` };
}
function degrade(samples, mode, rate, rand) {
  return samples.map((s) => {
    if (mode === "wrong, whole row") return rand() < rate ? { ...s, ...identifiersOf(Math.floor(rand() * OBJECTS)) } : { ...s };
    const next = { ...s };
    ALL_KEYS.forEach((key) => { if (rand() < rate) next[key] = identifiersOf(Math.floor(rand() * OBJECTS))[key]; });
    return next;
  });
}
function evaluate(degraded, truth, leaking, keys, minimum) {
  const rows = degraded.map((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !ALL_KEYS.includes(k) || keys.includes(k))));
  const flagged = new Set(app.sampleLeakage(rows).violations);
  const holders = new Map();
  rows.forEach((s, i) => keys.forEach((k) => {
    const tag = `${k}:${s[k]}`;
    if (!s[k] || !flagged.has(tag)) return;
    if (!holders.has(tag)) holders.set(tag, { train: [], eval: [] });
    if (holders.get(tag)[s.split]) holders.get(tag)[s.split].push(i);
  }));
  // For every training/evaluation pair with a warning: the keys on which the recorded values agree.
  const pairs = new Map();
  holders.forEach((side, tag) => side.train.forEach((a) => side.eval.forEach((b) => {
    const id = a * rows.length + b;
    if (!pairs.has(id)) pairs.set(id, []);
    pairs.get(id).push(tag.slice(0, tag.indexOf(":")));
  })));
  const found = new Set(), wrongly = new Set();
  pairs.forEach((shared, id) => {
    if (shared.length < minimum) return;
    const a = Math.floor(id / rows.length), b = id % rows.length;
    const trulyShared = shared.filter((k) => truth[a][k] === truth[b][k]).length;
    [a, b].forEach((i) => {
      const object = truth[i].object_id;
      if (trulyShared >= minimum) { if (leaking.has(object)) found.add(object); }
      else if (!leaking.has(object)) wrongly.add(object);
    });
  });
  return { found: found.size / leaking.size, wrongly: wrongly.size / (OBJECTS - leaking.size) };
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const results = [];
for (const mode of ["wrong, field by field", "wrong, whole row"]) for (const rate of RATES) for (const [label, keys] of Object.entries(KEY_SETS)) for (const minimum of [1, 2]) {
  const runs = SEEDS.map((seed) => {
    const { samples, leaking, rand } = scenario(seed);
    return evaluate(degrade(samples, mode, rate, rand), samples, leaking, keys, minimum);
  });
  results.push({ mode, rate, keys: label, shared_keys_required: minimum, leaking_objects_found: +mean(runs.map((r) => r.found)).toFixed(3),
    clean_objects_reached_wrongly: +mean(runs.map((r) => r.wrongly)).toFixed(3) });
}
console.table(results);
const jsonArg = process.argv.indexOf("--json");
if (jsonArg > 0) fs.writeFileSync(process.argv[jsonArg + 1], JSON.stringify({ version: require("../package.json").version, node: process.version, objects: OBJECTS, sample_rows: OBJECTS * 10, leak_fraction: LEAK_FRACTION, seeds: SEEDS, results }, null, 2) + "\n");
