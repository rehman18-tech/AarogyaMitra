// Persistent ASHA Worker Portal, Community Assistance Requests & Nearby Helpers service.
// Zero dependencies, atomic JSON persistence (data/asha.json).
// Fictional AP demonstration data only — NEVER claims real government integration or dispatch.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = path.join(__dirname, 'data');
const ASHA_FILE = path.join(DATA_DIR, 'asha.json');

const uid = (p) => p + '-' + crypto.randomBytes(4).toString('hex');
const nowIso = () => new Date().toISOString();

const ASSISTANCE_TYPES = new Set([
  'urgent_community',
  'routine_home_visit',
  'medicine_assistance',
  'followup_assistance',
  'elderly_support',
]);

const ALLOWED_TRANSITIONS = {
  REQUESTED: new Set(['ACCEPTED', 'DECLINED', 'CANCELLED', 'UNAVAILABLE']),
  ACCEPTED: new Set(['ON_THE_WAY', 'CANCELLED', 'DECLINED']),
  ON_THE_WAY: new Set(['ARRIVED', 'CANCELLED']),
  ARRIVED: new Set(['COMPLETED']),
  DECLINED: new Set(['REQUESTED', 'CANCELLED', 'UNAVAILABLE']),
  COMPLETED: new Set([]),
  CANCELLED: new Set([]),
  UNAVAILABLE: new Set(['REQUESTED', 'CANCELLED']),
};

function seedAsha() {
  return {
    version: 1,
    workers: [
      {
        id: 'asha-1',
        name: 'Padma Rani',
        village: 'Brodipet',
        mandal: 'Guntur Urban',
        area: 'Brodipet, Guntur (fictional demo)',
        languages: ['Telugu', 'English', 'Hindi'],
        phone: '+91 90000 00101',
        available: true,
        assignedPatients: ['AM-2048', 'AM-2050'],
      },
      {
        id: 'asha-2',
        name: 'Lakshmi Narasamma',
        village: 'Arundelpet',
        mandal: 'Guntur Urban',
        area: 'Arundelpet, Guntur (fictional demo)',
        languages: ['Telugu', 'Hindi'],
        phone: '+91 90000 00102',
        available: true,
        assignedPatients: ['AM-2051'],
      },
      {
        id: 'asha-3',
        name: 'Sujatha Devi',
        village: 'Kothapeta',
        mandal: 'Tenali',
        area: 'Kothapeta, Tenali (fictional demo)',
        languages: ['Telugu'],
        phone: '+91 90000 00103',
        available: false,
        assignedPatients: ['AM-2050'],
      },
    ],
    requests: [],
    nearbyHelpers: {
      'AM-2048': [
        { id: 'hlp-1', name: 'Ravi Devi', relationship: 'Son', phone: '+91 90000 00201', consented: true },
        { id: 'hlp-2', name: 'Annapurna', relationship: 'Neighbour', phone: '+91 90000 00202', consented: true },
      ],
      'AM-2050': [
        { id: 'hlp-3', name: 'Kavitha Devi', relationship: 'Wife', phone: '+91 90000 00203', consented: true },
      ],
      'AM-2051': [],
    },
  };
}

let db = null;

function load() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(ASHA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ASHA_FILE, 'utf8'));
      if (parsed && Array.isArray(parsed.workers) && Array.isArray(parsed.requests)) {
        db = parsed;
        return db;
      }
    }
  } catch {}
  db = seedAsha();
  persist();
  return db;
}

function persist() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = ASHA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, ASHA_FILE);
}

function ensure() {
  if (!db) load();
  return db;
}

function getAssignedWorker(patientId) {
  const s = ensure();
  return s.workers.find((w) => w.assignedPatients.includes(patientId)) || null;
}

function findAvailableWorkers(excludeIds = []) {
  const s = ensure();
  const skip = new Set(excludeIds);
  return s.workers.filter((w) => w.available && !skip.has(w.id));
}

function getPublicWorkers() {
  const s = ensure();
  return s.workers.map((w) => {
    const mine = s.requests.filter((r) => r.workerId === w.id);
    return {
      ...w,
      pendingCount: mine.filter((r) => r.status === 'REQUESTED').length,
      activeCount: mine.filter((r) => ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED'].includes(r.status)).length,
      completedCount: mine.filter((r) => r.status === 'COMPLETED').length,
    };
  });
}

function getDashboard(workerId = null) {
  const s = ensure();
  const workers = getPublicWorkers();
  const activeWorker = workers.find((w) => w.id === workerId) || workers[0] || null;
  const sortReqs = (list) => [...list].sort((a, b) => {
    const urgA = a.assistanceType === 'urgent_community' ? 0 : 1;
    const urgB = b.assistanceType === 'urgent_community' ? 0 : 1;
    if (urgA !== urgB) return urgA - urgB;
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
  // Strictly scope each worker dashboard to THAT worker's authorized requests only!
  const scopedRequests = activeWorker
    ? sortReqs(s.requests.filter((r) => r.workerId === activeWorker.id || (r.declinedBy || []).includes(activeWorker.id)))
    : [];
  const ownActiveOrDone = activeWorker
    ? s.requests.filter((r) => r.workerId === activeWorker.id)
    : [];
  return {
    version: s.version,
    worker: activeWorker,
    workers,
    requests: scopedRequests,
    stats: {
      pending: ownActiveOrDone.filter((r) => r.status === 'REQUESTED').length,
      urgent: ownActiveOrDone.filter((r) => r.assistanceType === 'urgent_community' && !['COMPLETED', 'CANCELLED', 'DECLINED'].includes(r.status)).length,
      active: ownActiveOrDone.filter((r) => ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED'].includes(r.status)).length,
      completed: ownActiveOrDone.filter((r) => r.status === 'COMPLETED').length,
      assignedPatients: activeWorker ? activeWorker.assignedPatients.length : 0,
    },
  };
}

function setWorkerAvailability(workerId, available) {
  const s = ensure();
  const w = s.workers.find((x) => x.id === workerId);
  if (!w) return { ok: false, status: 404, error: 'ASHA worker not found.' };
  w.available = Boolean(available);
  s.version += 1;
  persist();
  return { ok: true, worker: w };
}

function createRequest(patientId, payload = {}) {
  const s = ensure();
  const reason = String(payload.reason || '').trim().slice(0, 240);
  if (!reason) return { ok: false, status: 400, error: 'Reason for assistance is required.' };

  const rawType = String(payload.assistanceType || (payload.urgency === 'urgent' ? 'urgent_community' : 'routine_home_visit')).trim();
  const assistanceType = ASSISTANCE_TYPES.has(rawType) ? rawType : 'routine_home_visit';

  // Deduplicate active request from same patient with same type within 5 minutes
  const fiveMinAgo = Date.now() - 5 * 60 * 1000;
  const dup = s.requests.find((r) =>
    r.patientId === patientId &&
    ['REQUESTED', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED'].includes(r.status) &&
    r.assistanceType === assistanceType &&
    r.reason.toLowerCase() === reason.toLowerCase() &&
    Date.parse(r.createdAt) >= fiveMinAgo
  );
  if (dup) {
    return { ok: true, duplicate: true, request: dup, worker: s.workers.find((w) => w.id === dup.workerId) || null };
  }

  let worker = getAssignedWorker(patientId);
  if (!worker || !worker.available) {
    const avail = findAvailableWorkers();
    worker = avail[0] || null;
  }

  const ts = nowIso();
  const status = worker ? 'REQUESTED' : 'UNAVAILABLE';
  const req = {
    id: uid('asha-req'),
    patientId,
    patientName: String(payload.patientName || (patientId === 'AM-2050' ? 'Ramesh Babu' : patientId === 'AM-2051' ? 'Sita Kumari' : 'Lakshmi Devi')),
    workerId: worker ? worker.id : null,
    workerName: worker ? worker.name : null,
    serviceArea: worker ? worker.area : 'Guntur demo area',
    reason,
    assistanceType,
    scheduledFor: payload.scheduledFor ? String(payload.scheduledFor).slice(0, 40) : null,
    status,
    location: payload.locationConsent ? {
      consented: true,
      landmark: String(payload.landmark || '').trim().slice(0, 160),
      lat: typeof payload.lat === 'number' ? Number(payload.lat.toFixed(5)) : null,
      lng: typeof payload.lng === 'number' ? Number(payload.lng.toFixed(5)) : null,
      sharedAt: ts,
    } : null,
    contactNote: String(payload.contactNote || 'Authorized demo contact only').slice(0, 120),
    createdAt: ts,
    acknowledgedAt: null,
    completedAt: null,
    observations: '',
    suggestClinicianFollowUp: false,
    declinedBy: [],
    mode: 'community_demo_only',
    history: [
      {
        status,
        ts,
        actor: payload.actor || 'patient',
        note: worker
          ? `Request sent to ${worker.name} (fictional demo ASHA worker). Awaiting acceptance.`
          : 'No available ASHA worker right now (fictional demo). Please call 112/108 or a trusted family contact.',
      },
    ],
  };

  s.requests.unshift(req);
  s.version += 1;
  persist();
  return { ok: true, request: req, worker, note: 'Local demo request only — no real government dispatch.' };
}

function transitionRequest(requestId, nextStatus, opts = {}) {
  const s = ensure();
  const req = s.requests.find((r) => r.id === requestId);
  if (!req) return { ok: false, status: 404, error: 'ASHA request not found.' };

  const target = String(nextStatus || '').toUpperCase();
  const allowed = ALLOWED_TRANSITIONS[req.status];
  if (!allowed || !allowed.has(target)) {
    return { ok: false, status: 409, error: `Invalid transition from ${req.status} to ${target}.` };
  }

  const workerId = opts.workerId || req.workerId;
  const isPatientCancel = opts.actor === 'patient' && target === 'CANCELLED';

  // Enforce worker-level authorization server-side (no cross-worker edits without reassignment!)
  if (!isPatientCancel && req.workerId && workerId && req.workerId !== workerId) {
    return { ok: false, status: 403, error: 'You are not authorized to modify another ASHA worker’s assigned request.' };
  }

  if (target === 'ACCEPTED') {
    if (req.acceptedBy && req.acceptedBy !== workerId) {
      return { ok: false, status: 409, error: 'Another ASHA worker has already accepted this request.' };
    }
    const w = s.workers.find((x) => x.id === workerId);
    if (!w) return { ok: false, status: 404, error: 'Worker not found.' };
    if (!w.available) {
      return { ok: false, status: 409, error: 'Unavailable workers cannot accept new requests. Switch status to Available first.' };
    }
    req.workerId = w.id;
    req.workerName = w.name;
    req.acceptedBy = w.id;
    req.acknowledgedAt = nowIso();
  }

  if (target === 'DECLINED' && workerId) {
    if (!req.declinedBy.includes(workerId)) req.declinedBy.push(workerId);
    if (opts.autoReassign) {
      const alt = findAvailableWorkers(req.declinedBy)[0] || null;
      req.history.push({ status: 'DECLINED', ts: nowIso(), actor: workerId, note: opts.note || 'Worker declined request.' });
      if (alt) {
        req.workerId = alt.id;
        req.workerName = alt.name;
        req.acceptedBy = null;
        req.status = 'REQUESTED';
        req.history.push({ status: 'REQUESTED', ts: nowIso(), actor: 'system', note: `Reassigned to ${alt.name}. Awaiting acceptance.` });
      } else {
        req.workerId = null;
        req.workerName = null;
        req.acceptedBy = null;
        req.status = 'UNAVAILABLE';
        req.history.push({ status: 'UNAVAILABLE', ts: nowIso(), actor: 'system', note: 'No other available ASHA worker found.' });
      }
      s.version += 1;
      persist();
      return { ok: true, request: req };
    }
  }

  if (target === 'COMPLETED') {
    req.completedAt = nowIso();
    if (typeof opts.observations === 'string') req.observations = opts.observations.trim().slice(0, 400);
    if (typeof opts.suggestClinicianFollowUp === 'boolean') req.suggestClinicianFollowUp = opts.suggestClinicianFollowUp;
  }

  req.status = target;
  req.history.push({
    status: target,
    ts: nowIso(),
    actor: opts.actor || workerId || 'system',
    note: String(opts.note || `Status updated to ${target}.`).slice(0, 200),
  });
  s.version += 1;
  persist();
  return { ok: true, request: req };
}

function getPatientRequests(patientId) {
  const s = ensure();
  return s.requests.filter((r) => r.patientId === patientId);
}

function getNearbyHelpers(patientId) {
  const s = ensure();
  return s.nearbyHelpers[patientId] || [];
}

function saveNearbyHelpers(patientId, list) {
  const s = ensure();
  if (!Array.isArray(list)) return { ok: false, error: 'Helpers list must be an array.' };
  const clean = list
    .map((h) => ({
      id: h.id || uid('hlp'),
      name: String(h.name || '').trim().slice(0, 80),
      relationship: String(h.relationship || 'Trusted helper').trim().slice(0, 40),
      phone: String(h.phone || '').replace(/[^\d+]/g, '').slice(0, 15),
      consented: Boolean(h.consented),
    }))
    .filter((h) => h.name && h.phone.length >= 10);
  s.nearbyHelpers[patientId] = clean;
  s.version += 1;
  persist();
  return { ok: true, helpers: clean };
}

module.exports = {
  getAssignedWorker,
  findAvailableWorkers,
  getPublicWorkers,
  getDashboard,
  setWorkerAvailability,
  createRequest,
  transitionRequest,
  getPatientRequests,
  getNearbyHelpers,
  saveNearbyHelpers,
};
