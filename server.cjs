const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Load local .env automatically (zero dependencies; never log secret values)
(function loadEnvFile() {
  try {
    const envPath = path.join(__dirname, '.env');
    if (!fs.existsSync(envPath)) return;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!Object.hasOwn(process.env, key) && val) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore .env read errors safely
  }
})();

const PORT = Number(process.env.PORT || 8137);
const HOST = process.env.HOST || (process.env.RENDER || process.env.PORT ? '0.0.0.0' : '127.0.0.1');
const DEMO_GATE_ON = Boolean(process.env.DEMO_ACCESS_CODE || process.env.RENDER || process.env.ENABLE_DEMO_GATE === 'true');
const demoGate = DEMO_GATE_ON ? require('./demo-gate.cjs') : null;
const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
let assistantRetryAt=0
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const MIME = {
  '/phrases.js':'text/javascript; charset=utf-8',
  '/companion.js':'text/javascript; charset=utf-8',
  '/index.html': 'text/html; charset=utf-8',
  '/telugu.html': 'text/html; charset=utf-8',
  '/voice-check.html': 'text/html; charset=utf-8',
  '/style.css': 'text/css; charset=utf-8',
  '/care-ui.js': 'text/javascript; charset=utf-8',
  '/app.js': 'text/javascript; charset=utf-8',
  '/live-popup.js': 'text/javascript; charset=utf-8',
  '/health-ui.js': 'text/javascript; charset=utf-8',
  '/asha-ui.js': 'text/javascript; charset=utf-8',
  '/pwa.js': 'text/javascript; charset=utf-8',
  '/sw.js': 'text/javascript; charset=utf-8',
  '/offline.html': 'text/html; charset=utf-8',
  '/manifest.webmanifest': 'application/manifest+json; charset=utf-8',
  '/icons/icon-192.png': 'image/png',
  '/icons/icon-512.png': 'image/png',
  '/icons/icon-maskable-512.png': 'image/png',
  '/icons/apple-touch-icon.png': 'image/png',
  '/art.js': 'text/javascript; charset=utf-8',
  '/qr.js': 'text/javascript; charset=utf-8',
  '/mitra-voice.js': 'text/javascript; charset=utf-8',
  '/voice-turn.js': 'text/javascript; charset=utf-8',
  '/play-turn.js': 'text/javascript; charset=utf-8',
  '/views.js': 'text/javascript; charset=utf-8',
  '/lakshmi.png': 'image/png',
};

for(const name of fs.readdirSync(path.join(__dirname,'audio'))){
  if(/^[a-zA-Z0-9-]+[.]mp3$/.test(name)) MIME['/audio/'+name]='audio/mpeg'
}
function istDate(offsetDays = 0, baseMs = Date.now()) {
  return new Date(baseMs + 19800000 + 86400000 * offsetDays).toISOString().slice(0, 10);
}

function nowIso() {
  return new Date().toISOString();
}

function uid(prefix = 'id') {
  return prefix + '-' + crypto.randomBytes(5).toString('hex');
}

function normalizeName(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function timeToMinutes(t) {
  const m = String(t || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return 9999;
  let hh = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') hh += 12;
  return hh * 60 + Number(m[2]);
}

function freshState() {
  const today = istDate(0);
  const tomorrow = istDate(1);
  const dayAfter = istDate(3);
  const seededAt = nowIso();
  return {
    version: 1,
    clockOffsetMinutes: 0,
    nextToken: 12,
    nextPatientNum: 2049,
    idempotencyKeys: {},
    clinics: [
      { id: 'clinic-1', name: 'Mitra Clinic, Guntur', city: 'Guntur' },
      { id: 'clinic-2', name: 'Sri Padmavathi Clinic, Vijayawada', city: 'Vijayawada' },
    ],
    doctors: [
      { id: 'doc-1', name: 'Dr. Ananya Rao', specialty: 'General physician', room: 'Room 1', clinicId: 'clinic-1' },
      { id: 'doc-2', name: 'Dr. Suresh Kumar', specialty: 'Senior care', room: 'Room 2', clinicId: 'clinic-1' },
    ],
    patients: [
      {
        id: 'AM-2048',
        name: 'Lakshmi Devi',
        age: 68,
        ageApprox: false,
        locality: 'Brodipet, Guntur',
        language: 'te',
        contactPreference: 'keypad',
        phoneLabel: 'Demo keypad line (simulated)',
        caregiver: { name: 'Ravi Devi', relation: 'Son', consented: true, id: 'cg-ravi' },
        allergies: ['Penicillin (rash — fictional demo)'],
        createdAt: seededAt,
        duplicateOf: null,
        clinicId: 'clinic-1',
      },
    ],
    slots: [
      { id: `slot-${today}-d1-0900`, date: today, time: '9:00 AM', doctorId: 'doc-1', blocked: false, fee: 'Free demo visit' },
      { id: `slot-${today}-d1-1030`, date: today, time: '10:30 AM', doctorId: 'doc-1', blocked: false, fee: 'Free demo visit' },
      { id: `slot-${today}-d1-1100`, date: today, time: '11:00 AM', doctorId: 'doc-1', blocked: true, blockReason: 'Walk-in buffer', fee: 'Free demo visit' },
      { id: `slot-${today}-d2-1000`, date: today, time: '10:00 AM', doctorId: 'doc-2', blocked: false, fee: 'Free demo visit' },
      { id: `slot-${tomorrow}-d1-0900`, date: tomorrow, time: '9:00 AM', doctorId: 'doc-1', blocked: false, fee: 'Free demo visit' },
      { id: `slot-${tomorrow}-d1-1030`, date: tomorrow, time: '10:30 AM', doctorId: 'doc-1', blocked: false, fee: 'Free demo visit' },
      { id: `slot-${tomorrow}-d1-1100`, date: tomorrow, time: '11:00 AM', doctorId: 'doc-1', blocked: false, fee: 'Free demo visit' },
      { id: `slot-${tomorrow}-d2-0930`, date: tomorrow, time: '9:30 AM', doctorId: 'doc-2', blocked: false, fee: 'Free demo visit' },
      { id: `slot-${tomorrow}-d2-1030`, date: tomorrow, time: '10:30 AM', doctorId: 'doc-2', blocked: false, fee: 'Free demo visit' },
      { id: `slot-${dayAfter}-d1-1000`, date: dayAfter, time: '10:00 AM', doctorId: 'doc-1', blocked: false, fee: 'Free demo visit' },
    ],
    bookings: [
      {
        id: 'bk-seed-8',
        patientId: 'AM-2048',
        patientName: 'Lakshmi Devi',
        doctorId: 'doc-1',
        doctorName: 'Dr. Ananya Rao',
        clinicId: 'clinic-1',
        clinicName: 'Mitra Clinic, Guntur',
        slotId: `slot-${dayAfter}-d1-1000`,
        date: dayAfter,
        time: '10:00 AM',
        token: 8,
        fee: 'Free demo visit',
        source: 'seeded',
        status: 'confirmed', // confirmed | checked_in | cancelled
        createdAt: seededAt,
        updatedAt: seededAt,
        highlightUntil: 0,
      },
    ],
    reminders: [
      {
        id: 'rem-seed-1',
        patientId: 'AM-2048',
        type: 'medicine',
        prescriptionId: 'rx-seed-1',
        prescriptionVersion: 1,
        label: 'Morning medicines',
        date: tomorrow,
        time: '8:00 AM',
        message: 'Hello Lakshmi. This is your scheduled morning medicine reminder (Medicine A). Please follow your doctor’s instructions.',
        status: 'active', // active | paused | cancelled | completed
        source: 'clinician_verified',
        createdAt: seededAt,
      },
      {
        id: 'rem-seed-2',
        patientId: 'AM-2048',
        type: 'medicine',
        prescriptionId: 'rx-seed-1',
        prescriptionVersion: 1,
        label: 'Evening medicines',
        date: tomorrow,
        time: '8:00 PM',
        message: 'Hello Lakshmi. This is your scheduled evening medicine reminder (Medicine A). Please follow your doctor’s instructions.',
        status: 'active',
        source: 'clinician_verified',
        createdAt: seededAt,
      },
    ],
    prescriptions: [
      {
        id: 'rx-seed-1',
        version: 1,
        patientId: 'AM-2048',
        clinicId: 'clinic-1',
        clinicName: 'Mitra Clinic, Guntur',
        author: 'Dr. Ananya Rao',
        date: today,
        status: 'active', // active | pending_review | discontinued | superseded
        source: 'clinician_entry',
        extractionLabel: null,
        notes: 'Illustrative demo plan only. No real medical instructions.',
        items: [
          {
            medicine: 'Medicine A (fictional demo)',
            dose: '1 tablet',
            timing: '8:00 AM & 8:00 PM',
            duration: '5 days',
            reminderText: 'Take Medicine A as verified by your doctor.',
            unclear: false,
          },
        ],
        createdAt: seededAt,
        verifiedAt: seededAt,
        verifiedBy: 'Dr. Ananya Rao',
        history: [],
      },
    ],
    externalRecords: [
      {
        id: 'ext-rec-1',
        patientId: 'AM-2048',
        clinicId: 'clinic-2',
        clinicName: 'Sri Padmavathi Clinic, Vijayawada',
        author: 'Dr. K. Prasad',
        date: istDate(-18),
        version: 1,
        type: 'visit_summary',
        title: 'Routine follow-up summary (fictional)',
        body: 'General check-up completed. No acute concerns recorded in this fictional transfer fixture.',
      },
      {
        id: 'ext-rec-2',
        patientId: 'AM-2048',
        clinicId: 'clinic-2',
        clinicName: 'Sri Padmavathi Clinic, Vijayawada',
        author: 'Dr. K. Prasad',
        date: istDate(-18),
        version: 1,
        type: 'allergy_note',
        title: 'Allergy note (fictional)',
        body: 'Reported rash after Penicillin (fictional demo entry).',
      },
    ],
    consents: [],
    accessLog: [],
    alerts: [],
    familyUpdates: [
      {
        id: 'fu-seed-1',
        patientId: 'AM-2048',
        caregiverName: 'Ravi Devi',
        kind: 'visit_scheduled',
        text: 'Next visit scheduled with Dr. Ananya Rao on ' + dayAfter + ' at 10:00 AM (Token #8).',
        createdAt: seededAt,
      },
    ],
    phoneEvents: [],
    activityLog: [
      {
        id: uid('act'),
        ts: seededAt,
        mode: 'guided',
        category: 'system',
        message: 'Local demo initialized with fictional seeded records.',
      },
    ],
  };
}

let state;
const sseClients = new Set();

function ensureCanonicalDemoPatients() {
  if (!Array.isArray(state.patients)) state.patients = [];
  const canonical = [
    {
      id: 'AM-2048',
      name: 'Lakshmi Devi',
      age: 68,
      ageApprox: false,
      locality: 'Guntur',
      language: 'te',
      contactPreference: 'keypad',
      caregiver: { name: 'Ravi Devi', relation: 'Son', consented: true },
      allergies: ['Penicillin (fictional demo)'],
    },
    {
      id: 'AM-2050',
      name: 'Ramesh Babu',
      age: 54,
      ageApprox: false,
      locality: 'Tenali',
      language: 'te',
      contactPreference: 'smartphone',
      caregiver: { name: 'Kavitha Devi', relation: 'Wife', consented: true },
      allergies: [],
    },
    {
      id: 'AM-2051',
      name: 'Sita Kumari',
      age: 42,
      ageApprox: false,
      locality: 'Guntur',
      language: 'en',
      contactPreference: 'smartphone',
      caregiver: null,
      allergies: [],
    },
  ];
  let added = false;
  for (const pt of canonical) {
    if (!state.patients.some((p) => p.id === pt.id)) {
      state.patients.push({ ...pt, createdAt: nowIso(), source: 'canonical_demo_migration' });
      added = true;
    }
  }
  // Ensure istToday and istTomorrow always have open demo slots (never touches existing bookings!)
  if (!Array.isArray(state.slots)) state.slots = [];
  for (const d of [istDate(0), istDate(1)]) {
    if (!state.slots.some((s) => s.date === d)) {
      state.slots.push(
        { id: `auto-${d}-d1-0900`, date: d, time: '9:00 AM', doctorId: 'doc-1', clinicId: 'clinic-1', blocked: false, fee: 'Free demo visit' },
        { id: `auto-${d}-d1-1030`, date: d, time: '10:30 AM', doctorId: 'doc-1', clinicId: 'clinic-1', blocked: false, fee: 'Free demo visit' },
        { id: `auto-${d}-d1-1100`, date: d, time: '11:00 AM', doctorId: 'doc-1', clinicId: 'clinic-1', blocked: false, fee: 'Free demo visit' },
        { id: `auto-${d}-d2-0930`, date: d, time: '9:30 AM', doctorId: 'doc-2', clinicId: 'clinic-1', blocked: false, fee: 'Free demo visit' },
        { id: `auto-${d}-d2-1030`, date: d, time: '10:30 AM', doctorId: 'doc-2', clinicId: 'clinic-1', blocked: false, fee: 'Free demo visit' },
      );
      added = true;
    }
  }
  return added;
}

function loadState() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.slots)) {
        state = parsed;
        if (ensureCanonicalDemoPatients()) persistState();
        return;
      }
    }
  } catch (err) {
    console.warn('Could not load saved state, using fresh demo state:', err.message);
  }
  state = freshState();
  ensureCanonicalDemoPatients();
  persistState();
}

function persistState() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, STATE_FILE);
}

function addActivity(message, mode = 'guided', category = 'action') {
  state.activityLog.unshift({
    id: uid('act'),
    ts: nowIso(),
    mode,
    category,
    message,
  });
  if (state.activityLog.length > 80) state.activityLog.length = 80;
}

function publicState() {
  const { idempotencyKeys, externalRecords, ...safe } = state;
  return {
    ...safe,
    serverInfo: {
      geminiConfigured: Boolean(GEMINI_KEY),
      geminiModel: GEMINI_KEY ? GEMINI_MODEL : null,
      mode: GEMINI_KEY ? 'hybrid' : 'guided',
      demoClockIso: new Date(Date.now() + state.clockOffsetMinutes * 60000).toISOString(),
      istToday: istDate(0),
      istTomorrow: istDate(1),
    },
  };
}

function broadcast(eventType = 'state') {
  const payload = `event: ${eventType}\ndata: ${JSON.stringify({ version: state.version, state: publicState() })}\n\n`;
  for (const res of Array.from(sseClients)) {
    if (res.writableEnded || res.destroyed) {
      sseClients.delete(res);
      continue;
    }
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
      try { res.end(); } catch {}
    }
  }
}

setInterval(()=>{
  if(require('./care-service.cjs').due(state,uid))commit();
  // Fire due one-time, recurring IST medicine doses, approaching appointments (30m), and due follow-ups while awake.
  try {
    const now = Date.now();
    const today = istDate(0);
    const istNow = new Date(now + 19800000);
    const nowMin = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
    const ps = require('./push-service.cjs');

    // 1. One-time reminders (dueAtMs) & recurring medicine schedules (IST date/time/days)
    for (const r of (state.reminders || [])) {
      if (r.status !== 'active') continue;
      if (r.dueAtMs && now >= r.dueAtMs && !r.pushSentAt) {
        r.pushSentAt = nowIso();
        ps.sendEvent(r.patientId || 'AM-2048', 'medicine_due', { occurrenceId: r.id }).catch(() => {});
        persistState();
        continue;
      }
      if (r.type === 'medicine' && r.time && r.date) {
        const dayDiff = Math.floor((Date.parse(today) - Date.parse(r.date)) / 86400000);
        if (dayDiff < 0) continue;
        if (r.days && dayDiff >= r.days) continue;
        const rMin = timeToMinutes(r.time);
        if (rMin < 9999 && nowMin - rMin >= 0 && nowMin - rMin < 5) {
          ps.sendEvent(r.patientId || 'AM-2048', 'medicine_due', { occurrenceId: `${r.id}-${today}-${r.time}` }).catch(() => {});
        }
      }
    }

    // 2. Upcoming appointment approaching (~30 min before)
    for (const b of (state.bookings || [])) {
      if (b.status !== 'confirmed' || b.date !== today || !b.time) continue;
      const bMin = timeToMinutes(b.time);
      const diff = bMin - nowMin;
      if (diff >= 25 && diff <= 35) {
        ps.sendEvent(b.patientId || 'AM-2048', 'appointment_approaching', { occurrenceId: `${b.id}-30m` }).catch(() => {});
      }
    }

    // 3. Due follow-up reminders from Health Memory
    const hm = require('./health-memory.cjs');
    for (const pid of hm.listPatientIds()) {
      const p = hm.getPatient(pid);
      for (const f of (p?.followUps || [])) {
        if (f.status === 'Due' || f.status === 'Overdue') {
          ps.sendEvent(pid, 'followup_due', { occurrenceId: `fu-${f.id}-${today}` }).catch(() => {});
        }
      }
    }
  } catch {}
},15000).unref()
function commit(eventType = 'state') {
  state.version = (state.version || 0) + 1;
  persistState();
  broadcast(eventType);
}

function json(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 2_000_000) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function findAvailableSlots(date, doctorId) {
  const bookedSlotIds = new Set(
    state.bookings.filter((b) => b.status !== 'cancelled').map((b) => b.slotId)
  );
  return state.slots
    .filter((s) => (!date || s.date === date) && (!doctorId || s.doctorId === doctorId) && !s.blocked && !bookedSlotIds.has(s.id))
    .sort((a, b) => a.date.localeCompare(b.date) || timeToMinutes(a.time) - timeToMinutes(b.time));
}

function createBookingAtomic(payload) {
  const {
    slotId,
    date,
    time,
    doctorId = 'doc-1',
    patientId = 'AM-2048',
    replaceExisting = true,
    idempotencyKey,
    source = 'guided',
    remindAt,
    remindDate,
    notifyFamily = false,
  } = payload;

  if (idempotencyKey && state.idempotencyKeys[idempotencyKey]) {
    return { status: 200, body: { ...state.idempotencyKeys[idempotencyKey], deduplicated: true } };
  }

  const patient = state.patients.find((p) => p.id === patientId);
  if (!patient) return { status: 404, body: { error: 'Patient not found in demo directory.' } };

  let slot = slotId
    ? state.slots.find((s) => s.id === slotId)
    : state.slots.find((s) => s.date === date && s.time === time && s.doctorId === doctorId);

  if (!slot) {
    return {
      status: 404,
      body: {
        error: 'Requested slot does not exist.',
        availableSlots: findAvailableSlots(date || istDate(1), doctorId),
      },
    };
  }

  if (slot.blocked) {
    addActivity(`Booking rejected: slot ${slot.date} ${slot.time} is blocked.`, source, 'conflict');
    commit();
    return {
      status: 409,
      body: {
        error: `Slot ${slot.time} is blocked (${slot.blockReason || 'unavailable'}). Please choose another time.`,
        code: 'SLOT_BLOCKED',
        availableSlots: findAvailableSlots(slot.date, slot.doctorId),
      },
    };
  }

  if (payload.expectedVisitIds && JSON.stringify(state.bookings.filter(b=>b.patientId===patientId && b.status==='confirmed').map(b=>b.id))!==JSON.stringify(payload.expectedVisitIds)){
    return {status:409,body:{error:'Previous visit changed. Check again.'}}
  }
  const existingSlotBooking = state.bookings.find((b) => b.slotId === slot.id && b.status !== 'cancelled');
  if (existingSlotBooking) {
    addActivity(`Slot conflict: ${slot.date} ${slot.time} already booked (#${existingSlotBooking.token}).`, source, 'conflict');
    commit();
    return {
      status: 409,
      body: {
        error: `Slot ${slot.time} was just taken (Token #${existingSlotBooking.token}). Please choose a fresh slot.`,
        code: 'SLOT_TAKEN',
        availableSlots: findAvailableSlots(slot.date, slot.doctorId),
      },
    };
  }

  const doctor = state.doctors.find((d) => d.id === slot.doctorId) || state.doctors[0];
  const clinic = state.clinics.find((c) => c.id === doctor.clinicId) || state.clinics[0];

  // Replace previous confirmed visit atomically if requested
  if (replaceExisting) {
    for (const b of state.bookings) {
      if (b.patientId === patient.id && b.status === 'confirmed') {
        b.status = 'cancelled';
        b.cancelReason = 'Replaced by new booking';
        b.updatedAt = nowIso();
      }
    }
  }

  const token = state.nextToken++;
  const booking = {
    id: uid('bk'),
    patientId: patient.id,
    patientName: patient.name,
    doctorId: doctor.id,
    doctorName: doctor.name,
    clinicId: clinic.id,
    clinicName: clinic.name,
    slotId: slot.id,
    date: slot.date,
    time: slot.time,
    token,
    fee: slot.fee || 'Free demo visit',
    source,
    status: 'confirmed',
    createdAt: nowIso(),
    updatedAt: nowIso(),
    highlightUntil: Date.now() + 8000,
  };
  state.bookings.unshift(booking);
  addActivity(`Booking confirmed: ${patient.name} · ${slot.date} ${slot.time} · Token #${token}.`, source, 'booking');
  require('./push-service.cjs').sendEvent(patient.id, 'appointment_confirmed', {
    occurrenceId: booking.id,
    lang: payload.lang || patient.language || 'en',
  }).catch(() => {});

  let reminder = null;
  if (remindAt) {
    const rDate = remindDate || slot.date;
    reminder = {
      id: uid('rem'),
      patientId: patient.id,
      type: 'appointment',
      bookingId: booking.id,
      label: `Visit reminder (${doctor.name})`,
      date: rDate,
      time: remindAt,
      message: `Reminder: ${patient.name} has an appointment with ${doctor.name} at ${clinic.name} on ${slot.date} at ${slot.time} (Token #${token}).`,
      status: 'active',
      source,
      createdAt: nowIso(),
    };
    state.reminders.unshift(reminder);
    addActivity(`Reminder saved: ${rDate} at ${remindAt}.`, source, 'reminder');
  }

  let familyUpdate = null;
  let familyWarning = null;
  if (notifyFamily) {
    if (patient.caregiver && patient.caregiver.consented) {
      familyUpdate = {
        id: uid('fu'),
        patientId: patient.id,
        caregiverName: patient.caregiver.name,
        kind: 'visit_scheduled',
        text: `Booked with ${doctor.name} at ${clinic.name} on ${slot.date} at ${slot.time} (Token #${token}).`,
        createdAt: nowIso(),
      };
      state.familyUpdates.unshift(familyUpdate);
      addActivity(`Family update posted to ${patient.caregiver.name} (demo only).`, source, 'family');
    } else {
      familyWarning = 'No consented caregiver linked for this patient. Booking still succeeded.';
      addActivity(`Family update skipped: no consented caregiver.`, source, 'warning');
    }
  }

  const result = { booking, reminder, familyUpdate, familyWarning, state: publicState() };
  if (idempotencyKey) {
    state.idempotencyKeys[idempotencyKey] = result;
  }
  commit();
  return { status: 201, body: result };
}

function expireOldConsents() {
  const now = Date.now() + state.clockOffsetMinutes * 60000;
  let changed = false;
  for (const c of state.consents) {
    if (c.status === 'approved' && c.expiresAt && new Date(c.expiresAt).getTime() <= now) {
      c.status = 'expired';
      state.accessLog.unshift({
        id: uid('log'),
        ts: nowIso(),
        consentId: c.id,
        patientId: c.patientId,
        action: 'expired',
        actor: 'system',
        note: 'Consent window elapsed automatically.',
      });
      changed = true;
    }
  }
  return changed;
}

async function handleApi(req, res, url) {
  const method = req.method || 'GET';
  const pathname = url.pathname;

  // ---- Background Web Push endpoints (VAPID env vars kept strictly server-side) ----
  const pushService = require('./push-service.cjs');
  if (pathname === '/api/push/status' && method === 'GET') {
    return json(res, 200, pushService.getStatus());
  }
  if (pathname === '/api/push/subscribe' && method === 'POST') {
    const body = await readBody(req);
    const out = pushService.subscribe(body.patientId || 'AM-2048', body.subscription, body.lang || 'en');
    return json(res, out.ok ? 200 : 400, out);
  }
  if (pathname === '/api/push/unsubscribe' && method === 'POST') {
    const body = await readBody(req);
    return json(res, 200, pushService.unsubscribe(body.endpoint));
  }
  if (pathname === '/api/push/test' && method === 'POST') {
    const body = await readBody(req);
    const pid = body.patientId || 'AM-2048';
    const lang = body.lang || 'en';
    const eventType = body.eventType || 'medicine_due';
    if (body.inMinutes && Number(body.inMinutes) > 0) {
      const delayMs = Math.min(5, Number(body.inMinutes)) * 60000;
      setTimeout(() => {
        pushService.sendEvent(pid, eventType, { lang, occurrenceId: 'test-' + Date.now() }).catch(() => {});
      }, delayMs).unref?.();
      return json(res, 200, { ok: true, scheduledInMinutes: Number(body.inMinutes), configured: pushService.getStatus().configured });
    }
    const out = await pushService.sendEvent(pid, eventType, { lang });
    return json(res, 200, out);
  }

  // ---- Smart Medicine Reminder CRUD APIs (persistent, patient-scoped, IST) ----
  if (pathname.startsWith('/api/reminders/') && method === 'GET') {
    const pid = decodeURIComponent(pathname.slice('/api/reminders/'.length));
    const list = (state.reminders || []).filter((r) => r.patientId === pid);
    return json(res, 200, { ok: true, reminders: list });
  }
  if (pathname === '/api/reminders' && method === 'POST') {
    const body = await readBody(req);
    const pid = body.patientId || 'AM-2048';
    const label = String(body.label || body.title || 'Medicine reminder').trim().slice(0, 100);
    let date = body.date || istDate(0);
    let time = String(body.time || '8:00 AM').trim();
    if (body.inMinutes && Number(body.inMinutes) > 0) {
      const target = new Date(Date.now() + Number(body.inMinutes) * 60000 + 19800000);
      date = target.toISOString().slice(0, 10);
      let hh = target.getUTCHours();
      const mm = String(target.getUTCMinutes()).padStart(2, '0');
      const ap = hh >= 12 ? 'PM' : 'AM';
      hh = hh % 12 || 12;
      time = `${hh}:${mm} ${ap}`;
    }
    if (!Array.isArray(state.reminders)) state.reminders = [];
    const dup = state.reminders.find((r) => r.patientId === pid && r.label.toLowerCase() === label.toLowerCase() && r.date === date && r.time === time && r.status === 'active');
    if (dup) return json(res, 200, { ok: true, duplicate: true, reminder: dup, state: publicState() });
    const isOneTime = Boolean(body.inMinutes && Number(body.inMinutes) > 0);
    const repeat = isOneTime ? 'today' : (['today', 'daily', 'days'].includes(body.repeat) ? body.repeat : 'daily');
    const rem = {
      id: uid('rem'),
      patientId: pid,
      type: 'medicine',
      label,
      date,
      time,
      repeat,
      endDate: body.endDate || null,
      spoken: Boolean(body.spoken !== false),
      dueAtMs: isOneTime ? Date.now() + Number(body.inMinutes) * 60000 : null,
      status: 'active',
      createdAt: nowIso(),
    };
    state.reminders.unshift(rem);
    addActivity(`Reminder created: ${rem.label} (${rem.date} ${rem.time}) for ${pid}.`, 'patient', 'reminder');
    commit();
    return json(res, 201, { ok: true, reminder: rem, state: publicState() });
  }
  const remMatch = pathname.match(/^\/api\/reminders\/([^/]+)$/);
  if (remMatch && method === 'PATCH') {
    const body = await readBody(req);
    const id = decodeURIComponent(remMatch[1]);
    const r = (state.reminders || []).find((x) => x.id === id);
    if (!r) return json(res, 404, { ok: false, error: 'Reminder not found.' });
    if (body.label) r.label = String(body.label).trim().slice(0, 100);
    if (body.time) r.time = String(body.time).trim().slice(0, 20);
    if (body.date) r.date = String(body.date).trim().slice(0, 20);
    if (body.repeat) r.repeat = String(body.repeat);
    if (body.status && ['active', 'paused'].includes(body.status)) r.status = body.status;
    commit();
    return json(res, 200, { ok: true, reminder: r, state: publicState() });
  }
  if (remMatch && method === 'DELETE') {
    const id = decodeURIComponent(remMatch[1]);
    const before = (state.reminders || []).length;
    state.reminders = (state.reminders || []).filter((x) => x.id !== id);
    if (state.reminders.length === before) return json(res, 404, { ok: false, error: 'Reminder not found.' });
    commit();
    return json(res, 200, { ok: true, deletedId: id, state: publicState() });
  }

  // ---- Persistent Medicine Acknowledgements (duplicate-safe, never infers missed dose) ----
  if (pathname === '/api/medicines/ack' && method === 'POST') {
    const body = await readBody(req);
    const pid = body.patientId || 'AM-2048';
    const reminderId = String(body.reminderId || '').trim();
    const dayKey = istDate(0);
    const action = ['taken', 'later', 'help'].includes(body.action) ? body.action : 'taken';
    if (!reminderId) return json(res, 400, { error: 'reminderId required' });
    if (!Array.isArray(state.medicineAcks)) state.medicineAcks = [];
    const existing = state.medicineAcks.find((a) => a.patientId === pid && a.reminderId === reminderId && a.date === dayKey && a.action === action);
    if (existing) {
      return json(res, 200, { ok: true, duplicate: true, acknowledgement: existing, state: publicState() });
    }
    const ack = {
      id: uid('mack'),
      patientId: pid,
      reminderId,
      label: String(body.label || 'Verified medicine').slice(0, 100),
      date: dayKey,
      time: String(body.time || '').slice(0, 30),
      action,
      source: 'patient_reported',
      ts: nowIso(),
    };
    state.medicineAcks.unshift(ack);
    const pt = (state.patients || []).find((p) => p.id === pid);
    if (pt?.caregiver?.consented && action === 'taken') {
      state.familyUpdates.unshift({
        id: uid('fam'),
        patientId: pid,
        caregiverName: pt.caregiver.name,
        kind: 'med_ack',
        text: `Medicine acknowledged (${ack.label}${ack.time ? ' · ' + ack.time : ''}) — patient reported (demo).`,
        createdAt: nowIso(),
      });
    }
    addActivity(`Medicine ack (${action}): ${ack.label} for ${pid}.`, 'patient', 'medicine');
    commit();
    return json(res, 201, { ok: true, acknowledgement: ack, state: publicState() });
  }

  if (pathname === '/api/state-version' && method === 'GET') {
    const ashaVer = require('./asha-service.cjs').getDashboard().version;
    return json(res, 200, { version: state.version, ashaVersion: ashaVer });
  }

  // ---- ASHA Worker Portal & Community Assistance APIs (fictional demo DB) ----
  const ashaService = require('./asha-service.cjs');
  if (pathname === '/api/asha/dashboard' && method === 'GET') {
    return json(res, 200, ashaService.getDashboard(url.searchParams.get('workerId')));
  }
  if (pathname.startsWith('/api/asha/patient/') && method === 'GET') {
    const pid = decodeURIComponent(pathname.slice('/api/asha/patient/'.length));
    return json(res, 200, {
      patientId: pid,
      worker: ashaService.getAssignedWorker(pid),
      requests: ashaService.getPatientRequests(pid),
      nearbyHelpers: ashaService.getNearbyHelpers(pid),
    });
  }
  const ashaAvailMatch = pathname.match(/^\/api\/asha\/workers\/([^/]+)\/availability$/);
  if (ashaAvailMatch && method === 'POST') {
    const body = await readBody(req);
    const out = ashaService.setWorkerAvailability(decodeURIComponent(ashaAvailMatch[1]), body.available);
    if (!out.ok) return json(res, out.status || 400, out);
    commit();
    return json(res, 200, out);
  }
  if (pathname === '/api/asha/requests' && method === 'POST') {
    const body = await readBody(req);
    const pid = body.patientId || 'AM-2048';
    const out = ashaService.createRequest(pid, body);
    if (!out.ok) return json(res, out.status || 400, out);
    if (!out.duplicate) {
      const pt = (state.patients || []).find((p) => p.id === pid);
      if (pt?.caregiver?.consented) {
        state.familyUpdates.unshift({
          id: uid('fam'),
          patientId: pid,
          caregiverName: pt.caregiver.name,
          kind: 'assistant_note',
          text: `ASHA assistance (${out.request.status}): ${out.request.reason} [${out.request.id}] (demo only).`,
          createdAt: nowIso(),
        });
      }
      addActivity(`ASHA request ${out.request.id} created (${out.request.status}) for ${pid}.`, 'system', 'asha');
      commit();
    }
    return json(res, out.duplicate ? 200 : 201, out);
  }
  const ashaStatusMatch = pathname.match(/^\/api\/asha\/requests\/([^/]+)\/status$/);
  if (ashaStatusMatch && method === 'POST') {
    const body = await readBody(req);
    const out = ashaService.transitionRequest(decodeURIComponent(ashaStatusMatch[1]), body.status, body);
    if (!out.ok) return json(res, out.status || 400, out);
    const pt = (state.patients || []).find((p) => p.id === out.request.patientId);
    if (pt?.caregiver?.consented) {
      state.familyUpdates.unshift({
        id: uid('fam'),
        patientId: out.request.patientId,
        caregiverName: pt.caregiver.name,
        kind: 'assistant_note',
        text: `ASHA update (${out.request.status}): ${out.request.workerName || 'Community worker'} · ${out.request.id} (demo only).`,
        createdAt: nowIso(),
      });
    }
    addActivity(`ASHA request ${out.request.id} → ${out.request.status}.`, 'system', 'asha');
    commit();
    if (out.request.status === 'ACCEPTED') ashaService && require('./push-service.cjs').sendEvent(out.request.patientId, 'asha_accepted', { occurrenceId: out.request.id + '-acc' }).catch(() => {});
    else if (out.request.status === 'ON_THE_WAY') require('./push-service.cjs').sendEvent(out.request.patientId, 'asha_on_the_way', { occurrenceId: out.request.id + '-otw' }).catch(() => {});
    else if (out.request.status === 'CANCELLED') require('./push-service.cjs').sendEvent(out.request.patientId, 'asha_cancelled', { occurrenceId: out.request.id + '-can' }).catch(() => {});
    return json(res, 200, out);
  }
  const ashaNearMatch = pathname.match(/^\/api\/asha\/nearby\/([^/]+)$/);
  if (ashaNearMatch && method === 'POST') {
    const body = await readBody(req);
    const out = ashaService.saveNearbyHelpers(decodeURIComponent(ashaNearMatch[1]), body.helpers || []);
    if (!out.ok) return json(res, 400, out);
    commit();
    return json(res, 200, out);
  }

  if (pathname === '/api/events' && method === 'GET') {
    // Never hold HTTP/1.1 sockets open indefinitely: Chrome caps origins at 6 connections,
    // which causes infinite loading across multiple tabs. Respond with the current snapshot
    // and close immediately with a 10s EventSource retry directive for older cached tabs.
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'close',
    });
    res.end(`retry: 10000\nevent: state\ndata: ${JSON.stringify({ version: state.version, state: publicState() })}\n\n`);
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/voice-transcript') {
    return require('./MitraSpeech/transcribe.cjs')(req, res);
  }

  if (pathname === '/api/local-voice' && method==='POST') {
    if (req.headers.origin && req.headers.origin!=='http://'+req.headers.host) return json(res,403,{error:'local only'})
    const body=await readBody(req)
    try {
      const wav=await require('./local.cjs').synth(body.text,body.lang)
      res.writeHead(200, {'Content-Type':'audio/wav','Cache-Control':'no-store'})
      res.end(wav)
    } catch {return json(res,503,{error:'Local speech unavailable'})}
    return
  }
  if (pathname === '/api/memory' && method === 'GET') {
    const hm = require('./health-memory.cjs');
    const list = hm.listPatientIds().map((id) => {
      const p = hm.getPatient(id);
      return { id: p.profile.patientId, name: p.profile.name, age: p.profile.age, preferredLanguage: p.profile.preferredLanguage, conditionsCount: p.conditions.length };
    });
    return json(res, 200, { patients: list });
  }
  const memAdv = pathname.match(/^\/api\/memory\/([^/]+)\/advance-demo$/);
  if (memAdv && method === 'POST') {
    const hm = require('./health-memory.cjs');
    return json(res, 200, hm.advanceFollowUps(memAdv[1]));
  }
  const memSum = pathname.match(/^\/api\/memory\/([^/]+)\/summary$/);
  if (memSum && method === 'POST') {
    const hm = require('./health-memory.cjs');
    return json(res, 200, hm.updateSummary(memSum[1], await readBody(req)));
  }
  const memMatch = pathname.match(/^\/api\/memory\/([^/]+)$/);
  if (memMatch && method === 'GET') {
    const hm = require('./health-memory.cjs');
    const p = hm.getPatient(memMatch[1]);
    if (!p) return json(res, 404, { error: 'Patient memory not found.' });
    return json(res, 200, p);
  }
  if (pathname === '/api/health' && method === 'GET') {
    return json(res, 200, {
      ok: true,
      node: process.version,
      voiceVersion:'3.2',
      localSpeechInstalled:require('./local.cjs').installed,
      geminiModel:GEMINI_KEY?GEMINI_MODEL:null,
      version: state.version,
      geminiConfigured: Boolean(GEMINI_KEY),
      mode: GEMINI_KEY ? 'hybrid' : 'guided',
    });
  }

  if (pathname === '/api/state' && method === 'GET') {
    if (expireOldConsents()) commit();
    return json(res, 200, publicState());
  }

  if (pathname === '/api/slots' && method === 'POST') {
    const body = await readBody(req);
    const { date, time, doctorId = 'doc-1' } = body;
    if (!date || !time) return json(res, 400, { error: 'Date and time are required.' });
    const exists = state.slots.find((s) => s.date === date && s.time === time && s.doctorId === doctorId);
    if (exists) return json(res, 409, { error: 'Slot already exists for that doctor and time.' });
    const slot = {
      id: `slot-${date}-${doctorId}-${uid('s').slice(-4)}`,
      date,
      time,
      doctorId,
      blocked: false,
      fee: 'Free demo visit',
    };
    state.slots.push(slot);
    addActivity(`Slot created: ${date} ${time} (${doctorId}).`, 'hospital', 'slot');
    commit();
    return json(res, 201, { slot, state: publicState() });
  }

  if (pathname === '/api/slots/toggle-block' && method === 'POST') {
    const body = await readBody(req);
    const slot = state.slots.find((s) => s.id === body.slotId);
    if (!slot) return json(res, 404, { error: 'Slot not found.' });
    const activeBooking = state.bookings.find((b) => b.slotId === slot.id && b.status !== 'cancelled');
    if (activeBooking && !slot.blocked) {
      return json(res, 409, { error: 'Cannot block a slot that has an active booking.' });
    }
    slot.blocked = !slot.blocked;
    slot.blockReason = slot.blocked ? (body.reason || 'Blocked by desk') : null;
    addActivity(`Slot ${slot.blocked ? 'blocked' : 'unblocked'}: ${slot.date} ${slot.time}.`, 'hospital', 'slot');
    commit();
    return json(res, 200, { slot, state: publicState() });
  }

  if (pathname === '/api/bookings' && method === 'POST') {
    const body = await readBody(req);
    const result = createBookingAtomic(body);
    return json(res, result.status, result.body);
  }

  const bkCheckIn = pathname.match(/^\/api\/bookings\/([^/]+)\/check-in$/);
  if (bkCheckIn && method === 'POST') {
    const bk = state.bookings.find((b) => b.id === bkCheckIn[1]);
    if (!bk) return json(res, 404, { error: 'Booking not found.' });
    if (bk.status === 'cancelled') return json(res, 409, { error: 'Cannot check in a cancelled booking.' });
    bk.status = 'checked_in';
    bk.checkedInAt = nowIso();
    bk.updatedAt = nowIso();
    addActivity(`Checked in: ${bk.patientName} · Token #${bk.token}.`, 'hospital', 'booking');
    commit();
    return json(res, 200, { booking: bk, state: publicState() });
  }

  const bkCancel = pathname.match(/^\/api\/bookings\/([^/]+)\/cancel$/);
  if (bkCancel && method === 'POST') {
    const body = await readBody(req);
    const bk = state.bookings.find((b) => b.id === bkCancel[1]);
    if (!bk) return json(res, 404, { error: 'Booking not found.' });
    bk.status = 'cancelled';
    bk.cancelReason = body.reason || 'Cancelled at hospital desk';
    bk.updatedAt = nowIso();
    addActivity(`Booking cancelled: ${bk.patientName} · ${bk.date} ${bk.time} (#${bk.token}).`, 'hospital', 'booking');
    commit();
    require('./push-service.cjs').sendEvent(bk.patientId, 'appointment_cancelled', {
      occurrenceId: bk.id + '-can',
      lang: body.lang || undefined,
    }).catch(() => {});
    return json(res, 200, { booking: bk, state: publicState() });
  }

  if (pathname === '/api/patients' && method === 'POST') {
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 60);
    if (!name) return json(res, 400, { error: 'Patient name is required.' });
    const age = body.age ? Number(body.age) : null;
    const locality = String(body.locality || '').trim().slice(0, 80);
    const language = ['en', 'te', 'hi'].includes(body.language) ? body.language : 'te';
    const contactPreference = ['smartphone', 'keypad', 'none'].includes(body.contactPreference) ? body.contactPreference : 'none';
    const caregiverName = String(body.caregiverName || '').trim().slice(0, 60);
    const caregiverConsented = Boolean(caregiverName && body.caregiverConsented);

    const norm = normalizeName(name);
    const duplicates = state.patients.filter((p) => {
      const sameName = normalizeName(p.name) === norm;
      const sameLocality = locality && normalizeName(p.locality) === normalizeName(locality);
      const sameAge = age && p.age && Math.abs(Number(p.age) - age) <= 2;
      return sameName && (sameLocality || sameAge || true);
    });

    if (duplicates.length > 0 && !body.confirmDuplicate) {
      return json(res, 409, {
        code: 'POSSIBLE_DUPLICATE',
        error: 'Possible duplicate patient found. Review manually before creating a new demo ID.',
        matches: duplicates.map((d) => ({ id: d.id, name: d.name, age: d.age, locality: d.locality })),
      });
    }

    const id = 'AM-' + state.nextPatientNum++;
    const patient = {
      id,
      name,
      age,
      ageApprox: Boolean(body.ageApprox),
      locality: locality || 'Not provided',
      language,
      contactPreference,
      phoneLabel: contactPreference === 'none' ? 'No phone — use printed follow-up slip' : contactPreference === 'keypad' ? 'Demo keypad line (simulated)' : 'Demo smartphone (simulated)',
      caregiver: caregiverName ? { name: caregiverName, relation: body.caregiverRelation || 'Family', consented: caregiverConsented, id: uid('cg') } : null,
      allergies: [], // empty means "No records available", never "No allergies"
      createdAt: nowIso(),
      duplicateOf: duplicates.length ? duplicates[0].id : null,
      clinicId: 'clinic-1',
    };
    state.patients.push(patient);
    addActivity(`Patient registered: ${name} · ${id} (${contactPreference}).`, 'hospital', 'patient');
    commit();
    return json(res, 201, { patient, duplicatesFound: duplicates.length, state: publicState() });
  }

  if (pathname === '/api/reminders' && method === 'POST') {
    const body = await readBody(req);
    const { patientId = 'AM-2048', label, date, time, message, source = 'guided' } = body;
    if (!date || !time) {
      return json(res, 400, { error: 'Both date and time are required to schedule a reminder.' });
    }
    const rem = {
      id: uid('rem'),
      patientId,
      type: body.type || 'appointment',
      label: label || 'Scheduled reminder',
      date,
      time,
      message: message || `Hello, this is your reminder for ${date} at ${time}.`,
      status: 'active',
      source,
      createdAt: nowIso(),
    };
    state.reminders.unshift(rem);
    addActivity(`Reminder saved: ${rem.label} · ${date} ${time}.`, source, 'reminder');
    commit();
    return json(res, 201, { reminder: rem, state: publicState() });
  }

  if (pathname === '/api/alerts' && method === 'POST') {
    const body = await readBody(req);
    const patient = state.patients.find((p) => p.id === (body.patientId || 'AM-2048'));
    if (!patient || !patient.caregiver || !patient.caregiver.consented) {
      const alert = {
        id: uid('al'),
        patientId: body.patientId || 'AM-2048',
        caregiverName: 'None linked',
        status: 'unavailable',
        note: 'No consented demo caregiver linked. No message sent.',
        createdAt: nowIso(),
      };
      state.alerts.unshift(alert);
      addActivity('Family test alert unavailable: no consented caregiver.', 'patient', 'alert');
      commit();
      return json(res, 200, { alert, state: publicState() });
    }

    const simulatedFail = Boolean(body.simulateFailure);
    const alert = {
      id: uid('al'),
      patientId: patient.id,
      caregiverName: patient.caregiver.name,
      status: simulatedFail ? 'failed' : 'pending',
      note: simulatedFail
        ? 'Simulated delivery failure (demo only). Call 112 or 108 directly for emergencies.'
        : 'Test alert sent to demo family dashboard only. No SMS, call, or ambulance dispatched.',
      createdAt: nowIso(),
      acknowledgedAt: null,
    };
    state.alerts.unshift(alert);
    state.familyUpdates.unshift({
      id: uid('fu'),
      patientId: patient.id,
      caregiverName: patient.caregiver.name,
      kind: 'test_alert',
      alertId: alert.id,
      text: simulatedFail
        ? 'Test alert could not be delivered (simulated failure).'
        : 'Test check-in alert sent. Acknowledging only means you saw it.',
      createdAt: nowIso(),
    });
    addActivity(`Family test alert ${alert.status}: ${patient.caregiver.name} (demo only).`, 'patient', 'alert');
    commit();
    return json(res, 201, { alert, state: publicState() });
  }

  const alAck = pathname.match(/^\/api\/alerts\/([^/]+)\/acknowledge$/);
  if (alAck && method === 'POST') {
    const alert = state.alerts.find((a) => a.id === alAck[1]);
    if (!alert) return json(res, 404, { error: 'Alert not found.' });
    if (alert.status !== 'pending') return json(res, 409, { error: 'Only pending alerts can be acknowledged.' });
    alert.status = 'acknowledged';
    alert.acknowledgedAt = nowIso();
    alert.note = `Acknowledged by ${alert.caregiverName} (demo only). This only means they saw the alert — not that help is on the way.`;
    state.familyUpdates.unshift({
      id: uid('fu'),
      patientId: alert.patientId,
      caregiverName: alert.caregiverName,
      kind: 'alert_ack',
      alertId: alert.id,
      text: `Seen by ${alert.caregiverName}.`,
      createdAt: nowIso(),
    });
    addActivity(`Test alert acknowledged by ${alert.caregiverName}.`, 'family', 'alert');
    commit();
    return json(res, 200, { alert, state: publicState() });
  }

  if (pathname === '/api/consents/request' && method === 'POST') {
    const body = await readBody(req);
    const patientId = body.patientId || 'AM-2048';
    const durationMinutes = Number(body.durationMinutes || 30);
    const consent = {
      id: uid('cns'),
      patientId,
      requesterClinic: 'Mitra Clinic, Guntur',
      requesterDoctor: body.requesterDoctor || 'Dr. Ananya Rao',
      sourceClinic: 'Sri Padmavathi Clinic, Vijayawada',
      scope: body.scope || ['visit_summary', 'allergy_note'],
      purpose: body.purpose || 'Continuity of general care (fictional demo)',
      durationMinutes,
      status: 'pending', // pending | approved | denied | expired | revoked
      consentMethod: null,
      createdAt: nowIso(),
      expiresAt: null,
    };
    state.consents.unshift(consent);
    state.accessLog.unshift({
      id: uid('log'),
      ts: nowIso(),
      consentId: consent.id,
      patientId,
      action: 'requested',
      actor: consent.requesterDoctor,
      note: `Requested ${consent.scope.join(', ')} for ${durationMinutes} min.`,
    });
    addActivity(`Transfer-of-care request created for ${patientId}.`, 'doctor', 'consent');
    commit();
    return json(res, 201, { consent, state: publicState() });
  }

  const cnsDecide = pathname.match(/^\/api\/consents\/([^/]+)\/decide$/);
  if (cnsDecide && method === 'POST') {
    const body = await readBody(req);
    const consent = state.consents.find((c) => c.id === cnsDecide[1]);
    if (!consent) return json(res, 404, { error: 'Consent request not found.' });
    const decision = body.decision;
    if (!['approved', 'denied', 'revoked', 'expired'].includes(decision)) {
      return json(res, 400, { error: 'Invalid decision.' });
    }
    consent.status = decision;
    consent.decidedAt = nowIso();
    consent.consentMethod = body.method || (decision === 'approved' ? 'patient_confirmed_demo' : null);
    if (decision === 'approved') {
      const now = Date.now() + state.clockOffsetMinutes * 60000;
      consent.expiresAt = new Date(now + consent.durationMinutes * 60000).toISOString();
    } else {
      consent.expiresAt = null;
    }
    state.accessLog.unshift({
      id: uid('log'),
      ts: nowIso(),
      consentId: consent.id,
      patientId: consent.patientId,
      action: decision,
      actor: body.actor || 'Patient / Desk (demo)',
      note: consent.consentMethod === 'in_person_documented'
        ? 'Documented in-person consent (no-phone path, demo).'
        : `Status changed to ${decision}.`,
    });
    addActivity(`Consent ${decision}: ${consent.patientId} (${consent.sourceClinic}).`, 'doctor', 'consent');
    commit();
    return json(res, 200, { consent, state: publicState() });
  }

  const recMatch = pathname.match(/^\/api\/records\/([^/]+)$/);
  if (recMatch && method === 'GET') {
    expireOldConsents();
    const patientId = recMatch[1];
    const activeConsent = state.consents.find(
      (c) => c.patientId === patientId && c.status === 'approved'
    );
    if (!activeConsent) {
      state.accessLog.unshift({
        id: uid('log'),
        ts: nowIso(),
        patientId,
        action: 'access_denied',
        actor: 'Dr. Ananya Rao',
        note: 'No active consent for external clinic records.',
      });
      commit();
      return json(res, 403, { error: 'External records require active scoped patient consent.', records: [] });
    }
    const records = state.externalRecords.filter(
      (r) => r.patientId === patientId && activeConsent.scope.includes(r.type)
    );
    state.accessLog.unshift({
      id: uid('log'),
      ts: nowIso(),
      consentId: activeConsent.id,
      patientId,
      action: 'read_authorized',
      actor: activeConsent.requesterDoctor,
      note: `Viewed ${records.length} external record(s) under active consent.`,
    });
    commit();
    return json(res, 200, { consent: activeConsent, records });
  }

  const careModule=require('./care-service.cjs')
  if(pathname==='/api/read-plan'&&method==='POST'){
    const orig=req.headers.origin;
    if(orig&&orig!=='http://'+req.headers.host&&orig!=='https://'+req.headers.host)return json(res,403,{error:'Invalid origin'})
    try{return json(res,200,{items:await careModule.extract(await readBody(req),GEMINI_KEY,GEMINI_MODEL)})}
    catch{return json(res,422,{error:'Could not read this image. Enter manually or retry.'})}
  }
  if (pathname === '/api/prescriptions' && method === 'POST') {
    const body = await readBody(req);
    const patientId = body.patientId || 'AM-2048';
    const isUpload = body.source === 'patient_upload' || body.source === 'fixture_upload';
    const useFixture = Boolean(body.fixtureExtract);
    const items = useFixture
      ? [
          {
            medicine: 'Medicine A (fictional demo)',
            dose: '',
            timing: '8:00 AM',
            duration: '',
            reminderText: 'Take Medicine A as verified by your doctor.',
            unclear: true,
          },
        ]
      : Array.isArray(body.items) && body.items.length
        ? body.items
        : [
            {
              medicine: String(body.medicine || 'Medicine A (fictional demo)').trim(),
              dose: String(body.dose || '').trim(),
              timing: String(body.timing || '8:00 AM').trim(),
              duration: String(body.duration || '').trim(),
              reminderText: String(body.reminderText || '').trim(),
              unclear: !body.dose || !body.duration,
            },
          ];

    const rx = {
      id: uid('rx'),
      version: state.prescriptions.filter((p) => p.patientId === patientId).length + 1,
      patientId,
      clinicId: 'clinic-1',
      clinicName: 'Mitra Clinic, Guntur',
      author: isUpload ? 'Patient self-upload (pending review)' : (body.author || 'Dr. Ananya Rao'),
      date: istDate(0),
      status: 'pending_review',
      source: body.source || 'clinician_entry',
      extractionLabel: useFixture ? 'Fixture-based extraction (demo only — unclear fields left blank)' : null,
      notes: String(body.notes || (isUpload ? 'Uploaded for clinician verification. No reminders activated yet.' : 'Draft awaiting clinician verification.')),
      items,
      createdAt: nowIso(),
      verifiedAt: null,
      verifiedBy: null,
      history: [],
    };
    state.prescriptions.unshift(rx);
    addActivity(`Prescription draft added (v${rx.version}, pending review) for ${patientId}.`, isUpload ? 'patient' : 'doctor', 'rx');
    commit();
    return json(res, 201, { prescription: rx, state: publicState() });
  }

  const rxVerify = pathname.match(/^\/api\/prescriptions\/([^/]+)\/verify$/);
  if (rxVerify && method === 'POST') {
    const body = await readBody(req);
    const rx = state.prescriptions.find((p) => p.id === rxVerify[1]);
    if (!rx) return json(res, 404, { error: 'Prescription not found.' });

    const items = Array.isArray(body.items) ? body.items : rx.items;
    const incomplete = items.some((it) => !String(it.medicine || '').trim() || !String(it.dose || '').trim() || !String(it.timing || '').trim());
    if(rx.status!=='pending_review'||!careModule.valid(items))return json(res,400,{error:'Use a pending draft, explicit times like 8:00 AM & 8:00 PM and duration like 3 days (1–90).'})
    if (incomplete) {
      return json(res, 400, { error: 'Clinician must fill medicine, dose, and timing for every item before activating reminders.' });
    }

    // Supersede previous active prescriptions & cancel their future reminders
    let cancelledReminders = 0;
    for (const other of state.prescriptions) {
      if (other.patientId === rx.patientId && other.id !== rx.id && other.status === 'active') {
        other.status = 'superseded';
        other.supersededAt = nowIso();
        other.supersededBy = rx.id;
        for (const r of state.reminders) {
          if (r.prescriptionId === other.id && r.status === 'active') {
            r.status = 'cancelled';
            r.cancelReason = `Replaced by prescription v${rx.version}`;
            cancelledReminders++;
          }
        }
      }
    }

    rx.history.push({ ts: nowIso(), action: 'verified_and_activated', prevStatus: rx.status });
    rx.items = items.map((it) => ({ ...it, unclear: false }));
    rx.notes = body.notes !== undefined ? String(body.notes) : rx.notes;
    rx.status = 'active';
    rx.verifiedAt = nowIso();
    rx.verifiedBy = body.verifiedBy || 'Dr. Ananya Rao';
    require('./push-service.cjs').sendEvent(rx.patientId, 'prescription_verified', {
      occurrenceId: rx.id + '-verified',
      lang: body.lang || undefined,
    }).catch(() => {});

    // Create verified reminders for tomorrow
    const createdReminders = [];
    for (const it of rx.items) {
      const times = careModule.times(it.timing);
      for (const t of times) {
        const rem = {
          id: uid('rem'),
          patientId: rx.patientId,
          type: 'medicine',
          prescriptionId: rx.id,
          prescriptionVersion: rx.version,
          label: `${it.medicine} (${it.dose})`,
          date: istDate(careModule.offset(t)),
          days:parseInt(it.duration,10),
          time: t,
          message: it.reminderText || `Hello, this is your verified reminder for ${it.medicine}. Follow your doctor’s instructions.`,
          status: 'active',
          source: 'clinician_verified',
          createdAt: nowIso(),
        };
        state.reminders.unshift(rem);
        createdReminders.push(rem);
      }
    }

    addActivity(`Prescription v${rx.version} verified. ${createdReminders.length} reminder(s) active; ${cancelledReminders} old reminder(s) cancelled.`, 'doctor', 'rx');
    commit();
    return json(res, 200, { prescription: rx, cancelledReminders, createdReminders, state: publicState() });
  }

  const rxDisc = pathname.match(/^\/api\/prescriptions\/([^/]+)\/discontinue$/);
  if (rxDisc && method === 'POST') {
    const rx = state.prescriptions.find((p) => p.id === rxDisc[1]);
    if (!rx) return json(res, 404, { error: 'Prescription not found.' });
    rx.status = 'discontinued';
    rx.discontinuedAt = nowIso();
    let cancelled = 0;
    for (const r of state.reminders) {
      if (r.prescriptionId === rx.id && r.status === 'active') {
        r.status = 'cancelled';
        r.cancelReason = 'Prescription discontinued';
        cancelled++;
      }
    }
    addActivity(`Prescription v${rx.version} discontinued. ${cancelled} future reminder(s) cancelled.`, 'doctor', 'rx');
    commit();
    return json(res, 200, { prescription: rx, cancelledReminders: cancelled, state: publicState() });
  }

  if (pathname === '/api/phone/simulate-outbound' && method === 'POST') {
    const body = await readBody(req);
    const patient = state.patients.find((p) => p.id === (body.patientId || 'AM-2048'));
    if (!patient) return json(res, 404, { error: 'Patient not found.' });
    if (patient.contactPreference === 'none') {
      const ev = {
        id: uid('ph'),
        ts: nowIso(),
        direction: 'outbound',
        outcome: 'unavailable',
        note: 'No-phone patient — use printable pictorial schedule instead of calling.',
      };
      state.phoneEvents.unshift(ev);
      addActivity(`Outbound skipped: ${patient.name} has no phone.`, 'phone', 'phone');
      commit();
      return json(res, 200, { event: ev, noPhone: true, state: publicState() });
    }
    const outcome = body.outcome || 'ringing';
    const allowed = ['ringing', 'answered', 'playback_completed', 'missed', 'unavailable'];
    if (!allowed.includes(outcome)) return json(res, 400, { error: 'Invalid phone outcome.' });
    const activeRem = state.reminders.find((r) => r.patientId === patient.id && r.status === 'active');
    if (!activeRem && outcome === 'ringing') {
      return json(res, 409, { error: 'No active approved reminder schedule to play.' });
    }
    const ev = {
      id: uid('ph'),
      ts: nowIso(),
      direction: 'outbound',
      outcome,
      reminderId: activeRem?.id || null,
      speechMode: body.speechMode || 'browser_or_text',
      note:
        outcome === 'playback_completed'
          ? 'One-way reminder playback finished (never evidence a medicine was taken).'
          : outcome === 'missed'
            ? 'Simulated call unanswered — no retry loop ran.'
            : outcome === 'unavailable'
              ? 'Simulated line unavailable.'
              : outcome === 'answered'
                ? 'Answered. Playing approved one-way reminder once (mic disabled).'
                : `Simulated ringing for ${activeRem?.label || 'approved reminder'}.`,
    };
    state.phoneEvents.unshift(ev);
    addActivity(`Phone outbound: ${outcome}.`, 'phone', 'phone');
    commit();
    return json(res, 200, { event: ev, reminder: activeRem || null, state: publicState() });
  }

  if (pathname === '/api/phone/log' && method === 'POST') {
    const body = await readBody(req);
    const ev = {
      id: uid('ph'),
      ts: nowIso(),
      direction: body.direction || 'inbound',
      outcome: body.outcome || 'menu',
      note: String(body.note || '').slice(0, 200),
    };
    state.phoneEvents.unshift(ev);
    if (state.phoneEvents.length > 40) state.phoneEvents.length = 40;
    addActivity(`Phone ${ev.direction}: ${ev.note || ev.outcome}`, 'phone', 'phone');
    commit();
    return json(res, 201, { event: ev, state: publicState() });
  }

  if (pathname === '/api/phone/advance-clock' && method === 'POST') {
    const body = await readBody(req);
    const minutes = Number(body.minutes || 60);
    state.clockOffsetMinutes += minutes;
    const expired = expireOldConsents();
    addActivity(`Demo clock advanced by ${minutes} min (local scheduler requires running server).`, 'phone', 'clock');
    if (expired) addActivity('One or more consents expired after clock advance.', 'system', 'consent');
    commit();
    return json(res, 200, {
      demoClockIso: new Date(Date.now() + state.clockOffsetMinutes * 60000).toISOString(),
      state: publicState(),
    });
  }

const ALLOWED_TTS_VOICES = ['Kore', 'Aoede', 'Sulafat', 'Achernar'];
const TTS_MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';
const ttsCache = new Map(); // Non-sensitive reusable phrases ONLY (max 40 entries)

function pcmToWav(pcmBuffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20);  // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function parseSampleRate(mime) {
  const m = String(mime || '').match(/rate=(\d+)/i);
  return m ? Number(m[1]) : 24000;
}

  // Check if /api/tts-info or /api/tts requested
  if (pathname === '/api/tts-info' && method === 'GET') {
    return json(res, 200, {
      provider: GEMINI_KEY ? 'gemini_neural_tts' : 'browser_or_local_clip',
      ttsModel: GEMINI_KEY ? TTS_MODEL : null,
      voices: ALLOWED_TTS_VOICES,
      defaultVoice: 'Kore',
      billingEnabled: false,
      localClipsSupported: true,
      cachedPhrases: ttsCache.size,
      diagnosticUrl: '/telugu.html',
      note: GEMINI_KEY
        ? `Gemini neural TTS (${TTS_MODEL}) active via server-side free-tier key with PCM-to-WAV conversion.`
        : 'No GEMINI_API_KEY configured. Using local recorded Telugu clips or native te-IN browser voices.',
    });
  }

  if (pathname === '/api/tts' && method === 'POST') {
    const body = await readBody(req);
    const text = String(body.text || '').trim().slice(0, 600);
    const voiceName = ALLOWED_TTS_VOICES.includes(body.voice) ? body.voice : 'Kore';
    const cacheable = false; // Only fixed audio assets may be shared.
    if (!text) return json(res, 400, { error: 'Text is required for TTS.' });
    if (!GEMINI_KEY) {
      return json(res, 503, { error: 'GEMINI_API_KEY not configured.', code: 'TTS_UNAVAILABLE', fallback: true });
    }

    const cacheKey = cacheable ? `${voiceName}:${text}` : null;
    if (cacheKey && ttsCache.has(cacheKey)) {
      const cached = ttsCache.get(cacheKey);
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'X-TTS-Provider': 'gemini-neural-cache',
        'X-TTS-Voice': voiceName,
        'X-TTS-Model': TTS_MODEL,
        'Cache-Control': 'private, max-age=3600',
      });
      res.end(cached);
      return;
    }

    const t0 = Date.now();
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(TTS_MODEL)}:generateContent`;
      const apiRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json','x-goog-api-key':GEMINI_KEY },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
          },
        }),
      });
      if (!apiRes.ok) {
        const status = apiRes.status === 429 ? 429 : 502;
        return json(res, status, {
          error: apiRes.status === 429 ? 'Gemini TTS free quota rate-limited. Using fallback voice.' : `Gemini TTS returned HTTP ${apiRes.status}.`,
          code: apiRes.status === 429 ? 'TTS_RATE_LIMIT' : 'TTS_ERROR',
          fallback: true,
        });
      }
      const out = await apiRes.json();
      const inline = out?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inline?.data) {
        return json(res, 502, { error: 'No audio returned by Gemini TTS.', code: 'TTS_EMPTY', fallback: true });
      }
      const rawPcm = Buffer.from(inline.data, 'base64');
      const sampleRate = parseSampleRate(inline.mimeType);
      const wav = pcmToWav(rawPcm, sampleRate, 1, 16);

      if (cacheKey) {
        if (ttsCache.size >= 40) {
          const oldest = ttsCache.keys().next().value;
          ttsCache.delete(oldest);
        }
        ttsCache.set(cacheKey, wav);
      }

      const latencyMs = Date.now() - t0;
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': String(wav.length),
        'X-TTS-Provider': 'gemini-neural',
        'X-TTS-Voice': voiceName,
        'X-TTS-Model': TTS_MODEL,
        'X-TTS-Sample-Rate': String(sampleRate),
        'X-TTS-Latency-Ms': String(latencyMs),
        'Cache-Control': 'no-store',
      });
      res.end(wav);
      return;
    } catch (err) {
      return json(res, 504, {
        error: 'Gemini TTS unavailable',
        code: 'TTS_TIMEOUT',
        fallback: true,
      });
    }
  }

  if (pathname === '/api/agent/tool' && method === 'POST') {
    const body = await readBody(req);
    const out = dispatchAgentTool(body.name, body.args || {}, {
      patientId: body.patientId || 'AM-2048',
      source: body.source || 'guided',
    });
    return json(res, out.ok ? 200 : (out.status || 400), { ...out, state: publicState() });
  }

  if (pathname === '/api/assistant' && method === 'POST') {
    const body = await readBody(req);
    const text = String(body.text || '').trim();
    const detectedLang = String(body.detectedLanguage || '').trim();
    const requested=String(body.replyLocale||detectedLang||body.lang||'te-IN')
    const targetLocale=/^en(-IN)?$/.test(requested)?'en-IN':/^hi(-IN|-en)?$/.test(requested)?'hi-IN':'te-IN'
    const lang = targetLocale.startsWith('hi') ? 'hi' : targetLocale.startsWith('en') ? 'en' : 'te';
    const patientId = 'AM-2048';
    const history = Array.isArray(body.history) ? body.history.slice(-12) : [];

    if (!GEMINI_KEY) {
      return json(res, 200, {
        mode: 'guided',
        aiConnected: false,
        fallbackReason: 'No GEMINI_API_KEY configured on server — running local deterministic guided mode with real backend tools.',
        availableTools: AGENT_TOOLS.map((t) => t.name),
        text,
      });
    }

    const actionEngine=require('./actions.cjs')
    const agent=actionEngine.actions({state,patientId,lang,mix:detectedLang==='te-en',dispatch:(name,args)=>dispatchAgentTool(name,args,{patientId,source:'model'})})
    const outcome=agent.answer(body.actionTicket,text)
    if(outcome)return json(res,200,{...outcome,state:publicState()})
    if(Date.now()<assistantRetryAt)return json(res,200,{mode:'guided',aiConnected:false,toolCalls:[],fallbackReason:'HTTP 429 cooldown. Guided mode for '+Math.ceil((assistantRetryAt-Date.now())/1000)+'s.'})
    const sysPrompt = [
      'Use the latest user statement and prior context. A correction like actually my leg hurts replaces the prior symptom. Remember requested day, time and booking intent. Do not repeat answered questions.',
      'For a new symptom acknowledge it and ask one relevant unanswered follow-up in the current language. Track corrections, duration and any visit request. After the answer, offer a general physician visit when relevant. For explicit booking requests check slots promptly and propose a real slot with the booking tool. For medicine alerts read active verified schedules first. Never infer a dose or time. Local dashboard updates do not imply a phone call or SMS. Emergency instructions take priority.',
      'If only unwell is mentioned ask what is bothering them. Adapt follow-ups to their actual words, e.g. injury or difficulty walking for leg pain, duration or temperature for fever. Do not run a routine chest pain checklist. Ask one useful question only when needed. Escalate warning signs immediately. Never imply waiting is safe.',
      'For an appointment request, look up doctors and available slots. When appropriate offer a general physician for initial assessment. Never claim to identify the clinically best doctor. If a user wants the first suitable visit, choose the earliest matching open slot. Preserve user preferences. If blocked ask one specific question. Never invent a slot or a specialty.',
      'When ready to propose a booking call book_appointment with the actual slotId and confirmed=false. Likewise use the tools to propose other changes. The server reads back the proposal, handles confirmation and returns its receipt. Never claim a write yourself. Only add family or reminder options when requested. Use one proposal at a time.',
      'Patients can speak freely and change language or topic at any turn. Answer the current question before asking for details. If they already asked to see a doctor, carry that goal forward without asking them to start over. Do not infer consent to an action from an answer about symptoms. If they are only describing a symptom, do not book or notify anyone.',
      'Use get_verified_prescriptions for every medicine schedule request and only read verified timings. If unavailable say so and suggest checking with the clinician. Use notify_authorized_family for a demo dashboard update only. Do not claim a phone call, SMS or emergency response has happened.',
      'Only perform confirmed changes. Do not turn a past confirmation into a fresh request. If a user merely asks about availability, perform a lookup only.',
      'You are Mitra, a warm, compassionate Indian healthcare scheduling assistant using the requested language of this turn, even when previous turns were in another language.',
      'Keep replies brief (1-2 short natural sentences), respectful, and easy to listen to aloud.',
      'Avoid overly formal bookish Telugu and never invent dates, times, tokens, or doctors.',
      'STRICT SAFETY: Never diagnose, prescribe medicines, change dosages, rule out emergencies, or decide hospitalization.',
      'For chest pain or breathing trouble, call create_emergency_request immediately and instruct calling 112 or 108 in India.',

      'NEVER invent available appointment slots, never select a second option unless an ordered list was actually shown in this conversation, and never announce family notification succeeded unless the backend tool returned ok=true.',
      `CRITICAL: Reply language MUST match the patient's spoken/target locale (${targetLocale}), NOT the website display language. For te-IN or te-en, respond in warm conversational Andhra Pradesh Telugu in Telugu script with familiar English medical/time terms. For hi-IN or hi-en, respond in warm conversational Hindi in Devanagari. For en-IN, respond in warm Indian English. IST today: ${istDate(0)}, IST tomorrow: ${istDate(1)}.`,
      lang==='te' && detectedLang === 'te-en' ? 'Use Telugu script with familiar English words in Latin script such as morning, appointment and doctor in the same sentence. Preserve code switching.' : '',
    ].join(' ');

    const contents = [
      ...history.map((h) => ({
        role: h.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(h.text || '') }],
      })),
      { role: 'user', parts: [{ text }] },
    ];

    const toolCallsMade = [];
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;
      let finalReply = '';
      let corrected=false
      const wrongScript=reply=>lang==='en'?/[అ-౿ऀ-ॿ]/.test(reply):lang==='hi'?!/[ऀ-ॿ]/.test(reply):!/[ఀ-౿]/.test(reply)


      const deadline=AbortSignal.timeout(18000)
      for (let turn = 0; turn < 6; turn++) {
        const apiRes = await fetch(endpoint, {
          method: 'POST',signal:deadline,
          headers: { 'Content-Type': 'application/json','x-goog-api-key':GEMINI_KEY },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents,
            tools: [{ functionDeclarations: AGENT_TOOLS }],
          }),
        });
        if (!apiRes.ok) {
          if(apiRes.status===429){
            const retry=apiRes.headers.get('retry-after')
            const ms=Number(retry)>0?Number(retry)*1000:Date.parse(retry)-Date.now()
            assistantRetryAt=Date.now()+(ms>0?ms:60000)
          }
          return json(res, 200, {
            mode: 'guided',
            aiConnected: false,
            fallbackReason: `Model returned HTTP ${apiRes.status} — switched cleanly to local guided mode.`,
            toolCalls: toolCallsMade,
          });
        }
        const out = await apiRes.json();
        const candidate = out?.candidates?.[0]?.content;
        const parts = candidate?.parts || [];
        const fCalls = parts.filter((p) => p.functionCall);
        if (!fCalls.length) {
          finalReply = parts.filter(p=>!p.thought).map((p) => p.text || '').join(' ').trim();
          if(finalReply&&wrongScript(finalReply)){
            if(corrected)return json(res,200,{mode:'guided',aiConnected:false,fallbackReason:'Language mismatch. Using guided replies.'})
            corrected=true
            contents.push({role:'model',parts},{role:'user',parts:[{text:'Restate the last reply only, in '+targetLocale+' using its native script. Preserve all facts. Do not call any tools.'}]})
            finalReply=''
            continue
          }
          break;
        }
        if(corrected)break
        contents.push({ role: 'model', parts });
        const fnResponses = [];
        for (const fc of fCalls) {
          const name = fc.functionCall.name;
          const args = fc.functionCall.args || {};
          let toolOut
          if(actionEngine.writes.has(name)){
            const proposed=agent.propose(name,args)
            if(proposed.id){
              toolCallsMade.push({name,ok:true,result:{status:'confirmation_required',proposal:proposed.proposal}})
              return json(res,200,{mode:'model',aiConnected:true,model:GEMINI_MODEL,reply:proposed.reply,actionTicket:proposed.id,toolCalls:toolCallsMade,state:publicState()})
            }
            toolOut={ok:false,error:proposed.error}
          }else toolOut=dispatchAgentTool(name,args,{patientId,source:'model'})
          toolCallsMade.push({ name, args, ok: toolOut.ok, result: toolOut });
          fnResponses.push({
            functionResponse: {
              name,
              response: { ok: toolOut.ok, ...toolOut },
            },
          });
        }
        contents.push({ role: 'user', parts: fnResponses });
      }

      if (!finalReply) {
        return json(res, 200, {
          mode: 'guided',
          aiConnected: false,
          fallbackReason: 'Empty model reply — switched cleanly to local guided mode.',
          toolCalls: toolCallsMade,
        });
      }
      addActivity(`Model adapter replied (${GEMINI_MODEL}) with ${toolCallsMade.length} tool call(s).`, 'model', 'assistant');
      commit();
      return json(res, 200, {
        mode: 'model',
        aiConnected: true,
        model: GEMINI_MODEL,
        reply: finalReply,
        toolCalls: toolCallsMade,
        state: publicState(),
      });
    } catch (err) {
      return json(res, 200, {
        mode: 'guided',
        aiConnected: false,
        fallbackReason: `Model unreachable — switched cleanly to local guided mode.`,
        toolCalls: toolCallsMade,
      });
    }
  }

  if (pathname === '/api/reset' && method === 'POST') {
    const body = await readBody(req);
    if (!body.confirm) return json(res, 400, { error: 'Explicit confirmation required to reset demo.' });
    require('./actions.cjs').clear();state = freshState();
    commit();
    return json(res, 200, { reset: true, state: publicState() });
  }

  return json(res, 404, { error: 'Unknown API endpoint.' });
}

const AGENT_TOOLS = [
  {
    name: 'find_hospitals',
    description: 'List fictional clinics/hospitals available in the demo.',
    parameters: { type: 'OBJECT', properties: { city: { type: 'STRING' } } },
  },
  {
    name: 'find_doctors',
    description: 'Find doctors by specialty or clinic.',
    parameters: { type: 'OBJECT', properties: { specialty: { type: 'STRING' }, clinicId: { type: 'STRING' } } },
  },
  {
    name: 'check_available_slots',
    description: 'Check open, unblocked appointment slots for a given date (YYYY-MM-DD in IST) and optional doctorId.',
    parameters: { type: 'OBJECT', properties: { date: { type: 'STRING' }, doctorId: { type: 'STRING' } } },
  },
  {
    name: 'book_appointment',
    description: 'Propose or confirm an appointment booking. Pass confirmed=true ONLY after explicit user confirmation.',
    parameters: {
      type: 'OBJECT',
      properties: {
        slotId: { type: 'STRING' },
        date: { type: 'STRING' },
        time: { type: 'STRING' },
        doctorId: { type: 'STRING' },
        confirmed: { type: 'BOOLEAN' },
        remindAt: { type: 'STRING' },
        notifyFamily: { type: 'BOOLEAN' },
        idempotencyKey: { type: 'STRING' },
      },
    },
  },
  {
    name: 'reschedule_appointment',
    description: 'Reschedule the patient’s current visit to a new open slot. Requires confirmed=true after explicit confirmation.',
    parameters: {
      type: 'OBJECT',
      properties: {
        slotId: { type: 'STRING' },
        date: { type: 'STRING' },
        time: { type: 'STRING' },
        confirmed: { type: 'BOOLEAN' },
      },
    },
  },
  {
    name: 'cancel_appointment',
    description: 'Cancel the patient’s active appointment. Requires confirmed=true after explicit confirmation.',
    parameters: { type: 'OBJECT', properties: { bookingId: { type: 'STRING' }, reason: { type: 'STRING' }, confirmed: { type: 'BOOLEAN' } } },
  },
  {
    name: 'get_authorized_medical_history',
    description: 'Retrieve visit history and any consented external clinic records for the current demo patient.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'get_verified_prescriptions',
    description: 'Retrieve only clinician-verified active prescriptions and reminders.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'schedule_reminder',
    description: 'Schedule an appointment reminder for a specific date and time.',
    parameters: {
      type: 'OBJECT',
      properties: { label: { type: 'STRING' }, date: { type: 'STRING' }, time: { type: 'STRING' }, message: { type: 'STRING' } },
      required: ['date', 'time'],
    },
  },
  {
    name: 'notify_authorized_family',
    description: 'Post a fictional demo update to the patient’s consented linked caregiver (never sends real SMS).',
    parameters: { type: 'OBJECT', properties: { message: { type: 'STRING' } }, required: ['message'] },
  },
  {
    name: 'create_emergency_request',
    description: 'Create a demo-only emergency alert record and return immediate 112/108 India guidance.',
    parameters: { type: 'OBJECT', properties: { note: { type: 'STRING' } } },
  },
];

function dispatchAgentTool(name, args = {}, ctx = {}) {
  const patientId = ctx.patientId || 'AM-2048';
  const source = ctx.source || 'guided';
  const patient = state.patients.find((p) => p.id === patientId);

  switch (name) {
    case 'find_hospitals': {
      const city = String(args.city || '').toLowerCase();
      const hospitals = state.clinics.filter((c) => !city || c.city.toLowerCase().includes(city) || c.name.toLowerCase().includes(city));
      addActivity(`Tool find_hospitals: ${hospitals.length} clinic(s) found.`, source, 'tool');
      commit();
      return { ok: true, hospitals };
    }
    case 'find_doctors': {
      const spec = String(args.specialty || '').toLowerCase();
      const doctors = state.doctors.filter((d) => (!args.clinicId || d.clinicId === args.clinicId) && (!spec || d.specialty.toLowerCase().includes(spec)));
      addActivity(`Tool find_doctors: ${doctors.length} doctor(s) found.`, source, 'tool');
      commit();
      return { ok: true, doctors };
    }
    case 'check_available_slots': {
      const date = args.date || istDate(1);
      const slots = findAvailableSlots(date, args.doctorId);
      addActivity(`Tool check_available_slots: ${slots.length} open slot(s) on ${date}.`, source, 'tool');
      commit();
      return { ok: true, date, slots };
    }
    case 'book_appointment': {
      const normTime = (v) => {
        const m = String(v || '').trim().toUpperCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/);
        if (!m) return '';
        let hh = Number(m[1]), mm = m[2] || '00', ap = m[3] || (hh >= 8 && hh <= 11 ? 'AM' : 'PM');
        if (hh > 12) { hh -= 12; ap = 'PM'; }
        return `${hh}:${mm} ${ap}`;
      };
      const wantedTime = args.time ? normTime(args.time) : '';
      const targetDate = args.date || istDate(1);
      const matchSlot = (s) => (!wantedTime || normTime(s.time) === wantedTime);
      if (!args.confirmed) {
        const pool = findAvailableSlots(targetDate, args.doctorId);
        const slot = (args.slotId ? state.slots.find((s) => s.id === args.slotId && !s.blocked) : null)
          || pool.find(matchSlot)
          || findAvailableSlots(targetDate).find(matchSlot);
        if (!slot) {
          return {
            ok: false,
            status: 404,
            error: `No matching open slot found for ${targetDate}${wantedTime ? ' at ' + wantedTime : ''}.`,
            availableSlots: findAvailableSlots(targetDate),
          };
        }
        const doctor = state.doctors.find((d) => d.id === slot.doctorId) || state.doctors[0];
        const clinic = state.clinics.find((c) => c.id === doctor.clinicId) || state.clinics[0];
        return {
          ok: true,
          status: 'confirmation_required',
          proposal: { slotId: slot.id, date: slot.date, time: slot.time, doctorId: doctor.id, doctor: doctor.name, clinic: clinic.name, fee: slot.fee || 'Free demo visit', remindAt: args.remindAt || null, notifyFamily: Boolean(args.notifyFamily) },
          message: 'Read this exact proposal aloud and ask the user to confirm before calling book_appointment with confirmed=true and the same slotId.',
        };
      }
      const res = createBookingAtomic({
        slotId: args.slotId,
        expectedVisitIds: args.expectedVisitIds,
        date: targetDate,
        time: wantedTime || args.time,
        doctorId: args.doctorId || 'doc-1',
        patientId,
        replaceExisting: true,
        idempotencyKey: args.idempotencyKey || uid('idem'),
        source,
        remindAt: args.remindAt,
        remindDate: targetDate,
        notifyFamily: Boolean(args.notifyFamily),
      });
      return res.status < 300 ? { ok: true, ...res.body } : { ok: false, status: res.status, ...res.body };
    }
    case 'reschedule_appointment': {
      // Preserve original booking if new slot fails! Only cancel old booking AFTER new slot succeeds.
      const oldBk = args.bookingId
        ? state.bookings.find((b) => b.id === args.bookingId && b.patientId === patientId && b.status === 'confirmed')
        : state.bookings.find((b) => b.patientId === patientId && b.status === 'confirmed');
      if (!args.confirmed) {
        return {
          ok: true,
          status: 'confirmation_required',
          originalBooking: oldBk ? { id: oldBk.id, date: oldBk.date, time: oldBk.time, token: oldBk.token } : null,
          message: 'Read back the original appointment and the proposed new slot, then ask explicit confirmation before rescheduling.',
        };
      }
      const created = dispatchAgentTool('book_appointment', { ...args, confirmed: true }, ctx);
      if (!created.ok) return created;
      if (oldBk && created.booking && oldBk.id !== created.booking.id) {
        oldBk.status = 'cancelled';
        oldBk.cancelReason = `Rescheduled to token #${created.booking.token} (${created.booking.date} ${created.booking.time})`;
        oldBk.updatedAt = nowIso();
        commit();
        require('./push-service.cjs').sendEvent(patientId, 'appointment_rescheduled', {
          occurrenceId: created.booking.id + '-resched',
          lang: args.lang || undefined,
        }).catch(() => {});
      }
      return { ...created, rescheduledFrom: oldBk ? oldBk.id : null };
    }
    case 'cancel_appointment': {
      const bk = args.bookingId
        ? state.bookings.find((b) => b.id === args.bookingId && b.patientId === patientId && b.status==='confirmed')
        : state.bookings.find((b) => b.patientId === patientId && b.status === 'confirmed');
      if (!bk) return { ok: false, status: 404, error: 'No active confirmed booking found.' };
      if (!args.confirmed) {
        return {
          ok: true,
          status: 'confirmation_required',
          proposal: { bookingId: bk.id, date: bk.date, time: bk.time, token: bk.token },
          message: 'Ask explicit confirmation before cancelling this booking.',
        };
      }
      bk.status = 'cancelled';
      bk.cancelReason = args.reason || 'Cancelled via assistant';
      bk.updatedAt = nowIso();
      addActivity(`Tool cancel_appointment: cancelled #${bk.token}.`, source, 'tool');
      commit();
      require('./push-service.cjs').sendEvent(patientId, 'appointment_cancelled', {
        occurrenceId: bk.id + '-tool-can',
        lang: args.lang || undefined,
      }).catch(() => {});
      return { ok: true, booking: bk };
    }
    case 'get_authorized_medical_history': {
      expireOldConsents();
      const visits = state.bookings.filter((b) => b.patientId === patientId && b.status !== 'cancelled');
      const activeConsent = state.consents.find((c) => c.patientId === patientId && c.status === 'approved');
      const external = activeConsent ? state.externalRecords.filter((r) => r.patientId === patientId && activeConsent.scope.includes(r.type)) : [];
      addActivity(`Tool get_authorized_medical_history: ${visits.length} visit(s), ${external.length} consented external record(s).`, source, 'tool');
      commit();
      return { ok: true, allergies: patient?.allergies || [], visits, externalRecords: external, externalAccessActive: Boolean(activeConsent) };
    }
    case 'get_verified_prescriptions': {
      const rx = state.prescriptions.filter((p) => p.patientId === patientId && p.status === 'active');
      const reminders = state.reminders.filter((r) => r.patientId === patientId && r.status === 'active');
      addActivity(`Tool get_verified_prescriptions: ${rx.length} active Rx, ${reminders.length} active reminder(s).`, source, 'tool');
      commit();
      return { ok: true, prescriptions: rx, reminders };
    }
    case 'schedule_reminder': {
      const remDate = args.date || istDate(1);
      const remTime = args.time || '8:00 AM';
      const rem = {
        id: uid('rem'),
        patientId,
        type: 'medicine',
        label: String(args.label || 'Assistant reminder').slice(0, 100),
        date: remDate,
        time: remTime,
        repeat: args.repeat || 'daily',
        message: args.message || `Reminder for ${remDate} at ${remTime}.`,
        status: 'active',
        source,
        createdAt: nowIso(),
      };
      if (!Array.isArray(state.reminders)) state.reminders = [];
      state.reminders.unshift(rem);
      addActivity(`Tool schedule_reminder: ${rem.label} (${rem.date} ${rem.time}).`, source, 'tool');
      commit();
      return { ok: true, reminder: rem };
    }
    case 'notify_authorized_family': {
      if (!patient?.caregiver?.consented) {
        return { ok: false, status: 403, error: 'No consented caregiver linked for this patient.' };
      }
      const fu = {
        id: uid('fu'),
        patientId,
        caregiverName: patient.caregiver.name,
        kind: 'assistant_note',
        text: String(args.message || 'Visit update shared (demo only).').slice(0, 240),
        createdAt: nowIso(),
      };
      state.familyUpdates.unshift(fu);
      addActivity(`Tool notify_authorized_family: posted to ${patient.caregiver.name} (demo only).`, source, 'tool');
      commit();
      return { ok: true, familyUpdate: fu };
    }
    case 'create_emergency_request': {
      const alert = {
        id: uid('al'),
        patientId,
        caregiverName: patient?.caregiver?.consented ? patient.caregiver.name : 'None linked',
        status: patient?.caregiver?.consented ? 'pending' : 'unavailable',
        note: 'Demo emergency alert created. Always call 112 or 108 in India directly — do not wait for this app.',
        createdAt: nowIso(),
      };
      state.alerts.unshift(alert);
      addActivity(`Tool create_emergency_request: emergency alert ${alert.status} (112/108 shown).`, source, 'emergency');
      commit();
      return { ok: true, emergencyNumbers: ['112', '108'], alert };
    }
    default:
      return { ok: false, status: 400, error: `Unknown tool: ${name}` };
  }
}

loadState();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || HOST + ':' + PORT}`);
    if (demoGate && demoGate.handleHttpGate(req, res, url)) return;
    if (url.pathname.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }
    if (url.pathname === '/live-agent.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      fs.createReadStream(path.join(__dirname, 'live-agent.html')).on('error', () => res.end()).pipe(res);
      return;
    }
    if (url.pathname === '/live-proto.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      fs.createReadStream(path.join(__dirname, 'live-proto.html')).on('error', () => res.end()).pipe(res);
      return;
    }
    if (url.pathname === '/voice-compare.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      fs.createReadStream(path.join(__dirname, 'voice-compare.html')).on('error', () => res.end()).pipe(res);
      return;
    }
    if (url.pathname.startsWith('/samples/') && /^\/samples\/[a-z0-9_-]+\.wav$/i.test(url.pathname)) {
      const fp = path.join(__dirname, url.pathname.slice(1));
      if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-cache' });
      fs.createReadStream(fp).on('error', () => res.end()).pipe(res);
      return;
    }
    const key = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!Object.hasOwn(MIME, key)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[key],
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(path.join(__dirname, key)).on('error', () => res.end()).pipe(res);
  } catch (err) {
    console.error('Server error:', err);
    json(res, 500, { error: err.message || 'Internal server error' });
  }
});

if (demoGate) {
  server.on('upgrade', (req, socket) => {
    if (!demoGate.checkUpgradeAllowed(req)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    }
  });
}

require('./live-proxy.cjs').attachLiveProxy(server, () => GEMINI_KEY);
require('./live-agent-proxy.cjs').attachLiveAgentProxy(server, {
  getKey: () => GEMINI_KEY,
  getBaseTools: () => AGENT_TOOLS,
  dispatchAgentTool,
  getState: () => state,
  istDate,
});

server.keepAliveTimeout = 5000;
server.headersTimeout = 10000;
server.listen(PORT, HOST, () => {
  console.log(`AarogyaMitra running at http://${HOST}:${PORT}/ (mode: ${GEMINI_KEY ? 'hybrid/' + GEMINI_MODEL : 'guided'})`);
});
