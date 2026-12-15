# Caregiver and physiotherapist guide

Connected care needs accounts: see [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

## For patients: connect someone

1. Open **Profile > Care team > Invite someone**.
2. Choose caregiver or physiotherapist, and what they may see.
3. Give them the code. It works once and for 7 days.
4. When they enter it, you get a request. **Nothing is shared until you press Approve.**

You can change each permission or press **Stop sharing** at any time. Access ends at once. **Profile > Privacy and data** shows who opened your record and when.

| Permission | Shows |
|---|---|
| Workouts and totals | Exercise, date, time, reps |
| Movement details | Angles and corrections |
| Discomfort reports | What you reported |
| Exercise plans | Your plans. A physiotherapist can also write plans for you |
| Alerts | Discomfort reports also appear in their Alerts |

Check-ins, voice numbers, settings and your emergency contact are never shared.

## For caregivers

Register, choose **To support someone else**, and enter the code under **Patients**. You have Overview, Patients, Activity, Alerts and Profile. Your phone will not ring for an alert: open the app to see it.

## For physiotherapists

1. Register as above and open **Profile > Physiotherapist verification**.
2. Enter your legal name, registration body and number.
3. An administrator checks them with the registration body and approves.
4. Enter each patient's code under **Patients**.

You can write plans, approve them, and send feedback. A plan shows **Clinician reviewed by (name)** only after you approve it, and loses that label when anything in it changes.

## For administrators

Open **Overview** to see requests. **The app does not check registrations.** Look the number up with the registration body yourself before approving. You cannot approve your own request, and you cannot see patient records. **Remove role** ends a physiotherapist's access to all patients at once.

The first administrator is made in the database: see [SUPABASE_SETUP.md](SUPABASE_SETUP.md), step 6.
