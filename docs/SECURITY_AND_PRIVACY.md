# Security and privacy

## What is stored

| Data | Where |
|---|---|
| Camera picture | Nowhere. Analysed in the browser and dropped |
| Sound of a check-in or command | Not stored by MoveGuard. The browser's speech service may process it |
| Workouts, reports, plans, profile | On the device, and in the account when signed in |
| Voice numbers (loudness, pauses, pitch) | Only after opting in. Off by default and deletable |
| Coach questions | Sent to the AI service set up on the server. Workout numbers go along only with permission |

## Protection

- **Row level security** is on for every table. Visitors who are not signed in get nothing.
- The server takes the user's identity only from the checked sign-in token, never from the request body.
- Keys for AI, voice, SMS and the Supabase secret key are only in `backend/.env`.
- Invitation codes are stored as a hash, work once, last 7 days, and allow 10 tries an hour.
- Record views and permission changes are logged. Users cannot change the log.
- CSV cells cannot run as spreadsheet formulas.
- Two accounts on one device never see each other's data.

## The user's rights in the app

**Profile > Privacy and data:** see and change permissions, download everything as a file, delete the account. An incomplete download is not offered as complete. Deleting the account removes every row in the database and needs the word DELETE.

## Tested

Access rules were tested with real PostgreSQL rules for owner, stranger, caregiver, physiotherapist, administrator and visitor. See [TESTING_AND_DEVICE_COMPATIBILITY.md](TESTING_AND_DEVICE_COMPATIBILITY.md).

## Known limits

- Device data is not encrypted by the app. Anyone who can open the phone and browser can read it. Sign out on shared devices.
- Data already seen or downloaded by a caregiver cannot be taken back.
- Server limits are kept in memory of one process.
- No independent security test and no legal review (for example India's DPDP Act) has been done. Both are needed before handling real patients' data.
- Supabase's own settings (backups, e-mail sender, two-step sign-in for the dashboard) are the owner's job.
