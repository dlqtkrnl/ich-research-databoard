const STORAGE_KEY = "jxich_research_databoard_state_v2";

// UI strings (English / Chinese). index.html loads i18n.js before this file; under Node
// (tests) it is required directly.
const i18n = (typeof window !== "undefined" && window.JXICH_I18N) || require("./i18n.js");
const t = i18n.t;

// Opt-in persistence adapter. Browser localStorage remains the always-on, synchronous
// source of truth so the file://-openable, no-build-step MVP keeps working exactly as
// before with zero setup. If the optional local persistence server (see server.mjs, run
// with `node server.mjs`) is reachable at the same origin the page was loaded from, reads
// and writes are additionally mirrored there so state can survive a browser cache clear
// and be shared across browsers/devices on one machine. See docs/persistence-design.md
// for the full design, what this does/doesn't handle, and known limitations.
const STORAGE_HEALTH_TIMEOUT_MS = 400;
const Storage = {
  serverAvailable: false,
  probed: false,
  lastWriteError: null,
  lastServerWriteError: null,
  // Fast, bounded feature-detect for the optional server. Never throws; any failure
  // (no server running, file:// origin, timeout) just leaves serverAvailable false and
  // every subsequent call transparently falls back to localStorage.
  async init() {
    if (typeof fetch !== "function") { this.serverAvailable = false; this.probed = true; return false; }
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), STORAGE_HEALTH_TIMEOUT_MS) : null;
    try {
      const res = await fetch("/api/health", controller ? { signal: controller.signal } : {});
      this.serverAvailable = !!(res && res.ok);
    } catch (error) {
      this.serverAvailable = false;
    } finally {
      if (timer) clearTimeout(timer);
      this.probed = true;
    }
    return this.serverAvailable;
  },
  // Reads `key` from the server if reachable; otherwise (or on any server error) falls
  // back to localStorage. Returns the parsed value, or null if nothing is stored anywhere.
  async get(key) {
    if (this.serverAvailable) {
      try {
        const res = await fetch(`/api/state/${encodeURIComponent(key)}`);
        if (res.ok) return await res.json();
        if (res.status !== 404) console.warn(`Storage.get: server returned ${res.status} for ${key}`);
      } catch (error) {
        console.warn("Storage.get: server unreachable, falling back to localStorage", error);
        this.serverAvailable = false;
      }
    }
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      console.warn(`Storage.get: could not parse localStorage[${key}]`, error);
      return null;
    }
  },
  // Always writes to localStorage synchronously first — local durability must never
  // depend on the network. If the server is reachable, the write is additionally
  // mirrored there in the background, best-effort; callers do not need to await this.
  set(key, value) {
    // A failed write (typically the browser's ~5 MB localStorage quota) is recorded in lastWriteError so the
    // Overview can show that the current state is not saved in this browser, instead of failing silently.
    try { localStorage.setItem(key, JSON.stringify(value)); this.lastWriteError = null; } catch (error) { this.lastWriteError = (error && error.name) || String(error); console.warn(`Storage.set: localStorage write failed for ${key}`, error); }
    if (this.serverAvailable) {
      fetch(`/api/state/${encodeURIComponent(key)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(value),
      }).then((res) => { this.lastServerWriteError = res && res.ok ? null : `HTTP ${res ? res.status : "?"}`; })
        .catch((error) => { console.warn(`Storage.set: server mirror failed for ${key}`, error); this.serverAvailable = false; this.lastServerWriteError = "unreachable"; });
    }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch (error) { console.warn(`Storage.remove: localStorage removeItem failed for ${key}`, error); }
    if (this.serverAvailable) {
      fetch(`/api/state/${encodeURIComponent(key)}`, { method: "DELETE" }).catch((error) => { console.warn(`Storage.remove: server mirror failed for ${key}`, error); });
    }
  },
  // Lists known persisted state keys: the server's registry if reachable, else only the
  // local keys this app recognizes as its own (avoids leaking unrelated localStorage
  // entries from other tools when the page happens to share an origin/dev server).
  async list() {
    if (this.serverAvailable) {
      try {
        const res = await fetch("/api/keys");
        if (res.ok) return await res.json();
      } catch (error) { console.warn("Storage.list: server unreachable, falling back to localStorage", error); this.serverAvailable = false; }
    }
    try { return Object.keys(localStorage).filter((key) => key.startsWith("jxich_")); } catch (error) { return []; }
  },
};

const reuseCatalog = [
  { id: "semantic", get label() { return t("reuse.semantic"); }, get hint() { return t("reuse.semanticHint"); }, icon: `<svg viewBox="0 0 24 24"><path d="M6 7h12M6 12h8M6 17h11"/><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v13A2.5 2.5 0 0 1 17.5 21h-11A2.5 2.5 0 0 1 4 18.5z"/></svg>` },
  { id: "history", get label() { return t("reuse.history"); }, get hint() { return t("reuse.historyHint"); }, icon: `<svg viewBox="0 0 24 24"><path d="M12 8v5l3 2"/><path d="M4 12a8 8 0 1 0 2.2-5.5"/><path d="M4 4v5h5"/></svg>` },
  { id: "appearance", get label() { return t("reuse.appearance"); }, get hint() { return t("reuse.appearanceHint"); }, icon: `<svg viewBox="0 0 24 24"><path d="M4 7c4-4 12-4 16 0"/><path d="M4 12c4-4 12-4 16 0"/><path d="M4 17c4-4 12-4 16 0"/></svg>` },
  { id: "inheritor", get label() { return t("reuse.inheritor"); }, get hint() { return t("reuse.inheritorHint"); }, icon: `<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/><path d="M5 21a7 7 0 0 1 14 0"/></svg>` },
  { id: "rights", get label() { return t("reuse.rights"); }, get hint() { return t("reuse.rightsHint"); }, icon: `<svg viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 4.5-2.8 8.3-7 10-4.2-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-5"/></svg>` },
];

const splitLabels = {
  train: { get title() { return t("split.train"); }, get hint() { return t("split.trainHint"); } },
  eval: { get title() { return t("split.eval"); }, get hint() { return t("split.evalHint"); } },
  holdout: { get title() { return t("split.holdout"); }, get hint() { return t("split.holdoutHint"); } },
};

const els = {};
// Must be initialized before createInitialState() below, since it synchronously builds the
// genesis audit entry via chainHash() -> sha256Hex(), which reads this table.
const SHA256_K = [
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
];
// Bump whenever the bundled manifests change in a way stored browser state must not mask
// (stored records otherwise take precedence over bundled ones in mergeById). Declared before the
// first createInitialState() call below, which stamps every state built from the bundle with it.
const VALIDATION_REVISION = "validated-20261206-release-v1.0.10";
let state = createInitialState();

function $(selector) { return document.querySelector(selector); }
function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function saveState() { Storage.set(STORAGE_KEY, state); }

function findDataset(id = state.selectedId) { return state.datasets.find((item) => item.id === id) || state.datasets[0] || null; }
function createRightsRecord(datasetId) {
  return {
    rights_id: `RGT-${datasetId}`, dataset_id: datasetId, license: "pending_review", license_document_id: "DOC-PENDING", consent_form_id: "CONSENT-PENDING",
    permission_scope: { research: false, publication: false, public_demo: false, derivative: false, commercial: false },
    portrait_status: "review_required", personal_data_status: "review_required", sensitive_culture_status: "review_required", cross_border_transfer_status: "not_allowed_until_review",
    expiry_date: "pending", rights_gate: "pending_review",
  };
}
function rightsFor(id = state.selectedId) {
  let record = state.rights.find((item) => item.dataset_id === id);
  if (!record && id) { record = createRightsRecord(id); state.rights.push(record); }
  return record;
}
function splitFor(id = state.selectedId) {
  let record = state.splits.find((item) => item.dataset_id === id);
  if (!record && id) { record = { dataset_id: id, split: "holdout", locked: false, leakage_risk: "medium", note: t("split.newNote") }; state.splits.push(record); }
  return record;
}
function claimsFor(id = state.selectedId) { return state.kgClaims.filter((claim) => claim.dataset_id === id); }

function statusClass(dataset) {
  if (!dataset) return "";
  const gate = rightsGate(rightsFor(dataset.id));
  if (dataset.archived || gate.cls === "block" || dataset.risk_level === "high") return "block";
  if (gate.cls === "warn" || dataset.risk_level === "medium") return "warn";
  return "good";
}

function evidenceClass(status) {
  if (["source_verified", "approved", "可用"].includes(status)) return "good";
  if (["access_pending", "blocked", "阻止", "rejected"].includes(status)) return "block";
  return "warn";
}
function addToBoard(id) {
  const dataset = findDataset(id);
  if (!dataset || dataset.archived) return;
  if (!state.board.includes(id)) state.board.push(id);
  state.selectedId = id;
  audit("add_to_board", id, "Dataset added to personal research board.");
  render();
}
function removeFromBoard(id) {
  state.board = state.board.filter((item) => item !== id);
  if (state.selectedId === id) state.selectedId = state.board[0] || state.datasets.find((item) => !item.archived)?.id || null;
  audit("remove_from_board", id, "Dataset removed from board only; manifest record retained.");
  render();
}
function archiveDataset(id) {
  const dataset = findDataset(id);
  if (!dataset) return;
  dataset.archived = true;
  state.board = state.board.filter((item) => item !== id);
  if (state.selectedId === id) state.selectedId = state.board[0] || state.datasets.find((item) => !item.archived)?.id || null;
  audit("archive_dataset", id, "Dataset archived instead of hard delete.");
  render();
}
function restoreDataset(id) {
  const dataset = findDataset(id);
  if (!dataset) return;
  dataset.archived = false;
  state.selectedId = id;
  audit("restore_dataset", id, "Dataset restored from archive.");
  render();
}
function createDataset(formData) {
  const id = `USER-${Date.now().toString(36).toUpperCase()}`;
  const name = formData.get("datasetName").trim();
  const category = formData.get("datasetType");
  const source = formData.get("datasetSource").trim() || "local://pending-source";
  const volume = formData.get("datasetVolume").trim() || t("ds.volumeTbd");
  const dataset = {
    id, name, category, source_url: source, owner: t("ds.ownerTbd"), volume,
    collection_date: new Date().toISOString().slice(0, 10), version: "draft-v0.1", checksum: "sha256:pending",
    annotation_schema: "image_id, object_id, event_id, capture_session_id, label, rights_id", risk_level: "medium", readiness: 48,
    status: "draft_requires_review", archived: false, tags: [category, "user-added", "draft"], supports: ["2D", "2.5D"], reuse_layers: ["appearance", "rights"],
    analysis: t("ds.analysisNew"),
  };
  state.datasets.unshift(dataset);
  state.rights.push(createRightsRecord(id));
  state.splits.push({ dataset_id: id, split: "holdout", locked: false, leakage_risk: "medium", note: t("split.newNoteGate") });
  state.kgClaims.push({ claim_id: `CLM-${id}`, dataset_id: id, subject: name, predicate: "requires", object: "source_and_rights_review", evidence_id: "EVD-PENDING", source_url: source, confidence: 0.3, review_status: "expert_review_required" });
  state.board.unshift(id);
  state.selectedId = id;
  audit("create_dataset", id, "User-created dataset added with pending rights and holdout split.");
}
function setSplit(id, split) {
  const assignment = splitFor(id);
  const gate = rightsGate(rightsFor(id));
  if (assignment.locked && assignment.split === "eval") {
    audit("split_change_rejected", id, "Eval split is locked; unlock or export a new split version.");
    window.alert(t("alert.evalLocked"));
    return;
  }
  if ((split === "train" || split === "eval") && gate.gate === "blocked") {
    audit("split_change_rejected", id, `Rights Gate blocked assignment to ${split}.`);
    window.alert(t("alert.gateBlocked"));
    return;
  }
  const move = splitMove(state.samples || [], id, split);
  if (move.mixed.length) {
    audit("split_change_rejected", id, `Sample rows span ${move.mixed.join("/")}; a per-sample split is kept in sample_manifest.json and is not overwritten from the interface.`);
    window.alert(t("alert.splitMixed", { splits: move.mixed.join("/") }));
    return;
  }
  if (move.added.length) {
    const detail = move.added.slice(0, 4).join(", ");
    audit("split_change_rejected", id, `Moving the dataset to ${split} would create train/eval leakage: ${detail}`);
    window.alert(t("alert.splitLeakage", { detail }));
    return;
  }
  state.samples = move.samples;
  assignment.split = split;
  assignment.note = `Manually assigned to ${split} on ${new Date().toISOString()}.`;
  if (split !== "eval") assignment.locked = false;
  audit("set_split", id, `Dataset assigned to ${split}.`);
  render();
}
function lockEval() {
  state.splits.forEach((item) => { if (item.split === "eval") item.locked = true; });
  audit("lock_eval_split", "split_manifest", "All current eval assignments locked.");
  render();
}
// The gate is computed by rightsGate(); a scope toggle changes the scope only and never lifts an
// explicit "blocked" status recorded by the curator.
function applyPermissionToggle(rights, key, checked) {
  rights.permission_scope[key] = checked;
  return rights;
}
function togglePermission(datasetId, key, checked) {
  applyPermissionToggle(rightsFor(datasetId), key, checked);
  audit("update_rights_scope", datasetId, `${key}=${checked}`);
  render();
}
function toggleReuse(layerId) {
  const dataset = findDataset();
  if (!dataset) return;
  const gate = rightsGate(rightsFor(dataset.id));
  if (layerId === "inheritor" && gate.gate !== "pass") {
    audit("reuse_layer_rejected", dataset.id, "Inheritor layer requires full publication/public_demo rights.");
    window.alert(t("alert.inheritor"));
    return;
  }
  if (dataset.reuse_layers.includes(layerId)) dataset.reuse_layers = dataset.reuse_layers.filter((item) => item !== layerId);
  else dataset.reuse_layers.push(layerId);
  audit("toggle_reuse_layer", dataset.id, layerId);
  render();
}
function updateClaimStatus(claimId, status) {
  const claim = state.kgClaims.find((item) => item.claim_id === claimId);
  if (!claim) return;
  claim.review_status = status;
  audit("update_kg_claim_status", claim.dataset_id, `${claimId} -> ${status}`);
  render();
}

function renderStats() {
  const active = state.datasets.filter((item) => !item.archived).length;
  const archived = state.datasets.filter((item) => item.archived).length;
  const blocked = state.datasets.filter((item) => rightsGate(rightsFor(item.id)).gate === "blocked").length;
  els.libraryCount.textContent = `${active} active`;
  els.libraryCount.className = `status-chip ${blocked ? "warn" : "good"}`;
  els.libraryStats.innerHTML = [[state.datasets.length, t("stats.manifest")], [blocked, t("stats.blocked")], [archived, t("stats.archived")]]
    .map(([value, label]) => `<div class="stat-tile"><strong>${value}</strong><span>${label}</span></div>`).join("");
}
function renderDatasetList() {
  const showArchived = els.showArchived.checked;
  const rows = state.datasets.filter((item) => showArchived || !item.archived);
  if (!rows.length) { els.datasetList.innerHTML = `<div class="empty-state">${t("empty.datasets")}</div>`; return; }
  els.datasetList.innerHTML = rows.map((record) => {
    const gate = rightsGate(rightsFor(record.id));
    const tags = record.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("");
    const archiveButton = record.archived ? `<button class="mini-btn" data-action="restore" data-id="${record.id}" type="button">${t("btn.restore")}</button>` : `<button class="mini-btn" data-action="archive" data-id="${record.id}" type="button">${t("btn.archive")}</button>`;
    return `<article class="dataset-card ${record.id === state.selectedId ? "active" : ""} ${record.archived ? "archived" : ""}" draggable="${!record.archived}" data-id="${record.id}">
      <div class="dataset-card-head"><div class="dataset-title"><strong>${escapeHtml(record.name)}</strong><span>${escapeHtml(record.source_url)}</span></div><div class="dataset-actions"><button class="mini-btn" data-action="add" data-id="${record.id}" type="button">${t("btn.add")}</button>${archiveButton}</div></div>
      <div class="dataset-meta"><p>${escapeHtml(record.analysis)}</p><div class="score-ring" style="--score:${record.readiness}"><span>${record.readiness}</span></div></div>
      <div class="tag-row"><span class="status-chip ${gate.cls}">${escapeHtml(gate.label)}</span><span class="tag">${escapeHtml(record.version)}</span><span class="tag">${escapeHtml(record.volume)}</span>${tags}</div>
    </article>`;
  }).join("");
}
function renderBoard() {
  const rows = state.board.map((id) => findDataset(id)).filter(Boolean).filter((item) => !item.archived);
  if (!rows.length) { els.boardItems.innerHTML = `<div class="empty-state">${t("empty.board")}</div>`; return; }
  els.boardItems.innerHTML = rows.map((record) => {
    const gate = rightsGate(rightsFor(record.id));
    return `<div class="board-item ${record.id === state.selectedId ? "active" : ""}" data-id="${record.id}" role="button" tabindex="0"><span class="board-icon" aria-hidden="true">${record.category.includes("织") || record.category.includes("纹") ? "T" : "D"}</span><span><strong>${escapeHtml(record.name)}</strong><span>${escapeHtml(splitFor(record.id).split)} · ${escapeHtml(record.category)}</span></span><span class="status-chip ${gate.cls}">${escapeHtml(gate.label)}</span><button class="mini-btn board-item-remove" data-action="remove" data-id="${record.id}" type="button" aria-label="${escapeHtml(t("aria.removeFromBoard", { name: record.name }))}" title="${escapeHtml(t("board.removeTitle"))}">${t("btn.remove")}</button></div>`;
  }).join("");
}
function renderSplitLanes() {
  els.splitLanes.innerHTML = Object.entries(splitLabels).map(([split, meta]) => {
    const assignments = state.splits.filter((item) => item.split === split).map((assignment) => ({ assignment, dataset: findDataset(assignment.dataset_id) })).filter((row) => row.dataset && !row.dataset.archived);
    const items = assignments.length ? assignments.map(({ assignment, dataset }) => `<div class="split-row"><div><strong>${escapeHtml(dataset.name)}</strong><span>${escapeHtml(assignment.leakage_risk)} leakage ${assignment.locked ? "· locked" : ""}</span></div><div class="split-actions">${split !== "train" ? `<button class="mini-btn" data-split="train" data-id="${dataset.id}" type="button">Train</button>` : ""}${split !== "eval" ? `<button class="mini-btn" data-split="eval" data-id="${dataset.id}" type="button">Eval</button>` : ""}${split !== "holdout" ? `<button class="mini-btn" data-split="holdout" data-id="${dataset.id}" type="button">Hold</button>` : ""}</div></div>`).join("") : `<div class="empty-state">${escapeHtml(t("split.empty", { title: meta.title }))}</div>`;
    return `<div class="split-lane" data-split="${split}"><div class="split-lane-head"><h4>${meta.title}</h4><span class="tag">${assignments.length}</span></div><p class="tag">${meta.hint}</p>${items}</div>`;
  }).join("");
}

function renderViewerMode() {
  els.artifactViewer.className = `artifact-viewer mode-${state.viewMode}`;
  document.querySelectorAll(".view-btn").forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === state.viewMode));
}

function initDragAndDrop() {
  els.datasetList.addEventListener("dragstart", (event) => {
    const card = event.target.closest(".dataset-card");
    if (!card || card.classList.contains("archived")) return;
    card.classList.add("dragging");
    event.dataTransfer.setData("text/plain", card.dataset.id);
    event.dataTransfer.effectAllowed = "copy";
  });
  els.datasetList.addEventListener("dragend", (event) => event.target.closest(".dataset-card")?.classList.remove("dragging"));
  ["dragenter", "dragover"].forEach((type) => els.boardDrop.addEventListener(type, (event) => { event.preventDefault(); els.boardDrop.classList.add("is-over"); }));
  ["dragleave", "drop"].forEach((type) => els.boardDrop.addEventListener(type, () => els.boardDrop.classList.remove("is-over")));
  els.boardDrop.addEventListener("drop", (event) => { event.preventDefault(); addToBoard(event.dataTransfer.getData("text/plain")); });
}
window.addEventListener("DOMContentLoaded", () => {
  // cacheElements/initEvents/initDragAndDrop only wire up DOM refs and listeners that
  // read `state` lazily at event time, so they can run immediately; only the initial
  // render needs to wait for loadInitialState()'s (bounded, always-resolving) server probe.
  cacheElements();
  i18n.applyStatic(document);
  initEvents();
  initDragAndDrop();
  loadInitialState().then((stored) => {
    if (stored) state = stored;
    ensureGenerationState();
    saveState();
    render();
  });
});

/* Validated research platform overrides: evidence-aware rights, sample leakage, schema/checksum registry, append-only audit hash-chain. */
function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}
function rotr32(x, n) { return (x >>> n) | (x << (32 - n)); }
// Standalone FIPS 180-4 SHA-256 (synchronous, no Web Crypto dependency) so audit hashes stay real digests
// instead of a forgeable 32-bit checksum, while every existing chainHash() call site stays synchronous.
function sha256Hex(bytes) {
  let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;
  const len = bytes.length;
  const bitLen = len * 8;
  const bitLenHi = Math.floor(bitLen / 0x100000000) >>> 0;
  const bitLenLo = (bitLen % 0x100000000) >>> 0;
  let totalLen = len + 9;
  while (totalLen % 64 !== 0) totalLen++;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(totalLen - 8, bitLenHi, false);
  dv.setUint32(totalLen - 4, bitLenLo, false);
  const w = new Uint32Array(64);
  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, "0")).join("");
}
function chainHash(value) {
  const text = stableStringify(value);
  return `sha256:${sha256Hex(new TextEncoder().encode(text))}`;
}
function createAuditEntry(action, target, detail, previousHash, sequence) {
  const entry = { at: new Date().toISOString(), sequence, previous_hash: previousHash, action, target, detail };
  entry.entry_hash = chainHash(entry);
  return entry;
}
function createInitialState() {
  // A deep copy, so that edits made in the browser never reach the bundled objects that a reset reloads.
  const bundle = JSON.parse(JSON.stringify(window.JXICH_MANIFESTS || {}));
  const datasetManifest = bundle.dataset_manifest || { manifest_version: "local-empty", datasets: [] };
  const rightsManifest = bundle.rights_manifest || { rights: [] };
  const splitManifest = bundle.split_manifest || { assignments: [], split_policy: {} };
  const kgManifest = bundle.kg_claims || { claims: [] };
  const evidenceManifest = bundle.evidence_manifest || { evidence_files: [] };
  const sampleManifest = bundle.sample_manifest || { samples: [], sample_policy: {} };
  const checksumManifest = bundle.checksum_manifest || { files: [] };
  const datasets = datasetManifest.datasets.map((item) => ({
    id: item.dataset_id,
    name: item.name,
    category: item.category || t("ds.uncategorized"),
    source_url: item.source_url || "",
    owner: item.owner || "",
    volume: item.volume || t("ds.volumeTbd"),
    collection_date: item.collection_date || "unknown",
    version: item.version || "v0",
    checksum: item.checksum || "sha256:missing",
    annotation_schema: item.annotation_schema || "pending",
    risk_level: item.risk_level || "medium",
    readiness: Number(item.readiness || 0),
    status: item.status || "draft",
    archived: Boolean(item.archived),
    tags: item.tags || [],
    supports: item.supports || ["2D"],
    reuse_layers: item.reuse_layers || ["appearance", "rights"],
    analysis: item.analysis || t("ds.analysisTbd"),
  }));
  const board = datasets.filter((item) => !item.archived).slice(0, 2).map((item) => item.id);
  const stateObject = {
    // Without this stamp the state saved by a new profile, or after a reset, looked like one from an older revision
    // at the next load, and normalizeStoredState() replaced the session's edits and restarted its log (up to v1.0.9).
    validationRevision: VALIDATION_REVISION,
    version: datasetManifest.manifest_version || "2026.07-validated-platform",
    splitPolicy: splitManifest.split_policy || {},
    samplePolicy: sampleManifest.sample_policy || {},
    datasets,
    rights: rightsManifest.rights || [],
    splits: splitManifest.assignments || [],
    kgClaims: kgManifest.claims || [],
    evidenceFiles: evidenceManifest.evidence_files || [],
    samples: sampleManifest.samples || [],
    checksumFiles: checksumManifest.files || [],
    board,
    selectedId: board[0] || datasets[0]?.id || null,
    viewMode: "2d",
    auditLog: [],
    auditSequence: 0,
  };
  const first = createAuditEntry("init_from_validated_manifests", "system", "Loaded dataset, rights, split, KG, evidence, sample and checksum manifests.", "GENESIS", 1);
  stateObject.auditSequence = 1;
  stateObject.auditLog = [first];
  return stateObject;
}
// Deliberately reads localStorage directly (not via Storage.get) so this stays a
// guaranteed-synchronous, network-independent fallback — the exact behavior the app had
// before the opt-in server existed. loadInitialState() below tries the server first and
// falls back to this unchanged.
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.datasets || !parsed.rights || !parsed.splits) return null;
    return normalizeStoredState(parsed);
  } catch (error) { console.warn("Failed to load stored state", error); return null; }
}
// Startup entry point: probes the optional server (bounded by STORAGE_HEALTH_TIMEOUT_MS),
// tries to load state from it if reachable, and otherwise (or on any server-side failure)
// falls back to the plain localStorage path unchanged. Always resolves — never rejects —
// so callers don't need their own try/catch around app startup.
async function loadInitialState() {
  await Storage.init();
  if (Storage.serverAvailable) {
    try {
      const remote = await Storage.get(STORAGE_KEY);
      if (remote && remote.datasets && remote.rights && remote.splits) return normalizeStoredState(remote);
    } catch (error) {
      console.warn("loadInitialState: server-backed load failed, falling back to localStorage", error);
    }
  }
  return loadState();
}
function audit(action, target, detail) {
  const previousHash = state.auditLog[0]?.entry_hash || "GENESIS";
  const sequence = (state.auditSequence || 0) + 1;
  const entry = createAuditEntry(action, target, detail, previousHash, sequence);
  state.auditSequence = sequence;
  state.auditLog.unshift(entry);
  saveState();
}
function evidenceFor(datasetId = state.selectedId) {
  return (state.evidenceFiles || []).filter((file) => file.dataset_id === datasetId);
}
function isVerifiedRecord(file) {
  return file.verification_status === "verified" && Boolean(file.sha256) && file.sha256 !== "sha256:pending";
}
function isAuthenticRecord(file) {
  return isVerifiedRecord(file) && file.source_file_present === true;
}
function verifiedEvidenceFor(datasetId = state.selectedId) {
  return evidenceFor(datasetId).filter(isVerifiedRecord);
}
// verifiedEvidenceFor() only checks the *asserted* verification_status; this separately reports how many
// of those verified entries have an actual source file backing them (vs. placeholder/demo records).
function authenticEvidenceFor(datasetId = state.selectedId) {
  return evidenceFor(datasetId).filter(isAuthenticRecord);
}
// Real, on-disk image files (as opposed to authentic-but-non-image evidence like the P12 CSV):
// used to render an actual photo gallery instead of the CSS specimen mockup in the board pane.
function imageEvidenceFor(datasetId = state.selectedId) {
  return authenticEvidenceFor(datasetId).filter((file) => file.source_file_path && /\.(jpe?g|png|webp|gif)$/i.test(file.file_name || ""));
}
// Conditions recorded with the rights record that the gate enforces (in addition to scope and evidence).
// The default is refusal: a value the gate does not recognise counts against the dataset.
// - expiry: a valid YYYY-MM-DD date (expires at the end of that day, UTC) or one of NO_EXPIRY_VALUES;
//   anything else (missing, "pending", a malformed date) blocks.
// - consent: "not_applicable" means none is needed; otherwise an authentic evidence file with evidence_role
//   "consent" whose evidence_file_id equals consent_form_id must exist; a missing consent_form_id blocks.
// - cultural sensitivity: "not_applicable" clears it; "reviewed_no_restriction" clears it only when a review entry
//   in sensitive_culture_review names an authentic evidence file with evidence_role "sensitivity_review";
//   "review_required" or any other value caps the dataset at conditional and stops generation.
// - rights evidence: the gate needs an authentic file with evidence_role "rights", and every scope it relies on
//   (research here, publication or public_demo below, derivative in the Generation Lab) must be granted in the
//   record AND listed in such a file, so a content file (an image, a CSV) cannot vouch for its own use.
// - several rights files: a scope counts as listed only if every authentic rights file of the dataset lists it.
//   Files that disagree on a scope are a conflict, reported with the gate result; a conflict over a use the record
//   grants blocks the dataset (research) or holds it at conditional (any other use) until the curator resolves it in
//   the evidence registry, for example by marking the superseded file blocked or removing its record.
// Exact values that mean "no expiry", "no consent needed" and "sensitivity cleared"; anything else is checked or refused.
const NO_EXPIRY_VALUES = new Set(["not_applicable", "not_applicable_cc0_no_expiry", "not_applicable_cc_by_no_expiry"]);
const NO_CONSENT_VALUES = new Set(["not_applicable"]);
const SENSITIVITY_CLEARED_VALUES = new Set(["not_applicable", "reviewed_no_restriction"]);
function expiryStatus(expiry, today = new Date()) {
  const value = String(expiry || "");
  if (NO_EXPIRY_VALUES.has(value)) return "none";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "unresolved";
  const end = new Date(`${value}T23:59:59Z`);
  if (Number.isNaN(end.getTime()) || end.toISOString().slice(0, 10) !== value) return "unresolved";
  return end < today ? "expired" : "valid";
}
function isExpired(expiry, today = new Date()) {
  return expiryStatus(expiry, today) === "expired";
}
function consentRequired(record) {
  return !NO_CONSENT_VALUES.has(String(record?.consent_form_id || ""));
}
function authenticConsentFor(record, authenticEvidence) {
  const id = String(record?.consent_form_id || "");
  return Boolean(id) && authenticEvidence.some((file) => file.evidence_file_id === id && file.evidence_role === "consent");
}
// What the authentic rights files of one dataset support together (v1.0.9). A scope is evidenced only if every one of
// them lists it. A scope listed in some of the files and not in others is a conflict: it is not evidenced, and it is
// reported with the files on each side, so that two documents which disagree never add up to a permission that one of
// them leaves out. (Up to v1.0.8 the gate read the union of the listed scopes.)
function rightsScopeEvidence(authenticEvidence) {
  const files = authenticEvidence.filter((file) => file.evidence_role === "rights");
  const listed = files.map((file) => new Set(Array.isArray(file.permission_scope) ? file.permission_scope : []));
  // A single rights file, the usual case, cannot conflict with itself.
  if (listed.length < 2) return { agreed: listed[0] || new Set(), conflicts: [] };
  const scopes = [...new Set(listed.flatMap((set) => [...set]))].sort();
  const ids = (wanted, scope) => files.filter((file, index) => listed[index].has(scope) === wanted).map((file) => file.evidence_file_id);
  const conflicts = scopes.filter((scope) => !listed.every((set) => set.has(scope))).map((scope) => ({ scope, listed_in: ids(true, scope), not_listed_in: ids(false, scope) }));
  const disputed = new Set(conflicts.map((conflict) => conflict.scope));
  return { agreed: new Set(scopes.filter((scope) => !disputed.has(scope))), conflicts };
}
function evidencedScopes(authenticEvidence) {
  return rightsScopeEvidence(authenticEvidence).agreed;
}
// The conflicts that count against a dataset: those over a use that its rights record grants.
function grantedAmong(record, conflicts) {
  return conflicts.filter((conflict) => record?.permission_scope?.[conflict.scope]);
}
function grantedScopeConflicts(record, authenticEvidence = authenticEvidenceFor(record?.dataset_id)) {
  return grantedAmong(record, rightsScopeEvidence(authenticEvidence).conflicts);
}
// One line per pair of sides, e.g. "derivative, publication: listed in DOC-1; not listed in DOC-2".
function describeScopeConflicts(conflicts) {
  const sides = new Map();
  conflicts.forEach((conflict) => {
    const key = `listed in ${conflict.listed_in.join(", ")}; not listed in ${conflict.not_listed_in.join(", ")}`;
    sides.set(key, [...(sides.get(key) || []), conflict.scope]);
  });
  return [...sides].map(([key, scopes]) => `${scopes.join(", ")}: ${key}`).join(" | ");
}
function sensitivityReviewFiled(record, authenticEvidence = authenticEvidenceFor(record?.dataset_id)) {
  const recorded = record?.sensitive_culture_review;
  const reviews = Array.isArray(recorded) ? recorded : recorded && typeof recorded === "object" ? [recorded] : [];
  const ids = new Set(reviews.map((review) => review?.evidence_file_id).filter(Boolean));
  return authenticEvidence.some((file) => file.evidence_role === "sensitivity_review" && ids.has(file.evidence_file_id));
}
function sensitivityCleared(record, authenticEvidence = authenticEvidenceFor(record?.dataset_id)) {
  const status = String(record?.sensitive_culture_status || "");
  if (!SENSITIVITY_CLEARED_VALUES.has(status)) return false;
  return status !== "reviewed_no_restriction" || sensitivityReviewFiled(record, authenticEvidence);
}
function rightsGate(record = rightsFor()) {
  const authenticEvidence = record ? authenticEvidenceFor(record.dataset_id) : [];
  const { agreed: rightsScopes, conflicts } = rightsScopeEvidence(authenticEvidence);
  // Every result carries the scope conflicts among the dataset's authentic rights files, whatever the outcome.
  const blocked = (key, params) => ({ gate: "blocked", label: t("gate.blocked"), cls: "block", reason: t(key, params), conflicts });
  const conditional = (key, params) => ({ gate: "conditional", label: t("gate.conditional"), cls: "warn", reason: t(key, params), conflicts });
  if (!record) return blocked("gate.reason.noRecord");
  if (!authenticEvidence.some((file) => file.evidence_role === "rights")) return blocked("gate.reason.noAuthentic");
  if (record.rights_gate === "blocked") return blocked("gate.reason.markedBlocked");
  // A conflict counts against the dataset only for a use that the record grants: the files then disagree on a
  // permission the dataset would rely on. Research in conflict blocks; any other granted use in conflict holds the
  // gate at conditional (below), and that use stays closed until the curator resolves the conflict in the registry.
  const grantedConflicts = grantedAmong(record, conflicts);
  const researchConflict = grantedConflicts.filter((conflict) => conflict.scope === "research");
  if (researchConflict.length) return blocked("gate.reason.researchConflict", { detail: describeScopeConflicts(researchConflict) });
  if (!record.permission_scope?.research || !rightsScopes.has("research")) return blocked("gate.reason.noResearch");
  const expiry = expiryStatus(record.expiry_date);
  if (expiry === "expired") return blocked("gate.reason.expired");
  if (expiry === "unresolved") return blocked("gate.reason.expiryUnresolved");
  if (consentRequired(record) && !authenticConsentFor(record, authenticEvidence)) return blocked("gate.reason.noConsent");
  if (grantedConflicts.length) return conditional("gate.reason.scopeConflict", { detail: describeScopeConflicts(grantedConflicts) });
  const hasPublicationEvidence = rightsScopes.has("publication") || rightsScopes.has("public_demo");
  if (!record.permission_scope?.publication || !record.permission_scope?.public_demo || !hasPublicationEvidence) return conditional("gate.reason.conditional");
  if (record.sensitive_culture_status === "review_required") return conditional("gate.reason.sensitiveReview");
  if (record.sensitive_culture_status === "reviewed_no_restriction" && !sensitivityReviewFiled(record, authenticEvidence)) return conditional("gate.reason.sensitiveNoFile");
  if (!sensitivityCleared(record, authenticEvidence)) return conditional("gate.reason.sensitiveUnknown");
  return { gate: "pass", label: t("gate.pass"), cls: "good", reason: t("gate.reason.pass"), conflicts };
}
// Import must not widen what the shipped registry supports. The reference is the bundled manifests as loaded
// (BUNDLED_MANIFESTS), not the current browser state, so that a sequence of imports cannot build on itself.
// An imported evidence record keeps a source file only if the bundled registry has a file-backed record with
// the same id, digest and dataset; its role, scope and path are then taken from the bundled record. An imported
// rights record cannot lift a blocked status recorded in the bundle or in the current state. For a dataset that
// ships in the bundle it may narrow the permission scope but not widen it, and it cannot change the consent,
// expiry or cultural-sensitivity conditions.
const BUNDLED_MANIFESTS = JSON.parse(JSON.stringify((typeof window !== "undefined" && window.JXICH_MANIFESTS) || {}));
const PROTECTED_EVIDENCE_FIELDS = ["dataset_id", "sha256", "source_file_present", "source_file_path", "evidence_role", "permission_scope", "verification_status"];
function reconcileImportedEvidence(reference, imported) {
  const fileBacked = new Map((reference || []).filter((file) => file.source_file_present === true).map((file) => [file.evidence_file_id, file]));
  const reconciled = (imported || []).map((file) => {
    const known = fileBacked.get(file.evidence_file_id);
    if (known && known.sha256 === file.sha256 && known.dataset_id === file.dataset_id) {
      return { ...file, ...Object.fromEntries(PROTECTED_EVIDENCE_FIELDS.map((key) => [key, known[key]])) };
    }
    return file.source_file_present === true || file.evidence_role === "rights"
      ? { ...file, source_file_present: false, evidence_role: file.evidence_role === "rights" ? "unverified_import" : file.evidence_role, import_note: "file claim cleared on import: no bundled file-backed record with this id, digest and dataset" }
      : file;
  });
  // A scope is evidenced only if every authentic rights file of a dataset lists it (rightsScopeEvidence), so a package
  // that leaves out one of several bundled rights files, or alters its copy so that it is no longer recognised, would
  // widen what the remaining files support. A dataset that keeps any bundled rights file therefore keeps all of them.
  const countsAsRights = (file) => file.evidence_role === "rights" && isAuthenticRecord(file);
  const kept = reconciled.filter(countsAsRights);
  const keptIds = new Set(kept.map((file) => file.evidence_file_id));
  const keptDatasets = new Set(kept.map((file) => file.dataset_id));
  const restored = [...fileBacked.values()].filter((file) => countsAsRights(file) && keptDatasets.has(file.dataset_id) && !keptIds.has(file.evidence_file_id));
  if (!restored.length) return reconciled;
  const restoredIds = new Set(restored.map((file) => file.evidence_file_id));
  return [
    ...reconciled.filter((file) => !restoredIds.has(file.evidence_file_id)),
    ...restored.map((file) => ({ ...JSON.parse(JSON.stringify(file)), import_note: "bundled rights file kept on import: a package cannot remove one of several rights files of a dataset" })),
  ];
}
const PROTECTED_RIGHTS_FIELDS = ["consent_form_id", "expiry_date", "sensitive_culture_status", "sensitive_culture_review"];
function reconcileImportedRights(references, imported, bundled = []) {
  const blockedIds = new Set((references || []).filter((record) => record.rights_gate === "blocked").map((record) => record.dataset_id));
  const shipped = new Map((bundled || []).map((record) => [record.dataset_id, record]));
  return (imported || []).map((record) => {
    let next = blockedIds.has(record.dataset_id) && record.rights_gate !== "blocked" ? { ...record, rights_gate: "blocked" } : record;
    const base = shipped.get(record.dataset_id);
    if (!base) return next;
    const keys = Object.keys({ ...base.permission_scope, ...next.permission_scope });
    next = { ...next, permission_scope: Object.fromEntries(keys.map((key) => [key, Boolean(base.permission_scope?.[key] && next.permission_scope?.[key])])) };
    PROTECTED_RIGHTS_FIELDS.forEach((key) => {
      if (key in base) next[key] = base[key];
      else delete next[key];
    });
    return next;
  });
}
function verifyAuditChain() {
  const rows = [...(state.auditLog || [])].sort((a, b) => (a.sequence || 0) - (b.sequence || 0));
  let previous = "GENESIS";
  for (const row of rows) {
    const copy = { ...row };
    const declaredHash = copy.entry_hash;
    delete copy.entry_hash;
    if (row.previous_hash !== previous) return { pass: false, reason: `Broken previous_hash at sequence ${row.sequence}` };
    if (chainHash(copy) !== declaredHash) return { pass: false, reason: `Hash mismatch at sequence ${row.sequence}` };
    previous = declaredHash;
  }
  return { pass: true, reason: `${rows.length} chained audit entries verified` };
}
function validateSchema() {
  const required = ["id", "name", "source_url", "owner", "version", "checksum", "annotation_schema", "risk_level", "readiness"];
  const missing = [];
  state.datasets.forEach((dataset) => required.forEach((key) => { if (dataset[key] === undefined || dataset[key] === "") missing.push(`${dataset.id}.${key}`); }));
  return { pass: missing.length === 0, count: missing.length, detail: missing.slice(0, 5).join(", ") || "All dataset records satisfy required schema fields" };
}
// Registry-format check only (no file bytes are re-read); real byte-level integrity is scripts/hash_files.mjs --verify.
function validateChecksumRegistry() {
  const files = state.checksumFiles || [];
  const bad = files.filter((file) => !String(file.sha256 || "").startsWith("sha256:") || String(file.sha256).includes("pending"));
  return { pass: files.length > 0 && bad.length === 0, count: files.length, detail: `${files.length} local manifest file hashes registered` };
}
function validateSampleLeakage() {
  return sampleLeakage(state.samples || []);
}
// Moving a whole dataset moves all of its sample rows. The move is refused if it would put an object, collection
// event, capture session or duplicate group on both sides of train/eval that was not already there, so leakage
// that predates the move does not block unrelated moves (and a move that removes leakage is allowed). A dataset
// whose sample rows already span several splits (an official benchmark split, for instance) is not moved at all,
// so that a per-sample split recorded in the manifest is never overwritten (`mixed` lists those splits).
function splitMove(samples, datasetId, split) {
  const own = new Set(samples.filter((sample) => sample.dataset_id === datasetId).map((sample) => sample.split));
  const mixed = own.size > 1 ? [...own].sort() : [];
  const moved = samples.map((sample) => (sample.dataset_id === datasetId ? { ...sample, split } : sample));
  const before = new Set(sampleLeakage(samples).violations);
  return { samples: mixed.length ? samples : moved, mixed, added: mixed.length ? [] : sampleLeakage(moved).violations.filter((key) => !before.has(key)) };
}
function sampleLeakage(samples) {
  const keys = ["object_id", "event_id", "capture_session_id", "duplicate_group_id", "phash"];
  const violations = [];
  keys.forEach((key) => {
    const map = new Map();
    samples.forEach((sample) => {
      const value = sample[key];
      if (!value) return;
      if (!map.has(value)) map.set(value, new Set());
      map.get(value).add(sample.split);
    });
    map.forEach((splits, value) => {
      if (splits.has("train") && splits.has("eval")) violations.push(`${key}:${value}`);
    });
  });
  return { pass: violations.length === 0, count: violations.length, violations, detail: violations.length ? violations.slice(0, 4).join(", ") : `${samples.length} samples checked; no train/eval leakage` };
}
function renderRights() {
  const dataset = findDataset();
  const rights = rightsFor(dataset?.id);
  if (!dataset || !rights) { els.rightsFields.innerHTML = `<div class="empty-state">${t("empty.rights")}</div>`; els.rightsToggles.innerHTML = ""; return; }
  const gate = rightsGate(rights);
  els.rightsGateStatus.textContent = gate.label;
  els.rightsGateStatus.className = `status-chip ${gate.cls}`;
  const evidence = evidenceFor(dataset.id);
  const verifiedEvidence = verifiedEvidenceFor(dataset.id);
  const authenticEvidence = authenticEvidenceFor(dataset.id);
  const fields = {
    rights_id: rights.rights_id,
    license: rights.license,
    license_document_id: rights.license_document_id,
    consent_form_id: rights.consent_form_id,
    verified_evidence: `${verifiedEvidence.length}/${evidence.length}`,
    evidence_authenticity: verifiedEvidence.length
      ? `${authenticEvidence.length}/${verifiedEvidence.length} verified entries have a real source file attached — rest are placeholder/demo records`
      : "no verified evidence on file",
    portrait_status: rights.portrait_status,
    sensitive_culture_status: rights.sensitive_culture_status,
    cross_border_transfer_status: rights.cross_border_transfer_status,
    expiry_date: rights.expiry_date,
  };
  // Shown only when the authentic rights files disagree on a scope. The row names the files on each side and the
  // disputed uses that the record grants, which are the ones the gate keeps closed.
  if (gate.conflicts.length) {
    const granted = grantedAmong(rights, gate.conflicts).map((conflict) => conflict.scope);
    fields.rights_file_conflict = `${describeScopeConflicts(gate.conflicts)} — ${granted.length ? `granted in the record and closed until resolved: ${granted.join(", ")}` : "none of these uses is granted in the record"}`;
  }
  els.rightsFields.innerHTML = Object.entries(fields).map(([key, value]) => `<div class="field-row"><span>${escapeHtml(key)}</span><span>${escapeHtml(value)}</span></div>`).join("");
  els.rightsToggles.innerHTML = Object.entries(rights.permission_scope).map(([key, value]) => `<label class="rights-toggle"><input type="checkbox" data-permission="${key}" ${value ? "checked" : ""} /> ${escapeHtml(key)}</label>`).join("");
}
function renderAuditLog() {
  const chain = verifyAuditChain();
  if (els.auditSealStatus) {
    els.auditSealStatus.textContent = chain.pass ? "hash-chain verified" : "hash-chain broken";
    els.auditSealStatus.className = `status-chip ${chain.pass ? "good" : "block"}`;
  }
  if (!state.auditLog.length) { els.auditLog.innerHTML = `<div class="empty-state">${t("empty.audit")}</div>`; return; }
  els.auditLog.innerHTML = state.auditLog.slice(0, 30).map((row) => `<div class="audit-row"><strong>${escapeHtml(row.sequence)} · ${escapeHtml(row.action)} · ${escapeHtml(row.target)}</strong><span>${escapeHtml(row.at)}</span><span>${escapeHtml(row.detail)}</span><span class="hash">${escapeHtml(row.entry_hash)} ← ${escapeHtml(row.previous_hash)}</span></div>`).join("");
}

function validateEvidence() {
  const activeAssignments = (state.splits || []).filter((assignment) => assignment.split === "train" || assignment.split === "eval");
  const failures = [];
  activeAssignments.forEach((assignment) => {
    const authentic = authenticEvidenceFor(assignment.dataset_id);
    const gate = rightsGate(rightsFor(assignment.dataset_id));
    if (!authentic.length) failures.push(`${assignment.dataset_id}: no authentic evidence`);
    if (gate.gate === "blocked") failures.push(`${assignment.dataset_id}: rights blocked in active split`);
  });
  const holdoutPending = (state.splits || []).filter((assignment) => assignment.split === "holdout").filter((assignment) => !authenticEvidenceFor(assignment.dataset_id).length).length;
  const allEvidence = state.evidenceFiles || [];
  const placeholderCount = allEvidence.filter((file) => file.source_file_present === false).length;
  const authenticityNote = placeholderCount
    ? ` — ${placeholderCount}/${allEvidence.length} evidence records are placeholder/demo entries with no real source file on disk`
    : "";
  // Datasets whose authentic rights files disagree on a use that the record grants. The gate keeps that use closed;
  // the report names the datasets so that an exported validation report shows the open conflicts.
  const conflicted = (state.rights || []).map((record) => ({ id: record.dataset_id, scopes: grantedScopeConflicts(record).map((conflict) => conflict.scope) })).filter((item) => item.scopes.length);
  const conflictNote = conflicted.length
    ? ` — rights files conflict on a granted use (closed until resolved): ${conflicted.map((item) => `${item.id} [${item.scopes.join(", ")}]`).join("; ")}`
    : "";
  return {
    pass: failures.length === 0,
    count: activeAssignments.length,
    pending: holdoutPending,
    conflicts: conflicted.length,
    detail: (failures.length ? failures.slice(0, 4).join(", ") : `${activeAssignments.length} train/eval datasets have authentic evidence; ${holdoutPending} pending datasets isolated in holdout`) + authenticityNote + conflictNote,
  };
}

window.addEventListener("DOMContentLoaded", initSplitViewNavigation);

/* Reuse linkage refinement: connect reuse layers to ontology, KG provenance and rights conditions. */
const reuseLayerModel = {
  semantic: {
    get label() { return t("reuse.semantic"); },
    ontology: "heritage_semantics",
    predicate: "supportsSemanticReuse",
    get purpose() { return t("reuse.semanticPurpose"); },
    rights: "research evidence required",
    route: ["dataset", "ontology", "KG", "prompt"]
  },
  history: {
    get label() { return t("reuse.history"); },
    ontology: "symbolic_history",
    predicate: "supportsHistoricalNarrative",
    get purpose() { return t("reuse.historyPurpose"); },
    rights: "publication evidence required",
    route: ["dataset", "source", "expert", "claim"]
  },
  appearance: {
    get label() { return t("reuse.appearance"); },
    ontology: "visual_appearance",
    predicate: "supportsVisualReuse",
    get purpose() { return t("reuse.appearancePurpose"); },
    rights: "research evidence required",
    route: ["image", "feature", "split", "model"]
  },
  inheritor: {
    get label() { return t("reuse.inheritor"); },
    ontology: "inheritor_context",
    predicate: "requiresInheritorConsent",
    get purpose() { return t("reuse.inheritorPurpose"); },
    rights: "full consent and public-demo evidence required",
    route: ["person", "consent", "review", "limited reuse"]
  },
  rights: {
    get label() { return t("reuse.rights"); },
    ontology: "rights_governance",
    predicate: "requiresRightsGate",
    get purpose() { return t("reuse.rightsPurpose"); },
    rights: "verified evidence hash required",
    route: ["evidence", "hash", "gate", "export"]
  }
};
function activeReuseLayers(dataset = findDataset()) {
  if (!dataset) return [];
  return (dataset.reuse_layers || []).map((id) => ({ id, ...(reuseLayerModel[id] || {}) })).filter((item) => item.label);
}
function reuseGateState(layerId, dataset = findDataset()) {
  const gate = rightsGate(rightsFor(dataset?.id));
  if (gate.gate === "blocked") return { state: "blocked", label: "rights blocked" };
  if (layerId === "inheritor" && gate.gate !== "pass") return { state: "blocked", label: "blocked by consent" };
  if (gate.gate === "conditional") return { state: "conditional", label: "conditional reuse" };
  return { state: "pass", label: "linked" };
}
function renderReuseActions() {
  const record = findDataset();
  if (!record) { els.reuseActions.innerHTML = ""; if (els.reuseMap) els.reuseMap.innerHTML = ""; return; }
  els.reuseActions.innerHTML = reuseCatalog.map((item) => {
    const active = record.reuse_layers.includes(item.id);
    const gateState = reuseGateState(item.id, record);
    return `<button class="reuse-btn ${active ? "active" : ""} ${gateState.state === "blocked" ? "blocked" : ""}" data-reuse="${item.id}" type="button">${item.icon}<strong>${escapeHtml(item.label)}</strong><span>${escapeHtml(gateState.label)}</span></button>`;
  }).join("");
  if (els.reuseMap) {
    const layers = activeReuseLayers(record);
    els.reuseMap.innerHTML = layers.length ? layers.map((layer) => {
      const gateState = reuseGateState(layer.id, record);
      return `<div class="reuse-map-card ${gateState.state === "blocked" ? "blocked" : gateState.state === "conditional" ? "conditional" : ""}"><strong>${escapeHtml(layer.label)}</strong><span>${escapeHtml(layer.purpose)}</span><div class="reuse-route">${layer.route.map((step) => `<b>${escapeHtml(step)}</b>`).join("")}</div><span>${escapeHtml(layer.ontology)} · ${escapeHtml(layer.predicate)} · ${escapeHtml(layer.rights)}</span></div>`;
    }).join("") : `<div class="empty-state">${t("empty.reuse")}</div>`;
  }
}
function renderSelectedSummary() {
  const record = findDataset();
  if (!record) { els.selectedSummary.innerHTML = `<div class="empty-state">${t("empty.selected")}</div>`; return; }
  const rights = rightsFor(record.id), gate = rightsGate(rights), split = splitFor(record.id);
  const layers = activeReuseLayers(record);
  const chips = layers.map((layer) => `<span class="reuse-linked-chip">${escapeHtml(layer.label)}</span>`).join("");
  els.selectedSummary.innerHTML = `<div class="summary-title"><div><strong>${escapeHtml(record.name)}</strong><span>${escapeHtml(record.id)} · ${escapeHtml(record.category)}</span></div><span class="status-chip ${gate.cls}">${escapeHtml(gate.label)}</span></div><p class="summary-note">${escapeHtml(record.analysis)}</p><div>${chips || `<span class="tag">${t("tag.noReuse")}</span>`}</div><div class="summary-grid"><div class="summary-cell"><span>Version</span><strong>${escapeHtml(record.version)}</strong></div><div class="summary-cell"><span>Checksum</span><strong>${escapeHtml(record.checksum)}</strong></div><div class="summary-cell"><span>Split</span><strong>${escapeHtml(split.split)}${split.locked ? " · locked" : ""}</strong></div><div class="summary-cell"><span>Rights</span><strong>${escapeHtml(gate.reason)}</strong></div><div class="summary-cell"><span>Reuse Predicate</span><strong>${escapeHtml(layers.map((l) => l.predicate).join(" / ") || "pending")}</strong></div><div class="summary-cell"><span>Supports</span><strong>${escapeHtml(record.supports.join(" / "))}</strong></div></div>`;
}
function renderEvidenceGallery() {
  if (!els.evidenceGallery) return;
  const dataset = findDataset();
  const images = dataset ? imageEvidenceFor(dataset.id) : [];
  if (els.evidenceGalleryNote) els.evidenceGalleryNote.textContent = `${images.length} real image${images.length === 1 ? "" : "s"}`;
  if (!dataset || !images.length) {
    els.evidenceGallery.innerHTML = `<div class="empty-state">${t("empty.gallery")}</div>`;
    return;
  }
  els.evidenceGallery.innerHTML = images.map((file) => `<a class="evidence-thumb" href="${escapeHtml(file.source_file_path)}" target="_blank" rel="noopener"><img src="${escapeHtml(file.source_file_path)}" alt="${escapeHtml(file.file_name)}" loading="lazy" /><span>${escapeHtml(file.file_name)}</span></a>`).join("");
}
function renderGraphAndOntology() {
  const dataset = findDataset();
  if (!dataset) { els.kgTitle.textContent = t("gov.waiting"); els.kgReadiness.textContent = "-"; els.graphLines.innerHTML = ""; els.graphNodes.innerHTML = `<div class="empty-state">${t("empty.graph")}</div>`; els.ontologyFields.innerHTML = ""; els.kgTable.innerHTML = ""; return; }
  const claims = claimsFor(dataset.id), rights = rightsFor(dataset.id), gate = rightsGate(rights), layers = activeReuseLayers(dataset);
  els.kgTitle.textContent = dataset.name;
  els.kgReadiness.textContent = `${dataset.readiness}%`;
  els.kgReadiness.className = `status-chip ${gate.cls}`;
  const nodeBase = [
    { id: "dataset", label: dataset.category, type: "core", x: 180, y: 56 },
    { id: "schema", label: "Annotation", type: "semantic", x: 64, y: 142 },
    { id: "rights", label: "Rights", type: "rights", x: 296, y: 142 },
    { id: "split", label: splitFor(dataset.id).split, type: "semantic", x: 180, y: 252 },
  ];
  const reuseNodes = layers.slice(0, 4).map((layer, index) => ({ id: `reuse-${layer.id}`, label: layer.label, type: layer.id === "rights" || layer.id === "inheritor" ? "rights" : "semantic", x: [92, 180, 268, 180][index], y: [214, 188, 214, 126][index] }));
  const nodes = nodeBase.concat(reuseNodes);
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const edges = [["dataset", "schema"], ["dataset", "rights"], ["schema", "split"], ["rights", "split"]].concat(reuseNodes.map((node) => ["dataset", node.id])).concat(reuseNodes.map((node) => [node.id, "split"]));
  els.graphLines.innerHTML = edges.map(([from, to]) => { const a = nodeMap.get(from), b = nodeMap.get(to); return a && b ? `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"></line>` : ""; }).join("");
  els.graphNodes.innerHTML = nodes.map((node) => `<div class="graph-node ${node.type}" style="left:${(node.x / 360) * 100}%; top:${(node.y / 300) * 100}%"><strong>${escapeHtml(node.label)}</strong><span>${escapeHtml(node.type)}</span></div>`).join("");
  const ontology = { dataset_id: dataset.id, category: dataset.category, source_url: dataset.source_url, owner: dataset.owner, annotation_schema: dataset.annotation_schema, reuse_layers: layers.map((l) => `${l.ontology}:${l.predicate}`).join(" / ") || "pending", split_policy: (state.splitPolicy.unit_of_separation || []).join(" / ") || "pending", rights_gate: gate.label };
  els.ontologyFields.innerHTML = Object.entries(ontology).map(([key, value]) => `<div class="field-row"><span>${escapeHtml(key)}</span><span>${escapeHtml(value)}</span></div>`).join("");
  const reuseRows = layers.map((layer) => `<tr><td>REUSE-${escapeHtml(layer.id)}</td><td>${escapeHtml(layer.predicate)}</td><td>${escapeHtml(layer.ontology)}<br><span class="tag">${escapeHtml(layer.rights)}</span></td><td><span class="status-text ${reuseGateState(layer.id, dataset).state === "blocked" ? "block" : reuseGateState(layer.id, dataset).state === "conditional" ? "warn" : "good"}">${escapeHtml(reuseGateState(layer.id, dataset).label)}</span></td></tr>`).join("");
  const claimRows = claims.map((claim) => `<tr><td>${escapeHtml(claim.claim_id)}<br><span class="tag">${escapeHtml(claim.subject)} → ${escapeHtml(claim.object)}</span></td><td>${escapeHtml(claim.predicate)}<br><span class="tag">${Math.round(claim.confidence * 100)}%</span></td><td>${escapeHtml(claim.evidence_id)}<br><span class="tag">${escapeHtml(claim.source_url)}</span></td><td><select class="claim-status" data-claim="${claim.claim_id}">${["source_verified", "expert_review_required", "inheritor_review_required", "access_pending", "rejected"].map((status) => `<option value="${status}" ${status === claim.review_status ? "selected" : ""}>${status}</option>`).join("")}</select></td></tr>`).join("");
  els.kgTable.innerHTML = (reuseRows + claimRows) || `<tr><td colspan="4">${t("empty.kg")}</td></tr>`;
}

/* Generation Lab connector: auditable text-to-image / image-to-image workflow. */
const generationDefaultSettings = {
  mode: "text-to-image",
  imageBackend: "comfyui",
  imageEndpoint: "",
  llmEndpoint: "",
  modelId: "SDXL-or-FLUX-heritage-workflow-v0.1",
  seed: "20260701",
  inputImageHash: "",
  negativePrompt: "watermark, logo, distorted weave, low-resolution texture, inaccurate heritage symbol, unauthorized portrait",
  prompt: "",
  promptDatasetId: "",
};

function defaultGenerationState() {
  return {
    settings: { ...generationDefaultSettings },
    runs: [],
  };
}

function ensureGenerationState() {
  if (!state.generation || typeof state.generation !== "object") state.generation = defaultGenerationState();
  state.generation.settings = { ...generationDefaultSettings, ...(state.generation.settings || {}) };
  state.generation.runs = Array.isArray(state.generation.runs) ? state.generation.runs : [];
  return state.generation;
}

// Keeps every record a returning browser already has locally (including edits to
// existing entries and user-created datasets), but appends any record that's new in
// the bundled manifest and wasn't present in localStorage yet — otherwise a manifest
// update (e.g. a newly registered dataset) would be silently invisible to anyone who
// already has older state cached, with no error, just a card that never appears.
function mergeById(freshArr, storedArr, key) {
  if (!Array.isArray(storedArr)) return freshArr;
  const storedIds = new Set(storedArr.map((item) => item?.[key]));
  const newFromFresh = freshArr.filter((item) => !storedIds.has(item?.[key]));
  return [...storedArr, ...newFromFresh];
}
function normalizeStoredState(stored) {
  const fresh = createInitialState();
  const needsValidationRefresh = stored.validationRevision !== VALIDATION_REVISION;
  const migrated = {
    ...fresh,
    ...stored,
    validationRevision: VALIDATION_REVISION,
    version: needsValidationRefresh ? fresh.version : (stored.version || fresh.version),
    datasets: needsValidationRefresh ? fresh.datasets : mergeById(fresh.datasets, stored.datasets, "id"),
    // Stored records otherwise take precedence, but a block or a narrowed scope in the bundled manifests (a revocation
    // edited into rights_manifest.json) must win over a more permissive record saved in this browser.
    rights: needsValidationRefresh ? fresh.rights : reconcileImportedRights(fresh.rights, mergeById(fresh.rights, stored.rights, "dataset_id"), fresh.rights),
    splits: needsValidationRefresh ? fresh.splits : mergeById(fresh.splits, stored.splits, "dataset_id"),
    kgClaims: needsValidationRefresh ? fresh.kgClaims : mergeById(fresh.kgClaims, stored.kgClaims, "claim_id"),
    evidenceFiles: needsValidationRefresh ? fresh.evidenceFiles : mergeById(fresh.evidenceFiles, stored.evidenceFiles, "evidence_file_id"),
    samples: needsValidationRefresh ? fresh.samples : mergeById(fresh.samples, stored.samples, "sample_id"),
    checksumFiles: needsValidationRefresh ? fresh.checksumFiles : mergeById(fresh.checksumFiles, stored.checksumFiles, "path"),
    samplePolicy: needsValidationRefresh ? fresh.samplePolicy : (stored.samplePolicy || fresh.samplePolicy),
    splitPolicy: stored.splitPolicy || fresh.splitPolicy,
    generation: stored.generation || defaultGenerationState(),
  };
  // A revision bump forces a fresh genesis chain rather than bridging into it: the bundled records were
  // replaced, and entries from older builds may be hashed under an older algorithm (e.g. the pre-SHA-256
  // 32-bit checksum) that today's chainHash() cannot re-verify. As on Reset, the new genesis entry records
  // the head of the discarded chain, so that an exported copy of the old log can be matched to it.
  const chainReady = !needsValidationRefresh && Array.isArray(migrated.auditLog) && migrated.auditLog.length && migrated.auditLog.every((row) => row.entry_hash && row.previous_hash && row.sequence);
  if (!chainReady) {
    const discarded = (Array.isArray(stored.auditLog) ? stored.auditLog : [])
      .filter((row) => row && /^sha256:[0-9a-f]{64}$/.test(row.entry_hash) && Number.isInteger(row.sequence) && row.sequence > 0) // the form chainHash() writes
      .reduce((head, row) => (!head || row.sequence > head.sequence ? row : head), null);
    const discardedNote = discarded ? ` The discarded chain ended at sequence ${discarded.sequence} with entry hash ${discarded.entry_hash}.` : "";
    const migrationEntry = createAuditEntry("reset_audit_chain_for_revision", "system", `Bundled manifests refreshed to ${VALIDATION_REVISION}; audit log restarted from a new SHA-256 genesis entry.${discardedNote}`, "GENESIS", 1);
    migrated.auditLog = [migrationEntry];
    migrated.auditSequence = 1;
  } else {
    migrated.auditSequence = Math.max(...migrated.auditLog.map((row) => row.sequence || 0), 0);
  }
  state = migrated;
  ensureGenerationState();
  return state;
}

function generationModeLabel(mode) {
  return {
    "text-to-image": "Text-to-Image",
    "image-to-image": "Image-to-Image",
    inpainting: "Inpainting",
    controlnet: "ControlNet",
  }[mode] || mode || "text-to-image";
}

function generationGate(dataset = findDataset()) {
  if (!dataset) return { state: "blocked", label: t("gen.state.noDataset"), cls: "block", reason: t("gen.state.noDatasetReason") };
  const rights = rightsFor(dataset.id);
  const gate = rightsGate(rights);
  const settings = ensureGenerationState().settings;
  if (gate.gate === "blocked") return { state: "blocked", label: t("gen.state.blocked"), cls: "block", reason: gate.reason };
  const derivativeMode = ["image-to-image", "inpainting", "controlnet"].includes(settings.mode);
  const needsDerivative = derivativeMode || activeReuseLayers(dataset).some((layer) => ["appearance", "history", "semantic"].includes(layer.id));
  if (needsDerivative && !(rights.permission_scope?.derivative && evidencedScopes(authenticEvidenceFor(dataset.id)).has("derivative"))) {
    // When the record grants derivative use but the rights files disagree on it, the refusal names that conflict.
    const derivativeConflict = grantedScopeConflicts(rights).filter((conflict) => conflict.scope === "derivative");
    const reason = derivativeConflict.length ? t("gen.state.derivativeConflictReason", { detail: describeScopeConflicts(derivativeConflict) }) : t("gen.state.noDerivativeReason");
    return { state: "blocked", label: t("gen.state.blocked"), cls: "block", reason };
  }
  if (!sensitivityCleared(rights)) return { state: "blocked", label: t("gen.state.blocked"), cls: "block", reason: t("gen.state.sensitiveReason") };
  if (gate.gate === "conditional") return { state: "conditional", label: t("gen.state.conditional"), cls: "warn", reason: gate.reason };
  return { state: "pass", label: t("gen.state.pass"), cls: "good", reason: t("gen.state.passReason") };
}

function generationPromptTemplate(dataset = findDataset()) {
  if (!dataset) return t("prompt.noDataset");
  const gate = generationGate(dataset);
  const layers = activeReuseLayers(dataset);
  const sep = t("prompt.sep");
  const layerText = layers.length ? layers.map((layer) => t("prompt.layerItem", { label: layer.label, purpose: layer.purpose })).join(sep) : t("tag.noReuse");
  const ontologyText = layers.length ? layers.map((layer) => `${layer.ontology}:${layer.predicate}`).join(sep) : "pending";
  const claimText = claimsFor(dataset.id).slice(0, 4).map((claim) => `${claim.subject} ${claim.predicate} ${claim.object}`).join(sep) || t("prompt.noClaim");
  return [
    t("prompt.task"),
    t("prompt.dataset", { name: dataset.name, category: dataset.category, version: dataset.version, split: splitFor(dataset.id).split }),
    t("prompt.layers", { layers: layerText }),
    t("prompt.kg", { ontology: ontologyText, claims: claimText }),
    t("prompt.visual"),
    t("prompt.rights", { label: gate.label, reason: gate.reason }),
    t("prompt.output"),
  ].join("\n");
}

function setControlValue(control, value) {
  if (!control || document.activeElement === control) return;
  control.value = value ?? "";
}

function syncGenerationSettings({ save = false } = {}) {
  const generation = ensureGenerationState();
  const settings = generation.settings;
  if (els.generationMode) settings.mode = els.generationMode.value;
  if (els.imageBackend) settings.imageBackend = els.imageBackend.value;
  if (els.imageEndpoint) settings.imageEndpoint = els.imageEndpoint.value.trim();
  if (els.llmEndpoint) settings.llmEndpoint = els.llmEndpoint.value.trim();
  if (els.generationModel) settings.modelId = els.generationModel.value.trim() || generationDefaultSettings.modelId;
  if (els.generationSeed) settings.seed = els.generationSeed.value.trim() || generationDefaultSettings.seed;
  if (els.inputImageHash) settings.inputImageHash = els.inputImageHash.value.trim();
  if (els.negativePrompt) settings.negativePrompt = els.negativePrompt.value.trim() || generationDefaultSettings.negativePrompt;
  if (els.generationPrompt) settings.prompt = els.generationPrompt.value.trim();
  if (save) saveState();
  return generation;
}

function hydrateGenerationControls() {
  const generation = ensureGenerationState();
  const settings = generation.settings;
  if (!settings.prompt) {
    settings.prompt = generationPromptTemplate();
    settings.promptDatasetId = state.selectedId || "";
  }
  setControlValue(els.generationMode, settings.mode);
  setControlValue(els.imageBackend, settings.imageBackend);
  setControlValue(els.imageEndpoint, settings.imageEndpoint);
  setControlValue(els.llmEndpoint, settings.llmEndpoint);
  setControlValue(els.generationModel, settings.modelId);
  setControlValue(els.generationSeed, settings.seed);
  setControlValue(els.inputImageHash, settings.inputImageHash);
  setControlValue(els.negativePrompt, settings.negativePrompt);
  setControlValue(els.generationPrompt, settings.prompt);
}

function buildGenerationManifest(status, responsePayload = null, message = "") {
  const generation = syncGenerationSettings();
  const settings = generation.settings;
  const dataset = findDataset();
  const gate = generationGate(dataset);
  const prompt = settings.prompt || generationPromptTemplate(dataset);
  const runId = `GEN-${Date.now().toString(36).toUpperCase()}`;
  const outputImageUrl = responsePayload?.image_url || responsePayload?.output_image_url || responsePayload?.data?.image_url || "";
  const responseHash = responsePayload ? chainHash(responsePayload) : "sha256:manifest-only";
  const manifest = {
    run_id: runId,
    created_at: new Date().toISOString(),
    content_class: "ai_generated_not_authentic",
    synthetic: true,
    dataset_id: dataset?.id || "NO-DATASET",
    dataset_version: dataset?.version || "unknown",
    mode: settings.mode,
    image_backend: settings.imageBackend,
    image_endpoint: settings.imageEndpoint ? "configured" : "manifest_only",
    llm_endpoint: settings.llmEndpoint ? "configured" : "not_configured",
    model_id: settings.modelId,
    workflow_hash: chainHash({ backend: settings.imageBackend, model: settings.modelId, mode: settings.mode }),
    prompt,
    prompt_hash: chainHash(prompt),
    negative_prompt_hash: chainHash(settings.negativePrompt),
    seed: settings.seed,
    input_image_hash: settings.inputImageHash || "not_applicable",
    output_image_url: outputImageUrl,
    output_image_hash: responsePayload?.output_sha256 || responsePayload?.sha256 || responseHash,
    rights_gate_status: gate.label,
    rights_gate_reason: gate.reason,
    reuse_layers: activeReuseLayers(dataset).map((layer) => ({ id: layer.id, ontology: layer.ontology, predicate: layer.predicate, gate: reuseGateState(layer.id, dataset).label })),
    kg_claim_ids: claimsFor(dataset?.id).map((claim) => claim.claim_id),
    status,
    message,
    audit_previous_hash: state.auditLog[0]?.entry_hash || "GENESIS",
  };
  manifest.manifest_hash = chainHash({ ...manifest, manifest_hash: undefined });
  return manifest;
}

function commitGenerationRun(manifest) {
  ensureGenerationState();
  state.generation.runs.unshift(manifest);
  state.generation.runs = state.generation.runs.slice(0, 80);
  audit("generation_manifest_commit", manifest.dataset_id, `${manifest.run_id} · ${manifest.status} · ${manifest.manifest_hash}`);
  state.generation.runs[0].audit_entry_hash = state.auditLog[0]?.entry_hash || "pending";
  state.generation.runs[0].manifest_hash = chainHash({ ...state.generation.runs[0], manifest_hash: undefined });
  saveState();
}

async function runGeneration() {
  const generation = syncGenerationSettings({ save: true });
  const dataset = findDataset();
  const gate = generationGate(dataset);
  if (gate.state === "blocked") {
    audit("generation_rejected", dataset?.id || "system", gate.reason);
    window.alert(t("alert.genBlocked", { reason: gate.reason }));
    render();
    return;
  }
  const endpoint = generation.settings.imageEndpoint;
  if (!endpoint) {
    commitGenerationRun(buildGenerationManifest("manifest_only", null, t("gen.msg.noBackend")));
    render();
    return;
  }
  if (els.generationStatus) {
    els.generationStatus.textContent = "running";
    els.generationStatus.className = "status-chip warn";
  }
  const payload = {
    mode: generation.settings.mode,
    backend: generation.settings.imageBackend,
    model_id: generation.settings.modelId,
    prompt: generation.settings.prompt || generationPromptTemplate(dataset),
    negative_prompt: generation.settings.negativePrompt,
    seed: generation.settings.seed,
    input_image_hash: generation.settings.inputImageHash,
    dataset_id: dataset?.id,
    reuse_layers: activeReuseLayers(dataset).map((layer) => layer.id),
    rights_gate: gate,
  };
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const text = await response.text();
    let responsePayload;
    try { responsePayload = text ? JSON.parse(text) : {}; }
    catch { responsePayload = { raw_response: text.slice(0, 1200) }; }
    const status = response.ok ? "completed" : "backend_error";
    const message = response.ok ? t("gen.msg.ok") : t("gen.msg.http", { status: response.status });
    commitGenerationRun(buildGenerationManifest(status, responsePayload, message));
  } catch (error) {
    commitGenerationRun(buildGenerationManifest("connector_failed", { error: error.message }, t("gen.msg.unreachable")));
  }
  render();
}

function renderGenerationPromptPreview() {
  if (!els.generationPromptPreview) return;
  const generation = ensureGenerationState();
  const settings = generation.settings;
  const prompt = settings.prompt || generationPromptTemplate();
  const gate = generationGate();
  els.generationPromptPreview.innerHTML = `<strong>Prompt Hash</strong><span>${escapeHtml(chainHash(prompt))}</span><strong>Governance</strong><span>${escapeHtml(gate.label)} · ${escapeHtml(gate.reason)}</span><strong>Backend Contract</strong><span>${escapeHtml(settings.imageBackend)} · ${escapeHtml(settings.modelId)} · ${settings.imageEndpoint ? "endpoint configured" : "manifest-only dry run"}</span>`;
}

function renderGenerationLab() {
  if (!els.generationStatus) return;
  const generation = ensureGenerationState();
  hydrateGenerationControls();
  const dataset = findDataset();
  const gate = generationGate(dataset);
  const settings = generation.settings;
  els.generationStatus.textContent = gate.state === "blocked" ? "rights blocked" : (settings.imageEndpoint ? "endpoint linked" : "manifest-only");
  els.generationStatus.className = `status-chip ${gate.cls === "block" ? "block" : settings.imageEndpoint ? "good" : "info"}`;
  els.generationRights.textContent = gate.label;
  els.generationRights.className = `status-chip ${gate.cls}`;
  const layers = activeReuseLayers(dataset);
  const contextRows = [
    ["Dataset", dataset?.name || "-"],
    ["Split", dataset ? splitFor(dataset.id).split : "-"],
    ["Reuse", layers.map((layer) => layer.label).join(" / ") || "pending"],
    ["KG Claims", dataset ? `${claimsFor(dataset.id).length} claims` : "-"],
    ["Rights", gate.reason],
    ["Mode", generationModeLabel(settings.mode)],
  ];
  els.generationContext.innerHTML = contextRows.map(([label, value]) => `<div class="context-tile"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("");
  if (els.runGenerationBtn) els.runGenerationBtn.disabled = gate.state === "blocked";
  renderGenerationPromptPreview();
  const latest = generation.runs[0];
  els.generationRunCount.textContent = `${generation.runs.length} runs`;
  const aiBadge = `<div class="ai-generated-badge" role="note">${t("gen.aiBadge")}</div>`;
  if (latest?.output_image_url) {
    els.generationPreview.innerHTML = `${aiBadge}<img src="${escapeHtml(latest.output_image_url)}" alt="AI-generated image, not an authentic heritage specimen" /><div class="generation-caption"><span>${escapeHtml(latest.status)}</span><span>${escapeHtml(latest.run_id)}</span></div>`;
  } else {
    els.generationPreview.innerHTML = `${aiBadge}<div class="generation-placeholder" aria-hidden="true"></div><div class="generation-caption"><span>${latest ? escapeHtml(latest.status) : "waiting manifest"}</span><span>${latest ? escapeHtml(latest.run_id) : "no run yet"}</span></div>`;
  }
  els.generationRuns.innerHTML = generation.runs.length ? generation.runs.slice(0, 12).map((run) => `<article class="generation-run"><div class="generation-run-head"><strong>${escapeHtml(run.run_id)}</strong><span class="status-text ${run.status === "completed" ? "good" : run.status === "manifest_only" ? "warn" : "block"}">${escapeHtml(run.status)}</span></div><span>${escapeHtml(generationModeLabel(run.mode))} · ${escapeHtml(run.model_id)} · ${escapeHtml(run.rights_gate_status)}</span><code>${escapeHtml(run.manifest_hash)}</code><span>${escapeHtml(run.message || "")}</span></article>`).join("") : `<div class="empty-state">${t("empty.runs")}</div>`;
}

function validateGenerationTrace() {
  const runs = ensureGenerationState().runs || [];
  if (!runs.length) return { pass: true, count: 0, detail: "Generation Lab is connector-ready; no generation run committed yet" };
  const bad = runs.filter((run) => !run.run_id || !run.dataset_id || !run.mode || !run.model_id || !run.prompt_hash || !run.workflow_hash || !run.output_image_hash || !run.rights_gate_status || !run.manifest_hash || !run.audit_entry_hash);
  return {
    pass: bad.length === 0,
    count: runs.length,
    detail: bad.length ? `${bad.length} generation manifests missing reproducibility fields` : `${runs.length} generation manifests include prompt/model/workflow/output hashes and audit anchors`,
  };
}

function validatedPlatformReport() {
  const auditCheck = verifyAuditChain();
  const schemaCheck = validateSchema();
  const checksumCheck = validateChecksumRegistry();
  const leakageCheck = validateSampleLeakage();
  const evidenceCheck = validateEvidence();
  const generationCheck = validateGenerationTrace();
  const checks = [auditCheck, schemaCheck, checksumCheck, leakageCheck, evidenceCheck, generationCheck];
  return {
    pass: checks.every((check) => check.pass),
    auditCheck, schemaCheck, checksumCheck, leakageCheck, evidenceCheck, generationCheck,
  };
}

function renderValidationEvidence() {
  const report = validatedPlatformReport();
  const platformState = document.querySelector("#platformState");
  if (platformState) {
    platformState.textContent = report.pass ? "validated platform" : "conditional review";
    platformState.classList.toggle("warn", !report.pass);
  }
  const stepStates = [
    report.schemaCheck.pass && report.checksumCheck.pass,
    true,
    report.evidenceCheck.pass && report.leakageCheck.pass,
    report.auditCheck.pass && report.schemaCheck.pass,
    report.generationCheck.pass,
    report.pass,
  ];
  document.querySelectorAll(".logic-step").forEach((step, index) => {
    step.classList.remove("good", "warn", "active");
    step.classList.add(stepStates[index] ? "good" : "warn");
  });
  els.validationStatus.textContent = report.pass ? "validated" : "conditional";
  els.validationStatus.className = `status-chip ${report.pass ? "good" : "warn"}`;
  const tiles = [
    [report.auditCheck.pass ? "PASS" : "FAIL", "Audit hash-chain"],
    [report.schemaCheck.pass ? "PASS" : "FAIL", "Schema fields"],
    [report.checksumCheck.pass ? "PASS" : "FAIL", "Checksum registry"],
    [report.leakageCheck.pass ? "PASS" : "FAIL", "Sample leakage"],
    [report.generationCheck.pass ? "PASS" : "FAIL", "Generation trace"],
  ];
  els.validationGrid.innerHTML = tiles.map(([value, label]) => `<div class="validation-tile"><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></div>`).join("");
  const rows = [
    ["audit", report.auditCheck.reason, report.auditCheck.pass],
    ["schema", report.schemaCheck.detail, report.schemaCheck.pass],
    ["checksum", report.checksumCheck.detail, report.checksumCheck.pass],
    ["sample", report.leakageCheck.detail, report.leakageCheck.pass],
    ["evidence", report.evidenceCheck.detail, report.evidenceCheck.pass],
    ["generation", report.generationCheck.detail, report.generationCheck.pass],
  ];
  els.validationList.innerHTML = rows.map(([key, detail, pass]) => `<div class="validation-row"><span>${escapeHtml(key)}</span><span>${escapeHtml(detail)}</span><span class="status-text ${pass ? "good" : "warn"}">${pass ? "pass" : "review"}</span></div>`).join("");
}

function validateImportedPackage(payload) {
  const failures = [];
  if (!payload.dataset_manifest?.datasets && !payload.datasets) failures.push("dataset_manifest.datasets missing");
  if (payload.dataset_manifest?.datasets) {
    payload.dataset_manifest.datasets.forEach((item, index) => {
      ["dataset_id", "name", "source_url", "owner", "version", "checksum", "annotation_schema", "risk_level", "readiness"].forEach((key) => {
        if (item[key] === undefined || item[key] === "") failures.push(`dataset[${index}].${key} missing`);
      });
    });
  }
  if (payload.audit_log && !Array.isArray(payload.audit_log)) failures.push("audit_log must be array");
  if (payload.generation_manifest?.runs && !Array.isArray(payload.generation_manifest.runs)) failures.push("generation_manifest.runs must be array");
  const samples = payload.sample_manifest?.samples;
  if (samples !== undefined && !Array.isArray(samples)) failures.push("sample_manifest.samples must be array");
  else if (samples) {
    const leakage = sampleLeakage(samples);
    if (!leakage.pass) failures.push(`sample_manifest has train/eval leakage: ${leakage.detail}`);
  }
  const assignments = payload.split_manifest?.assignments;
  if (assignments !== undefined && !Array.isArray(assignments)) failures.push("split_manifest.assignments must be array");
  return { pass: failures.length === 0, failures };
}
// After an import, a train/eval assignment whose dataset the gate blocks is moved to holdout together with its
// sample rows, as the interface would refuse that assignment.
function reconcileImportedSplits(assignments, samples, isBlocked) {
  const demoted = new Set((assignments || []).filter((item) => (item.split === "train" || item.split === "eval") && isBlocked(item.dataset_id)).map((item) => item.dataset_id));
  return {
    demoted: [...demoted],
    assignments: (assignments || []).map((item) => (demoted.has(item.dataset_id) ? { ...item, split: "holdout", locked: false, note: `Moved to holdout on import: rights gate blocked (was ${item.split}).` } : item)),
    samples: (samples || []).map((sample) => (demoted.has(sample.dataset_id) && sample.split !== "holdout" ? { ...sample, split: "holdout" } : sample)),
  };
}

function exportResearchPackage() {
  ensureGenerationState();
  audit("export_research_package", "system", "Exported datasets, rights, splits, KG claims, generation manifests, evidence, samples, checksum registry, validation report and audit log.");
  const validation_report = validatedPlatformReport();
  const payload = {
    package_type: "jxich_validated_generation_research_platform_export",
    exported_at: new Date().toISOString(),
    version: state.version,
    validation_report,
    dataset_manifest: { manifest_version: state.version, datasets: state.datasets.map((item) => ({ ...item, dataset_id: item.id })) },
    rights_manifest: { manifest_version: state.version, rights: state.rights },
    split_manifest: { manifest_version: state.version, split_policy: state.splitPolicy, assignments: state.splits },
    kg_claims: { manifest_version: state.version, claims: state.kgClaims },
    generation_manifest: { manifest_version: state.version, settings: state.generation.settings, runs: state.generation.runs },
    evidence_manifest: { manifest_version: state.version, evidence_files: state.evidenceFiles },
    sample_manifest: { manifest_version: state.version, sample_policy: state.samplePolicy, samples: state.samples },
    checksum_manifest: { manifest_version: state.version, files: state.checksumFiles },
    board: state.board,
    selected_id: state.selectedId,
    audit_log: state.auditLog,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `jx-ich-generation-research-package-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  render();
}

function importResearchPackage(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const payload = JSON.parse(reader.result);
      const importCheck = validateImportedPackage(payload);
      if (!importCheck.pass) throw new Error(importCheck.failures.join("; "));
      if (payload.dataset_manifest?.datasets) state.datasets = payload.dataset_manifest.datasets.map((item) => ({ ...item, id: item.id || item.dataset_id }));
      else if (payload.datasets) state.datasets = payload.datasets.map((item) => ({ ...item, id: item.id || item.dataset_id }));
      if (payload.rights_manifest?.rights) state.rights = reconcileImportedRights([...(BUNDLED_MANIFESTS.rights_manifest?.rights || []), ...state.rights], payload.rights_manifest.rights, BUNDLED_MANIFESTS.rights_manifest?.rights || []);
      if (payload.split_manifest?.assignments) { state.splits = payload.split_manifest.assignments; state.splitPolicy = payload.split_manifest.split_policy || state.splitPolicy; }
      if (payload.kg_claims?.claims) state.kgClaims = payload.kg_claims.claims;
      if (payload.evidence_manifest?.evidence_files) state.evidenceFiles = reconcileImportedEvidence(BUNDLED_MANIFESTS.evidence_manifest?.evidence_files || [], payload.evidence_manifest.evidence_files);
      if (payload.sample_manifest?.samples) { state.samples = payload.sample_manifest.samples; state.samplePolicy = payload.sample_manifest.sample_policy || state.samplePolicy; }
      if (payload.checksum_manifest?.files) state.checksumFiles = payload.checksum_manifest.files;
      if (payload.generation_manifest) state.generation = { settings: payload.generation_manifest.settings || generationDefaultSettings, runs: payload.generation_manifest.runs || [] };
      if (payload.board) state.board = payload.board;
      state.selectedId = payload.selected_id || state.board[0] || state.datasets[0]?.id || null;
      ensureGenerationState();
      const splitCheck = reconcileImportedSplits(state.splits, state.samples, (id) => rightsGate(rightsFor(id)).gate === "blocked");
      state.splits = splitCheck.assignments;
      state.samples = splitCheck.samples;
      const demotedNote = splitCheck.demoted.length ? ` Moved to holdout because the rights gate blocks them: ${splitCheck.demoted.join(", ")}.` : "";
      audit("import_research_package", file.name, `Imported schema-validated generation research package JSON.${demotedNote}`);
      render();
    } catch (error) {
      window.alert(t("alert.importFailed", { message: error.message }));
      console.error(error);
    }
  };
  reader.readAsText(file, "utf-8");
}

// Where the current state is saved. The server mirror is asynchronous, so its result reflects the previous write.
function storageStatus() {
  const browser = Storage.lastWriteError ? `browser NOT SAVED (${Storage.lastWriteError})` : "browser saved";
  if (!Storage.serverAvailable && !Storage.lastServerWriteError) return Storage.lastWriteError ? `NOT SAVED (${Storage.lastWriteError})` : "saved in browser";
  const server = Storage.lastServerWriteError ? `server NOT SAVED (${Storage.lastServerWriteError})` : "server saved";
  return `${browser}; ${server}`;
}
function renderOverview() {
  if (!els.kpiGrid) return;
  const report = validatedPlatformReport();
  const active = state.datasets.filter((item) => !item.archived).length;
  const archived = state.datasets.filter((item) => item.archived).length;
  const blocked = state.datasets.filter((item) => rightsGate(rightsFor(item.id)).gate === "blocked").length;
  const evalLocked = state.splits.filter((item) => item.split === "eval" && item.locked).length;
  const holdoutCount = state.splits.filter((item) => item.split === "holdout").length;
  const pendingEvidence = (state.evidenceFiles || []).filter((file) => file.verification_status !== "verified").length;
  const runsCount = ensureGenerationState().runs.length;

  if (els.overviewPlatformState) {
    els.overviewPlatformState.textContent = report.pass ? "validated platform" : "conditional review";
    els.overviewPlatformState.className = `status-chip ${report.pass ? "good" : "warn"}`;
  }

  const cards = [
    { label: t("kpi.datasets"), value: active, sub: t("kpi.datasetsSub", { total: state.datasets.length, archived }), view: "dataset", alert: false },
    { label: t("kpi.blocked"), value: blocked, sub: t("kpi.blockedSub"), view: "governance", alert: blocked > 0, select: "blocked" },
    { label: t("kpi.board"), value: state.board.length, sub: t("kpi.boardSub"), view: "board", alert: false },
    { label: t("kpi.evalLocked"), value: evalLocked, sub: t("kpi.evalLockedSub"), view: "board", alert: false },
    { label: t("kpi.runs"), value: runsCount, sub: t("kpi.runsSub"), view: "generation", alert: false },
    { label: "Audit Chain", value: report.auditCheck.pass ? "OK" : "!", sub: report.auditCheck.reason, view: "governance", alert: !report.auditCheck.pass },
  ];
  els.kpiGrid.innerHTML = cards
    .map(
      (c) =>
        `<button type="button" class="kpi-card ${c.alert ? "alert" : ""}" data-jump="${c.view}" data-select="${c.select || ""}"><span class="kpi-label">${escapeHtml(c.label)}</span><span class="kpi-value">${escapeHtml(String(c.value))}</span><span class="kpi-sub">${escapeHtml(c.sub)}</span></button>`,
    )
    .join("");

  if (els.governanceSummary) {
    const items = [
      [t("summary.blocked"), t("summary.blockedValue", { n: blocked })],
      [t("summary.pendingEvidence"), t("summary.count", { n: pendingEvidence })],
      [t("summary.holdout"), t("summary.count", { n: holdoutCount })],
      ["Audit hash-chain", verifyAuditChain().pass ? "verified" : "broken"],
      ["Storage", storageStatus()],
    ];
    els.governanceSummary.innerHTML = items
      .map(([label, value]) => `<li><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></li>`)
      .join("");
  }

  if (els.overviewAuditPreview) {
    els.overviewAuditPreview.innerHTML = state.auditLog.length
      ? state.auditLog
          .slice(0, 5)
          .map(
            (row) =>
              `<div class="audit-row"><strong>${escapeHtml(row.action)} · ${escapeHtml(row.target)}</strong><span>${escapeHtml(row.at)}</span></div>`,
          )
          .join("")
      : `<div class="empty-state">${t("empty.audit")}</div>`;
  }
}

function render() {
  ensureGenerationState();
  if (!state.selectedId && state.datasets[0]) state.selectedId = state.datasets[0].id;
  renderOverview();
  renderStats();
  renderDatasetList();
  renderBoard();
  renderSplitLanes();
  renderSelectedSummary();
  renderEvidenceGallery();
  renderReuseActions();
  renderRights();
  renderGraphAndOntology();
  renderGenerationLab();
  renderValidationEvidence();
  renderAuditLog();
  renderViewerMode();
}

function cacheElements() {
  Object.assign(els, {
    overviewPlatformState: $("#overviewPlatformState"), kpiGrid: $("#kpiGrid"), governanceSummary: $("#governanceSummary"), overviewAuditPreview: $("#overviewAuditPreview"),
    libraryCount: $("#libraryCount"), libraryStats: $("#libraryStats"), addDatasetForm: $("#addDatasetForm"), datasetList: $("#datasetList"), showArchived: $("#showArchived"),
    boardDrop: $("#boardDrop"), boardItems: $("#boardItems"), splitLanes: $("#splitLanes"), lockEvalBtn: $("#lockEvalBtn"), artifactViewer: $("#artifactViewer"), selectedSummary: $("#selectedSummary"), evidenceGallery: $("#evidenceGallery"), evidenceGalleryNote: $("#evidenceGalleryNote"), reuseActions: $("#reuseActions"), reuseMap: $("#reuseMap"),
    kgTitle: $("#kgTitle"), kgReadiness: $("#kgReadiness"), rightsGateStatus: $("#rightsGateStatus"), rightsFields: $("#rightsFields"), rightsToggles: $("#rightsToggles"), graphLines: $("#graphLines"), graphNodes: $("#graphNodes"), ontologyFields: $("#ontologyFields"), kgTable: $("#kgTable"), auditLog: $("#auditLog"), auditSealStatus: $("#auditSealStatus"),
    validationStatus: $("#validationStatus"), validationGrid: $("#validationGrid"), validationList: $("#validationList"), importBtn: $("#importBtn"), langBtn: $("#langBtn"), importFile: $("#importFile"), resetBtn: $("#resetBtn"), exportBtn: $("#exportBtn"),
    generationStatus: $("#generationStatus"), generationRights: $("#generationRights"), generationContext: $("#generationContext"), generationForm: $("#generationForm"), generationMode: $("#generationMode"), imageBackend: $("#imageBackend"), imageEndpoint: $("#imageEndpoint"), llmEndpoint: $("#llmEndpoint"), generationModel: $("#generationModel"), generationSeed: $("#generationSeed"), inputImageHash: $("#inputImageHash"), generationPrompt: $("#generationPrompt"), negativePrompt: $("#negativePrompt"), buildPromptBtn: $("#buildPromptBtn"), runGenerationBtn: $("#runGenerationBtn"), generationPreview: $("#generationPreview"), generationPromptPreview: $("#generationPromptPreview"), generationRuns: $("#generationRuns"), generationRunCount: $("#generationRunCount"),
  });
}

function initEvents() {
  if (els.langBtn) {
    els.langBtn.addEventListener("click", () => {
      i18n.setLang(i18n.getLang() === "en" ? "zh" : "en");
      i18n.applyStatic(document);
      render();
    });
  }
  if (els.kpiGrid) {
    els.kpiGrid.addEventListener("click", (event) => {
      const btn = event.target.closest(".kpi-card");
      if (!btn) return;
      if (btn.dataset.select === "blocked") {
        const blockedDataset = state.datasets.find((item) => !item.archived && rightsGate(rightsFor(item.id)).gate === "blocked");
        if (blockedDataset) { state.selectedId = blockedDataset.id; saveState(); render(); }
      }
      setWorkspaceView(btn.dataset.jump, true);
    });
  }
  els.addDatasetForm.addEventListener("submit", (event) => { event.preventDefault(); createDataset(new FormData(els.addDatasetForm)); els.addDatasetForm.reset(); saveState(); render(); });
  els.datasetList.addEventListener("click", (event) => {
    const actionButton = event.target.closest("button[data-action]");
    if (actionButton) {
      const id = actionButton.dataset.id;
      if (actionButton.dataset.action === "add") addToBoard(id);
      if (actionButton.dataset.action === "archive") archiveDataset(id);
      if (actionButton.dataset.action === "restore") restoreDataset(id);
      return;
    }
    const card = event.target.closest(".dataset-card");
    if (!card) return;
    state.selectedId = card.dataset.id;
    saveState();
    render();
  });
  els.boardItems.addEventListener("click", (event) => {
    const removeBtn = event.target.closest("button[data-action='remove']");
    if (removeBtn) { removeFromBoard(removeBtn.dataset.id); return; }
    const item = event.target.closest(".board-item");
    if (!item) return;
    state.selectedId = item.dataset.id;
    saveState();
    render();
  });
  els.boardItems.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const item = event.target.closest(".board-item");
    if (!item) return;
    event.preventDefault();
    state.selectedId = item.dataset.id;
    saveState();
    render();
  });
  els.splitLanes.addEventListener("click", (event) => { const btn = event.target.closest("button[data-split]"); if (!btn) return; setSplit(btn.dataset.id, btn.dataset.split); });
  els.rightsToggles.addEventListener("change", (event) => { const input = event.target.closest("input[data-permission]"); const dataset = findDataset(); if (!input || !dataset) return; togglePermission(dataset.id, input.dataset.permission, input.checked); });
  els.reuseActions.addEventListener("click", (event) => { const btn = event.target.closest(".reuse-btn"); if (!btn) return; toggleReuse(btn.dataset.reuse); });
  els.kgTable.addEventListener("change", (event) => { const select = event.target.closest(".claim-status"); if (!select) return; updateClaimStatus(select.dataset.claim, select.value); });
  document.querySelectorAll(".view-btn").forEach((btn) => btn.addEventListener("click", () => { state.viewMode = btn.dataset.mode; audit("set_view_mode", state.selectedId || "system", state.viewMode); render(); }));
  els.showArchived.addEventListener("change", renderDatasetList);
  els.lockEvalBtn.addEventListener("click", lockEval);
  els.exportBtn.addEventListener("click", exportResearchPackage);
  els.importBtn.addEventListener("click", () => els.importFile.click());
  els.importFile.addEventListener("change", () => { const file = els.importFile.files?.[0]; if (file) importResearchPackage(file); els.importFile.value = ""; });
  els.resetBtn.addEventListener("click", () => {
    if (!window.confirm(t("confirm.reset"))) return;
    const previous = state.auditLog?.[0];
    const previousNote = previous ? ` The discarded chain ended at sequence ${previous.sequence} with entry hash ${previous.entry_hash}.` : "";
    Storage.remove(STORAGE_KEY); state = createInitialState(); ensureGenerationState(); audit("reset_to_validated_manifests", "system", `State reset to bundled validated manifests and Generation Lab defaults.${previousNote}`); render();
  });
  [els.generationMode, els.imageBackend, els.imageEndpoint, els.llmEndpoint, els.generationModel, els.generationSeed, els.inputImageHash, els.generationPrompt, els.negativePrompt].filter(Boolean).forEach((control) => {
    const type = control.tagName === "SELECT" ? "change" : "input";
    control.addEventListener(type, () => { syncGenerationSettings({ save: true }); renderGenerationPromptPreview(); });
  });
  if (els.buildPromptBtn) {
    els.buildPromptBtn.addEventListener("click", () => {
      const generation = ensureGenerationState();
      generation.settings.prompt = generationPromptTemplate();
      generation.settings.promptDatasetId = state.selectedId || "";
      setControlValue(els.generationPrompt, generation.settings.prompt);
      audit("build_generation_prompt", state.selectedId || "system", "Prompt generated from selected KG, ontology and reuse layers.");
      render();
    });
  }
  if (els.generationForm) {
    els.generationForm.addEventListener("submit", (event) => { event.preventDefault(); runGeneration(); });
  }
}

function viewFromHash() {
  const hash = window.location.hash.replace("#", "");
  if (hash === "datasetWindow") return "dataset";
  if (hash === "boardWindow") return "board";
  if (hash === "generationWindow") return "generation";
  if (hash === "governanceWindow") return "governance";
  return "overview";
}
function setWorkspaceView(view, updateHash = true) {
  const workspace = document.querySelector("#workspaceGrid");
  if (!workspace) return;
  const viewHash = {
    overview: "#overviewWindow",
    dataset: "#datasetWindow",
    board: "#boardWindow",
    generation: "#generationWindow",
    governance: "#governanceWindow",
  };
  const normalized = Object.prototype.hasOwnProperty.call(viewHash, view) ? view : "overview";
  workspace.dataset.activeView = normalized;
  document.querySelectorAll(".top-tab[data-view]").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.view === normalized);
  });
  if (updateHash && window.location.hash !== viewHash[normalized]) history.replaceState(null, "", viewHash[normalized]);
}
function initSplitViewNavigation() {
  setWorkspaceView(viewFromHash(), false);
  document.querySelectorAll(".top-tab[data-view]").forEach((tab) => {
    tab.addEventListener("click", (event) => {
      event.preventDefault();
      setWorkspaceView(tab.dataset.view, true);
    });
  });
  window.addEventListener("hashchange", () => setWorkspaceView(viewFromHash(), false));
}

// Test-only export surface: no-op in the browser (no `module` global there), lets Node's
// built-in test runner exercise the real validation/audit logic instead of a re-implementation.
function replaceState(nextState) { state = nextState; return state; }
function getState() { return state; }
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    chainHash, stableStringify, sha256Hex, createAuditEntry, verifyAuditChain,
    validateSchema, validateChecksumRegistry, validateSampleLeakage, validateEvidence,
    validatedPlatformReport, validateGenerationTrace, rightsGate, rightsFor, splitFor, applyPermissionToggle, isExpired, expiryStatus, sensitivityCleared, sensitivityReviewFiled,
    generationGate, reconcileImportedEvidence, reconcileImportedRights, reconcileImportedSplits, validateImportedPackage, sampleLeakage, splitMove, setSplit, reuseGateState,
    findDataset, createRightsRecord, createInitialState, replaceState, getState,
    evidenceFor, verifiedEvidenceFor, authenticEvidenceFor, imageEvidenceFor,
    normalizeStoredState, mergeById, Storage, loadState, loadInitialState, storageStatus,
  };
}
