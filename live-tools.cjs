// Centralized, extensible tool registry for the Gemini Live Autonomous Voice Agent.
// Reuses existing server-side dispatchAgentTool() — zero duplicated business logic, zero arbitrary code/DOM execution.
const ALLOWED_VIEWS = new Set([
  'patient', 'hospital', 'doctor', 'care', 'phone', 'asha',
  'visits', 'meds', 'card', 'family', 'records', 'emergency',
]);

const healthMemory = require('./health-memory.cjs');
const ashaService = require('./asha-service.cjs');

const EXTRA_LIVE_TOOLS = [
  {
    name: 'get_patient_health_summary',
    description: 'Retrieve a concise summary of the authenticated patient health memory (conditions, allergies, last consultation, active prescriptions, upcoming follow-ups, recent symptoms).',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'get_medical_history',
    description: 'Retrieve clinician-verified medical conditions and patient-reported symptoms separately for the authenticated patient.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'get_previous_consultations',
    description: 'Retrieve previous doctor consultation notes for the authenticated patient.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'get_active_prescriptions',
    description: 'Retrieve active and discontinued prescriptions for the authenticated patient.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'get_documented_allergies',
    description: 'Retrieve documented allergies (returns "No records available" when empty — never assumes no allergies).',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'get_upcoming_followups',
    description: 'Retrieve scheduled, due, or overdue follow-ups recommended by the doctor.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'get_medication_acknowledgements',
    description: 'Retrieve medicine acknowledgement history (missing acknowledgements do not prove missed doses).',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'record_patient_reported_symptom',
    description: 'Persist a patient-reported symptom (strictly separated from clinician-verified diagnoses) into health memory.',
    parameters: {
      type: 'OBJECT',
      properties: {
        symptom: { type: 'STRING' },
        onset: { type: 'STRING' },
        severity: { type: 'STRING' },
        notes: { type: 'STRING' },
      },
      required: ['symptom'],
    },
  },
  {
    name: 'create_followup_reminder',
    description: 'Schedule a deduplicated follow-up reminder date and reason for the authenticated patient.',
    parameters: {
      type: 'OBJECT',
      properties: {
        date: { type: 'STRING' },
        reason: { type: 'STRING' },
        instructions: { type: 'STRING' },
      },
      required: ['date', 'reason'],
    },
  },
  {
    name: 'request_asha_assistance',
    description: 'Create a persistent local demo ASHA assistance request (REQUESTED/UNAVAILABLE) after explicit patient confirmation. Never claims real government dispatch.',
    parameters: {
      type: 'OBJECT',
      properties: {
        reason: { type: 'STRING' },
        assistanceType: { type: 'STRING', description: 'urgent_community, routine_home_visit, medicine_assistance, followup_assistance, or elderly_support' },
        landmark: { type: 'STRING' },
        confirmed: { type: 'BOOLEAN' },
      },
      required: ['reason'],
    },
  },
  {
    name: 'get_assigned_asha_worker',
    description: 'Retrieve the assigned fictional ASHA worker profile and availability for the authenticated patient.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'check_asha_availability',
    description: 'Check real current availability of ASHA workers in the local demo database.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'get_asha_request_status',
    description: 'Retrieve the actual current status of the patient’s ASHA assistance requests from the backend database.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'cancel_asha_request',
    description: 'Cancel an active ASHA assistance request after explicit confirmation.',
    parameters: {
      type: 'OBJECT',
      properties: {
        requestId: { type: 'STRING' },
        confirmed: { type: 'BOOLEAN' },
      },
      required: ['requestId'],
    },
  },
  {
    name: 'schedule_asha_home_visit',
    description: 'Schedule a routine ASHA home visit request after explicit confirmation.',
    parameters: {
      type: 'OBJECT',
      properties: {
        reason: { type: 'STRING' },
        scheduledFor: { type: 'STRING' },
        confirmed: { type: 'BOOLEAN' },
      },
      required: ['reason'],
    },
  },
  {
    name: 'get_authorized_nearby_contacts',
    description: 'Retrieve authorized trusted nearby helpers (neighbour, relative, ASHA) configured by the patient.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'get_active_asha_requests',
    description: 'Retrieve active ASHA assistance requests for the authenticated patient.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'list_medication_reminders',
    description: 'List active and paused medication reminders for the authenticated patient.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'create_medication_reminder',
    description: 'Create a persistent medication reminder (supports time, date, repeat daily/today, and inMinutes for demo 1-minute reminders).',
    parameters: {
      type: 'OBJECT',
      properties: {
        label: { type: 'STRING' },
        time: { type: 'STRING' },
        date: { type: 'STRING' },
        repeat: { type: 'STRING' },
        inMinutes: { type: 'NUMBER' },
        confirmed: { type: 'BOOLEAN' },
      },
      required: ['label'],
    },
  },
  {
    name: 'update_medication_reminder',
    description: 'Update an existing medication reminder time or label.',
    parameters: {
      type: 'OBJECT',
      properties: {
        reminderId: { type: 'STRING' },
        label: { type: 'STRING' },
        time: { type: 'STRING' },
      },
      required: ['reminderId'],
    },
  },
  {
    name: 'pause_medication_reminder',
    description: 'Pause or resume a medication reminder.',
    parameters: {
      type: 'OBJECT',
      properties: {
        reminderId: { type: 'STRING' },
        paused: { type: 'BOOLEAN' },
      },
      required: ['reminderId'],
    },
  },
  {
    name: 'delete_medication_reminder',
    description: 'Delete a medication reminder after confirmation.',
    parameters: {
      type: 'OBJECT',
      properties: {
        reminderId: { type: 'STRING' },
        confirmed: { type: 'BOOLEAN' },
      },
      required: ['reminderId'],
    },
  },
  {
    name: 'acknowledge_medication',
    description: 'Record that the patient reported taking, snoozing, or needing help with a scheduled medicine reminder.',
    parameters: {
      type: 'OBJECT',
      properties: {
        reminderId: { type: 'STRING' },
        label: { type: 'STRING' },
        action: { type: 'STRING', description: 'taken, later, or help' },
      },
      required: ['reminderId'],
    },
  },
  {
    name: 'get_patient_profile',
    description: 'Retrieve the authorized demo patient profile (name, age, locality, contact preference, allergies, linked consented caregiver).',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'list_upcoming_appointments',
    description: 'List all active (confirmed or checked-in) appointments for the authorized demo patient.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'navigate_website',
    description: 'Open an allowlisted page or dialog in the live AarogyaMitra website so the patient can see it while speaking.',
    parameters: {
      type: 'OBJECT',
      properties: {
        view: {
          type: 'STRING',
          description: 'Target view: patient, hospital, doctor, care, phone, visits, meds, card, family, records, or emergency.',
        },
      },
      required: ['view'],
    },
  },
  {
    name: 'open_prescription_upload',
    description: 'Open the voice-guided prescription upload view (camera or file picker) so the patient can upload a prescription for clinician verification.',
    parameters: { type: 'OBJECT', properties: {} },
  },
];

function getLiveFunctionDeclarations(baseTools) {
  return [...baseTools, ...EXTRA_LIVE_TOOLS];
}

function executeLiveTool(name, args = {}, deps) {
  const { dispatchAgentTool, getState, istDate, patientId = 'AM-2048' } = deps;
  const safeArgs = args && typeof args === 'object' ? args : {};

  // ---- Persistent Health Memory Tools (strictly isolated to session patientId!) ----
  if (name === 'get_patient_health_summary') {
    const s = healthMemory.getSummary(patientId);
    return { result: s ? { ok: true, summary: s } : { ok: false, error: 'No memory record found.' }, uiAction: { type: 'navigate', view: 'doctor' } };
  }
  if (name === 'get_medical_history') {
    const p = healthMemory.getPatient(patientId);
    if (!p) return { result: { ok: false, error: 'No records available.' }, uiAction: null };
    return {
      result: {
        ok: true,
        clinicianVerifiedConditions: p.conditions,
        patientReportedSymptoms: p.symptoms,
        aiSummaries: p.aiSummaries,
        note: p.conditions.length ? undefined : 'No previous medical conditions on file.',
      },
      uiAction: { type: 'navigate', view: 'doctor' },
    };
  }
  if (name === 'get_previous_consultations') {
    const p = healthMemory.getPatient(patientId);
    return {
      result: p ? { ok: true, consultations: p.consultations, message: p.consultations.length ? undefined : 'No previous consultations on file.' } : { ok: false, error: 'Not found.' },
      uiAction: { type: 'navigate', view: 'doctor' },
    };
  }
  if (name === 'get_active_prescriptions') {
    const p = healthMemory.getPatient(patientId);
    return {
      result: p ? { ok: true, active: p.prescriptions.filter((r) => r.status === 'active'), discontinued: p.prescriptions.filter((r) => r.status !== 'active') } : { ok: false, error: 'Not found.' },
      uiAction: { type: 'navigate', view: 'meds' },
    };
  }
  if (name === 'get_documented_allergies') {
    const p = healthMemory.getPatient(patientId);
    return {
      result: p ? { ok: true, allergies: p.allergies, message: p.allergies.length ? undefined : 'No records available (do not assume no allergies).' } : { ok: false, error: 'Not found.' },
      uiAction: null,
    };
  }
  if (name === 'get_upcoming_followups') {
    const p = healthMemory.getPatient(patientId);
    return {
      result: p ? { ok: true, followUps: p.followUps } : { ok: false, error: 'Not found.' },
      uiAction: null,
    };
  }
  if (name === 'get_medication_acknowledgements') {
    const p = healthMemory.getPatient(patientId);
    return {
      result: p ? { ok: true, acknowledgements: p.acknowledgements, note: 'Missing acknowledgements are NOT evidence of missed doses.' } : { ok: false, error: 'Not found.' },
      uiAction: null,
    };
  }
  if (name === 'record_patient_reported_symptom') {
    return { result: healthMemory.recordSymptom(patientId, safeArgs), uiAction: null };
  }
  if (name === 'create_followup_reminder') {
    return { result: healthMemory.createFollowUp(patientId, safeArgs), uiAction: null };
  }
  if (name === 'get_assigned_asha_worker') {
    const w = ashaService.getAssignedWorker(patientId);
    return {
      result: w ? { ok: true, worker: w } : { ok: true, worker: null, message: 'No ASHA worker assigned to this patient.' },
      uiAction: { type: 'navigate', view: 'asha' },
    };
  }
  if (name === 'check_asha_availability') {
    const avail = ashaService.findAvailableWorkers();
    return {
      result: { ok: true, availableCount: avail.length, workers: avail },
      uiAction: null,
    };
  }
  if (name === 'get_asha_request_status') {
    const reqs = ashaService.getPatientRequests(patientId);
    const statusText = {
      REQUESTED: 'Request submitted, awaiting worker acceptance. Do NOT claim the worker accepted or is travelling.',
      ACCEPTED: 'The worker accepted your request. Travel has NOT yet been confirmed — do NOT say they are on the way or arriving shortly.',
      ON_THE_WAY: 'The worker has indicated they are on the way. Do NOT invent an arrival time or distance.',
      ARRIVED: 'The worker has reported arrival.',
      COMPLETED: 'The assistance request has been completed.',
      DECLINED: 'The worker declined this request.',
      CANCELLED: 'This assistance request was cancelled.',
      UNAVAILABLE: 'No ASHA worker is currently available.',
    };
    const latest = reqs[0] || null;
    return {
      result: {
        ok: true,
        count: reqs.length,
        latest: latest ? { ...latest, accurateStatement: statusText[latest.status] || latest.status } : null,
        requests: reqs.slice(0, 5),
      },
      uiAction: null,
    };
  }
  if (name === 'cancel_asha_request') {
    if (!safeArgs.confirmed) {
      return { result: { ok: true, status: 'confirmation_required', message: 'Ask explicit confirmation before cancelling the ASHA request.' }, uiAction: null };
    }
    const out = ashaService.transitionRequest(safeArgs.requestId, 'CANCELLED', { actor: 'patient', note: 'Cancelled via Mitra voice agent.' });
    return { result: out, uiAction: out.ok ? { type: 'navigate', view: 'patient' } : null };
  }
  if (name === 'schedule_asha_home_visit') {
    if (!safeArgs.confirmed) {
      return { result: { ok: true, status: 'confirmation_required', message: 'Read back the home visit reason and time, then ask explicit confirmation before scheduling.' }, uiAction: null };
    }
    const out = ashaService.createRequest(patientId, {
      reason: safeArgs.reason,
      assistanceType: 'routine_home_visit',
      scheduledFor: safeArgs.scheduledFor || null,
      actor: 'live_agent',
    });
    return { result: out, uiAction: out.ok ? { type: 'navigate', view: 'asha' } : null };
  }
  if (name === 'get_authorized_nearby_contacts') {
    return {
      result: { ok: true, helpers: ashaService.getNearbyHelpers(patientId) },
      uiAction: null,
    };
  }
  if (name === 'get_active_asha_requests') {
    const reqs = ashaService.getPatientRequests(patientId).filter((r) => ['REQUESTED', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED'].includes(r.status));
    return { result: { ok: true, count: reqs.length, requests: reqs }, uiAction: null };
  }
  if (name === 'list_medication_reminders') {
    const st = getState();
    const list = (st.reminders || []).filter((r) => r.patientId === patientId);
    return { result: { ok: true, count: list.length, reminders: list }, uiAction: { type: 'navigate', view: 'meds' } };
  }
  if (name === 'create_medication_reminder') {
    if (!safeArgs.confirmed) {
      return { result: { ok: true, status: 'confirmation_required', message: 'Read back the medicine reminder label and time, then ask explicit confirmation.' }, uiAction: null };
    }
    const out = dispatchAgentTool('schedule_reminder', { label: safeArgs.label, time: safeArgs.time, date: safeArgs.date, repeat: safeArgs.repeat }, { patientId, source: 'live_agent' });
    return { result: out, uiAction: out.ok ? { type: 'navigate', view: 'meds' } : null };
  }
  if (name === 'update_medication_reminder') {
    const st = getState();
    const r = (st.reminders || []).find((x) => x.id === safeArgs.reminderId && x.patientId === patientId);
    if (!r) return { result: { ok: false, error: 'Reminder not found for this patient.' }, uiAction: null };
    if (safeArgs.label) r.label = String(safeArgs.label).trim().slice(0, 100);
    if (safeArgs.time) r.time = String(safeArgs.time).trim().slice(0, 20);
    return { result: { ok: true, reminder: r }, uiAction: { type: 'navigate', view: 'meds' } };
  }
  if (name === 'pause_medication_reminder') {
    const st = getState();
    const r = (st.reminders || []).find((x) => x.id === safeArgs.reminderId && x.patientId === patientId);
    if (!r) return { result: { ok: false, error: 'Reminder not found for this patient.' }, uiAction: null };
    r.status = safeArgs.paused === false ? 'active' : 'paused';
    return { result: { ok: true, reminder: r }, uiAction: { type: 'navigate', view: 'meds' } };
  }
  if (name === 'delete_medication_reminder') {
    if (!safeArgs.confirmed) {
      return { result: { ok: true, status: 'confirmation_required', message: 'Ask explicit confirmation before deleting this reminder.' }, uiAction: null };
    }
    const st = getState();
    const before = (st.reminders || []).length;
    st.reminders = (st.reminders || []).filter((x) => !(x.id === safeArgs.reminderId && x.patientId === patientId));
    if (st.reminders.length === before) return { result: { ok: false, error: 'Reminder not found.' }, uiAction: null };
    return { result: { ok: true, deletedId: safeArgs.reminderId }, uiAction: { type: 'navigate', view: 'meds' } };
  }
  if (name === 'acknowledge_medication') {
    const st = getState();
    if (!Array.isArray(st.medicineAcks)) st.medicineAcks = [];
    const ack = {
      id: 'mack-' + Date.now(),
      patientId,
      reminderId: safeArgs.reminderId,
      label: String(safeArgs.label || 'Verified medicine').slice(0, 100),
      date: istDate(0),
      action: ['taken', 'later', 'help'].includes(safeArgs.action) ? safeArgs.action : 'taken',
      source: 'patient_reported',
      ts: new Date().toISOString(),
    };
    st.medicineAcks.unshift(ack);
    return { result: { ok: true, acknowledgement: ack }, uiAction: null };
  }
  if (name === 'request_asha_assistance') {
    if (!safeArgs.confirmed) {
      return {
        result: { ok: true, status: 'confirmation_required', message: 'Ask explicit confirmation before creating a persistent ASHA assistance request.' },
        uiAction: null,
      };
    }
    const out = ashaService.createRequest(patientId, {
      reason: safeArgs.reason,
      assistanceType: safeArgs.assistanceType || 'urgent_community',
      landmark: safeArgs.landmark || '',
      locationConsent: Boolean(safeArgs.landmark),
      actor: 'live_agent',
    });
    if (out.ok && !out.duplicate) {
      // Also mirror into family updates if consented via state
      const st = getState();
      const pt = (st?.patients || []).find((p) => p.id === patientId);
      if (pt?.caregiver?.consented) {
        st.familyUpdates.unshift({
          id: 'fam-' + Date.now(),
          patientId,
          caregiverName: pt.caregiver.name,
          kind: 'assistant_note',
          text: `ASHA assistance (${out.request.status}): ${out.request.reason} [${out.request.id}] (demo only).`,
          createdAt: new Date().toISOString(),
        });
      }
    }
    return { result: out, uiAction: out.ok ? { type: 'navigate', view: 'asha' } : null };
  }

  if (name === 'get_patient_profile') {
    const st = getState();
    const p = (st.patients || []).find((x) => x.id === patientId);
    if (!p) return { result: { ok: false, error: 'Patient profile not found.' }, uiAction: null };
    return {
      result: {
        ok: true,
        profile: {
          id: p.id,
          name: p.name,
          age: p.age,
          locality: p.locality,
          language: p.language,
          contactPreference: p.contactPreference,
          caregiver: p.caregiver ? { name: p.caregiver.name, relation: p.caregiver.relation, consented: Boolean(p.caregiver.consented) } : null,
          allergies: p.allergies || [],
        },
      },
      uiAction: { type: 'navigate', view: 'card' },
    };
  }

  if (name === 'list_upcoming_appointments') {
    const st = getState();
    const bookings = (st.bookings || []).filter((b) => b.patientId === patientId && b.status !== 'cancelled');
    return {
      result: { ok: true, count: bookings.length, appointments: bookings, istToday: istDate(0), istTomorrow: istDate(1) },
      uiAction: { type: 'navigate', view: 'visits' },
    };
  }

  if (name === 'open_prescription_upload') {
    return {
      result: {
        ok: true,
        status: 'upload_ui_opened',
        note: 'Camera/file picker UI opened in Records. Uploads go to clinician pending review — never activate unverified reminders or fabricate OCR.',
      },
      uiAction: { type: 'navigate', view: 'records' },
    };
  }

  if (name === 'navigate_website') {
    const view = String(safeArgs.view || '').trim().toLowerCase();
    if (!ALLOWED_VIEWS.has(view)) {
      return { result: { ok: false, error: `Unsupported view: ${view}` }, uiAction: null };
    }
    return {
      result: { ok: true, navigatedTo: view },
      uiAction: { type: 'navigate', view },
    };
  }

  // Delegate all 11 core healthcare tools directly to the existing server-side engine
  const allowlist = new Set([
    'find_hospitals', 'find_doctors', 'check_available_slots',
    'book_appointment', 'reschedule_appointment', 'cancel_appointment',
    'get_authorized_medical_history', 'get_verified_prescriptions',
    'schedule_reminder', 'notify_authorized_family', 'create_emergency_request',
  ]);
  if (!allowlist.has(name)) {
    return { result: { ok: false, error: `Tool not allowlisted: ${name}` }, uiAction: null };
  }

  const out = dispatchAgentTool(name, safeArgs, { patientId, source: 'live_agent' });
  let uiAction = null;
  if (out.ok) {
    if (name === 'book_appointment' && out.booking) uiAction = { type: 'navigate', view: 'hospital' };
    else if (name === 'reschedule_appointment' && out.booking) uiAction = { type: 'navigate', view: 'hospital' };
    else if (name === 'cancel_appointment' && out.booking) uiAction = { type: 'navigate', view: 'visits' };
    else if (name === 'notify_authorized_family') uiAction = { type: 'navigate', view: 'care' };
    else if (name === 'get_verified_prescriptions') uiAction = { type: 'navigate', view: 'meds' };
    else if (name === 'get_authorized_medical_history') uiAction = { type: 'navigate', view: 'doctor' };
    else if (name === 'schedule_reminder') uiAction = { type: 'navigate', view: 'meds' };
    else if (name === 'create_emergency_request') uiAction = { type: 'navigate', view: 'emergency' };
  }
  return { result: out, uiAction };
}

module.exports = { getLiveFunctionDeclarations, executeLiveTool, ALLOWED_VIEWS };
