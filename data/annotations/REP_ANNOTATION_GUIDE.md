# MoveGuard AI: repetition annotation guide (v1.1, 2026-12-10)

This guide is for people labelling single squat repetitions in the annotation tool (`annotation/`).
It replaces the spreadsheet workflow in `ANNOTATION_GUIDE.md` (Phase 4).

## The one rule

**Label only what you can see in the clip.** When you cannot tell, choose *Uncertain / unclassifiable* or leave the fault unticked, and say why in the notes.
An honest "uncertain" is more useful than a guess. Never copy a label from another person, the measurements or the dataset's video name.

Labels describe **movement you can observe**: where a knee went, how deep the hips went.
They are not diagnoses and say nothing about pain, injury, risk, weakness or tightness.
Do not write clinical words such as "valgus collapse", "injury risk", "weak glutes" or "tight ankles" in labels or notes. Describe what moved instead.

## What you are shown

- One movement at a time, with 0.4 s of video before and after it. The blue bar on the timeline is the part the rep counter detected.
- **Movement types:**
  - *counted*: the app counted it as a rep;
  - *shallow*: it did not go deep enough to count;
  - *cancelled*: tracking was lost, or the movement was too fast or too slow.

  Shallow and cancelled movements are included on purpose: some are complete squats with faults (for example shallow ones), others are incomplete or no squat at all. Step 1 below separates them.
- **Identity:** participant ID, a video name, camera view and movement number. These are stored with your label automatically.
  In the calibration workspaces, videos have neutral names (video_01, video_02, ...) because the original file names contain the dataset's good/bad label. The original IDs are restored when labels are collected.
- **Hidden on purpose:** the dataset's own "good"/"bad" video label, other annotators' labels (except when resolving disagreements) and the app's measurements. They could bias you.

## Step 1: movement status (always first)

Nothing is pre-selected. Choose the movement status before anything else: form quality and faults stay locked until you have chosen a **complete repetition**, and stay locked for incomplete and non-squat movements.

| Choice | Use when | Labels |
|---|---|---|
| **Complete repetition, clip fits** | You see a full cycle, standing → down → up → standing, and the blue bar roughly covers it. **This includes shallow squats**: a full cycle that stays high is a complete repetition. | Form + faults (tick *Insufficient squat depth* if the depth is visibly too high) |
| **Complete repetition, start/end adjusted** | As above, but the detected start or end is clearly off by more than a few frames. Step with `,` and `.` to the first frame of the descent, press *Start = now*; do the same for the last frame back at standing, press *End = now*. | Form + faults |
| **Incomplete / interrupted squat** | The person starts a squat but does not finish the cycle: stops halfway and stands up again without reaching their bottom position on purpose, loses balance, or leaves the frame. Also two reps merged into one clip that cannot be separated. | None |
| **Not a squat movement** | No squat is attempted: walking in, adjusting stance or clothing, setting up, looking at the camera, a small knee bend while waiting. | None |

**Shallow vs incomplete vs not a squat.** Ask two questions:
1. *Was a squat attempted?* If not, choose **Not a squat movement**.
2. *Did they go down and come back up to standing in one continuous movement?* If yes, it is a **complete repetition**, however shallow, so label its form and faults. If not, choose **Incomplete / interrupted squat**.

The movement type the app shows (*counted*, *shallow*, *cancelled*) is only the rep counter's guess. Many "shallow" items are complete shallow reps, and some "cancelled" items are complete reps that the tracker lost. Decide from the video.

## Step 2: form quality (complete repetitions only, exactly one)

| Label | Meaning | Example of what you might see |
|---|---|---|
| **Good form** | A complete squat with none of the faults below visible from this view. | From the side, the hips drop to about knee height, the heels stay down and the torso stays fairly upright. Up and down are controlled. |
| **Needs attention** | At least one fault below is clearly visible. | From the front, the left knee travels inside the line of the foot at the bottom and comes back out on the way up. |
| **Uncertain / unclassifiable** | You cannot judge it. | Blurry or very fast movement, a body part out of frame or hidden, a borderline case after replaying at 0.25×, or a fault that this view cannot show. |

*Good form* cannot have a fault ticked. You may tick *No observed fault* with it.
*Needs attention* normally has at least one fault ticked. If what you saw is not in the list, leave faults empty and describe it in the notes.

## Step 3: observable faults (tick all that apply, or none)

A rep can have several faults. Tick a fault only if you can see it clearly. Not ticking does **not** mean "absent", so use *No observed fault* only when you looked for all faults and saw none.

| Fault | Tick when you can see | Do not tick when | Best view |
|---|---|---|---|
| **Knees moving inward** | One or both knees clearly travel toward the midline, inside the line from hip to foot, during the descent or at the bottom. | The knees only point slightly in while the feet are turned out the same way, or the movement is only a few pixels of jitter. | Front |
| **Insufficient squat depth** | At the deepest point the hip joint stays clearly above knee height (thigh well above horizontal), in a movement that was meant as a full squat. | The hip is at or just below knee height, or you cannot see the hip and knee at the bottom. | Side |
| **Excessive forward trunk lean** | The torso tips far forward (roughly more than 45° from vertical) or the chest drops toward the knees. | Moderate forward lean that comes with normal hip bending. | Side |
| **Heel lifting** | A heel visibly leaves the floor while the toes stay down. | The whole foot slides or the camera shakes. | Side (front only if the heels are clearly visible) |
| **Left-right asymmetry** | The two sides clearly move differently: the hips shift or tilt to one side, or one knee bends or travels clearly more than the other. | Small differences that come from the camera angle. | Front |
| **No observed fault** | You checked every fault above and saw none. It cannot be combined with another fault. | You could not check them all (use *Uncertain*). | Any |

**View hints.** The tool shows an orange note under faults that a view shows poorly. For example, depth is hard to judge from the front and knee inward movement is hard to see from the side. Ticking such a fault is allowed only when it is really visible. Otherwise leave it unticked and, if it matters, mark the rep *Uncertain*.

## Worked examples

These are made up to show how to apply the rules. They are **not** labels of real clips.

1. **Side view.** Hips stop clearly above the knees at the bottom; heels stay down; torso upright.
   → Complete rep · *Needs attention* · faults: *Insufficient squat depth*.
2. **Front view.** Both knees drift in at the bottom, and the right one moves more. Depth cannot be judged from the front.
   → *Needs attention* · *Knees moving inward*, *Left-right asymmetry*. Depth is not ticked.
3. **Side view.** The person's feet are cut off by the bottom of the frame.
   → *Uncertain*. Note: "heels out of frame, cannot check heel lift".
4. **A "shallow" candidate.** The person only bends slightly while adjusting their stance.
   → *Not a squat movement*.
   **Another "shallow" candidate.** A full, controlled down-and-up cycle where the hips stop well above the knees (side view).
   → *Complete repetition* · *Needs attention* · *Insufficient squat depth*.
   **A "cancelled" candidate.** The person goes halfway down, stops, and stands up to reposition the feet.
   → *Incomplete / interrupted squat*.
5. **Front view.** A smooth, symmetric squat; knees stay over the feet.
   → *Good form* · *No observed fault*. Note: "depth not judged (front)" if relevant.

## Calibration (before the main pass)

Both annotators label the same **calibration batch** of 36 movements on their own, without talking about it. The batch has front and side views, ordinary reps, borderline and clear cases for every fault, and shallow and cancelled candidates. It uses train-split participants only.

**Each annotator gets their own workspace folder** (`moveguard-calibrationnnotator_1` or `annotator_2`) and never opens the main project, the other workspace or the adjudicator folder. A workspace holds only the tool, the 36 clips under neutral names, this guide and that annotator's labels. It has no git history, no selection key, no dataset label and no measurements.

In the workspace, run `start_annotation.ps1` and open the address it prints (annotator 1: http://127.0.0.1:8766, annotator 2: http://127.0.0.1:8767). In this blind session:
- your ID is fixed and the page refuses any other ID;
- you see only your own labels: other labels, which items others have done, and the disagreement view are all switched off;
- **every label is locked once saved**, so the original independent label is kept as it was. Check before you press Save. If you made a mistake, tell the project lead; it is discussed at calibration review, and the original stays recorded.

When both have finished, the project lead collects the labels (`annotation.calibration_workspaces collect`), restores the original IDs, and runs `annotation.calibration_report --annotators A1,A2`. The report gives Cohen's kappa for form, per-fault agreement and the disagreement list. Only after that, the adjudicator opens the selection key, which is kept in `moveguard-calibrationdjudicator_only`. Go through the disagreements together, and change this guide wherever a rule was unclear. When you agree, freeze the guide with `annotation.schema --agreed`. Calibration labels are not training data, and the main pass starts only after the calibration results have been reviewed.

**Practice clips are not for calibration.** `calibration_examples.csv` in the main project lists measurement extremes and overlaps the calibration batch, so annotators must not see it before calibration. It may be used for practice only afterwards.

## Second review and disagreements

- Every movement of the 4 held-out **test** participants, plus about 20% of the other videos (chosen by a fixed rule), is reviewed by a **second annotator**. Use *Mode → Second review (blind)*. You only see items someone else has labelled, never their labels.
- After both passes, `annotation/export.py` lists disagreements in `data/annotations/export/disagreements.csv`. A disagreement is any difference in the clip choice, the form label or any fault.
- **Resolution.** *Mode → Resolve disagreements* shows both labels next to the video. The adjudicator should ideally be a third person, or both annotators together. They watch the clip again (0.25× helps), choose the final label and must write a short resolution note.
  - Original labels are never overwritten. The decision is stored separately in `labels/adjudications.json`.
- Items waiting for their second review, or still in disagreement, get **no final label** in the export.

## Practical tips

- Watch the clip at 1× first, then at 0.25×, then step through the bottom position frame by frame.
- **Keys:**
  - `Space` plays or pauses the clip (it loops);
  - `,` and `.` step one frame back or forward;
  - `1`, `2`, `3` set the form label;
  - `Enter` saves and moves to the next item;
  - `n` and `p` go to the next or previous item.
- Take a break every 30 to 45 minutes; label quality drops with fatigue.
- Your labels are saved on every *Save* to `data/annotations/labels/<your ID>.json`. Always use the same annotator ID.
