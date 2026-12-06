// normalizeStoredState(): stored browser state normally takes precedence over the bundled
// manifests, so a validation-revision bump must replace stale stored records and restart
// the audit chain, while state saved under the current revision is kept.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const app = require("./env-shim");

function loadBundle() {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "src", "data", "manifest_bundle.js"), "utf8"), sandbox);
  return sandbox.window.JXICH_MANIFESTS;
}

const staleRights = [{ dataset_id: "DS-STALE", rights_gate: "conditional", permission_scope: { research: true } }];

test("state saved under an older validation revision is replaced by the bundled manifests", () => {
  const fresh = app.createInitialState();
  const migrated = app.normalizeStoredState({ validationRevision: "validated-20260703-sha256-chain", version: "old", rights: staleRights });
  assert.deepEqual(migrated.rights, fresh.rights);
  assert.equal(migrated.version, fresh.version);
  assert.equal(migrated.auditLog.length, 1);
  assert.equal(migrated.auditLog[0].action, "reset_audit_chain_for_revision");
});

test("a revision bump records the head of the discarded audit chain", () => {
  // Entries as the application writes them (createAuditEntry prefixes the digest with "sha256:"), newest first as the
  // app stores them, with malformed rows that must be ignored. Up to v1.0.9 this test used digests without the prefix,
  // which the application never writes, and so did not notice that the head of a real log was not recorded.
  const first = app.createAuditEntry("init_from_validated_manifests", "system", "first entry", "GENESIS", 1);
  const second = app.createAuditEntry("update_rights_scope", "DS-1", "research=false", first.entry_hash, 2);
  assert.match(second.entry_hash, /^sha256:[0-9a-f]{64}$/);
  const old = [{ sequence: 9, entry_hash: "not-a-hash", action: "corrupt" }, second, first, null];
  const migrated = app.normalizeStoredState({ validationRevision: "validated-20260703-sha256-chain", auditLog: old });
  assert.equal(migrated.auditLog.length, 1);
  assert.equal(migrated.auditSequence, 1);
  assert.ok(migrated.auditLog[0].detail.includes(`ended at sequence 2 with entry hash ${second.entry_hash}`), migrated.auditLog[0].detail);
  assert.doesNotMatch(app.normalizeStoredState({ validationRevision: "old" }).auditLog[0].detail, /discarded chain/);
  app.replaceState(migrated);
  assert.equal(app.verifyAuditChain().pass, true);
});

test("state saved under the current validation revision is kept", () => {
  const current = app.normalizeStoredState({}).validationRevision;
  const migrated = app.normalizeStoredState({ validationRevision: current, rights: staleRights });
  assert.ok(migrated.rights.some((record) => record.dataset_id === "DS-STALE"));
});

test("a change made in the first session of a browser profile, or in the session after a reset, is kept at the next load", () => {
  // A new profile and a reset both start from createInitialState(). The curator withdraws research for one dataset;
  // the browser saves the state, and the next page load reads it back through normalizeStoredState().
  const id = "PUB-CHNDM-HEMP-JP-009";
  global.window.JXICH_MANIFESTS = loadBundle();
  try {
    const session = app.replaceState(app.createInitialState());
    assert.equal(app.rightsGate(app.rightsFor(id)).gate, "pass");
    app.applyPermissionToggle(app.rightsFor(id), "research", false);
    const head = session.auditLog[0];
    session.auditLog.unshift(app.createAuditEntry("update_rights_scope", id, "research=false", head.entry_hash, head.sequence + 1));
    session.auditSequence = head.sequence + 1;
    const reloaded = app.normalizeStoredState(JSON.parse(JSON.stringify(session)));
    assert.equal(reloaded.rights.find((record) => record.dataset_id === id).permission_scope.research, false, "the withdrawn use must not reopen");
    assert.equal(app.rightsGate(app.rightsFor(id)).gate, "blocked");
    assert.deepEqual(reloaded.auditLog.map((row) => row.action), ["update_rights_scope", "init_from_validated_manifests"], "the log of the session is kept, not restarted");
    assert.equal(app.verifyAuditChain().pass, true);
  } finally {
    global.window.JXICH_MANIFESTS = {};
  }
});

test("state saved by v1.0.7 to v1.0.9 does not keep the earlier wording of the Jiangxi pilot record", () => {
  // Those releases shared one bundled-data revision, and within a revision a stored dataset record takes precedence
  // over the bundled one. v1.0.10 reworded the pilot record (a target, nothing collected yet); without a new revision
  // a browser that had opened an earlier release would go on showing "320 images + 42 records" and a collection date.
  global.window.JXICH_MANIFESTS = loadBundle();
  try {
    const saved = JSON.parse(JSON.stringify(app.createInitialState()));
    saved.validationRevision = "validated-20261004-release-v1.0.7";
    const stale = saved.datasets.find((record) => record.id === "JXICH-XB-001");
    stale.volume = "320 images + 42 records";
    stale.collection_date = "2026-07-01";
    const reloaded = app.normalizeStoredState(saved);
    const pilot = reloaded.datasets.find((record) => record.id === "JXICH-XB-001");
    assert.equal(pilot.volume, "target: 320 images + 42 records (none collected yet)");
    assert.equal(pilot.collection_date, "planned-not-yet-collected");
    assert.equal(reloaded.auditLog[0].action, "reset_audit_chain_for_revision");
    assert.ok(reloaded.auditLog[0].detail.includes(`ended at sequence 1 with entry hash ${saved.auditLog[0].entry_hash}`), reloaded.auditLog[0].detail);
  } finally {
    global.window.JXICH_MANIFESTS = {};
  }
});
