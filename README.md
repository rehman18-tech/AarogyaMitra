# AarogyaMitra — Care Begins With Your Voice

> **Agentron Hackathon** · Built for the **Andhra Pradesh Health, Medical & Family Welfare Department**  
> A multilingual, voice-first AI healthcare companion for rural, elderly, and underserved communities.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Render-006958?style=flat-square)](https://aarogyamitra-agentron.onrender.com/)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Gemini Live](https://img.shields.io/badge/AI-Gemini_Live_Native_Audio-4285F4?style=flat-square&logo=google&logoColor=white)](https://ai.google.dev/)
[![PWA](https://img.shields.io/badge/PWA-Installable_%26_Offline_SOS-006958?style=flat-square)](./manifest.webmanifest)
[![Web Push](https://img.shields.io/badge/Web_Push-VAPID-C46C2B?style=flat-square)](./push-service.cjs)
[![Languages](https://img.shields.io/badge/Languages-Telugu_%7C_English_%7C_Hindi_%7C_Tenglish-143E39?style=flat-square)](#multilingual-voice-experience)

**Live Demo:** **[https://aarogyamitra-agentron.onrender.com/](https://aarogyamitra-agentron.onrender.com/)** *(Protected by a private hackathon demo access gate — fictional records only)*

---

## The Problem

Rural and elderly citizens face real barriers when accessing digital healthcare:
- **Language mismatch:** Most healthcare portals and forms are English-only, excluding Telugu and Hindi speakers.
- **Digital literacy barriers:** Multi-step menus, small buttons, and complex booking forms prevent independent use.
- **Fragmented follow-up:** Prescriptions, medicine reminders, family updates, and community health worker (ASHA) coordination live in disconnected places.
- **Unreliable connectivity:** Critical emergency numbers (`112` / `108`) should remain accessible even when internet access drops.

## Our Solution

**AarogyaMitra** makes a compassionate, real-time conversational AI agent (**Mitra**) the primary interface for the entire platform. A patient opens the app, taps **Talk to Mitra**, and speaks naturally in **Telugu, English, Hindi, or mixed Telugu-English**. Mitra listens empathetically, remembers authorized medical context, explains general supportive care within safe boundaries, confirms consequential actions, executes authorized backend tools, and keeps every connected dashboard in sync.

---

## Architecture

### System Architecture

```mermaid
flowchart LR
    U["Patient / Family / Doctor / Hospital / ASHA (Web & PWA)"]
    U -->|"HTTPS + 5s version poll"| S["Node.js server.cjs"]
    U -->|"WSS /api/live-agent"| P["live-agent-proxy.cjs"]
    P -->|"BidiGenerateContent + slidingWindow"| G["Gemini Live Native Audio (Kore)"]
    P --> T["live-tools.cjs (38 AI Tools)"]
    T --> DB["Atomic JSON Persistence (data/)"]
    S --> ASHA["asha-service.cjs"]
    S --> MEM["health-memory.cjs"]
    S --> PUSH["push-service.cjs (VAPID Web Push)"]
    PUSH --> SW["sw.js (Audible OS Notifications)"]
    SW --> U
    S --> DB
```

### Safe Action & Confirmation Workflow

```mermaid
sequenceDiagram
    participant P as Patient (Voice)
    participant M as Gemini Live (Mitra)
    participant B as Backend Tool Layer
    participant D as Dashboards & Web Push

    P->>M: Natural request (TE / EN / HI / Tenglish)
    M->>B: Lookup real slots / history / ASHA availability
    B-->>M: Verified database results
    M-->>P: Read back ONE concrete proposal & ask confirmation
    P->>M: Explicit confirmation ("అవును అండి" / "Yes please")
    M->>B: Execute tool with confirmed=true
    B-->>M: Persisted token / request ID / reminder
    B->>D: Sync state + send localized Web Push event
    M-->>P: Speak confirmed result (never fabricated)
```

---

## Key Capabilities

### Multilingual Voice Experience
- Powered by **Gemini Live Native Audio** (`gemini-2.5-flash-native-audio-latest`, voice `Kore`).
- **`contextWindowCompression: { slidingWindow: {} }`** prevents long-conversation slowdown and context bleed (tested across 25 consecutive turns in a single session with **0 reconnects**).
- **Independent display & spoken languages:** Website UI language never overrides the patient's spoken language.
- **Strict per-turn language consistency:** Pure Telugu → Andhra Pradesh Telugu; Pure English → English; Pure Hindi → Hindi; Mixed Telugu-English → clear English by default unless Telugu is requested.
- Unobtrusive **`Auto | తెలుగు | English | हिन्दी`** chips inside the voice popup.
- Sustained 3-frame barge-in protection, server-synced `turn_sync`, explicit `AudioBufferSourceNode` cleanup, and automatic `AudioContext` resume for mobile browsers.

### Personalized Health Memory
- Strictly separates **clinician-verified records**, **patient-reported symptoms**, and **AI summaries awaiting clinician review** — each tagged with source, author, timestamp, and verification status.
- Includes three isolated fictional demo patients: **`AM-2048` (Lakshmi Devi)**, **`AM-2050` (Ramesh Babu)**, and **`AM-2051` (Sita Kumari)**.
- Switching patients closes the active voice session, clears pending context, and enforces strict server-side data isolation.

### Prescription Extraction & Automatic Medication Scheduling
- Upload a prescription image (doctor or patient) to **`POST /api/read-plan`** powered by Gemini Vision OCR.
- Extracts medicine name, dose, timing, and duration into a clinician review queue (**never guesses unclear handwriting or missing fields**).
- Upon clinician approval, **automatically generates recurring IST medicine reminders** (e.g., Medicine A at `8:00 AM & 8:00 PM` for 5 days + Medicine B at `2:00 PM` for 3 days = **3 recurring schedules, 13 dose occurrences**).
- Accessible **Visual Medicine Schedule** with sun/moon icons, `Taken` / `Listen` / `Remind later` / `Need help`, duplicate-safe acknowledgements, and explicit safety guidance (*unacknowledged reminders are never treated as missed doses*).

### Appointment Booking, Rescheduling & Cancellation
- Recommends **one suitable open slot first** (reading back doctor, clinic, date, time, and fee) instead of overwhelming elderly users.
- Executes real bookings after explicit confirmation, persists tokens in the hospital & doctor views, and supports safe **rescheduling** (preserving the original booking if the new slot fails) and **cancellation** (releasing the slot immediately).

### ASHA Worker Assistance & Status Tracking
- Dedicated **`#asha`** portal with fictional Andhra Pradesh worker profiles (**Padma Rani**, **Lakshmi Narasamma**, **Sujatha Devi**).
- Server-side worker scoping (**`403`** cross-worker edit protection, **`409`** unavailable-worker accept guard), decline & reassignment, and validated lifecycle:  
  `REQUESTED` → `ACCEPTED` → `ON_THE_WAY` → `ARRIVED` → `COMPLETED` (plus `DECLINED`, `CANCELLED`, `UNAVAILABLE`).
- Accurate status announcements: `ACCEPTED` explicitly states travel has not yet been confirmed.

### Background Web Push (VAPID) & PWA
- Standards-based **`web-push`** with VAPID keys kept strictly in server environment variables.
- Connected to **9 backend events** (booking via Live & UI, cancellation, rescheduling, 30-min approaching reminder, recurring IST medicine doses, prescription approval, ASHA accepted/on-the-way/cancelled, and follow-up reminders) with deduplication tags and localized English/Telugu/Hindi templates.
- Silent subscription restoration on page reload scoped to the active patient.
- Installable **PWA** (`manifest.webmanifest`, 192/512/maskable icons, static-only `sw.js` that **never caches `/api/*` or patient data**), plus trilingual **`/offline.html`** with direct `tel:112` and `tel:108` emergency links.

---

## All 38 AI Tools

| Category | Tools |
|---|---|
| **Hospitals, Doctors & Appointments (8)** | `find_hospitals`, `find_doctors`, `check_available_slots`, `list_upcoming_appointments`, `book_appointment`, `reschedule_appointment`, `cancel_appointment`, `get_patient_profile` |
| **Health Memory & Records (9)** | `get_patient_health_summary`, `get_medical_history`, `get_authorized_medical_history`, `get_previous_consultations`, `get_documented_allergies`, `get_upcoming_followups`, `record_patient_reported_symptom`, `create_followup_reminder`, `get_active_prescriptions` |
| **Prescriptions & Medicine Reminders (9)** | `get_verified_prescriptions`, `schedule_reminder`, `list_medication_reminders`, `create_medication_reminder`, `update_medication_reminder`, `pause_medication_reminder`, `delete_medication_reminder`, `acknowledge_medication`, `open_prescription_upload` |
| **ASHA Community Assistance (7)** | `get_assigned_asha_worker`, `check_asha_availability`, `request_asha_assistance`, `get_active_asha_requests`, `get_asha_request_status`, `schedule_asha_home_visit`, `cancel_asha_request` |
| **Family, Emergency & Navigation (5)** | `get_authorized_nearby_contacts`, `notify_authorized_family`, `create_emergency_request`, `navigate_website` *(plus internal UI action routing)* |

> Total registered function declarations in Gemini Live setup: **38** (11 core server tools + 27 live extensions in `live-tools.cjs`).

---

## Six Interconnected Interfaces

| Route | Interface | Purpose |
|---|---|---|
| `#patient` | **Patient Portal** | Warm voice-first homepage, Talk to Mitra popup, Today's plan, Visual Medicines, ASHA status tracker, Health Memory timeline |
| `#hospital` | **Hospital Desk** | Appointment desk, multi-doctor slot grid, patient directory, registration |
| `#doctor` | **Doctor Workspace** | Patient queue, chart, allergies, upcoming vs historical bookings, prescription verification, AI summary review |
| `#care` | **Family View** | Emergency & ASHA status, recent care activity, next appointment, medicine acknowledgements (no full medical records by default) |
| `#asha` | **ASHA Worker Portal** | Scoped priority queue, availability toggle, accept/decline/reassign, visit history, limited authorized patient view |
| `#phone` | **Keypad Phone Demo** | Simulated feature-phone interface for one-way reminders and DTMF shortcuts |

---

## Technology Stack

- **Backend:** Node.js 22+ (`http`, native global `WebSocket`, atomic JSON persistence, `web-push`)
- **AI & Voice:** Gemini Live Native Audio (`gemini-2.5-flash-native-audio-latest`, voice `Kore`), `gemini-2.5-flash` reasoning & Vision OCR, 172 bundled fallback MP3 clips
- **Frontend:** Vanilla HTML/CSS/JS, responsive mobile-first design, Progressive Web App (`manifest.webmanifest`, `sw.js`, `offline.html`)
- **Hosting:** Render Node.js Web Service (`npm ci --omit=dev`, `node server.cjs`, `/api/health`)

---

## Installation & Configuration

```bash
git clone https://github.com/rehman18-tech/AarogyaMitra.git
cd AarogyaMitra
npm ci --omit=dev
cp .env.example .env
# Edit .env privately and add your own GEMINI_API_KEY
node server.cjs
```

### Environment Variables
| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | **Yes** | Powers Gemini Live native audio, reasoning, Vision OCR, transcription, and cloud TTS |
| `GEMINI_MODEL` | No | Defaults to `gemini-2.5-flash` |
| `DEMO_ACCESS_CODE` | Recommended (cloud) | Enables the rate-limited `HttpOnly` cookie access gate (`demo-gate.cjs`) |
| `VAPID_PUBLIC_KEY` | Optional (Web Push) | Public VAPID key generated via `npx web-push generate-vapid-keys` |
| `VAPID_PRIVATE_KEY` | Optional (Web Push) | Private VAPID key (keep strictly server-side; never commit) |
| `VAPID_SUBJECT` | Optional (Web Push) | Contact URI (e.g., `mailto:demo@arogyamitra.local`) |
| `NODE_VERSION` | Render | Set to `22` |

### Tests
```bash
node check-care.cjs
node check-clips.cjs
```

---

## Social Impact & Future Scope

**Intended beneficiaries:** Elderly citizens, Telugu/Hindi-speaking rural patients, caregivers coordinating care from afar, primary health centre desks, and community ASHA workers.

**Future scope:** Real clinician authentication and RBAC, encrypted persistent PostgreSQL storage, official SMS/WhatsApp Business delivery, external push scheduling independent of host sleep, and verified ABDM/PHR interoperability.

---

## Honest Limitations & Simulated Features

- All patient, doctor, clinic, and ASHA worker profiles are **fictional demonstration records** — never use real patient data in this repository.
- Family notifications, ASHA requests, and keypad phone calls are **local demo simulations**; no real SMS, WhatsApp messages, or government dispatch occur.
- `tel:112` and `tel:108` open the device dialer directly; emergency access never depends on AI or internet availability.
- On **Render Free**, the filesystem is ephemeral (`data/*.json` resets and cleanly re-seeds on restarts/redeploys), and the service sleeps after ~15 minutes of inactivity.
- Mitra **never diagnoses diseases**, **never prescribes medications**, **never changes clinician dosages**, and **never claims unverified actions succeeded**.
