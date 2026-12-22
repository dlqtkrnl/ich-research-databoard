# Worked example: two rights documents that disagree

Nothing here is real: the dataset is invented and the two letters are specimens written for this example. It is not part
of the bundled data. `run.js` loads the unmodified `src/app.js` and prints what the application reports at each step.

```text
node examples/conflicting_rights/run.js
```

A museum (letter A) permits research, publication, public display and derivative images. Six months later the
weavers' association (letter B) agrees to research and publication only. The rights record was written from
letter A and grants all four uses.

| Step | Rights gate | Conflict shown | Run that needs derivative permission |
|---|---|---|---|
| 1. Letter A only | pass | none | allowed |
| 2. Letter B has arrived, its record is still `pending` | **pass** | **none** | **allowed** |
| 2b. As 2, disputed uses cleared in the rights record meanwhile | conditional | none | refused |
| 3. Letter B is `verified` | conditional | derivative, public_demo (A lists them, B does not) | refused |
| 3b. As 3, but letter B also withholds research | blocked | the same and research | refused |
| 4. Curator decides that B supersedes A and sets A's record to `blocked` | **pass** | none | refused |
| 5. Curator also clears public display and derivative use in the rights record | conditional | none | refused |

Two steps need the curator's attention:

- **Step 2.** The gate compares authentic rights files only, so a restrictive letter has no effect while its record is
  pending. Clear the uses it might restrict in the rights record (2b) until it has been reviewed.
- **Step 4.** Removing the superseded letter ends the conflict, but the rights record still grants public display. For
  a pass, one of publication and public display may rest on the record alone, so the gate passes. Bring the rights
  record into line with the letter that remains (step 5).

Which letter prevails is a decision for the curator and the parties concerned. The software only keeps the
disputed uses closed until that decision has been recorded.
