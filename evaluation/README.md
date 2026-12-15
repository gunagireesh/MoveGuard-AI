# MoveGuard AI: evaluation pack (15 December 2026)

Documents for evaluators. Nothing here changes the application, and nothing has been committed or pushed.

| File | Purpose |
|---|---|
| `MoveGuard_AI_Complete_Project_Report` (.md, .docx, .pdf) | Full report: problem, features, stack, architecture, usage, limits, testing |
| `MoveGuard_AI_Demo_Guide` (.md, .docx) | 2-, 5- and 7-minute live demo steps, with setup and fallbacks |
| `MoveGuard_AI_Presentation_Script` (.md, .docx) | Spoken script, about 10 minutes |
| `MoveGuard_AI_Evaluator_QA` (.md, .docx) | 43 prepared questions and answers |
| `MoveGuard_AI_Architecture` (.md) | Diagrams and data flows |
| `MoveGuard_AI_Feature_Status` (.md) | Every feature with its evidence label |

Evidence labels: tested (automated), real-device pending, experimental, simulated, needs setup, not implemented, planned.

Notes:
- No screenshots are included. None has been captured for this pack.
- No API keys, passwords or private data are in these files. Keys stay in `backend/.env` (git-ignored) and the environment.
- The Adaption "7.3/10, Grade B" score was not found in any project file, so it is not used.
- The Adaption dataset is retrieval only. No fine-tuning has been done.
- The latest JSON fix (commit `49afb27`) is local and has not been pushed.
