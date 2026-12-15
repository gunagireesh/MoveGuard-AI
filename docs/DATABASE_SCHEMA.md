# Database schema

Source: `supabase/migrations/`. All user tables are removed with the account through foreign keys.

| Table | Content | Who can read it |
|---|---|---|
| `profiles` | Name, age, height, weight, language, goal, role | Owner. Others only get a display name, through functions |
| `user_settings` | App settings, emergency contact | Owner |
| `user_consents` | Every yes and no, with time. Rows are only added | Owner |
| `exercise_library` | The exercise catalogue | Everyone signed in |
| `favourite_exercises` | Starred exercises | Owner |
| `workout_sessions`, `exercise_sets` | Exercise, time, reps, sets, hold, distance | Owner, and team with **Workouts and totals** |
| `exercise_session_records`, `exercise_metrics`, `movement_observations` | Angles, per-rep values, corrections | Owner, and team with **Movement details** |
| `discomfort_reports` | What the user reported | Owner, and team with **Discomfort reports** |
| `voice_checkins` | Self-reported answers, optional voice numbers | Owner only. Never shared |
| `caregiver_connections` | Invitations, permissions, status | Both people |
| `caregiver_alerts` | Discomfort alerts inside the app | Patient, and the member while allowed |
| `exercise_plans`, `plan_exercises` | Plans and their approval | Owner; physiotherapist with **Exercise plans**. Drafts stay hidden from the patient |
| `physiotherapist_feedback` | Messages to the patient | Patient and connected author |
| `notification_history` | What was sent, with the real status | Owner |
| `professional_verifications` | Physiotherapist requests | Applicant and administrators |
| `audit_log` | Who opened a record, permission changes | The person it is about |

## Rules worth knowing

- **Roles** are changed only by functions. A role sent in the sign-up form is ignored.
- **Distance** is stored only as typed by the user or measured by a device. The camera never estimates it.
- **Voice numbers** are refused by the database without an active consent.
- **Plan approval** is set only by `approve_plan`, for a verified and connected physiotherapist. Any later change to the plan or its exercises removes it.
- **Discomfort alerts** are created by the database only when both the discomfort permission and the alert permission are on.

## Functions the app calls

`save_workout`, `set_account_role`, `request_professional_verification`, `review_professional_verification`, `revoke_professional_role`, `create_invitation`, `accept_invitation`, `respond_to_connection`, `update_connection_permissions`, `end_connection`, `my_connections`, `open_patient_record`, `approve_plan`.

## Changing it later

Add a new file with a later timestamp. Do not edit a file that has been run. After changing the exercise catalogue in the app, `npm run db:seed-sql` rewrites the seed file, and a test fails when the two differ.
