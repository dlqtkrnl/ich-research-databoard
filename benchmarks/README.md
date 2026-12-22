# Benchmarks (added in v1.0.8, re-run for v1.0.10)

These scripts were added in response to the peer review of the SoftwareX manuscript
(SOFTX-D-26-01381). They call the unmodified governance functions of `src/app.js` through
`test/env-shim.js`, so they measure the code that runs in the browser, not a reimplementation.
The application itself still has no dependencies; the Python scripts are optional.

| Script | Question | Requires |
|---|---|---|
| `scalability.bench.js` (`npm run bench:scale`) | How long do the leakage check, a split move, the rights gate, audit-chain verification and serializing the state take for 1,000, 10,000 and 100,000 sample rows, and how large is the stored state? | Node.js ≥ 22 |
| `chrome_crosscheck.py` | Do the Node timings of the leakage check and chain verification hold inside a browser page? | Python 3, Playwright, Chromium |
| `quota_chromium.py` | How many characters does Chromium's `localStorage` accept? | Python 3, Playwright, Chromium |
| `leakage_robustness.bench.js` (`npm run bench:leakage`) | How much of a known, injected leakage is still found when identifiers are missing, inconsistently written or wrong? | Node.js ≥ 22 |
| `leakage_corroboration.bench.js` | When identifiers may be wrong, does it help to look first at warnings that several keys support? | Node.js ≥ 22 |
| `near_duplicate_phash.py` | Can perceptual hashes supply `phash` / `duplicate_group_id`, and do they group different photographs of one object? | Python 3, Pillow, `imagehash` |
| `gate_compare.bench.js` (`npm run bench:gate`) | Does a later version change the rights-gate time? Run it against a checkout of each version. | Node.js ≥ 22 |

## Results for v1.0.10

All benchmarks were run again on 2026-12-22 on a checkout of the tag v1.0.10 (Node 22.24, Chromium 159,
Intel Xeon 2.1 GHz, 4 cores). The timings reported in the paper are the first of three runs in
`results/scalability_node_v1.0.10.json` and `results/scalability_chrome_v1.0.10.json`. Timings depend
on the machine, and interface rendering is not measured.

| Sample rows (datasets) | Leakage check (ms) | Split move (ms) | Rights gate, all datasets (ms) | Audit-chain check (ms) | Serializing the state (ms) | State without log (M characters) |
|---|---|---|---|---|---|---|
| 1,000 (10) | 0.41 | 0.59 | 0.05 | 10.3 | 1.60 | 0.23 |
| 10,000 (100) | 3.04 | 5.85 | 0.63 | 107.5 | 16.0 | 2.36 |
| 100,000 (1,000) | 42.10 | 83.36 | 17.35 | 1,109 | 138.7 | 24.11 |

- One run of v1.0.8 on the same machine and day gave 40.4, 78.6, 19.5, 1,161 and 154 ms in the last row
  (same file, `comparison_v1.0.8`), so the difference from the timings first reported for v1.0.8
  comes from the machine, not from the release.
- In twelve alternating runs, the gate time for 1,000 datasets was 16.3–16.5 ms under v1.0.8, 15.8–17.8 ms under
  v1.0.9 and 15.9–18.7 ms under v1.0.10 (`results/gate_compare_v1.0.8_v1.0.9_v1.0.10.json`).
- `leakage_robustness.bench.js`, `near_duplicate_phash.py` and `quota_chromium.py` gave exactly the results of the
  earlier runs, so `results/leakage_robustness.json` and `results/near_duplicate_phash.json` hold for v1.0.10 too.

## Earlier runs (v1.0.8 and v1.0.9)

The earlier files in `results/` are kept. `scalability_node.json` and `scalability_chrome.json` come from
v1.0.8 (Node 22.23, Chromium 153, Intel Xeon 2.1 GHz, 2 cores). v1.0.9 changes only how the rights gate reads several
rights files of one dataset, and the synthetic collections have one rights file per dataset.
`gate_compare.bench.js`, run against a checkout of each version in eight alternating runs on one
machine, gave gate times for 1,000 datasets of 13.3–14.2 ms under v1.0.8 and 11.9–13.6 ms under
v1.0.9 (medians of 60 repeats; `results/gate_compare_v1.0.8_v1.0.9.json`), so the gate times
reported for v1.0.8 are unchanged within run-to-run variation.

## Synthetic collections and their limits

`synthetic.js` generates objects photographed 10 times in one capture session each; 5 objects
share a collection visit (`event_id`) and 10 objects form a dataset. Every dataset has a rights
record and two evidence records shaped like the bundled manifests. A seeded generator makes every
run identical. The collections are uniform and are not heritage records: they test scale and the
validator's logic, not the heterogeneity of real collections. In them `phash` and
`duplicate_group_id` are exact labels and each session holds one object, so results for the
image keys are an upper bound.

## Leakage robustness protocol

2,000 objects (20,000 rows) are split at dataset level (75 % train, 25 % eval), which is
leakage-free. For a random 10 % of training objects one photograph is then moved to evaluation;
these objects are the ground truth. Identifiers are then degraded with probability 0, 0.1, 0.3 or
0.5:

- **missing**: each identifier of each row is emptied independently;
- **session missing**: all identifiers of all rows of a capture session are emptied together;
- **inconsistent**: each identifier is rewritten for the same entity in one fixed alternative
  spelling (lower case, `_` for `-`);
- **wrong**: each identifier is replaced by that of a randomly chosen other object.

An alert (a flagged key value) is *genuine* when some training and some evaluation row carrying
it truly belong to the same entity for that key; otherwise it is *spurious*. A leaking object
counts as found only if one of its rows carries a genuine alert; a non-leaking object counts as
falsely flagged if one of its rows carries a spurious alert. Five seeds are averaged.

## Reading leakage warnings when identifiers may be wrong

A wrong identifier can produce a warning for objects that do not leak. With ten photographs per object, an error in
10 % of the values already touches most objects, which is why the share of objects falsely flagged in the
"wrong" condition is so high. `leakage_corroboration.bench.js` applies a simple reading rule to the same collections: look
first at warnings where one training row and one evaluation row share **at least two** of the recorded keys
(mean of five seeds, all five keys; `results/leakage_corroboration_v1.0.10.json`):

| Error in the identifiers | p | Leaking objects still reached | Non-leaking objects reached wrongly |
|---|---|---|---|
| each field wrong independently | 0.1 | 0.993 | 0.006 |
| each field wrong independently | 0.3 | 0.911 | 0.059 |
| each field wrong independently | 0.5 | 0.563 | 0.155 |
| all identifiers of a row copied from one other object | 0.1 | 0.890 | 0.592 |
| all identifiers of a row copied from one other object | 0.3 | 0.695 | 0.969 |
| all identifiers of a row copied from one other object | 0.5 | 0.474 | 0.999 |

The rule sets an order of work. It does not clear the remaining warnings, some of which are genuine, and it does not
help when a whole row was mislabelled. The application itself still refuses or flags on a single shared key. The
shares are counted per pair of rows here and per flagged key value in `leakage_robustness.bench.js`, so the figures for one
shared key differ slightly between the two files. What to do with a warning is described in
[`docs/curator-guide.md`](../docs/curator-guide.md).

## Storage limits

`quota_chromium.py` found that Chromium accepts at most 5,242,879 characters in one
`localStorage` value; the optional `src/server.mjs` accepts request bodies up to 10 MB. With the
synthetic records the stored state grows by about 241 characters per sample row and about 310
characters per audit entry, and the audit log grows with every logged action. The browser thus
holds about 20,000 sample rows with a log of 1,000 entries, or about 9,500 if every row has one
logged action; the server holds about 42,000 or 19,000. Since v1.0.8 a failed browser or server
write is shown on the Overview ("Storage: ... NOT SAVED").
