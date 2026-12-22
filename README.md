# ICH Research DataBoard

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.23121468.svg)](https://doi.org/10.5281/zenodo.23121468)

**A browser-only governance toolkit for intangible cultural heritage (ICH) AI datasets.**

ICH Research DataBoard couples four governance mechanisms directly to the workflow of
building an AI dataset from cultural-heritage material, so that rights, provenance and
evaluation-set integrity are checked at the point of use rather than documented
afterwards:

1. **Rights Gate**: checks a five-part permission scope (research, publication,
   public demo, derivative, commercial) against *authentic* evidence files before a
   dataset can enter training, evaluation or public display.
2. **Evidence-authenticity registry**: keeps "the record is schema-complete and
   reviewed" (`verified`) separate from "the source file is present and its SHA-256 was
   recomputed from the actual bytes" (`authentic`).
3. **Split-leakage validator**: reports train / eval splits that share an `object_id`,
   `event_id`, `capture_session_id` or duplicate group, and refuses a split change in the
   interface that would create such an overlap.
4. **Client-side audit hash-chain**: every state change is appended to a SHA-256
   hash-chained log that detects later tampering with recorded entries.

**Planned and actual data.** The release holds stored files for two datasets only, and these are the data
used for validation: eight CC0 photographs of three Japanese textiles from the Cooper Hewitt museum, and 32
CC BY 4.0 knowledge-graph triples on Jiangxi ramie-cloth (夏布, *xiabu*) embroidery. The Jiangxi *xiabu* image
collection (`JXICH-XB-001`) is planned: no image or record has been collected for it, and it is included
only as a metadata structure that the Rights Gate blocks.

No build step and no dependencies: open `src/index.html` in a browser.

## Quick start

```text
# 1. Run the app: open src/index.html directly (file://) in any modern browser.

# 2. Optional: serve it with persistent state on disk instead of browser storage.
npm run serve                   # http://127.0.0.1:8787 (runs src/server.mjs)

# 3. Run the tests (Node.js 22 or later).
npm test
```

The interface is in English by default. Use the **中文 / English** button in the top bar
to switch to Chinese. The choice is remembered per browser and is not part of the
research state, the audit log or exported packages.

## Interface

| Tab | Purpose |
|---|---|
| Overview | KPI cards for active datasets, Rights Gate blocks, the research board, locked eval sets, generation runs and audit-chain status. Each card opens its module. |
| Datasets | Manifest-driven dataset list, registration form, archive / restore. |
| Board | Personal research board: train / eval / holdout assignment with leakage checks, eval-set locking, reuse layers, and a gallery of authentic source images. |
| Generation Lab | Builds prompts from the selected dataset, reuse layers and KG claims, and records text-to-image / image-to-image runs as auditable manifests. Gated by the Rights Gate. |
| Governance | Rights Gate, validation evidence, KG claim provenance, ontology fields and the audit hash-chain. |

## Governance mechanisms

**Rights Gate** (`rightsGate` in `app.js`). A dataset is blocked unless it has at least
one authentic *rights* evidence file (`evidence_role: "rights"`, `verification_status: "verified"`
**and** `source_file_present: true`) and the `research` scope is granted both in the rights
record and in such a file. It passes fully only when `publication` and `public_demo` are also
granted and a rights file covers at least one of them; otherwise it is *conditional* (research use only).
When a dataset has several authentic rights files, a scope counts as listed only if every one of
them lists it (since v1.0.9; earlier versions read the union of the listed scopes). Files that
disagree on a scope are reported as a *conflict* with the gate result, in the Governance view
(`rights_file_conflict`) and in the validation report. A conflict over a use that the record grants
blocks the dataset if that use is `research` and otherwise holds it at *conditional*, and the
Generation Lab refuses a `derivative` use that is in conflict. The conflict stands until the
curator resolves it in `evidence_manifest.json`, for example by setting the superseded file's
`verification_status` to `blocked` or removing its record, and rebuilds the bundle.
Three recorded conditions are also enforced, and a value the gate does not recognise
counts against the dataset. `expiry_date` must be a valid `YYYY-MM-DD` date that has not
passed (it expires at the end of that day, UTC) or one of the listed no-expiry values (`not_applicable`, `not_applicable_cc0_no_expiry`,
`not_applicable_cc_by_no_expiry`);
anything else, including a missing or malformed date, blocks. A `consent_form_id` other
than `not_applicable` must name an authentic evidence file with that exact
`evidence_file_id` and `evidence_role: "consent"` (a missing id blocks). `sensitive_culture_status` must be
exactly `not_applicable` or `reviewed_no_restriction`, and `reviewed_no_restriction` counts only when
the review recorded in `sensitive_culture_review` names an authentic evidence file with
`evidence_role: "sensitivity_review"`; `review_required` or any other value caps the result at
*conditional* and stops generation. The Cooper Hewitt review is the author's own, as curator, and
is stored as such in `sensitivity_review_20261004.md`. The Generation Lab refuses
image-conditioned modes and source-copying reuse layers unless `derivative` is granted in
the record and listed in an authentic rights file;
`commercial`, `portrait_status` and `cross_border_transfer_status` are recorded and
displayed but not enforced. A permission toggle in the interface changes the scope only
and never lifts a `rights_gate: "blocked"` status recorded by the curator, and an
imported research package can neither lift a block recorded in the bundled manifests or the
current state, nor mark an evidence record as file-backed unless the bundled registry has a
file-backed record with the same id, digest and dataset (whose role and scope are then kept).
Nor can a package drop one of several bundled rights files of a dataset: if the dataset keeps any
of them after the import, the others are restored, because leaving out a narrower file would widen
what the remaining files support.
For a dataset that ships in the bundle, an import may narrow the permission scope but not
widen it, and it keeps the bundled `consent_form_id`, `expiry_date` and cultural-sensitivity
status; for other datasets the imported rights fields replace the current ones. A change of the
bundled-data revision discards browser edits and restarts the audit log; the new genesis entry
records the sequence number and hash of the discarded chain's last entry, so export the package
before upgrading to keep the earlier log and any use you have withdrawn in that browser
(see [`docs/curator-guide.md`](./docs/curator-guide.md)). A dataset
registered in the interface starts with a pending expiry and consent and stays blocked until
its rights record is completed in `rights_manifest.json`.
The `rights_gate` field stored in `rights_manifest.json` is the curator's status, of
which only `blocked` binds the gate; the result shown in the app is computed on every
render. Each dataset that passes or is conditional has a *rights* evidence file (the P12
`LICENSE.md`, the Smithsonian Open Access API records for the Cooper Hewitt objects)
alongside its content files, and only the rights files carry a publication scope.

**Evidence authenticity** (`authenticEvidenceFor` vs. `verifiedEvidenceFor`). A
`verified` record can still be a placeholder. Only records whose file is in the
repository and whose SHA-256 matches the recomputed digest count as authentic, and the
UI reports the number of placeholder records explicitly.

**Split leakage** (`validateSampleLeakage`, `sampleLeakage`). Reports the exact shared key,
for example `object_id:XB-OBJ-07`, when one physical object, collection event, capture
session or duplicate group appears in both train and eval. Moving a dataset to another split
moves all of its sample rows, and the move is refused and logged if it would add such an
overlap. A dataset is the unit of assignment in the interface: a dataset whose sample rows
already span several splits (such as an official benchmark split) is not moved, and its
per-sample split is changed in `sample_manifest.json`. An imported package whose sample rows overlap in this way is rejected, and an imported
train or eval assignment for a dataset the gate blocks is moved to holdout with its samples.

**Audit hash-chain** (`createAuditEntry`, `verifyAuditChain`). Entries carry `sequence`,
`previous_hash` and `entry_hash`. Hashes are standard SHA-256 (a pure-JS
implementation, `sha256Hex`, checked against Node's `crypto` in the tests).
This chain is **client-side**: it detects edits to recorded entries, but it is not
anchored to an external timestamp authority, is not replicated, and does not stop
someone with access to browser storage from deleting the log.

**Ontology layer** (`data/ontology/`, `scripts/validate_ontology.mjs`). Checks every KG
claim against a controlled vocabulary of 30 predicates and fixed status enums, reports
coverage of 8 competency questions, and cross-checks each claim's `evidence_id` against
the evidence registry (currently 35 of 40 claims resolve; 5 use informal labels). It is
a lightweight vocabulary and constraint checker, not an OWL / SHACL reasoner.

**Checksums, two layers.** In the browser, `validateChecksumRegistry` only checks that
registry entries are well-formed `sha256:<64 hex>` values. Byte-level integrity is
checked by `scripts/hash_files.mjs --verify`, which re-reads the 21 registered files and
recomputes their digests.

**Guidance for curators** ([`docs/curator-guide.md`](./docs/curator-guide.md)) covers what to do when rights files
disagree or a rights file is still pending, how to keep a withdrawn use closed across a software update, how to
read leakage warnings, and how to export and exchange packages securely. A worked example with two
specimen letters is in [`examples/conflicting_rights/`](./examples/conflicting_rights/).

## Data model

`data/*.json` is the single source of truth:

| File | Contents |
|---|---|
| `dataset_manifest.json` (+ `.schema.json`) | Dataset records |
| `rights_manifest.json` | Permission scope, consent and portrait status per dataset |
| `evidence_manifest.json` | Evidence files: hash, verification status, `source_file_present` |
| `split_manifest.json`, `sample_manifest.json` | Split assignments and sample-level split units |
| `kg_claims.json` | 40 knowledge-graph claims with provenance |
| `checksum_manifest.json` | SHA-256 registry for 21 manifests, schemas and evidence sources |
| `public_dataset_registry.json` | Reference metadata only (not loaded by the app) |

`data/manifest_bundle.js` is generated from the JSON files so the app can run from
`file://`, where browsers block `fetch()` of local files. Do not edit it by hand.

```text
npm run rehash        # recompute checksum_manifest.json, then regenerate manifest_bundle.js
npm run verify        # check every registered file against its SHA-256
npm run check:bundle  # check manifest_bundle.js is in sync with data/*.json
npm test              # unit tests plus all of the integrity checks above
```

Line endings are pinned in `.gitattributes` (LF for text; evidence sources keep their
original bytes), so the registered hashes hold on Windows, macOS and Linux checkouts.

## Bundled data and rights status

| Dataset | What it is | Rights Gate | Redistributable |
|---|---|---|---|
| `JXICH-XBEMB-KG-P12` | 32 source-linked KG triples on Xiabu embroidery (夏布绣) from the author's own manuscript | conditional (cultural-sensitivity review pending) | Yes, **CC BY 4.0** ([`data/kg_sources/LICENSE.md`](./src/data/kg_sources/LICENSE.md)) |
| `PUB-CHNDM-HEMP-JP-009` | 8 images of 3 Japanese hemp textiles (katagami stencils, *umakake*), Cooper Hewitt, Smithsonian Open Access | pass | Yes, **CC0** |
| `JXICH-XB-001` | Jiangxi Xiabu pilot, a planned collection: metadata structure only, 4 example sample rows, no image or record collected yet, inheritor consent pending | blocked | No (placeholder / pilot) |
| `PUB-DTD-001`, `PUB-FASHIONPEDIA-002`, `PUB-DEEPFASHION2-004` | Metadata connectors for public datasets; no files included | blocked | No (no files bundled) |

Rights Gate values are what the app computes from the bundled manifests.

Notes on the real data:

- **KG triples.** 26 of the 32 triples are `release_ready` in the source package and
  appear as `source_verified`. The other 6 are `review_flagged` and appear as
  `expert_review_required`; they are released as-is and remain flagged. Each claim's
  `evidence_locator` (`triple_id=IKU01`, ...) names its row in the CSV, where the
  `official_source_id` column gives the source of that triple.
- **Dataset checksums.** For a dataset with file-backed content, `checksum` is the SHA-256 of
  its content-file digests as recorded (including the `sha256:` prefix), sorted, one per line,
  each followed by a newline
  (checked in `test/golden.test.js`). The other datasets carry placeholder values.
- **Cooper Hewitt images.** All three objects are Japanese. They share the bast-fibre
  material family with Jiangxi ramie cloth but come from a different craft tradition, so
  they serve as a process-adjacent comparison set, not a substitute for Jiangxi data
  (`CLM-CHNDM-003` records this with `isNotIdenticalTo`).

## Known limitations

- `JXICH-XB-001` is a planned collection, and no image or record has been collected for it yet.
  The 320 images and 42 records in its dataset record are a target: since v1.0.10 `volume` reads
  `target: 320 images + 42 records (none collected yet)` and `collection_date` reads
  `planned-not-yet-collected` (a dataset record carries a calendar date there only if content
  files are stored for it). Its dataset checksum is the placeholder
  `sha256:pilot-placeholder-...`, and the 4 rows that `sample_manifest.json` holds for it are
  examples of the row format, not collected samples.
- 5 of the 17 evidence records have `source_file_present: false`. Three of them keep the
  status `verified` to demonstrate how the gate treats a reviewed record without a file; their
  digest is the marker `sha256:illustrative-not-computed`. Do not describe them as verified
  evidence.
- Inheritor (传承人) consent is pending, so no inheritor images or personal data are
  included.
- The 2D / 2.5D / 3D view is a schematic CSS preview, not a photogrammetry, NeRF or mesh
  reconstruction.
- Generation Lab outputs are AI-generated, are always badged
  "AI-GENERATED — NOT AN AUTHENTIC ARTIFACT", and carry
  `content_class: "ai_generated_not_authentic"` in exported manifests.
- Without `src/server.mjs`, state lives in browser `localStorage` and is lost if site data is
  cleared; use **Export package** for backups. The optional server is a single-user local
  convenience with no authentication (see [`docs/persistence-design.md`](./docs/persistence-design.md)).
- Dataset names, categories and analyses in `data/*.json` are shown in their original
  language (mostly Chinese); only the interface is translated.
- **What "authentic" means.** The gate checks that an evidence file is stored with the data and
  unchanged since its digest was recorded. It cannot tell whether a consent form is genuine,
  legally valid or signed by someone entitled to decide for a community; that judgement stays
  with the curator and the community, and should itself be stored as an evidence file.
- **Revocation, revision and conflicts.** Clearing a scope in the interface is logged and applies
  from the next attempted use, but it stays in that browser profile (or the local server's
  `state/`) and is not written back to `src/data/*.json`. A revocation meant for everyone is an edit
  of the manifests (clear the scope or set `rights_gate: "blocked"`, register the revocation
  document as evidence, rebuild the bundle); it is recorded in the repository history, not in the
  browser hash-chain. Since v1.0.8 a block or narrowed scope in the bundled manifests overrides a
  more permissive record saved in the browser on the next load, so a scope widened in the interface
  beyond the bundled record does not survive a reload. There is no dedicated revocation status. When
  authentic rights files disagree on a use, that use is not evidenced (since v1.0.9; the gate
  previously read the union of their scopes): the gate reports the conflict, blocks the dataset if
  research is in dispute and otherwise cannot pass until the conflict is resolved in the evidence
  registry. The software cannot tell a superseded document from a complementary one, so permissions
  that rest on several documents must be listed in every rights file or combined into one document.
  Saved browser state keeps its own copy of the evidence registry: after evidence records are
  edited in the manifests, export the package if the earlier audit log is needed and press **Reset**
  in a browser that holds saved state. Each rights record
  names one consent form; collective consent with several signatories or roles is not modelled.
- **Audit chain.** The local SHA-256 chain exposes edits to entries it holds. Anyone who can
  rewrite the whole log can also recompute it, so replacement or deletion of the complete history
  is not detected without an external anchor (an exported chain head, a timestamp, a signed
  checkpoint or a second party). It assumes one curator writing at a time.
- **Privacy and security.** Browser state and server files are stored unencrypted. The local
  server binds to 127.0.0.1 by default (override with `HOST`), has no authentication and, since
  v1.0.8, answers requests (API and static files) only when the Host header names this machine
  (extend with `ALLOWED_HOSTS`), which blocks DNS-rebinding reads from other web pages. Do not commit consent
  forms or other personal or community-sensitive files to a public repository; keep them in
  access-controlled storage. Exported packages contain all rights and evidence records and should
  be shared accordingly.
- **Scale.** The application is intended for single curators and small teams that exchange
  exported packages, one curator writing at a time. In the benchmarks (`benchmarks/`) the
  leakage check, a split move and the rights gate each took under 0.1 s at 100,000 sample rows and verifying a 100,000-entry audit chain
  about 1 s; interface rendering was not measured. Browser `localStorage` (about 5.2 million
  characters in Chromium) holds about 20,000 sample rows with a short audit log, but only about
  9,500 if every row has one logged action, and the log grows with every action. The local server
  (10 MB per request) holds about twice as much. Larger collections should run the validators from
  Node.js on the manifests. Since v1.0.8 a failed browser or server write is shown on the
  Overview ("Storage: ... NOT SAVED").

## Testing

`npm test` runs 74 tests with Node's built-in test runner:

- `test/validation.test.js`: Rights Gate (including the regression tests for rights files that
  disagree on a scope, added in v1.0.9 and extended in v1.0.10), audit hash-chain (including tamper detection),
  split leakage, schema, checksum registry and evidence authenticity, run against the
  real `app.js` code.
- `test/golden.test.js`: loads `manifest_bundle.js` as the browser does and checks the
  gate result of every bundled dataset (the values in the table above), that splitting the
  bundled photographs of one Cooper Hewitt object across train and eval is caught, that a dataset
  record gives a calendar collection date only when content files are stored for it, and that the
  record of the Jiangxi pilot gives its size as a target of which nothing has been collected.
- `test/integrity.test.js`: fails if any registered file's bytes change, if any file-backed evidence record does not match its file, if
  `manifest_bundle.js` is stale, or if a KG claim breaks the vocabulary.
- `test/storage-adapter.test.js`: the optional persistence adapter, its
  `localStorage` fallback, and the visible status for a failed browser (over-quota) or server (HTTP error) write.
- `test/i18n.test.js`: every interface string exists in both English and Chinese.
- `test/state-migration.test.js`: stale browser state from an older revision is replaced
  by the bundled manifests, the head of the discarded audit chain is recorded, a change made in
  the first session of a browser profile, or in the session after a reset, is kept at the next load,
  and state saved by v1.0.7 to v1.0.9 does not keep the earlier wording of the pilot record.
- `test/manifest-revocation.test.js`: a block or narrowed scope in the bundled manifests
  overrides a more permissive record saved in the browser.
- `test/server-host.test.js`: the optional server refuses API and static requests addressed to
  another host name.

GitHub Actions runs the suite on Ubuntu and Windows with Node 22 and 24
(`.github/workflows/ci.yml`).

Scalability and leakage-robustness benchmarks, added for v1.0.8, are described in
[`benchmarks/README.md`](./benchmarks/README.md) (`npm run bench:scale`, `npm run bench:leakage`), with the
results for v1.0.10.

## Changes

- **Documentation after v1.0.10** (2026-12, no new release; `src/`, the tests and the bundled data are unchanged):
  curator guide, worked example of conflicting rights files, benchmark results for v1.0.10, and one wording
  for the planned Jiangxi collection and the datasets actually used for validation. These files are in the repository
  and not in the archived snapshot of v1.0.10.

- **v1.0.10** (2026-12): two defects in the handling of saved browser state are corrected, and
  the record of the Jiangxi pilot no longer reads as a finished collection.
  (1) A change made in the first session of a browser profile, or in the session after a reset,
  was discarded together with its audit entries at the next load: a state built from the bundle did
  not carry the bundled-data revision, so it was taken for state saved by an older release. A use
  that a curator had withdrawn in such a session was open again after a reload (present in earlier
  releases, at least since v1.0.4). (2) The entry that restarts the audit chain after a change of
  the bundled-data revision did not record the head of the discarded chain for logs written by the
  application, because it expected digests without the `sha256:` prefix; the earlier test used such
  digests and passed (since v1.0.7, which introduced that entry). Regression tests cover both.
  (3) No image or record of the pilot `JXICH-XB-001` has been collected yet, but its dataset
  record gave "320 images + 42 records" and the collection date 2026-07-01 without saying so, and
  its analysis text described the images in the present tense. `volume` now reads
  `target: 320 images + 42 records (none collected yet)`, `collection_date` reads
  `planned-not-yet-collected`, and the analysis text states what the planned images are to show.
  Two tests check this record and that a dataset record carries a calendar collection date only if
  content files are stored for it. Two tests were added for the conflict rule (three rights
  files; an empty or missing scope list), 74 tests in all. The gate rules and the gate results of
  the bundled datasets are unchanged. Of the 21 registered files, `data/dataset_manifest.json`
  has a new hash and the other 20 are unchanged. Because a dataset record saved in the browser
  takes precedence over the bundled one, the bundled-data revision changed
  (`validated-20261206-release-v1.0.10`): when v1.0.10 first loads state that an earlier release
  saved, the bundled manifests replace it once, and the audit log restarts with an entry that
  records the head of the discarded log. Export the package from the earlier release first if the
  saved state is needed.
- **v1.0.9** (2026-12): rights files that disagree on a scope no longer add up. A scope is
  evidenced only if every authentic rights file of the dataset lists it; a conflict is reported
  with the files on each side, blocks the dataset (research) or holds it at conditional (any other
  granted use), and stops generation for a disputed derivative use. An import can no longer drop
  one of several bundled rights files. Seven regression tests were added (68 in all). The gate
  results of the bundled datasets, the bundled data and the 21 registered file hashes are unchanged,
  and `benchmarks/gate_compare.bench.js` shows the same gate times as v1.0.8.
- **v1.0.8** (2026-11): `benchmarks/`, visible status for failed browser or server writes,
  precedence of manifest revocations over saved browser state, host check in the optional server.

## Project structure

```text
src/
  index.html, app.js, styles.css the application (no build step)
  i18n.js                        English / Chinese interface strings
  server.mjs                     optional local persistence server
  data/                          manifests, ontology, evidence source files
scripts/                         hashing, bundle generation, ontology validation
test/                            Node test suites
docs/                            curator guide, design notes
examples/                        worked example of conflicting rights files
benchmarks/                      benchmark scripts and results
```

Data paths elsewhere in this README (`data/...`) are relative to `src/`, which is also
how the manifests record them.

## License

Code and data are licensed separately.

- **Code** (`src/index.html`, `src/app.js`, `src/i18n.js`, `src/styles.css`,
  `src/server.mjs`, `scripts/`, `test/`): [MIT License](./LICENSE.txt), © 2026 Yun Kyung Lee.
- **Data** (`src/data/`): not covered by the MIT License. Rights are recorded per dataset in
  [`data/rights_manifest.json`](./src/data/rights_manifest.json) and
  [`data/evidence_manifest.json`](./src/data/evidence_manifest.json). Only the two datasets
  marked redistributable above may be reused: the Cooper Hewitt images (CC0) and the KG
  triples (CC BY 4.0). The Cooper Hewitt sensitivity review is the author's own record; placeholder
  and pilot records are marked as such in the manifests.

See [`ARCHIVING.md`](./ARCHIVING.md) for the release and Zenodo archiving checklist.

## Citation

If you use this software, please cite it using [`CITATION.cff`](./CITATION.cff).
Archived on Zenodo: concept DOI (all versions)
[10.5281/zenodo.23121468](https://doi.org/10.5281/zenodo.23121468); v1.0.10
[10.5281/zenodo.24885277](https://doi.org/10.5281/zenodo.24885277); v1.0.9
[10.5281/zenodo.24880169](https://doi.org/10.5281/zenodo.24880169); v1.0.8
[10.5281/zenodo.24034239](https://doi.org/10.5281/zenodo.24034239); v1.0.7
[10.5281/zenodo.23135299](https://doi.org/10.5281/zenodo.23135299); v1.0.6
[10.5281/zenodo.23134086](https://doi.org/10.5281/zenodo.23134086); v1.0.5
[10.5281/zenodo.23133327](https://doi.org/10.5281/zenodo.23133327); v1.0.4
[10.5281/zenodo.23132657](https://doi.org/10.5281/zenodo.23132657); v1.0.3
[10.5281/zenodo.23132324](https://doi.org/10.5281/zenodo.23132324); v1.0.2
[10.5281/zenodo.23131690](https://doi.org/10.5281/zenodo.23131690); v1.0.1
[10.5281/zenodo.23121906](https://doi.org/10.5281/zenodo.23121906); v1.0.0
[10.5281/zenodo.23121469](https://doi.org/10.5281/zenodo.23121469).

## Author

Yun Kyung Lee, Department of Fashion Design, Jiangxi Institute of Fashion Technology,
Nanchang 330201, China. ORCID: [0009-0009-4634-825X](https://orcid.org/0009-0009-4634-825X)

A Korean version of this README is available in [`README.ko.md`](./README.ko.md).
