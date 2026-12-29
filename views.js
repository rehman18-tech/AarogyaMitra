// AarogyaMitra v2 role views: Hospital, Family, Doctor, Keypad Phone
// Preserves the approved warm ivory palette, heart-flower mark, and accessibility standards.
(function (global) {
  function timeToMinutes(t) {
    const m = String(t || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!m) return 9999;
    let hh = Number(m[1]) % 12;
    if (m[3].toUpperCase() === 'PM') hh += 12;
    return hh * 60 + Number(m[2]);
  }

  function fmtTime(iso, locale) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString(locale, {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      });
    } catch {
      return String(iso).slice(11, 16);
    }
  }

  function renderHospital(ctx) {
    const { state, L, T, esc, btn, row, icon, logo, dateLabel, hospDay, hospTab } = ctx;
    const today = state.serverInfo?.istToday;
    const tomorrow = state.serverInfo?.istTomorrow;
    const activeDate = hospDay === 'today' ? today : tomorrow;
    const doctors = state.doctors || [];
    const daySlots = (state.slots || []).filter((s) => s.date === activeDate);
    const activeBookings = (state.bookings || []).filter((b) => b.date === activeDate && b.status !== 'cancelled');
    const bySlot = new Map(activeBookings.map((b) => [b.slotId, b]));
    const times = [...new Set(daySlots.map((s) => s.time))].sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
    const now = Date.now();

    const rail =
      '<aside class="hosp-rail" aria-label="' + T('Desk navigation', 'డెస్క్ నావిగేషన్', 'डेस्क नेविगेशन') + '">' +
      '<div class="rail-brand">' + logo.replace('width="43" height="43"', 'width="30" height="30"') + '<span>' + L.hospital + '</span></div>' +
      btn('hosp-tab-desk', icon('cal', 18) + T('Schedule', 'షెడ్యూల్', 'शेड्यूल'), hospTab === 'desk' ? 'active' : '') +
      btn('hosp-tab-dir', icon('pin', 18) + T('Directory', 'జాబితా', 'सूची'), hospTab === 'dir' ? 'active' : '') +
      btn('hosp-day-today', T('Today', 'ఈరోజు', 'आज'), hospDay === 'today' ? 'active' : '') +
      btn('hosp-day-tomorrow', L.tomorrow, hospDay === 'tomorrow' ? 'active' : '') +
      btn('register', icon('plus', 18) + T('Register patient', 'రోగి నమోదు', 'पंजीकरण'), 'primary') +
      '</aside>';

    let content = '';
    if (hospTab === 'dir') {
      const cards = (state.patients || []).map((p) => {
        const pref = p.contactPreference === 'none'
          ? T('No phone', 'ఫోన్ లేదు', 'फ़ोन नहीं')
          : p.contactPreference === 'keypad'
            ? T('Keypad phone', 'కీప్యాడ్ ఫోన్', 'कीपैड फ़ोन')
            : T('Smartphone', 'స్మార్ట్‌ఫోన్', 'स्मार्टफ़ोन');
        return '<button type="button" class="dir-card" data-act="pass-id-' + esc(p.id) + '">' +
          '<b>' + esc(p.name) + '</b>' +
          '<small>' + esc(p.id) + ' · ' + (p.age ? (p.ageApprox ? '~' : '') + p.age + 'y' : T('Age N/A', 'వయసు లేదు', 'आयु नहीं')) + '</small>' +
          '<span class="badge-mode">' + pref + '</span>' +
          (p.duplicateOf ? '<span class="badge-mode badge-warn">' + T('Reviewed duplicate', 'నకిలీ తనిఖీ', 'डुप्लीकेट जाँचा गया') + '</span>' : '') +
          '</button>';
      }).join('');
      content =
        '<div class="hosp-header"><div><h1>' + T('Patient directory', 'రోగుల జాబితా', 'मरीज़ सूची') + '</h1>' +
        '<p class="muted">' + L.clinic + ' · ' + T('Fictional demo IDs only', 'నమూనా డెమో ఐడీలు మాత్రమే', 'केवल काल्पनिक डेमो आईडी') + '</p></div>' +
        btn('register', icon('plus') + T('Register patient', 'రోగి నమోదు', 'पंजीकरण'), 'primary') + '</div>' +
        '<div class="dir-grid">' + cards + '</div>';
    } else {
      const colStyle = 'grid-template-columns:86px repeat(' + Math.max(1, doctors.length) + ',minmax(200px,1fr))';
      let gridHtml = '<div class="cal-head">' + T('Time', 'సమయం', 'समय') + '</div>' +
        doctors.map((d) => '<div class="cal-head">' + esc(d.name) + '<small>' + esc(d.room) + ' · ' + esc(d.specialty) + '</small></div>').join('');

      const mobileItems = [];
      for (const t of times) {
        gridHtml += '<div class="cal-time">' + esc(t) + '</div>';
        for (const d of doctors) {
          const slot = daySlots.find((s) => s.time === t && s.doctorId === d.id);
          if (!slot) {
            gridHtml += '<div></div>';
            continue;
          }
          const bk = bySlot.get(slot.id);
          const isNew = bk && bk.highlightUntil && bk.highlightUntil > now;
          let cls = 'slot-card open';
          let label = T('Open slot', 'ఖాళీ స్లాట్', 'खाली स्लॉट');
          let sub = T('Tap to manage or block', 'నిర్వహించండి లేదా బ్లాక్ చేయండి', 'प्रबंधित या ब्लॉक करें');
          if (slot.blocked) {
            cls = 'slot-card blocked';
            label = T('Blocked', 'బ్లాక్ చేయబడింది', 'ब्लॉक');
            sub = esc(slot.blockReason || T('Unavailable', 'అందుబాటులో లేదు', 'उपलब्ध नहीं'));
          } else if (bk) {
            cls = 'slot-card ' + (bk.status === 'checked_in' ? 'checked' : 'booked') + (isNew ? ' highlight' : '');
            label = esc(bk.patientName) + ' · #' + bk.token;
            sub = (bk.status === 'checked_in'
              ? T('Checked in', 'హాజరు', 'चेक इन')
              : T('Booked', 'బుక్ అయింది', 'बुक')) + ' · ' + esc(bk.source);
          }
          const btnHtml = '<button type="button" class="' + cls + '" data-act="slot-sheet-' + esc(slot.id) + '"><b>' + label + '</b><small>' + sub + '</small></button>';
          gridHtml += btnHtml;
          mobileItems.push('<div class="entry"><div><b>' + esc(t) + ' · ' + esc(d.name) + '</b><small>' + esc(d.room) + '</small></div>' + btnHtml + '</div>');
        }
      }

      content =
        '<div class="hosp-header"><div><h1>' + T('Appointment desk', 'అపాయింట్‌మెంట్లు', 'अपॉइंटमेंट डेस्क') + '</h1>' +
        '<p class="muted">' + L.clinic + ' · <b>' + (hospDay === 'today' ? T('Today', 'ఈరోజు', 'आज') : L.tomorrow) + ' · ' + dateLabel(activeDate) + '</b></p></div>' +
        row(btn('add-slot', icon('plus', 18) + T('Add slot', 'స్లాట్ జోడించు', 'स्लॉट जोड़ें'), 'soft'), 'wrap') + '</div>' +
        (times.length
          ? '<div class="cal-wrap"><div class="cal-grid" style="' + colStyle + '">' + gridHtml + '</div></div>' +
            '<div class="mobile-agenda">' + mobileItems.join('') + '</div>'
          : '<div class="box"><p>' + T('No slots scheduled for this day yet.', 'ఈ రోజుకు స్లాట్లు లేవు.', 'इस दिन के लिए कोई स्लॉट नहीं है।') + '</p>' + btn('add-slot', icon('plus') + T('Add slot', 'స్లాట్ జోడించు', 'स्लॉट जोड़ें'), 'primary') + '</div>');
    }

    return '<div class="hosp-shell">' + rail + '<section class="hosp-main">' + content + '</section></div>';
  }

  function renderFamily(ctx) {
    const { state, L, T, esc, btn, row, icon, art, dateLabel, locale, visitDetailsFor } = ctx;
    const pid = window.mitraActivePatientId || 'AM-2048';
    const patient = (state.patients || []).find((p) => p.id === pid) || (state.patients || [])[0] || { id: 'AM-2048', name: 'Lakshmi Devi', caregiver: { name: 'Ravi Devi', relation: 'Son', consented: true } };
    const today = state.serverInfo?.istToday || '';
    const nextBk = (state.bookings || []).find((b) => b.patientId === patient.id && b.status !== 'cancelled' && (!today || b.date >= today));
    const latestAlert = (state.alerts || []).find((a) => a.patientId === patient.id);
    const updates = (state.familyUpdates || []).filter((u) => u.patientId === patient.id).slice(0, 8);
    const medAcks = (state.medicineAcks || []).filter((a) => a.patientId === patient.id && a.action === 'taken').slice(0, 4);
    const ashaUpdates = updates.filter((u) => String(u.text || '').toLowerCase().includes('asha'));

    const statusBadge = (al) => {
      if (!al) return '';
      if (al.status === 'pending') return '<span class="badge-mode badge-warn">' + icon('bell', 14) + T('Pending acknowledgment', 'చూడాల్సి ఉంది', 'प्रतिक्रिया बाकी') + '</span>';
      if (al.status === 'acknowledged') return '<span class="badge-mode badge-ok">' + icon('check', 14) + T('Seen by ', 'చూశారు: ', 'देखा: ') + esc(al.caregiverName) + '</span>';
      if (al.status === 'unavailable') return '<span class="badge-mode badge-err">' + T('Unavailable (no contact)', 'అందుబాటులో లేదు', 'उपलब्ध नहीं') + '</span>';
      return '<span class="badge-mode badge-err">' + T('Failed (simulated)', 'విఫలమైంది', 'विफल') + '</span>';
    };

    return (
      '<div class="fam-hero">' +
      '<div class="fam-portrait"><img src="lakshmi.png" alt="Patient"></div>' +
      '<div style="flex:1"><h1 style="font-size:32px">' + T('Care for ' + esc(patient.name.split(' ')[0]), esc(patient.name.split(' ')[0]) + ' గారి సంరక్షణ', esc(patient.name.split(' ')[0]) + ' जी की देखभाल') + '</h1>' +
      '<p class="muted">' + esc(patient.caregiver?.name || 'Authorized caregiver') + ' · ' + T('Authorized demo family member (no full medical records shown)', 'అనుమతించబడిన కుటుంబ సభ్యుడు', 'अधिकृत परिवार सदस्य') + '</p></div>' +
      btn('role-patient', L.patient, 'soft') +
      '</div>' +
      '<div class="cols">' +
      '<section class="box">' +
      row('<h2>' + T('1. Emergency & ASHA status', '1. అత్యవసర & ఆశా స్థితి', '1. आपातकालीन व आशा स्थिति') + '</h2>' + (latestAlert ? statusBadge(latestAlert) : ''), 'spread') +
      (latestAlert
        ? '<div class="alert-status-box ' + esc(latestAlert.status) + '">' +
          '<b>' + (latestAlert.status === 'pending'
            ? T('Test alert received (demo only)', 'డెమో అలర్ట్ వచ్చింది', 'डेमो अलर्ट मिला')
            : latestAlert.status === 'acknowledged'
              ? T('Acknowledged by ', 'చూశారు: ', 'देखा गया: ') + esc(latestAlert.caregiverName)
              : esc(latestAlert.status)) + '</b>' +
          '<p style="margin:6px 0 0;font-size:14px">' + esc(latestAlert.note) + '</p>' +
          (latestAlert.status === 'pending'
            ? '<div style="margin-top:12px">' + btn('ack-' + esc(latestAlert.id), icon('check', 18) + T('Acknowledge test alert', 'నేను చూశాను', 'मैंने देख लिया'), 'primary') + '</div>'
            : '') +
          '</div>'
        : '<p class="status">' + T('No active emergency alerts.', 'ప్రస్తుతం అత్యవసర అలర్ట్‌లు లేవు.', 'अभी कोई आपातकालीन अलर्ट नहीं है।') + '</p>') +
      '<div class="sec-label">' + T('ASHA assistance updates', 'ఆశా సహాయ అప్‌డేట్లు', 'आशा सहायता अपडेट') + '</div>' +
      (ashaUpdates.length
        ? ashaUpdates.slice(0, 3).map((u) => '<div class="fam-event"><div><b>' + esc(u.text) + '</b><small>' + esc(fmtTime(u.createdAt, locale)) + '</small></div></div>').join('')
        : '<p class="muted" style="font-size:14px">' + T('No ASHA requests shared yet.', 'ఆశా అభ్యర్థనలు లేవు.', 'कोई आशा अनुरोध साझा नहीं हुआ।') + '</p>') +
      '<div class="sec-label" style="margin-top:16px">' + T('2. Recent care activity', '2. ఇటీవలి సంరక్షణ కార్యకలాపాలు', '2. हाल की देखभाल गतिविधि') + '</div>' +
      '<div class="fam-timeline">' +
      (updates.length
        ? updates.map((u) =>
            '<div class="fam-event">' +
            '<span class="symbol ' + (u.kind === 'test_alert' ? 'warm' : '') + '" style="width:36px;height:36px">' + icon(u.kind === 'test_alert' ? 'bell' : u.kind === 'alert_ack' || u.kind === 'med_ack' ? 'check' : 'cal', 17) + '</span>' +
            '<div><div>' + esc(u.text) + '</div><small>' + esc(fmtTime(u.createdAt, locale)) + ' · ' + esc(u.caregiverName || 'Authorized caregiver') + '</small></div>' +
            '</div>'
          ).join('')
        : '<p class="muted">' + T('Updates will appear here when shared.', 'అప్‌డేట్లు ఇక్కడ కనిపిస్తాయి.', 'साझा अपडेट यहाँ दिखेंगे।') + '</p>') +
      '</div>' +
      '<p class="muted" style="margin-top:14px;font-size:13px">' + T('Acknowledgment only means the caregiver saw the alert. Never assume help is on the way. No GPS tracking.', 'చూశారు అంటే సందేశం గమనించారు అని మాత్రమే అర్థం.', 'देखने का अर्थ केवल अलर्ट देखना है।') + '</p>' +
      '</section>' +
      '<aside class="box visit">' +
      '<h2>' + T('3. ' + L.next, '3. ' + L.next, '3. ' + L.next) + '</h2>' +
      visitDetailsFor(nextBk) +
      '<div class="divider" style="margin-top:14px;padding-top:12px">' +
      '<h3 style="margin:0 0 8px">' + T('4. Medicine acknowledgements', '4. మందుల గుర్తింపులు', '4. दवा की पुष्टि') + '</h3>' +
      (medAcks.length
        ? medAcks.map((a) => '<div style="font-size:14px;margin:4px 0">✅ <b>' + esc(a.label) + '</b> · ' + esc(a.date) + ' ' + esc(a.time) + '</div>').join('')
        : '<p class="muted" style="font-size:13.5px;margin:0">' + T('No acknowledgements logged yet.', 'ఇంకా గుర్తింపులు లేవు.', 'अभी कोई पुष्टि दर्ज नहीं है।') + '</p>') +
      '<small style="display:block;margin-top:8px">' + T('An unacknowledged reminder never automatically means a missed dose.', 'గుర్తించని రిమైండర్ మిస్ అయిన డోస్ కాదు.', 'बिना पुष्टि का अनुस्मारक छूटी खुराक नहीं होता।') + '</small>' +
      '</div>' +
      '<div class="divider" style="margin-top:14px;padding-top:12px">' +
      '<small>' + T('For urgent situations, always call 112 or 108 directly.', 'అత్యవసరమైతే నేరుగా 112 లేదా 108కు కాల్ చేయండి.', 'आपात स्थिति में सीधे 112 या 108 मिलाएँ।') + '</small>' +
      '</div></aside></div>'
    );
  }

  function renderDoctor(ctx) {
    const { state, L, T, esc, btn, row, icon, art, dateLabel, docTab, docPatientId, docDraft, externalRecordsState } = ctx;
    const patients = state.patients || [];
    const activePid = window.mitraActivePatientId || docPatientId;
    const activePatient = patients.find((p) => p.id === activePid) || patients.find((p) => p.id === docPatientId) || patients[0];
    const today = state.serverInfo?.istToday || '';
    const allPatientBookings = (state.bookings || []).filter((b) => b.patientId === activePatient.id);
    const activeUpcoming = allPatientBookings.filter((b) => b.status !== 'cancelled' && (!today || b.date >= today));
    const historicalBookings = allPatientBookings.filter((b) => b.status === 'cancelled' || (today && b.date < today));
    const patientBookings = activeUpcoming;
    const patientRx = (state.prescriptions || []).filter((r) => r.patientId === activePatient.id);
    const pendingRx = patientRx.filter((r) => r.status === 'pending_review');
    const activeRx = patientRx.find((r) => r.status === 'active');
    const patientConsents = (state.consents || []).filter((c) => c.patientId === activePatient.id);
    const activeConsent = patientConsents.find((c) => c.status === 'approved');
    const latestConsent = patientConsents[0];
    const accessLogs = (state.accessLog || []).filter((l) => l.patientId === activePatient.id).slice(0, 6);

    const queuePane =
      '<aside class="box doc-pane ' + (docTab !== 'queue' ? 'hidden-mobile' : '') + '">' +
      '<div class="sec-label">' + T('Patient queue', 'రోగుల వరుస', 'मरीज़ कतार') + '</div>' +
      patients.map((p) => {
        const bk = (state.bookings || []).find((b) => b.patientId === p.id && b.status !== 'cancelled');
        const sel = p.id === activePatient.id;
        return '<button type="button" class="entry" style="' + (sel ? 'background:#e8f5ee;border-radius:12px;padding:12px 10px' : 'padding:12px 6px') + '" data-act="doc-sel-' + esc(p.id) + '">' +
          '<div><b>' + esc(p.name) + '</b><small>' + esc(p.id) + (bk ? ' · #' + bk.token + ' · ' + esc(bk.time) : '') + '</small>' +
          (p.contactPreference === 'none' ? '<span class="badge-mode">' + T('No phone', 'ఫోన్ లేదు', 'फ़ोन नहीं') + '</span>' : '') +
          '</div>' + icon('right', 16) + '</button>';
      }).join('') +
      '</aside>';

    const allergyHtml = (activePatient.allergies && activePatient.allergies.length)
      ? '<div class="allergy-banner">' + icon('sos', 20) + '<span>' + T('Allergies: ', 'అలర్జీలు: ', 'एलर्जी: ') + esc(activePatient.allergies.join(', ')) + '</span></div>'
      : '<div class="no-records-banner">' + icon('check', 18) + '<span>' + T('No records available (do not assume no allergies)', 'రికార్డులు అందుబాటులో లేవు', 'कोई रिकॉर्ड उपलब्ध नहीं') + '</span></div>';

    const consentSection =
      '<div class="sec-label">' + T('Transfer of care (demo)', 'ఇతర క్లినిక్ రికార్డులు', 'अन्य क्लिनिक से रिकॉर्ड') + '</div>' +
      '<div class="status" style="margin:8px 0">' +
      (activeConsent
        ? '<span class="badge-mode badge-ok">' + icon('check', 14) + T('Active consent', 'అనుమతి ఉంది', 'सक्रिय सहमति') + '</span> ' +
          '<div style="margin-top:6px;font-size:14px"><b>' + esc(activeConsent.sourceClinic) + '</b> → ' + esc(activeConsent.requesterClinic) + '<br>' +
          '<small>' + T('Purpose: ', 'ఉద్దేశ్యం: ', 'उद्देश्य: ') + esc(activeConsent.purpose) + ' · ' + esc(activeConsent.consentMethod || 'demo') + '</small></div>' +
          '<div class="wrap" style="margin-top:10px">' +
          btn('ext-load-' + esc(activePatient.id), T('Load authorized records', 'రికార్డులు చూడండి', 'रिकॉर्ड देखें'), 'soft') +
          btn('cns-revoke-' + esc(activeConsent.id), T('Revoke', 'రద్దు చేయండి', 'रद्द करें'), 'sos') +
          btn('cns-expire-' + esc(activeConsent.id), T('Simulate expiry', 'గడువు ముగించు', 'समाप्ति दिखाएँ'), '') +
          '</div>'
        : latestConsent && latestConsent.status === 'pending'
          ? '<span class="badge-mode badge-warn">' + T('Consent requested — awaiting decision', 'అనుమతి కోసం వేచి ఉంది', 'सहमति लंबित') + '</span>' +
            '<p style="font-size:14px;margin:8px 0"><b>' + esc(latestConsent.requesterDoctor) + '</b> requests <code>' + esc(latestConsent.scope.join(', ')) + '</code> from ' + esc(latestConsent.sourceClinic) + ' for ' + latestConsent.durationMinutes + ' min.</p>' +
            '<div class="wrap">' +
            btn('cns-approve-' + esc(latestConsent.id), T('Approve (patient)', 'అనుమతించు', 'मंज़ूर करें'), 'primary') +
            btn('cns-inperson-' + esc(latestConsent.id), T('Documented in-person', 'నేరుగా అనుమతి', 'प्रत्यक्ष सहमति'), 'soft') +
            btn('cns-deny-' + esc(latestConsent.id), T('Deny', 'తిరస్కరించు', 'अस्वीकार'), 'sos') +
            '</div>'
          : '<p style="font-size:14px;margin:0 0 10px">' + (latestConsent ? T('Previous request: ', 'మునుపటి అభ్యర్థన: ', 'पिछला अनुरोध: ') + '<b>' + esc(latestConsent.status) + '</b>. ' : '') +
            T('Start a scoped transfer-of-care request from Sri Padmavathi Clinic, Vijayawada.', 'శ్రీ పద్మావతి క్లినిక్ నుండి రికార్డుల అభ్యర్థన ప్రారంభించండి.', 'श्री पद्मावती क्लिनिक से रिकॉर्ड अनुरोध शुरू करें।') + '</p>' +
            btn('cns-req-' + esc(activePatient.id), icon('plus', 16) + T('Request external records', 'రికార్డులు అభ్యర్థించండి', 'रिकॉर्ड का अनुरोध करें'), 'soft')) +
      '</div>' +
      (externalRecordsState && externalRecordsState.patientId === activePatient.id && externalRecordsState.records?.length
        ? externalRecordsState.records.map((r) =>
            '<div class="tl-item"><b>' + esc(r.title) + '</b> <span class="badge-mode">v' + r.version + '</span>' +
            '<p style="margin:6px 0;font-size:14px">' + esc(r.body) + '</p>' +
            '<small>' + esc(r.clinicName) + ' · ' + esc(r.author) + ' · ' + esc(r.date) + '</small></div>'
          ).join('')
        : '');

    const chartPane =
      '<section class="box doc-pane ' + (docTab !== 'chart' ? 'hidden-mobile' : '') + '">' +
      row('<div><h2>' + esc(activePatient.name) + '</h2><small>' + esc(activePatient.id) + ' · ' + esc(activePatient.locality) + ' · ' + (activePatient.age ? activePatient.age + 'y' : T('Age N/A', 'వయసు లేదు', 'आयु नहीं')) + '</small></div><span class="badge-mode">' + esc(activePatient.contactPreference) + '</span>', 'spread') +
      allergyHtml +
      '<div class="sec-label">' + T('Upcoming appointments', 'రాబోయే అపాయింట్‌మెంట్లు', 'आगामी मुलाकातें') + '</div>' +
      '<div class="timeline">' +
      (patientBookings.length
        ? patientBookings.map((b) =>
            '<div class="tl-item"><b>' + dateLabel(b.date) + ' · ' + esc(b.time) + ' · #' + b.token + '</b>' +
            '<small>' + esc(b.doctorName) + ' · ' + esc(b.clinicName) + ' · ' + esc(b.status) + ' (' + esc(b.source) + ')</small></div>'
          ).join('')
        : '<div class="tl-item">' + T('No active upcoming appointments.', 'రాబోయే అపాయింట్‌మెంట్ లేదు.', 'कोई आगामी मुलाकात नहीं।') + '</div>') +
      '</div>' +
      (historicalBookings.length
        ? '<details style="margin:8px 0"><summary style="cursor:pointer;font-size:13px;font-weight:700;color:var(--muted)">' + T('Historical & cancelled bookings (' + historicalBookings.length + ')', 'మునుపటి / రద్దు చేసినవి (' + historicalBookings.length + ')', 'पिछली / रद्द की गईं (' + historicalBookings.length + ')') + '</summary><div class="hist-list">' +
          historicalBookings.slice(0, 8).map((b) =>
            '<div class="hist-row"><b>' + dateLabel(b.date) + ' · ' + esc(b.time) + ' · #' + b.token + '</b> · ' + esc(b.status) + '<br><small class="muted">' + esc(b.doctorName || '') + ' · ' + esc(b.source || '') + '</small></div>'
          ).join('') + '</div></details>'
        : '') +
      consentSection +
      (accessLogs.length
        ? '<div class="sec-label">' + T('Access log', 'యాక్సెస్ లాగ్', 'एक्सेस लॉग') + '</div>' +
          accessLogs.map((l) => '<div class="activity-item"><span><b>' + esc(l.action) + '</b> — ' + esc(l.note) + '</span><time>' + esc(String(l.ts).slice(11, 19)) + '</time></div>').join('')
        : '') +
      '</section>';

    const rxPane =
      '<section class="box doc-pane ' + (docTab !== 'rx' ? 'hidden-mobile' : '') + '">' +
      '<div class="sec-label">' + T('Prescription & verification', 'మందుల చీటీ & నిర్ధారణ', 'पर्चा और सत्यापन') + '</div>' +
      '<p style="font-size:13px" class="muted">' + T('Clinician must verify medicine, dose, and timing before reminders activate. No treatment advice generated.', 'రిమైండర్లు ప్రారంభించే ముందు వైద్యులు తనిఖీ చేయాలి.', 'अनुस्मारक शुरू करने से पहले डॉक्टर की पुष्टि ज़रूरी है।') + '</p>' +
      (activeRx
        ? '<div class="rx-item"><div class="spread"><b>v' + activeRx.version + ' · ' + T('Active', 'సక్రియం', 'सक्रिय') + '</b><span class="badge-mode badge-ok">' + icon('check', 13) + T('Verified', 'నిర్ధారించబడింది', 'सत्यापित') + '</span></div>' +
          activeRx.items.map((it) => '<div style="font-size:14px;margin-top:6px"><b>' + esc(it.medicine) + '</b> — ' + esc(it.dose) + ' · ' + esc(it.timing) + '</div>').join('') +
          '<div style="margin-top:10px">' + btn('rx-disc-' + esc(activeRx.id), T('Discontinue & cancel reminders', 'నిలిపివేసి రిమైండర్లు రద్దు చేయి', 'रोकें और अनुस्मारक रद्द करें'), 'sos') + '</div></div>'
        : '<div class="no-records-banner">' + T('No active prescription.', 'సక్రియ మందుల చీటీ లేదు.', 'कोई सक्रिय पर्चा नहीं।') + '</div>') +
      pendingRx.map((r) =>
        '<div class="rx-item unclear">' +
        '<div class="spread"><b>v' + r.version + ' · ' + T('Pending review', 'సమీక్షలో ఉంది', 'समीक्षा लंबित') + '</b><span class="badge-mode badge-warn">' + esc(r.source) + '</span></div>' +
        (r.extractionLabel ? '<div class="badge-mode badge-warn" style="margin:6px 0">' + esc(r.extractionLabel) + '</div>' : '') +
        r.items.map((it, idx) =>
          '<div class="compare-grid" style="margin-top:8px">' +
          '<div class="status" style="margin:0;padding:8px;font-size:13px"><b>' + T('Source', 'మూలం', 'स्रोत') + '</b><br>' + esc(it.medicine || '—') + '<br>' + T('Dose: ', 'మోతాదు: ', 'खुराक: ') + esc(it.dose || '(blank — review)') + '<br>' + T('Timing: ', 'సమయం: ', 'समय: ') + esc(it.timing || '(blank)') + '</div>' +
          '<div class="form-stack" style="margin:0">' +
          '<input id="rxv-dose-' + esc(r.id) + '-' + idx + '" placeholder="' + T('Dose (required)', 'మోతాదు', 'खुराक') + '" value="' + esc(it.dose || '') + '">' +
          '<input id="rxv-time-' + esc(r.id) + '-' + idx + '" placeholder="' + T('Timing (e.g. 8:00 AM)', 'సమయం', 'समय') + '" value="' + esc(it.timing || '') + '">' +
          '</div></div>'
        ).join('') +
        '<div style="margin-top:10px">' + btn('rx-verify-' + esc(r.id), icon('check', 16) + T('Verify & activate reminders', 'నిర్ధారించి రిమైండర్లు ప్రారంభించు', 'सत्यापित कर अनुस्मारक शुरू करें'), 'primary') + '</div>' +
        '</div>'
      ).join('') +
      '<div class="sec-label">' + T('New clinician draft / fixture upload', 'కొత్త డ్రాఫ్ట్ / అప్‌లోడ్', 'नया ड्राफ्ट / अपलोड') + '</div>' +
      '<form id="rx-draft-form" class="form-stack">' +
      '<div class="form-field"><label for="rx-med">' + T('Medicine (fictional)', 'మందు పేరు (నమూనా)', 'दवा का नाम (काल्पनिक)') + '</label><input id="rx-med" value="' + esc(docDraft.medicine || 'Medicine A (fictional demo)') + '"></div>' +
      '<div class="form-field"><label for="rx-dose">' + T('Dose', 'మోతాదు', 'खुराक') + '</label><input id="rx-dose" placeholder="1 tablet" value="' + esc(docDraft.dose || '') + '"></div>' +
      '<div class="form-field"><label for="rx-time">' + T('Timing', 'సమయం', 'समय') + '</label><input id="rx-time" placeholder="8:00 AM & 8:00 PM" value="' + esc(docDraft.timing || '8:00 AM') + '"></div>' +
      '<div class="wrap">' +
      '<button type="submit" class="primary">' + T('Save draft for review', 'డ్రాఫ్ట్ సేవ్ చేయి', 'ड्राफ्ट सहेजें') + '</button>' +
      btn('rx-fixture-upload', T('Load fixture upload', 'నమూనా అప్‌లోడ్', 'नमूना अपलोड'), 'soft') +
      '</div></form></section>';

    return (
      '<div class="spread dash"><div><h1>' + L.dr + '</h1><p class="muted">' + L.clinic + ' · ' + T('Fictional demo chart workspace', 'నమూనా క్లినికల్ వర్క్‌స్పేస్', 'काल्पनिक क्लिनिकल कार्यक्षेत्र') + '</p></div>' +
      btn('role-hospital', L.hospital, 'soft') + '</div>' +
      '<div class="doc-tabs" role="tablist">' +
      btn('doc-tab-queue', T('Queue', 'వరుస', 'कतार'), docTab === 'queue' ? 'active' : '') +
      btn('doc-tab-chart', T('Chart', 'చార్ట్', 'चार्ट'), docTab === 'chart' ? 'active' : '') +
      btn('doc-tab-rx', T('Rx', 'మందులు', 'पर्चा'), docTab === 'rx' ? 'active' : '') +
      '</div>' +
      '<div class="doc-grid">' + queuePane + chartPane + rxPane + '</div>'
    );
  }

  function renderPhone(ctx) {
    const { state, L, T, esc, btn, row, icon, phoneState, locale } = ctx;
    const patient = (state.patients || []).find((p) => p.id === phoneState.patientId) || (state.patients || [])[0];
    const events = (state.phoneEvents || []).slice(0, 10);
    const activeRem = (state.reminders || []).find((r) => r.patientId === patient.id && r.status === 'active');

    const keys = [
      ['1', 'SOS'], ['2', 'BOOK'], ['3', 'VISITS'],
      ['4', ''], ['5', ''], ['6', ''],
      ['7', ''], ['8', ''], ['9', ''],
      ['*', ''], ['0', 'REPEAT'], ['#', ''],
    ];

    const noPhoneNotice = patient.contactPreference === 'none'
      ? '<div class="voice-warn"><b>' + T('No-phone patient selected', 'ఫోన్ లేని రోగి', 'बिना फ़ोन मरीज़') + '</b><br>' +
        T('Use the printable pictorial schedule and authorized follow-up slip instead of calling.', 'కాల్ బదులుగా ప్రింట్ చేసిన షెడ్యూల్ వాడండి.', 'कॉल के बजाय प्रिंट शेड्यूल का उपयोग करें।') +
        '<div style="margin-top:8px">' + btn('pass-id-' + esc(patient.id), T('Print follow-up card', 'కార్డు ప్రింట్ చేయి', 'कार्ड प्रिंट करें'), 'soft') + '</div></div>'
      : '';

    return (
      '<div class="spread dash"><div><h1>' + T('Keypad phone demo', 'కీప్యాడ్ ఫోన్ డెమో', 'कीपैड फ़ोन डेमो') + '</h1>' +
      '<p class="muted">' + T('Browser simulation only — no carrier, no real phone number, no live calls', 'బ్రౌజర్ సిమ్యులేషన్ మాత్రమే — నిజమైన కాల్స్ లేవు', 'केवल ब्राउज़र सिमुलेशन — कोई असली कॉल नहीं') + '</p></div>' +
      btn('role-patient', L.patient, 'soft') + '</div>' +
      noPhoneNotice +
      '<div class="phone-layout">' +
      '<div class="handset" aria-label="' + T('Simulated feature phone', 'డెమో కీప్యాడ్ ఫోన్', 'डेमो कीपैड फ़ोन') + '">' +
      '<div class="speaker-slots"><i></i><i></i><i></i></div>' +
      '<div class="lcd" role="status" aria-live="polite">' +
      '<div class="lcd-top"><span>' + (phoneState.mode === 'outbound' ? 'OUTBOUND • 1-WAY' : 'INBOUND • HELPLINE') + '</span><span>' + (phoneState.speechAvailable ? 'VOICE' : 'TEXT ONLY') + '</span></div>' +
      '<div class="lcd-body">' + esc(phoneState.screen) + '</div>' +
      '<div class="lcd-soft"><span>' + esc(phoneState.leftSoft || 'Call') + '</span><span>' + esc(phoneState.rightSoft || 'End') + '</span></div>' +
      '</div>' +
      '<div class="call-row">' +
      btn('ph-answer', icon('check', 16) + T('Call / Answer', 'కాల్ / ఎత్తండి', 'कॉल / उठाएँ'), 'key-call') +
      btn('ph-hangup', icon('close', 16) + T('Hang up', 'కట్ చేయండి', 'काटें'), 'key-hang') +
      '</div>' +
      '<div class="keypad">' +
      keys.map(([k, lbl]) => '<button type="button" class="dial-key" data-act="ph-key-' + (k === '*' ? 'star' : k === '#' ? 'hash' : k) + '">' + k + (lbl ? '<small>' + lbl + '</small>' : '') + '</button>').join('') +
      '</div></div>' +
      '<section class="box">' +
      '<div class="sec-label">' + T('Simulation controls', 'సిమ్యులేషన్ నియంత్రణలు', 'सिमुलेशन नियंत्रण') + '</div>' +
      '<div class="form-field" style="margin-bottom:12px"><label for="ph-patient">' + T('Demo patient', 'డెమో రోగి', 'डेमो मरीज़') + '</label>' +
      '<select id="ph-patient">' + (state.patients || []).map((p) => '<option value="' + esc(p.id) + '" ' + (p.id === patient.id ? 'selected' : '') + '>' + esc(p.name) + ' (' + esc(p.contactPreference) + ')</option>').join('') + '</select></div>' +
      '<div class="wrap" style="margin-bottom:12px">' +
      btn('ph-mode-outbound', T('Simulate due reminder', 'రిమైండర్ కాల్ పంపు', 'रिमाइंडर कॉल भेजें'), 'primary') +
      btn('ph-miss', T('Simulate missed call', 'మిస్డ్ కాల్', 'मिस्ड कॉल'), 'soft') +
      btn('ph-mode-inbound', T('Call demo helpline', 'హెల్ప్‌లైన్ కాల్', 'हेल्पलाइन कॉल'), 'soft') +
      btn('ph-clock', T('Advance clock +1h', 'గడియారం +1గంట', 'घड़ी +1 घंटा'), 'soft') +
      '</div>' +
      '<p class="muted" style="font-size:13px">' + (activeRem
        ? T('Next active reminder: ', 'తదుపరి రిమైండర్: ', 'अगला अनुस्मारक: ') + '<b>' + esc(activeRem.label) + '</b> (' + esc(activeRem.time) + '). '
        : T('No active approved reminder. ', 'సక్రియ రిమైండర్ లేదు. ', 'कोई सक्रिय अनुस्मारक नहीं। ')) +
      T('Local scheduler requires a running server process. Playback is never proof a medicine was taken.', 'లోకల్ షెడ్యూలర్ కోసం సర్వర్ నడవాలి.', 'लोकल शेड्यूलर के लिए सर्वर चालू रहना चाहिए।') + '</p>' +
      '<div class="sec-label">' + T('Backend phone events', 'ఫోన్ ఈవెంట్లు', 'फ़ोन घटनाएँ') + '</div>' +
      '<div class="activity-list">' +
      (events.length
        ? events.map((e) => '<div class="activity-item"><span><b>' + esc(e.direction) + ' · ' + esc(e.outcome) + '</b> — ' + esc(e.note) + '</span><time>' + esc(fmtTime(e.ts, locale)) + '</time></div>').join('')
        : '<div class="activity-item">' + T('No phone events yet.', 'ఈవెంట్లు ఇంకా లేవు.', 'अभी कोई घटना नहीं।') + '</div>') +
      '</div></section></div>'
    );
  }

  global.mitraViews = { renderHospital, renderFamily, renderDoctor, renderPhone };
})(window);
