# ml/: dataset pipeline (Phase 4) and, later, the squat classifier (Phase 5)

Phase 4 prepares data only. No model is trained here yet.

## Setup (PowerShell, from the project root)

```powershell
cd "$HOME\Projects\moveguard-ai"
python -m venv ml\.venv
ml\.venv\Scripts\python -m pip install -r ml\requirements.txt
```

## Pipeline (run in order, from the project root)

| Step | Command | Output |
|---|---|---|
| 1 | `python ml\scripts\01_download_squats.py` | `data\raw\` squat videos from the official archive (resumable, CRC-checked) |
| 2 | `ml\.venv\Scripts\python ml\scripts\02_organize_dataset.py` | `data\extracted\squats\<view>\`, `data\metadata\videos.csv` |
| 3 | `ml\.venv\Scripts\python ml\scripts\03_extract_landmarks.py` | `data\processed\landmarks\<video_id>.parquet` |
| 4 | `ml\.venv\Scripts\python ml\scripts\04_build_features.py` | `data\processed\frame_features.parquet`, `reps.csv` / `reps.parquet` |
| 5 | `ml\.venv\Scripts\python ml\scripts\05_quality_report.py` | `data\reports\*.md`, `video_quality.csv` |
| 6 | `ml\.venv\Scripts\python ml\scripts\06_make_splits.py` | `data\processed\splits\` |
| 7 | `ml\.venv\Scripts\python ml\scripts\07_make_annotation_template.py` | `data\annotations\rep_annotations_template.csv` |
| Tests | `ml\.venv\Scripts\python -m unittest discover -s ml\tests -v` | Feature maths checks |

Each step can be re-run; steps 1 and 3 skip files that are already done.
Details, formulas and caveats: `docs/PHASE4_DATASET.md`.
