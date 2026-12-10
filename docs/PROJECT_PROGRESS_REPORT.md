# MoveGuard AI: project progress report

Status as of 2026-12-10, 10:00 UTC (Phase 6A added; Phase 5B section unchanged).

| Phase | Status |
|---|---|
| 1–2 Foundation, camera and pose tracking | Done |
| 3 Squat analysis (rules, rep counting, observations) | Done; the owner's real-camera test of thresholds is still pending |
| 4 Dataset pipeline (25 participants, splits 17/4/4) | Done and approved |
| 5 Own ML model (session-level logistic regression) | Done; **not approved as final**, kept as an experimental baseline (test accuracy 0.62, 13 sessions) |
| 5A Rep-level annotation tooling, guide, blind calibration safeguards, integrity audit | Done (`docs/REP_ANNOTATION_WORKFLOW.md`, `docs/CALIBRATION_AUDIT.md`) |
| **5B Manual calibration (36 movements, 2 annotators)** | **Postponed, not completed** (owner, 2026-12-10). No calibration results exist. |
| Full rep annotation (1,197 movements) | Not started |
| New rep-level model | Not started; no training until the owner approves |
| **6A Intelligent movement feedback** (feedback engine, exercise library, results dashboard, Adaption preparation) | **Done, waiting for the owner's review** (2026-12-10). See `reports/phase6a/PHASE6A_TEST_REPORT.md` |
| 6B Adaption training (feedback text) | Not started; needs approval and human review of the draft examples |
| 7 | Not started; needs approval |

## Phase 5B state at postponement

- **Servers:** both annotation servers (ports 8766, 8767) were stopped safely at 09:30 UTC. Nothing is running.
- **Annotator workspaces:** both preserved unchanged (`C:\Users\HP\Projects\moveguard-calibration\annotator_1` and `annotator_2`, same 36 movements under neutral names).
  - `annotator_1\labels\` is empty. A1's two labels saved before formal approval were moved unopened to the adjudicator folder (`excluded_labels\`, read-only, with `EXCLUSION_RECORD.md`).
  - `annotator_2\labels\A2.json` exists: 2,248 bytes, last written 09:22:30 UTC (after the reset, before the postponement), SHA-256 `DB7F82D804FE9CBEC8C5CC9A530ED01571F226686F995E408CBF3806E965D5A9`. It was not opened or counted. **The owner should decide whether it is kept or excluded before calibration resumes.**
- **Adjudicator folder:** `C:\Users\HP\Projects\moveguard-adjudicator-only` is preserved. It holds the calibration key (never opened), the alias map, originals, the previous build and excluded labels.
- **Model:** the 62% session-level model is unchanged. All 20 archive checksums match, and the production model is identical to the archived baseline. Nothing was retrained.
- **Labels:** no labels have been generated automatically, and no movements have been labelled by Claude.

## To resume Phase 5B (only on the owner's instruction)

1. Decide what to do with `A2.json`: keep it, or move it to `excluded_labels\` like A1's.
2. Run `start_annotation.ps1` in each workspace, then open http://127.0.0.1:8766 (A1) and http://127.0.0.1:8767 (A2).
3. After both finish: run `annotation.calibration_workspaces collect`, then `annotation.calibration_report --annotators A1,A2`, then the owner's review.

## Phase 6A summary

- Rule-based feedback engine on the Phase 3 measurements: six categories, each finding with its measurement, value, reference, explanation and uncertainty. No feedback from unreliable reps.
- Curated exercise library (8 exercises) with instructions, purpose, categories, safety and review status. General educational guidance, not reviewed by a professional.
- Results dashboard on the Camera page and the Results page (last session, this browser tab only), separating measured values, rule-based feedback and the experimental model.
- Adaption preparation: schema, 9 hand-written draft examples (all pending human review), export script for approved rows only. Nothing uploaded, nothing trained.
- The 62% model was not retrained or changed. No videos were labelled.
