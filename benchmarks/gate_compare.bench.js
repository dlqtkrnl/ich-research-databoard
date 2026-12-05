// Rights-gate timing for comparing two versions of the software (added in v1.0.9, SOFTX-D-26-01381 second
// revision). v1.0.9 changed how the gate reads several rights files of one dataset; this script checks that the
// change did not alter the gate times reported for v1.0.8. It repeats the gate loop of scalability.bench.js
// (rightsGate for every dataset of a synthetic collection) often enough for a stable median.
// Run: node benchmarks/gate_compare.bench.js [path to a checkout, default: this one] [number of datasets, default 1000]
// To compare versions, run it in turn against a checkout of each version on the same machine.
"use strict";
const path = require("node:path");

const root = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const datasetsN = Number(process.argv[3] || 1000);
const REPEATS = 60;
const app = require(path.join(root, "test/env-shim"));
const { makeCollection, governanceRecords } = require(path.join(root, "benchmarks/synthetic"));

const { datasetIds } = makeCollection({ objects: datasetsN * 10, perObject: 1, objectsPerDataset: 10 });
const { datasets, rights, evidenceFiles } = governanceRecords(datasetIds);
const state = app.createInitialState();
Object.assign(state, { datasets, rights, evidenceFiles, samples: [], splits: [], selectedId: datasetIds[0] });
app.replaceState(state);

const runs = [];
let gates;
for (let r = 0; r < REPEATS; r++) {
  const t0 = process.hrtime.bigint();
  gates = datasetIds.map((id) => app.rightsGate(app.rightsFor(id)).gate);
  runs.push(Number(process.hrtime.bigint() - t0) / 1e6);
}
const sorted = [...runs].sort((a, b) => a - b);
const gate_results = gates.reduce((acc, g) => ((acc[g] = (acc[g] || 0) + 1), acc), {});
console.log(JSON.stringify({
  version: require(path.join(root, "package.json")).version,
  node: process.version,
  datasets: datasetIds.length,
  repeats: REPEATS,
  rights_gate_all_datasets_ms: { median: +sorted[Math.floor(REPEATS / 2)].toFixed(2), min: +sorted[0].toFixed(2) },
  gate_results,
}));
