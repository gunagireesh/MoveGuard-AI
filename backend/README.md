# backend/ — MoveGuard AI server (FastAPI)

Holds every secret. The browser only calls `/api/...` on its own origin (Vite proxies it here),
so API keys and SMS credentials never reach frontend code.

| Endpoint | What it does |
|---|---|
| `GET /api/health` | Says whether an AI provider and an SMS provider are configured (yes/no only). |
| `POST /api/assistant/chat` | Exercise assistant. Red-flag questions (pain, dizziness, breathing difficulty…) get a fixed safety message. Otherwise calls Claude with the structured workout numbers. 503 when no key is set (the app then uses its rule-based assistant). |
| `POST /api/contacts/verify/start` | Sends a 6-digit code by SMS to the emergency contact (only with an SMS provider). |
| `POST /api/contacts/verify/check` | Checks the code and returns a signed token for that number. |
| `POST /api/emergency/notify` | Sends the emergency SMS to a **verified** number only. The text is built on the server from fixed fields (no free text). Retries transient errors up to 3 times. Reports `accepted_by_provider` (not "delivered"), `mock_not_sent`, `failed` or `not_configured`. |

The server stores no contacts. Verification codes are kept only as salted hashes in memory for 10 minutes.
Rate limits: chat 20/min per client; codes 3/hour per number; alerts 3 per 10 min per number.

## Setup (Windows PowerShell, from `backend\`)

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env   # then edit .env; it is git-ignored
.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Configuration (`.env` or environment variables, see `.env.example`):

- `ANTHROPIC_API_KEY`: turns on the AI assistant (Claude). Model `MOVEGUARD_AI_MODEL` (default `claude-opus-5-5`), effort `MOVEGUARD_AI_EFFORT` (default `low`). Requests opt in to server-side refusal fallbacks (`fallbacks: "default"`).
- `MOVEGUARD_SMS_PROVIDER`: `none` (default), `mock` (development and tests: **never sends**, prints to the server log, codes included), or `twilio` with `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM_NUMBER` or `TWILIO_MESSAGING_SERVICE_SID`. SMS to Indian numbers also needs DLT registration with the provider.
- `MOVEGUARD_SERVER_SECRET`: signs "contact verified" tokens. If empty, a random one is created in `backend/data/server_secret` (git-ignored).

## Tests

```powershell
.venv\Scripts\python -m unittest discover -s tests -v
```

They use the mock SMS provider and a fake Claude client: no real SMS or AI call is ever made.

## Not tested

- The real Claude call (no API key was configured during development).
- The real Twilio integration (no account). Its code follows Twilio's Messages API but has never sent a message.
