# Squat form model: usage guide

All commands run from the project root in PowerShell.

## Set up (once)

```powershell
ml\.venv\Scripts\python -m pip install -r ml\requirements.txt
```

scikit-learn is pinned to 1.9.1. scikit-learn 1.10 removed a class that skl2onnx 1.20 imports, which breaks the ONNX export.

## Retrain from the Phase 4 data

```powershell
ml\.venv\Scripts\python -m training.preprocess
```
```powershell
ml\.venv\Scripts\python -m training.train
```
```powershell
ml\.venv\Scripts\python -m training.export_model
```
```powershell
ml\.venv\Scripts\python -m training.evaluate
```

- `preprocess` runs the readiness checks and writes `data/processed/session_features.csv`.
- `train` runs the comparison and the single test evaluation, and saves the checkpoints and the production model.
- `export_model` writes the JSON and ONNX files, checks them, and copies the JSON into the app.
- `evaluate` reloads the saved model independently, re-scores the test split and writes `gated_test.json`.

After retraining, bump `MODEL_VERSION` in `training/config.py` and regenerate the parity fixture:

```powershell
ml\.venv\Scripts\python ml\tests\make_parity_fixture.py
```

## Predict in Python

```python
from training.predict import load_model
model = load_model()                      # reads models/production/squat_form_model.json
result = model.predict_session(reps, view='front', usable_share=0.95)
print(result.status, result.label, result.reasons, result.contributions)
```

- `reps` is a list of dicts with the per-rep columns of `data/processed/reps.csv`.
- `usable_share` is the share of rep frames with full tracking.

From the command line, for one processed video:

```powershell
ml\.venv\Scripts\python -m training.predict data/processed/reps.csv subject_016_squat_good_front
```

## In the app

Nothing extra is needed. When a squat session is finished, `SquatAnalyzer.finish()` calls `predictSessionForm(reps, view)`.
The summary then shows the "Form model (experimental)" card above the observed deviations.

## Tests

```powershell
ml\.venv\Scripts\python -m unittest discover -s training\tests -t . -v
```
```powershell
ml\.venv\Scripts\python -m unittest discover -s ml\tests -v
```
```powershell
cd frontend; npm test
```

What each suite covers:
- `training\tests`: data validation, preprocessing, features, training, loading, prediction gating, ONNX.
- `ml\tests`: the Phase 4 maths.
- `npm test`: app unit tests, model gating, and Python vs TypeScript parity on 4 real videos.
