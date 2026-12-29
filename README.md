# AarogyaMitra

A multilingual, voice-first AI healthcare companion for rural and underserved communities — built for the **Agentron Hackathon**.

## Problem Statement
Elderly and rural patients often struggle with English-only healthcare websites, complex forms, and limited digital literacy. Managing appointments, prescriptions, medicine schedules, family updates, and community health worker support should work through a natural conversation in their own language.

## Solution
**AarogyaMitra** puts a compassionate, real-time Gemini Live voice agent (**Mitra**) at the center of a complete healthcare platform. Patients speak naturally in **Telugu, English, Hindi, or mixed Telugu-English**, and Mitra understands their context, checks Health Memory, recommends appropriate options, confirms consequential actions, and updates the live dashboards.

## Key Features
- **Gemini Live Native Audio Voice Agent** (`gemini-2.5-flash-native-audio-latest`, voice `Kore`) with WebSocket streaming, adaptive noise-floor VAD, 3-frame sustained barge-in protection, and server-synced `turn_sync`.
- **31 Live AI Tools** for finding hospitals/doctors, checking slots, booking/rescheduling/cancelling appointments, retrieving Health Memory & verified prescriptions, medicine reminders, family updates, ASHA requests, and emergency assistance.
- **Persistent Health Memory** strictly isolating clinician-verified records, patient-reported symptoms, and AI-generated summaries awaiting review (`AM-2048` Lakshmi Devi, `AM-2050` Ramesh Babu, `AM-2051` Sita Kumari — all fictional demo data).
- **ASHA Worker Portal (`#asha`)** with server-side worker scoping, availability toggling, `403` cross-worker edit protection, `409` unavailable-worker accept guard, decline & reassignment, and full lifecycle (`REQUESTED` → `ACCEPTED` → `ON_THE_WAY` → `ARRIVED` → `COMPLETED`).
- **Visual Medicine Assistant & CareKit** with sun/moon visual schedules, prescription upload/review flow, duplicate-safe acknowledgements, and honest safety notes (*unacknowledged reminders are never treated as missed doses*).
- **Installable PWA** with `manifest.webmanifest`, branded 192/512/maskable icons, static-only service worker (`sw.js`, never caches `/api/*` or patient data), and trilingual `/offline.html` emergency page (`112` / `108`).
- **Connection Stability** using lightweight 5-second `/api/state-version` polling + `BroadcastChannel` (zero persistent HTTP/1.1 SSE connection exhaustion).

## Architecture

```mermaid
flowchart LR
    U["Patient / Family / ASHA / Doctor (Browser & PWA)"] -->|"HTTP/HTTPS + 5s version poll"| S["Node.js server.cjs"]
    U -->|"WS / WSS /api/live-agent"| P["live-agent-proxy.cjs"]
    P -->|"BidiGenerateContent"| G["Gemini Live Native Audio"]
    P --> T["live-tools.cjs (31 tools)"]
    T --> D["state.json / health-memory.json / asha.json"]
    S --> D
    S --> A["asha-service.cjs"]
    S --> M["health-memory.cjs"]
    S --> SW["sw.js + offline.html (static only)"]
```

## Dashboards (6 Views)
| Route | View |
|---|---|
| `#patient` | Patient homepage, Talk to Mitra popup, visual medicines, ASHA tracker, Health Memory timeline |
| `#hospital` | Appointment desk, slot grid for Dr. Ananya Rao & Dr. Suresh Kumar, patient directory |
| `#doctor` | Patient queue, chart, upcoming vs historical bookings, prescription verification, AI summary review |
| `#care` | Family dashboard: Emergency/ASHA status, recent care activity, next appointment, medicine acknowledgements |
| `#asha` | ASHA worker portal: scoped priority queue, availability toggle, visit history, assigned patients |
| `#phone` | Keypad feature-phone simulation (one-way reminders, DTMF shortcuts) |

## Technology Stack
- **Backend:** Node.js built-in `http`, WebSocket relay, zero-dependency atomic JSON persistence
- **AI & Voice:** Gemini Live Native Audio (`gemini-2.5-flash-native-audio-latest`), `gemini-2.5-flash` reasoning, optional local Piper TTS fallback (excluded from Git)
- **Frontend:** Vanilla HTML/CSS/JS, Progressive Web App (`manifest.webmanifest`, `sw.js`, `offline.html`)

## Installation & Setup
```bash
cp .env.example .env
# Edit .env privately and add your own GEMINI_API_KEY
node server.cjs
```
Open `http://127.0.0.1:8137/`. On first start, the server automatically creates fictional seed records in `data/` (`AM-2048`, `AM-2050`, `AM-2051`) and open slots for today and tomorrow (IST).

### Optional Multi-Device Demo Access Gate
`demo-gate.cjs` provides a rate-limited, `HttpOnly` cookie access gate for temporary HTTPS demos (code stored privately in `.demo-code`, never committed to Git).

## Supported Languages
- **English**, **Telugu (`తెలుగు`)**, **Hindi (`हिन्दी`)**, and mixed **Telugu-English (`Tenglish`)**.
- Website display language is independent of spoken conversation language.

## Verification & Tests
```bash
node check-care.cjs
node check-clips.cjs
```

## Simulated Features & Limitations
- All patient, doctor, clinic, and ASHA worker profiles are **fictional demonstration data**.
- Family notifications, ASHA requests, and keypad phone calls are **local demo simulations** — no real SMS, WhatsApp, or government dispatch is performed.
- `tel:112` and `tel:108` open the device dialer directly; emergency access never depends on AI or network availability.

## Privacy & Medical Safety
- Mitra **never diagnoses diseases**, **never prescribes medicines**, **never changes clinician dosages**, and **never claims unverified actions succeeded**.
- Keep `.env` and `.demo-code` strictly private. Do not store real patient data in this repository.

## Future Development
- Real clinician authentication & RBAC, encrypted database storage, official SMS/WhatsApp Business notifications, and verified ABDM/PHR interoperability.
