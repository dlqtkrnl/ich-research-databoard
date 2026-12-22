// Worked example: two rights documents for one dataset that do not permit the same uses (added after v1.0.10 for the
// SoftwareX review, SOFTX-D-26-01381). It loads the unmodified src/app.js, builds one invented dataset with two
// specimen letters and prints what the rights gate, the Generation Lab and the validation report say at each step.
// Neither the dataset nor the letters are real, and nothing here is part of the bundled data.
// Run: node examples/conflicting_rights/run.js
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const app = require("../../test/env-shim");

const ID = "EXAMPLE-TWO-LETTERS";
const digest = (name) => "sha256:" + crypto.createHash("sha256").update(fs.readFileSync(path.join(__dirname, name))).digest("hex");
const letter = (id, name, scope, status) => ({ evidence_file_id: id, dataset_id: ID, evidence_type: "permission_letter", evidence_role: "rights",
  file_name: name, sha256: digest(name), verification_status: status, permission_scope: scope, source_file_present: true });

// The scopes are the curator's transcription of the two letters.
const LETTER_A = ["research", "publication", "public_demo", "derivative"];
const LETTER_B = ["research", "publication"];
const ALL = { research: true, publication: true, public_demo: true, derivative: true, commercial: false };

function step(title, { a = "verified", b, scopeB = LETTER_B, scope = ALL }) {
  const evidenceFiles = [];
  if (a) evidenceFiles.push(letter("LETTER-A", "specimen_letter_A_museum.txt", LETTER_A, a));
  if (b) evidenceFiles.push(letter("LETTER-B", "specimen_letter_B_weavers.txt", scopeB, b));
  const state = app.createInitialState();
  Object.assign(state, {
    datasets: [{ id: ID, name: "Invented textile photographs", reuse_layers: ["appearance", "rights"], supports: ["2D"], tags: [] }],
    rights: [{ rights_id: `RGT-${ID}`, dataset_id: ID, consent_form_id: "not_applicable", permission_scope: { ...scope },
      sensitive_culture_status: "not_applicable", expiry_date: "2099-12-31", rights_gate: "pending_review" }],
    splits: [{ dataset_id: ID, split: "train" }], samples: [], evidenceFiles, selectedId: ID,
  });
  app.replaceState(state);
  const gate = app.rightsGate(app.rightsFor(ID));
  // The appearance layer copies from the source images, so this run needs derivative permission.
  const generation = app.generationGate(app.findDataset(ID));
  const result = { gate: gate.gate, conflicts: gate.conflicts.map((c) => c.scope), generation: generation.state };
  console.log(`\n${title}\n  rights gate:       ${gate.gate} - ${gate.reason}\n  conflicts:         ${result.conflicts.join(", ") || "none"}\n  image-based run:   ${generation.state} - ${generation.reason}\n  validation report: ${app.validateEvidence().detail}`);
  return result;
}

const results = {
  one: step("1. Letter A only", {}),
  pending: step("2. Letter B has arrived but its record is still pending", { b: "pending" }),
  held: step("2b. As 2, with the disputed uses cleared in the rights record until letter B is reviewed", { b: "pending", scope: { ...ALL, public_demo: false, derivative: false } }),
  conflict: step("3. Letter B is verified: the letters disagree on public display and derivative use", { b: "verified" }),
  research: step("3b. As 3, but letter B also withholds research", { b: "verified", scopeB: ["publication"] }),
  superseded: step("4. The curator decides that letter B supersedes letter A and sets A's record to blocked", { a: "blocked", b: "verified" }),
  aligned: step("5. The curator also clears public display and derivative use in the rights record", { a: "blocked", b: "verified", scope: { ...ALL, public_demo: false, derivative: false } }),
};
module.exports = results;
