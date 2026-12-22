# Curator guide

Practical steps for situations that the software reports but cannot decide. It describes v1.0.10.

## 1. Rights files that disagree, or are still pending

A use counts as evidenced only if every *authentic* rights file of the dataset lists it. Records that are `pending`,
`blocked` or without a stored file take no part in the comparison. This has two sides:

- They cannot open anything: a pending letter never supports a use.
- They cannot close anything either: if a pending letter forbids a use that an authentic file allows, the gate
  shows no conflict and the use stays open.

When a document arrives that may restrict a use, clear that use in the rights record on the day it arrives (or set
`rights_gate` to `blocked`), then review the document. When a superseded file is removed, compare the rights record
with the files that remain. A worked example is in [`examples/conflicting_rights/`](../examples/conflicting_rights/).

## 2. Keeping a withdrawn use closed across a software update

A use cleared in the interface is saved in that browser profile (or the local server's `state/`) only. What an update
does to it depends on the bundled-data revision (`VALIDATION_REVISION` in `src/app.js`):

- **Same revision** (for example v1.0.8 to v1.0.9): the saved state is kept, and so is the withdrawal.
- **New revision** (for example v1.0.9 to v1.0.10): the bundled manifests replace the saved records once. The withdrawal
  is **not** carried over, and the use is open again if the bundled rights record grants it. The audit log restarts with an
  entry that records the head of the discarded log, but that entry does not list the withdrawn uses.

To keep the restriction:

1. **Preferred: record it in the manifests.** Clear the scope in `src/data/rights_manifest.json` (or set `rights_gate` to
   `blocked`), register the withdrawal document as evidence and run `npm run rehash`. A restriction in the manifests
   applies in every browser and overrides a more permissive saved record. If you replace `src/data/` with
   the files of a new release, carry the edit over.
2. **Otherwise: export before updating, import afterwards.** Press *Export package* in the old version, open
   the new one and import the package. For bundled datasets an import can narrow permissions but not widen them, so
   withdrawn uses are closed again, and a block added in the new release stays in force.
3. **Check the result.** Compare the Governance view with the `update_rights_scope` entries in the exported audit log.

An import also brings back the other records of the package. Dataset descriptions return to their earlier wording,
and train/eval assignments of datasets that the gate blocks are moved to holdout. If only a few uses were withdrawn, clearing
them again by hand in the new version avoids this. The imported package's log is not merged, so keep the package.

Checked in Chromium on 2026-12-22: with research withdrawn for `PUB-CHNDM-HEMP-JP-009` under v1.0.9, the dataset
was blocked; after opening v1.0.10 it passed again; after importing the package exported from v1.0.9 it was
blocked, also after a reload.

## 3. Reading a leakage warning

A warning means that a recorded key value occurs in both training and evaluation. It is a reason to check, not proof of
leakage: a wrong identifier produces the same warning.

1. **Look at how many keys agree.** Start with warnings in which the same training and evaluation photographs share two
   or more keys (object, visit, session, duplicate group, hash). A warning from one key, while the others differ,
   often points to a wrong identifier. A warning from `event_id` alone may also be
   correct: different objects were photographed on one visit. Keep the visit in one partition if its photographs share setting or lighting.
2. **Compare the photographs with the accession or field record.** If they show the same object or session, keep
   all of its photographs in one partition.
3. **If an identifier is wrong, correct it** in `sample_manifest.json`, run `npm run rehash` and validate again. Do not
   empty the field: missing identifiers hide leakage.
4. **If it cannot be settled, move the photographs to holdout.**
5. **If many unrelated objects are flagged**, suspect the identifiers as a whole (a shifted spreadsheet
   column, a reused numbering) and check them against the source before changing any split.

No warning does not prove that there is no leakage, because missing or wrong identifiers can hide it. The benchmark
behind step 1, and the case in which it does not help, are in [`benchmarks/README.md`](../benchmarks/README.md).

## 4. Exporting and exchanging a package

An exported package is one unencrypted JSON file. It holds every rights and evidence record (file names, document
identifiers, reviewers, notes) and the whole audit log, not the evidence files themselves. The application neither encrypts nor
redacts it.

1. **Before recording:** use neutral identifiers (`CONSENT-0042`, not a person's name) in file names, identifiers and
   notes. The log cannot be edited later without breaking the hash-chain.
2. **Before sending:** check that the recipient may see every record in the package. If not, do not send it.
3. **Encrypt the file for the recipient** with an established tool (for example age, OpenPGP or an AES-256 encrypted
   archive), and send the passphrase or confirm the key through a different channel.
4. **Send the SHA-256 digest of the package and the head of its audit chain** (`entry_hash` of the first entry of
   `audit_log`) through that second channel too, so that the recipient can detect a changed or replaced package.
5. **Send consent forms only when they are needed**, separately, encrypted, and under the terms the signatories
   agreed to. Never put them in a public repository, an issue tracker or an open file-sharing link.
6. **Afterwards:** keep the package in access-controlled storage and delete working copies in download folders, mail and chat.

The recipient imports the package into the same software version. An import does not accept a claim that an evidence
file exists unless the recipient's own bundled registry holds that file.

These are technical recommendations. Data-protection law, institutional rules and community protocols may ask for more.
