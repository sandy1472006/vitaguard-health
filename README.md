# PulseCare — Smart Patient Health Monitoring Platform

PulseCare connects patients, clinicians, and administrators around wearable biometric telemetry, automated abnormal-reading detection, and real-time notifications.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide React, jsPDF
- **Backend**: Node.js, Express, WebSockets (`ws`), Zod validation
- **Database**: PostgreSQL with Drizzle ORM (`src/db/schema.ts`)
- **Authentication**:
  - Role-separated portals (`/patient/*`, `/doctor/*`, `/admin/*`)
  - Server-side `scrypt` password hashing + HMAC-SHA256 Bearer session tokens
  - Firebase Authentication (Google Sign-In) verified server-side via `firebase-admin`

## Environment Variables

See `.env.example`:
- `SESSION_SECRET` — Server-side signing key for Bearer sessions (auto-generated in dev if unset)
- `ADMIN_EMAIL` — Optional administrator email for Google Sign-In
- `ADMIN_PASSCODE` — Optional administrator passcode (if unset, `/admin/login` provides a one-time First-Run Admin Setup form)
- `WEARABLE_INGEST_KEY` — Optional fallback key for physical ESP32 hardware ingestion

## Hardware Integration (ESP32 + MAX30102)

Register a hardware device inside the Patient or Admin dashboard to receive a device-specific `X-Device-Key`, then send JSON packets to:

`POST /api/wearables/ingest`
Headers: `X-Device-ID`, `X-Device-Key`, `Content-Type: application/json`

```json
{
  "heartRate": 76,
  "spo2": 98.2,
  "bodyTemperature": 36.8,
  "systolicBp": 118,
  "diastolicBp": 76,
  "steps": 4120,
  "activityLevel": "moderate",
  "batteryLevel": 88
}
```

## Notice on Demonstration Thresholds

All alert thresholds are configurable demonstration settings and are not universal medical standards. PulseCare does not diagnose medical conditions.
