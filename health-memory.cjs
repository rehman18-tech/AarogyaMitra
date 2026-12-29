// Persistent, patient-specific MITRA HEALTH MEMORY store (zero dependencies, atomic JSON writes).
// Strictly separates clinician_verified, patient_reported, and ai_summary records with source/author/timestamp.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = path.join(__dirname, 'data');
const MEM_FILE = path.join(DATA_DIR, 'health-memory.json');

const uid = (p) => p + '-' + crypto.randomBytes(4).toString('hex');
const nowIso = () => new Date().toISOString();

function seedMemory() {
  const ts = nowIso();
  return {
    version: 1,
    patients: {
      'AM-2048': {
        profile: {
          patientId: 'AM-2048',
          name: 'Lakshmi Devi',
          age: 68,
          preferredLanguage: 'te',
          caregiver: { name: 'Ravi Devi', relation: 'Son', consented: true },
          ashaWorker: { name: 'Padma Rani', role: 'ASHA worker (fictional demo)', area: 'Brodipet, Guntur', consented: true },
        },
        conditions: [
          { id: 'cnd-a1', name: 'Type 2 Diabetes', since: '2021', source: 'Mitra Clinic, Guntur', author: 'Dr. Ananya Rao', timestamp: '2026-11-12T09:30:00Z', verificationStatus: 'clinician_verified' },
          { id: 'cnd-a2', name: 'Hypertension', since: '2020', source: 'Mitra Clinic, Guntur', author: 'Dr. Ananya Rao', timestamp: '2026-11-12T09:30:00Z', verificationStatus: 'clinician_verified' },
        ],
        allergies: [
          { id: 'alg-a1', substance: 'Penicillin', reaction: 'Skin rash (fictional demo)', source: 'Sri Padmavathi Clinic', author: 'Dr. K. Prasad', timestamp: '2026-11-01T10:00:00Z', verificationStatus: 'clinician_verified' },
        ],
        consultations: [
          {
            id: 'con-a1',
            date: '2026-12-15',
            doctor: 'Dr. Ananya Rao',
            clinic: 'Mitra Clinic, Guntur',
            reason: 'Routine diabetes and blood pressure check-up',
            notes: 'Blood sugar slightly elevated after meals. Advised regular walking, diet control, and continuing verified Medicine A schedule.',
            verificationStatus: 'clinician_verified',
            timestamp: '2026-12-15T10:15:00Z',
          },
        ],
        prescriptions: [
          {
            id: 'rx-a1',
            medicine: 'Medicine A (fictional demo)',
            dose: '1 tablet',
            timing: '8:00 AM & 8:00 PM',
            status: 'active',
            author: 'Dr. Ananya Rao',
            verificationStatus: 'clinician_verified',
            timestamp: '2026-12-15T10:20:00Z',
          },
        ],
        acknowledgements: [
          { id: 'ack-a1', medicine: 'Medicine A', scheduledFor: '2026-12-28 8:00 AM', acknowledgedAt: '2026-12-28T02:35:00Z', status: 'acknowledged', source: 'patient_reported' },
        ],
        followUps: [
          { id: 'fu-a1', date: '2027-01-05', reason: 'Routine diabetes & BP review', instructions: 'Bring recent morning sugar log.', author: 'Dr. Ananya Rao', status: 'Scheduled', verificationStatus: 'clinician_verified', createdAt: ts },
        ],
        symptoms: [
          { id: 'sym-a1', symptom: 'Mild fatigue', onset: '2 days ago', severity: 'mild', notes: 'Mentioned during previous check-in', source: 'patient_reported', verificationStatus: 'patient_reported', timestamp: '2026-12-20T06:00:00Z' },
        ],
        measurements: [
          { id: 'msr-a1', type: 'Blood pressure', value: '136/84 mmHg', unit: 'mmHg', author: 'Dr. Ananya Rao', verificationStatus: 'clinician_verified', timestamp: '2026-12-15T10:05:00Z' },
        ],
        aiSummaries: [
          { id: 'sum-a1', text: 'Fictional summary: Routine review on 2026-12-15 noted diabetes & hypertension follow-up on 2027-01-05.', sourceRecordId: 'con-a1', verificationStatus: 'ai_summary_unverified', createdAt: ts },
        ],
        ashaRequests: [],
      },
      'AM-2050': {
        profile: {
          patientId: 'AM-2050',
          name: 'Ramesh Babu',
          age: 54,
          preferredLanguage: 'te',
          caregiver: { name: 'Kavitha Devi', relation: 'Wife', consented: true },
          ashaWorker: { name: 'Padma Rani', role: 'ASHA worker (fictional demo)', area: 'Tenali', consented: true },
        },
        conditions: [
          { id: 'cnd-b1', name: 'Previous left knee ligament sprain', since: '2026-11', source: 'Mitra Clinic, Guntur', author: 'Dr. Suresh Kumar', timestamp: '2026-11-28T11:00:00Z', verificationStatus: 'clinician_verified' },
        ],
        allergies: [],
        consultations: [
          {
            id: 'con-b1',
            date: '2026-12-02',
            doctor: 'Dr. Suresh Kumar',
            clinic: 'Mitra Clinic, Guntur',
            reason: 'Left leg pain after slipping on stairs',
            notes: 'Mild left knee sprain. Advised rest, gentle elevation, and avoiding heavy lifting.',
            verificationStatus: 'clinician_verified',
            timestamp: '2026-12-02T11:30:00Z',
          },
        ],
        prescriptions: [
          {
            id: 'rx-b1',
            medicine: 'Demo Pain Relief Gel (fictional)',
            dose: 'Apply thinly',
            timing: 'Morning & Night',
            status: 'discontinued',
            author: 'Dr. Suresh Kumar',
            verificationStatus: 'clinician_verified',
            timestamp: '2026-12-02T11:35:00Z',
          },
        ],
        acknowledgements: [],
        followUps: [
          { id: 'fu-b1', date: '2026-12-30', reason: 'Check left leg mobility and swelling', instructions: 'Report if pain returns while walking.', author: 'Dr. Suresh Kumar', status: 'Due', verificationStatus: 'clinician_verified', createdAt: ts },
        ],
        symptoms: [
          { id: 'sym-b1', symptom: 'Left leg pain', onset: '2026-11-28', severity: 'moderate', notes: 'Improved with rest', source: 'patient_reported', verificationStatus: 'patient_reported', timestamp: '2026-12-02T11:10:00Z' },
        ],
        measurements: [],
        aiSummaries: [
          { id: 'sum-b1', text: 'Fictional summary: Seen on 2026-12-02 for left knee sprain; mobility follow-up due 2026-12-30.', sourceRecordId: 'con-b1', verificationStatus: 'ai_summary_unverified', createdAt: ts },
        ],
        ashaRequests: [],
      },
      'AM-2051': {
        profile: {
          patientId: 'AM-2051',
          name: 'Sita Kumari',
          age: 42,
          preferredLanguage: 'en',
          caregiver: null,
          ashaWorker: null,
        },
        conditions: [],
        allergies: [],
        consultations: [],
        prescriptions: [],
        acknowledgements: [],
        followUps: [],
        symptoms: [],
        measurements: [],
        aiSummaries: [],
        ashaRequests: [],
      },
    },
  };
}

let store = null;

function load() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(MEM_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MEM_FILE, 'utf8'));
      if (parsed && parsed.patients) {
        store = parsed;
        return store;
      }
    }
  } catch {}
  store = seedMemory();
  persist();
  return store;
}

function persist() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = MEM_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, MEM_FILE);
}

function getPatient(patientId) {
  if (!store) load();
  return store.patients[patientId] || null;
}

function listPatientIds() {
  if (!store) load();
  return Object.keys(store.patients);
}

function getSummary(patientId) {
  const p = getPatient(patientId);
  if (!p) return null;
  return {
    profile: p.profile,
    conditionsCount: p.conditions.length,
    allergiesStatus: p.allergies.length ? p.allergies.map((a) => `${a.substance} (${a.reaction})`) : ['No records available (do not assume no allergies)'],
    latestConsultation: p.consultations[0] || null,
    activePrescriptions: p.prescriptions.filter((r) => r.status === 'active'),
    upcomingFollowUps: p.followUps.filter((f) => ['Scheduled', 'Due', 'Overdue'].includes(f.status)),
    recentSymptoms: p.symptoms.slice(0, 3),
    recentAcknowledgements: p.acknowledgements.slice(0, 3),
  };
}

function buildMinimalContext(patientId) {
  const p = getPatient(patientId);
  if (!p) return 'No authorized patient health memory available.';
  const parts = [
    `Active authorized patient: ${p.profile.name} (${p.profile.patientId}), age ${p.profile.age}. Opening greeting language hint ONLY (NEVER override the language of the patient's current message): ${p.profile.preferredLanguage}.`,
  ];
  if (p.conditions.length) {
    parts.push(`Clinician-verified conditions: ${p.conditions.map((c) => c.name).join(', ')}.`);
  } else {
    parts.push('No previous medical conditions on file.');
  }
  if (p.allergies.length) {
    parts.push(`Documented allergies: ${p.allergies.map((a) => `${a.substance} (${a.reaction})`).join(', ')}.`);
  } else {
    parts.push('Allergies: No records available (never assume no allergies).');
  }
  const activeRx = p.prescriptions.filter((r) => r.status === 'active');
  if (activeRx.length) {
    parts.push(`Active verified prescriptions: ${activeRx.map((r) => `${r.medicine} (${r.dose}, ${r.timing})`).join('; ')}.`);
  }
  const dueFu = p.followUps.filter((f) => ['Due', 'Scheduled', 'Overdue'].includes(f.status));
  if (dueFu.length) {
    parts.push(`Follow-ups: ${dueFu.map((f) => `${f.date} — ${f.reason} [${f.status}]`).join('; ')}.`);
  }
  if (p.consultations[0]) {
    parts.push(`Last consultation: ${p.consultations[0].date} with ${p.consultations[0].doctor} (${p.consultations[0].reason}).`);
  }
  if (p.profile.caregiver?.consented) {
    parts.push(`Consented caregiver: ${p.profile.caregiver.name} (${p.profile.caregiver.relation}).`);
  }
  if (p.profile.ashaWorker?.consented) {
    parts.push(`Assigned ASHA worker: ${p.profile.ashaWorker.name} (${p.profile.ashaWorker.area}).`);
  }
  parts.push('MEMORY RULES: Use this context only when relevant — do NOT mention unrelated medical history every turn. Never treat old conditions as proof of a new symptom cause. Always keep patient-reported symptoms separate from clinician-verified history.');
  return parts.join(' ');
}

function recordSymptom(patientId, { symptom, onset = '', severity = '', notes = '' }) {
  const p = getPatient(patientId);
  if (!p) return { ok: false, error: 'Patient not found.' };
  const entry = {
    id: uid('sym'),
    symptom: String(symptom || '').trim().slice(0, 120),
    onset: String(onset || '').trim().slice(0, 60),
    severity: String(severity || '').trim().slice(0, 40),
    notes: String(notes || '').trim().slice(0, 200),
    source: 'patient_reported',
    verificationStatus: 'patient_reported',
    timestamp: nowIso(),
  };
  if (!entry.symptom) return { ok: false, error: 'Symptom description is required.' };
  p.symptoms.unshift(entry);
  persist();
  return { ok: true, entry };
}

function createFollowUp(patientId, { date, reason, instructions = '', author = 'Mitra (patient requested)' }) {
  const p = getPatient(patientId);
  if (!p) return { ok: false, error: 'Patient not found.' };
  if (!date || !reason) return { ok: false, error: 'Both date and reason are required.' };
  // Deduplicate identical follow-up date + reason
  const dup = p.followUps.find((f) => f.date === date && f.reason.toLowerCase() === String(reason).toLowerCase() && f.status !== 'Completed');
  if (dup) return { ok: true, followUp: dup, deduplicated: true };
  const followUp = {
    id: uid('fu'),
    date: String(date).slice(0, 20),
    reason: String(reason).slice(0, 140),
    instructions: String(instructions).slice(0, 200),
    author,
    status: 'Scheduled',
    verificationStatus: author.startsWith('Dr.') ? 'clinician_verified' : 'patient_requested',
    createdAt: nowIso(),
  };
  p.followUps.unshift(followUp);
  persist();
  return { ok: true, followUp };
}

function requestAsha(patientId, { reason, urgency = 'routine' }) {
  const p = getPatient(patientId);
  if (!p) return { ok: false, error: 'Patient not found.' };
  if (!p.profile.ashaWorker?.consented) {
    return { ok: false, error: 'No ASHA worker assigned for this patient.' };
  }
  const req = {
    id: uid('asha'),
    ashaName: p.profile.ashaWorker.name,
    area: p.profile.ashaWorker.area,
    reason: String(reason || 'Patient assistance request (demo)').slice(0, 200),
    urgency: String(urgency || 'routine'),
    status: 'logged_demo_only',
    note: 'Logged in demo system only. No real ASHA worker was contacted or dispatched. For emergencies call 112 or 108.',
    createdAt: nowIso(),
  };
  p.ashaRequests.unshift(req);
  persist();
  return { ok: true, request: req };
}

function advanceFollowUps(patientId) {
  const p = getPatient(patientId);
  if (!p) return { ok: false, error: 'Patient not found.' };
  let dueCount = 0;
  for (const f of p.followUps) {
    if (f.status === 'Scheduled') { f.status = 'Due'; dueCount++; }
  }
  if (!dueCount && !p.followUps.some((f) => f.status === 'Due')) {
    p.followUps.unshift({
      id: uid('fu'),
      date: nowIso().slice(0, 10),
      reason: p.consultations[0]?.reason || 'General check-in',
      instructions: 'Check how you are feeling today.',
      author: 'Dr. Ananya Rao',
      status: 'Due',
      verificationStatus: 'clinician_verified',
      createdAt: nowIso(),
    });
    dueCount = 1;
  }
  persist();
  return { ok: true, dueCount, followUps: p.followUps };
}

function updateSummary(patientId, { summaryId, text, author = 'Dr. Ananya Rao' }) {
  const p = getPatient(patientId);
  if (!p) return { ok: false, error: 'Patient not found.' };
  const target = p.aiSummaries.find((s) => s.id === summaryId) || p.aiSummaries[0];
  if (!target) {
    const created = { id: uid('sum'), text: String(text || '').slice(0, 320), sourceRecordId: p.consultations[0]?.id || null, verificationStatus: 'clinician_reviewed', reviewedBy: author, reviewedAt: nowIso(), audit: [] };
    p.aiSummaries.unshift(created);
    persist();
    return { ok: true, summary: created };
  }
  target.audit = target.audit || [];
  target.audit.push({ prevText: target.text, editedBy: author, editedAt: nowIso() });
  target.text = String(text || '').trim().slice(0, 320);
  target.verificationStatus = 'clinician_reviewed';
  target.reviewedBy = author;
  target.reviewedAt = nowIso();
  persist();
  return { ok: true, summary: target };
}

load();

module.exports = {
  load,
  getPatient,
  listPatientIds,
  getSummary,
  buildMinimalContext,
  recordSymptom,
  createFollowUp,
  requestAsha,
  advanceFollowUps,
  updateSummary,
};
