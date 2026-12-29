// AarogyaMitra v2 client controller — preserves approved patient UI & wires transactional backend.
const $ = (id) => document.getElementById(id);
const panel = $('panel');
const locale = ['en-IN', 'te-IN', 'hi-IN'];
const langCodes = ['en', 'te', 'hi'];
const langNames = ['English', 'తెలుగు', 'हिन्दी'];

let lang = Number(localStorage.mitraLang || 0);
let role = normalizeRole(location.hash.slice(1) || 'patient');
let state = null;
let serverOnline = false;
let es = null;

// Mitra turn-based session state
let sessionState = 'idle'; // idle | listening | interpreting | awaiting | acting | speaking | error
let handsfree = false;
let voiceRec = null;
let speaking = false;
let voiceMuted = false;
let currentAudio = null;
let currentTtsAbort = null;
let selectedTtsVoice = localStorage.mitraTtsVoice || 'Kore';
let lastTtsProvider = 'pending';
let chatHistory = [];
let transcriptLog = []; // { role: 'you' | 'mitra', text, lang, tools? }
// Single-language browser ASR is independent of the page and reply settings.
let draftHint = locale.includes(localStorage.mitraBrowserMic32) ? localStorage.mitraBrowserMic32 : 'te-IN';
let replyPreference = 'auto';
let detectedSpeech = '';
let lastSpokenLocale = 'te-IN';
let cloudConsent = false;
let liveDraftText = '';
let turnSession = null;
let lastPrompt = '';
let lastModeBadge = 'guided';
let lastFallbackNote = '';
let lastTtsRetryable = false;
let voiceCheckMsg = '';
const VOICE_PREVIEW_TE = 'నమస్కారం అండి! నేను మీ మిత్రని. ఈ రోజు మీరు ఎలా ఉన్నారు? మీకు ఏం సహాయం కావాలో చెప్పండి.';
let conv = {
  step: 'start', // start | pick | confirm | done
  slotId: null,
  date: null,
  time: null,
  doctorId: 'doc-1',
  remindAt: null,
  remindDate: null,
  notifyFamily: false,
  idempotencyKey: null,
  availableSlots: [],
};

// Role UI states
let hospDay = 'tomorrow';
let hospTab = 'desk';
let docTab = 'chart';
let docPatientId = 'AM-2048';
let docDraft = { medicine: 'Medicine A (fictional demo)', dose: '', timing: '8:00 AM' };
let externalRecordsState = null;

let phoneState = {
  patientId: 'AM-2048',
  mode: 'inbound', // inbound | outbound
  stage: 'idle', // idle | ringing | playing | menu | book | done
  screen: 'AarogyaMitra Demo Phone\nPress Call for helpline\nor Simulate due reminder.',
  leftSoft: 'Call',
  rightSoft: 'End',
  speechAvailable: false,
  slots: [],
};

function normalizeRole(r) {
  if (r === 'family') return 'care';
  return ['patient', 'hospital', 'doctor', 'care', 'asha', 'phone'].includes(r) ? r : 'patient';
}

const T = (...a) => a[lang] || a[0];
const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const btn = (a, txt, c = '') => '<button type="button" class="' + c + '" data-act="' + esc(a) + '">' + txt + '</button>';
const row = (v, c = 'row') => '<div class="' + c + '">' + v + '</div>';
const opt = (a, c) => btn(a, (L[c || a] || c || a) + icon('right', 18), 'ticket');
const wave = '<span class="wave">' + [7, 18, 28, 15, 24, 13, 6].map((n, i) => '<i style="--h:' + n + 'px;--d:-' + i * 130 + 'ms"></i>').join('') + '</span>';

const labels = (T=(...a)=>a[lang]||a[0]) => ({
  home: T('Home', 'హోమ్', 'होम'),
  book: T('Book a visit', 'అపాయింట్‌మెంట్', 'अपॉइंटमेंट लें'),
  visits: T('My visits', 'నా సందర్శనలు', 'मेरी मुलाकातें'),
  meds: T('My medicines', 'నా మందులు', 'मेरी दवाएँ'),
  family: T('My family', 'నా కుటుంబం', 'मेरा परिवार'),
  records: T('Records', 'రికార్డులు', 'रिकॉर्ड'),
  card: T('Health card', 'ఆరోగ్య కార్డు', 'स्वास्थ्य कार्ड'),
  help: T('Emergency', 'అత్యవసరం', 'आपातकाल'),
  patient: T('Patient', 'రోగి', 'मरीज़'),
  hospital: T('Hospital', 'ఆసుపత్రి', 'अस्पताल'),
  doctor: T('Doctor', 'వైద్యులు', 'डॉक्टर'),
  care: T('Family', 'కుటుంబం', 'परिवार'),
  asha: T('ASHA Worker', 'ఆశా కార్యకర్త', 'आशा कार्यकर्ता'),
  phone: T('Phone', 'ఫోన్', 'फ़ोन'),
  talk: T('Talk to Mitra', 'మిత్రతో మాట్లాడండి', 'मित्र से बोलें'),
  roles: T('Demo views', 'డెమో వీక్షణలు', 'डेमो दृश्य'),
  next: T('Next appointment', 'తదుపరి అపాయింట్‌మెంట్', 'अगली मुलाकात'),
  plan: T('Today’s plan', 'ఈ రోజు ప్రణాళిక', 'आज की योजना'),
  back: T('Back', 'వెనక్కి', 'वापस'),
  done: T('Done', 'సరే', 'ठीक है'),
  tomorrow: T('Tomorrow', 'రేపు', 'कल'),
  yes: T('Confirm', 'నిర్ధారించు', 'पुष्टि करें'),
  no: T('Cancel', 'రద్దు', 'रद्द करें'),
  demo: T('Local demo • Fictional records', 'స్థానిక డెమో • నమూనా సమాచారం', 'स्थानीय डेमो • काल्पनिक डेटा'),
  dr: T('Dr. Ananya Rao', 'డా. అనన్య రావు', 'डॉ. अनन्या राव'),
  clinic: T('Mitra Clinic, Guntur', 'మిత్ర క్లినిక్, గుంటూరు', 'मित्र क्लिनिक, गुंटूर'),
  gp: T('General physician', 'జనరల్ ఫిజిషియన్', 'जनरल फिज़िशियन'),
  incoming: T('One-way reminder', 'మందుల రిమైండర్', 'दवा अनुस्मारक'),
});
let L = labels();

const istDay = (n = 0) => new Date(Date.now() + 19800000 + 86400000 * n).toISOString().slice(0, 10);
const dateLabel = (when,loc=locale[lang]) => {
  if (!when) return '';
  return new Date(when + 'T12:00:00+05:30').toLocaleDateString(loc, {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata',
  });
};

function newIdemKey() {
  return 'idem-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
}

function getMatchingVoice() {
  if (!window.speechSynthesis) return null;
  const target = locale[lang].slice(0, 2);
  // NEVER play Telugu/Hindi in an English voice by default!
  return window.speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith(target)) || null;
}

function stopAudioAndMic() {
  ++turnEpoch
  clearTimeout(resumeTimer)
  awaitingModel?.abort()
  awaitingModel=null
  if(currentAudio?.cancelWait)currentAudio.cancelWait()
  if(currentAudio) currentAudio.onplaying=currentAudio.onended=currentAudio.onerror=null

  speaking = false;
  if (turnSession) {
    try { turnSession.cancel(); } catch {}
  }
  window.MitraPlayback?.stop();
  if (currentTtsAbort) {
    try { currentTtsAbort.abort(); } catch {}
    currentTtsAbort = null;
  }
  if (currentAudio) {
    try { currentAudio.pause(); currentAudio.src = ''; } catch {}
    currentAudio = null;
  }
  if (voiceRec) {
    voiceRec.onend = voiceRec.onresult = voiceRec.onerror = null;
    try { voiceRec.abort(); } catch {}
    voiceRec = null;
  }
  window.MitraVoice?.stop();
  window.speechSynthesis?.cancel();
  if (sessionState === 'listening' || sessionState === 'speaking') {
    sessionState = 'idle';
  }
}

function setSessionState(next) {
  sessionState = next;
  const stage = $('voice-stage');
  if (stage) stage.dataset.state = next;
  const el = $('state-pill');
  if (el) {
    el.className = 'state-pill ' + next;
    el.textContent = {
      idle: T('Ready', 'సిద్ధం', 'तैयार'),
      listening: T('Listening…', 'వింటున్నాను…', 'सुन रही हूँ…'),
      interpreting: T('Thinking…', 'ఆలోచిస్తున్నాను…', 'सोच रही हूँ…'),
      awaiting: T('Awaiting confirmation', 'నిర్ధారణ కోసం వేచి ఉంది', 'पुष्टि की प्रतीक्षा'),
      acting: T('Acting…', 'చేస్తున్నాను…', 'कार्य जारी…'),
      speaking: T('Speaking…', 'మాట్లాడుతున్నాను…', 'बोल रही हूँ…'),
      error: T('Needs attention', 'సమస్య వచ్చింది', 'ध्यान दें'),
    }[next] || next;
  }
}

function updateTtsBadge(label) {
  lastTtsProvider = label;
  const el = $('tts-provider-chip');
  if (el) el.textContent = label;
}

async function speakText(text, onDone, lineId = null, cacheable = false, targetLocaleOverride = null, waitMs = 5500) {
  stopAudioAndMic()
  const epoch=turnEpoch
  const notice = $('notice');
  const targetLocale = targetLocaleOverride || (window.MitraTurn ? window.MitraTurn.responseLanguage(detectedSpeech, replyPreference, lastSpokenLocale) : locale[lang]);
  lastTtsRetryable = false;
  if (voiceMuted) {
    setSessionState(conv.step === 'confirm' ? 'awaiting' : 'idle');
    return false;
  }

  // Use MitraPlayback with 4.2s timeout so patients NEVER wait 20-45s in silence!
  if (window.MitraPlayback) {
    setSessionState('interpreting');
    const result = await window.MitraPlayback.play({
      text,
      locale: targetLocale,
      clipId: lineId,
      waitMs,
      onProvider: (prov) => {if(epoch===turnEpoch){speaking=true;setSessionState('speaking');updateTtsBadge(prov+' · '+targetLocale)}},
      getLocal:async signal=>{
        const langKey=targetLocale==='hi-IN'?'hi':targetLocale==='en-IN'?'en':speechStyle==='mix'?'mix':'te'
        const res=await fetch('/api/local-voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,lang:langKey}),signal})
        if(!res.ok)throw Error('No local voice')
        return res.blob()
      },
      getAudio: async (signal) => {
        if (!state?.serverInfo?.geminiConfigured) throw new Error('tts_unconfigured');
        const r = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({ text, voice: selectedTtsVoice, cacheable: cacheable || Boolean(lineId) }),
        });
        if (!r.ok) throw new Error('tts_' + r.status);
        return await r.blob();
      },
    });
    if(epoch!==turnEpoch)return false;
    speaking = false;
    if (result === 'ended') {
      voiceCheckMsg = '';
      setSessionState(conv.step === 'confirm' ? 'awaiting' : 'idle');
      onDone?.();
      return true;
    }
    if (result === 'cancelled') {
      setSessionState('idle');
      return false;
    }
    if (result === 'blocked') {
      voiceCheckMsg = T('Tap Repeat to hear audio (browser paused autoplay).', 'ఆడియో వినడానికి Repeat నొక్కండి.', 'आवाज़ सुनने के लिए दोहराएँ दबाएँ।');
      if (notice) notice.textContent = voiceCheckMsg;
      setSessionState(conv.step === 'confirm' ? 'awaiting' : 'idle');
      return false;
    }
    lastTtsRetryable = true;
    updateTtsBadge(`Text caption · ${targetLocale} (${result})`);
    voiceCheckMsg = T(
      'Audio delayed or unavailable (' + result + '). Caption shown immediately — tap Repeat to retry.',
      'ఆడియో ఆలస్యమైంది లేదా అందుబాటులో లేదు. టెక్స్ట్ చూపించబడింది — మళ్లీ ప్రయత్నించడానికి Repeat నొక్కండి.',
      'आवाज़ उपलब्ध नहीं है। टेक्स्ट स्क्रीन पर है — दोहराएँ दबाएँ।'
    );
    if (notice) notice.textContent = voiceCheckMsg;
    setSessionState(conv.step === 'confirm' ? 'awaiting' : 'idle');
    return false;
  }
  return false;
}

async function api(path, method = 'GET', body = null,signal) {
  const opts = { method, headers: {},signal };
  if (body !== null) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (data && data.state) {
    state = data.state;
  }
  return { ok: res.ok, status: res.status, data };
}

let pollTimer = null;
let pollInFlight = false;
let sseChannel = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    sseChannel = new BroadcastChannel('arogyamitra-state');
    sseChannel.onmessage = (ev) => {
      const next = ev?.data?.state;
      if (next && (!state || next.version !== state.version)) {
        state = next;
        serverOnline = true;
        render();
      }
    };
  }
} catch {}

function disconnectSSE() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  if (es) {
    try { es.close(); } catch {}
    es = null;
  }
}

async function pollStateOnce() {
  if (document.hidden || pollInFlight) return;
  pollInFlight = true;
  try {
    const vRes = await fetchWithTimeout('/api/state-version', { cache: 'no-store' }, 3000);
    if (!vRes.ok) throw new Error('HTTP ' + vRes.status);
    const { version } = await vRes.json();
    serverOnline = true;
    hideBootstrapRetryBanner();
    if (!state || version !== state.version) {
      const sRes = await fetchWithTimeout('/api/state', { cache: 'no-store' }, 5000);
      if (!sRes.ok) throw new Error('HTTP ' + sRes.status);
      const nextState = await sRes.json();
      state = nextState;
      try { sseChannel?.postMessage({ state: nextState }); } catch {}
      render();
      window.renderPatientAshaTracker?.();
      const alBox = $('emergency-alert-status');
      if (alBox) updateEmergencyAlertBox(alBox);
    }
  } catch {
    serverOnline = false;
  } finally {
    pollInFlight = false;
  }
}

// Short-lived version polling keeps 0 persistent HTTP/1.1 connections open so browsers
// can never hit the 6-connection-per-origin limit regardless of how many tabs are open.
function connectSSE() {
  disconnectSSE();
  if (document.hidden) return;
  pollTimer = setInterval(pollStateOnce, 5000);
}

window.addEventListener('pagehide', disconnectSSE);
window.addEventListener('beforeunload', disconnectSSE);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) disconnectSSE();
  else {
    pollStateOnce();
    connectSSE();
  }
});

async function fetchWithTimeout(url, opts = {}, ms = 5000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function showBootstrapRetryBanner(msg) {
  let b = document.getElementById('mitra-retry-banner');
  if (!b) {
    b = document.createElement('div');
    b.id = 'mitra-retry-banner';
    b.style.cssText = 'position:sticky;top:0;z-index:900;display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;padding:10px 16px;background:#fff3cd;color:#4f3500;border-bottom:1px solid #ecd18a;font:600 14px/1.4 system-ui,sans-serif';
    document.body.prepend(b);
  }
  b.innerHTML = '<span>' + esc(msg) + '</span><button type="button" id="mitra-retry-btn" style="padding:6px 14px;border-radius:999px;border:1px solid #b58900;background:#fff;color:#4f3500;font:700 13px/1 system-ui,sans-serif;cursor:pointer">Retry connection</button>';
  const btnEl = document.getElementById('mitra-retry-btn');
  if (btnEl) btnEl.onclick = () => {
    btnEl.disabled = true;
    btnEl.textContent = 'Retrying…';
    bootstrap();
  };
}

function hideBootstrapRetryBanner() {
  document.getElementById('mitra-retry-banner')?.remove();
}

async function bootstrap() {
  try {
    const res = await fetchWithTimeout('/api/state', { cache: 'no-store' }, 5000);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    state = await res.json();
    serverOnline = true;
    lastModeBadge = 'ready';
    phoneState.speechAvailable = Boolean(getMatchingVoice());
    hideBootstrapRetryBanner();
    render();
    connectSSE();
    return;
  } catch {
    serverOnline = false;
    if (!state) state = fallbackLocalState();
    render();
    showBootstrapRetryBanner('Could not reach live server in time. Showing offline demo mode.');
  }
}

function fallbackLocalState() {
  const today = istDay(0);
  const tomorrow = istDay(1);
  return {
    version: 0,
    doctors: [{ id: 'doc-1', name: 'Dr. Ananya Rao', specialty: 'General physician', room: 'Room 1' }],
    clinics: [{ id: 'clinic-1', name: 'Mitra Clinic, Guntur' }],
    patients: [{ id: 'AM-2048', name: 'Lakshmi Devi', age: 68, locality: 'Guntur', language: 'te', contactPreference: 'keypad', caregiver: { name: 'Ravi Devi', relation: 'Son', consented: true }, allergies: ['Penicillin (fictional demo)'] }],
    slots: [
      { id: 'local-1', date: tomorrow, time: '9:00 AM', doctorId: 'doc-1', blocked: false, fee: 'Free demo visit' },
      { id: 'local-2', date: tomorrow, time: '10:30 AM', doctorId: 'doc-1', blocked: false, fee: 'Free demo visit' },
      { id: 'local-3', date: tomorrow, time: '11:00 AM', doctorId: 'doc-1', blocked: false, fee: 'Free demo visit' },
    ],
    bookings: [],
    reminders: [{ id: 'r1', patientId: 'AM-2048', label: 'Morning medicines', date: tomorrow, time: '8:00 AM', status: 'active' }, { id: 'r2', patientId: 'AM-2048', label: 'Evening medicines', date: tomorrow, time: '8:00 PM', status: 'active' }],
    prescriptions: [],
    consents: [],
    accessLog: [],
    alerts: [],
    familyUpdates: [],
    phoneEvents: [],
    activityLog: [{ ts: new Date().toISOString(), mode: 'guided', message: 'Server unreachable — offline fallback mode.' }],
    serverInfo: { mode: 'guided', geminiConfigured: false, istToday: today, istTomorrow: tomorrow },
  };
}

function show(title, contents, wide = false) {
  if(!String(contents).includes('id="voice-stage"')){audioPlan=null;careStep=null}

  stopAudioAndMic();
  panel.classList.toggle('wide-dialog', Boolean(wide));
  panel.innerHTML =
    row('<h2 id="title">' + title + '</h2><button class="x" type="button" aria-label="' + T('Close', 'మూసివేయి', 'बंद करें') + '" data-act="close">' + icon('close') + '</button>', 'spread') +
    contents;
  panel.setAttribute('aria-labelledby', 'title');
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}

function closePanel() {
  handsfree=false;careStep=null;
  stopAudioAndMic();
  if (panel.open) panel.close();
}

panel.onclose = stopAudioAndMic;
panel.onclick = (e) => {
  if (e.target === panel) {
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closePanel();
  }
};

function visitDetailsFor(v) {
  if (!v) return '<p>' + T('No visits scheduled', 'అపాయింట్‌మెంట్ లేదు', 'कोई मुलाकात तय नहीं') + '</p>';
  return row(art('doc') + '<div><h3>' + esc(v.doctorName || L.dr) + '</h3><span class="muted">' + L.gp + '</span></div>') +
    row(icon('cal', 19) + '<b>' + dateLabel(v.date) + ' · ' + esc(v.time) + ' · #' + v.token + '</b>', 'row divider') +
    row(icon('pin', 19) + esc(v.clinicName || L.clinic));
}

function medLabel(lbl) {
  const s = String(lbl || '');
  if (s === 'Morning medicines') return T('Morning medicines', 'ఉదయం మందులు', 'सुबह की दवाएँ');
  if (s === 'Evening medicines') return T('Evening medicines', 'సాయంత్రం మందులు', 'शाम की दवाएँ');
  if (s === 'Afternoon medicines') return T('Afternoon medicines', 'మధ్యాహ్నం మందులు', 'दोपहर की दवाएँ');
  return esc(s);
}

function medRows() {
  const pid = window.mitraActivePatientId || 'AM-2048';
  const active = (state.reminders || []).filter((r) => r.patientId === pid && r.status === 'active');
  if (!active.length) {
    return '<p class="muted">' + T('No active medicine reminders. Doctor must verify a plan first.', 'సక్రియ మందుల రిమైండర్లు లేవు. ముందుగా వైద్యులు నిర్ధారించాలి.', 'कोई सक्रिय दवा अनुस्मारक नहीं। पहले डॉक्टर से सत्यापन आवश्यक है।') + '</p>';
  }
  return active.slice(0, 4).map((r, i) =>
    btn('meds', '<span class="symbol ' + (i % 2 ? 'warm' : '') + '">' + icon(i % 2 ? 'bell' : 'pill') + '</span><span><b>' + medLabel(r.label) + '</b><small>' + esc(r.time) + ' · ' + T('Voice reminder', 'వాయిస్ రిమైండర్', 'वॉइस रिमाइंडर') + '</small></span>' + icon('right', 18), 'entry')
  ).join('');
}

function home() {
  const activePid = window.mitraActivePatientId || 'AM-2048';
  const today = state.serverInfo?.istToday || istDay(0);
  const activePatient = (state.patients || []).find((p) => p.id === activePid) || { id: activePid, name: activePid === 'AM-2050' ? 'Ramesh Babu' : activePid === 'AM-2051' ? 'Sita Kumari' : 'Lakshmi Devi' };
  const firstName = String(activePatient.name || 'Lakshmi').split(' ')[0];
  const upcomingBks = (state.bookings || []).filter((b) => b.patientId === activePid && b.status !== 'cancelled' && b.date >= today);
  const nextBk = upcomingBks[0] || null;
  const ask = T('How are you<br>feeling <em>today?</em>', 'ఈ రోజు మీరు<br>ఎలా ఉన్నారు?', 'आज आप<br>कैसा महसूस कर रहे हैं?');
  return '<section class="hero">' +
    row(icon('sun', 24) + T('Namaskaram, ' + esc(firstName) + '!', 'నమస్కారం ' + esc(firstName) + ' గారు!', 'नमस्ते ' + esc(firstName) + ' जी!'), 'row hello') +
    '<h1>' + ask + '</h1>' +
    row(btn('talk', icon('mic', 26) + L.talk + wave, 'talk primary') + btn('type', icon('key', 23) + T('Type instead', 'టైప్ చేయండి', 'टाइप करें')), 'row actions') +
    '<img src="lakshmi.png" alt="Lakshmi smiling while using her phone">' +
    '</section>' +
    row(
      row(row('<h2>' + L.plan + '</h2>' + btn('meds', T('View all', 'అన్నీ చూడండి', 'सभी देखें') + icon('arrow', 18), 'text'), 'spread') + medRows(), 'box') +
      row(row('<h2>' + L.next + '</h2>' + btn(nextBk ? 'visits' : 'book', nextBk ? icon('arrow') : icon('plus'), 'symbol soft').replace('<button', '<button aria-label="' + L.visits + '"'), 'spread') + visitDetailsFor(nextBk), 'box visit'),
      'cols'
    ) +
    row(['book', 'meds', 'card', 'family'].map((k) => btn(k, art(k) + '<span>' + L[k] + '</span>' + icon('right', 18))).join(''), 'shortcuts') +
    '<div class="box" style="margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">' +
      '<div><h3 style="margin:0">' + T('Medical history & follow-ups', 'ఆరోగ్య చరిత్ర & ఫాలో-అప్‌లు', 'चिकित्सा इतिहास और फ़ॉलो-अप') + '</h3>' +
      '<small class="muted">' + T('View what Mitra remembers below or ask by voice.', 'మిత్ర గుర్తుంచుకున్న వివరాలు క్రింద చూడండి.', 'नीचे देखें कि मित्र क्या याद रखता है।') + '</small></div>' +
      btn('scroll-history', T('Open timeline', 'టైమ్‌లైన్ చూడండి', 'टाइमलाइन देखें') + icon('down', 16), 'soft') +
    '</div>';
}

const languages = () =>
  '<label class="lang">' + icon('globe', 21) + langNames[lang] + icon('down', 16) +
  '<select aria-label="Language" id="languages">' + langNames.map((n, i) => '<option value="' + i + '" ' + (lang === i ? 'selected' : '') + '>' + n + '</option>').join('') + '</select></label>';

const roleButtons = () =>
  ['patient', 'hospital', 'doctor', 'care', 'asha', 'phone'].map((r) => btn('role-' + r, L[r], role === r ? 'soft' : '')).join('');

function render() {
  if (!state) return;
  L = labels();
  document.documentElement.lang = langCodes[lang];
  role = normalizeRole(role);

  $('bar').innerHTML = '<div>' + btn('role-patient', logo + 'AarogyaMitra', 'logo') +
    '<nav>' + (role === 'patient'
      ? btn('role-patient', L.home, 'selected') + btn('visits', L.visits) + btn('records', L.records)
      : btn('roles', L[role] + icon('down'), 'selected')) + '</nav>' +
    row(languages() + btn('help', icon('sos') + L.help, 'sos') + '<button type="button" class="avatar" data-act="roles" aria-label="' + L.roles + '">' + ({ patient: 'LD', hospital: 'MC', doctor: 'AR', care: 'RD', asha: 'AS', phone: 'PH' })[role] + '</button>', 'tools') + '</div>';

  $('languages').onchange = (e) => {
    lang = Number(e.target.value);
    localStorage.mitraLang = lang;
    phoneState.speechAvailable = Boolean(getMatchingVoice());
    render();
  };

  const ctx = {
    state, L, T, esc, btn, row, icon, logo, art, dateLabel, locale: locale[lang],
    visitDetailsFor, hospDay, hospTab, docTab, docPatientId, docDraft, externalRecordsState, phoneState,
  };

  if (role === 'patient') $('page').innerHTML = home();
  else if (role === 'hospital') $('page').innerHTML = window.mitraViews.renderHospital(ctx);
  else if (role === 'care') $('page').innerHTML = window.mitraViews.renderFamily(ctx);
  else if (role === 'doctor') $('page').innerHTML = window.mitraViews.renderDoctor(ctx);
  else if (role === 'asha') window.renderAshaDashboard?.();
  else if (role === 'phone') $('page').innerHTML = window.mitraViews.renderPhone(ctx);

  $('foot').innerHTML =
    '<span>' + L.demo + ' · Voice 3.2' + (serverOnline ? ' · <span class="badge-mode badge-ok">Synced</span>' : ' · <span class="badge-mode badge-warn">Offline fallback</span>') +
    ' · <a href="/voice-check.html" style="color:var(--green);font-weight:600;text-decoration:none">' + T('Voice check', 'వాయిస్ పరీక్ష', 'आवाज़ जाँच') + '</a>' +
    ' · <a href="/telugu.html" style="color:var(--green);font-weight:600;text-decoration:none">' + T('Telugu recordings', 'తెలుగు రికార్డింగ్స్', 'तेलुगु रिकॉर्डिंग') + '</a></span>' +
    row(btn('roles', L.roles + icon('down', 15)) + roleButtons(), 'wrap');

  bindDynamicForms();window.careRender?.();
}

function bindDynamicForms() {
  const rxForm = $('rx-draft-form');
  if (rxForm) {
    const med = $('rx-med'), dose = $('rx-dose'), time = $('rx-time');
    if (med) med.oninput = () => { docDraft.medicine = med.value; };
    if (dose) dose.oninput = () => { docDraft.dose = dose.value; };
    if (time) time.oninput = () => { docDraft.timing = time.value; };
    rxForm.onsubmit = async (e) => {
      e.preventDefault();
      const res = await api('/api/prescriptions', 'POST', {
        patientId: docPatientId,
        medicine: med.value,
        dose: dose.value,
        timing: time.value,
        source: 'clinician_entry',
      });
      if (res.ok) {
        docDraft = { medicine: 'Medicine A (fictional demo)', dose: '', timing: '8:00 AM' };
        render();
      } else {
        show(T('Could not save draft', 'సేవ్ కాలేదు', 'ड्राफ्ट सहेजा नहीं जा सका'), '<p>' + esc(res.data.error || 'Error') + '</p>' + btn('close', L.done, 'primary'));
      }
    };
  }
  const phSel = $('ph-patient');
  if (phSel) {
    phSel.onchange = () => {
      phoneState.patientId = phSel.value;
      render();
    };
  }
}

function activityDrawerHtml() {
  const items = (state.activityLog || []).slice(0, 15);
  return '<details class="activity-drawer"><summary>' + T('Activity log (demo events only)', 'కార్యకలాపాల లాగ్ (డెమో మాత్రమే)', 'गतिविधि लॉग (केवल डेमो)') + ' · ' + items.length + '</summary>' +
    '<div class="activity-list">' +
    items.map((it) => '<div class="activity-item"><span><span class="badge-mode">' + esc(it.mode) + '</span> ' + esc(it.message) + '</span><time>' + esc(String(it.ts).slice(11, 19)) + '</time></div>').join('') +
    '</div></details>';
}

function voicePreviewDrawerHtml() {
  const voices = ['Kore', 'Aoede', 'Sulafat', 'Achernar'];
  return '<details class="activity-drawer"><summary>' + T('Voice personality preview', 'మిత్ర వాయిస్ ఎంపిక', 'आवाज़ चुनें') + ' · ' + esc(selectedTtsVoice) + '</summary>' +
    '<div class="voice-preview-grid">' +
    voices.map((v) => '<button type="button" class="voice-chip-btn ' + (selectedTtsVoice === v ? 'selected' : '') + '" data-act="preview-voice-' + v + '"><span>' + v + '</span>' + icon('sound', 16) + '</button>').join('') +
    '</div><small class="muted" style="display:block;margin-top:6px">' + T('Tap any voice to hear the warm Telugu greeting via Gemini neural TTS and select it.', 'ఏ వాయిస్‌నైనా నొక్కి తెలుగులో వినండి.', 'सुनने के लिए किसी भी आवाज़ पर टैप करें।') + '</small></details>';
}

function transcriptHtml() {
  const past=transcriptLog.at(-1)?.role==='mitra'&&transcriptLog.at(-1)?.text===lastPrompt?transcriptLog.slice(0,-1):transcriptLog; if(!past.length)return '';
  return '<div class="transcript-box" aria-label="Conversation transcript">' +
    past.slice(-12).map((m) =>
      '<div class="bubble ' + (m.role === 'you' ? 'you' : 'mitra') + '" dir="auto">' +
      '<small>' + (m.role === 'you' ? T('You', 'మీరు', 'आप') : 'Mitra') + (m.lang ? ' · ' + esc(m.lang) : '') + (m.tools?.length ? ' · ' + esc(m.tools.join(', ')) : '') + '</small>' +
      esc(m.text) +
      '</div>'
    ).join('') + '</div>';
}

function renderMitraChat(question, buttonsHtml, readAloud = true, lineId = null) {
  lastPrompt = question;
  audioPlan=null
  liveDraftText=''

  const modeLabel = lastModeBadge === 'model'
    ? T('Gemini answered', 'జెమిని సమాధానం', 'जेमिनी का जवाब')
    : lastModeBadge==='tool'?T('Action result','చర్య ఫలితం','कार्रवाई का नतीजा')
    : !state?.serverInfo?.geminiConfigured ? T('Guided · Gemini not configured','గైడెడ్ · Gemini లేదు','गाइडेड · Gemini सेट नहीं है')
    : lastModeBadge==='ready' ? T('Gemini configured','Gemini సిద్ధం','Gemini सेट है') 
    : T('Guided mode (local fallback)', 'గైడెడ్ మోడ్ (లోకల్)', 'गाइडेड मोड (लोकल)');
  const voiceWarnHtml = voiceCheckMsg ? '<div class="voice-warn">' + esc(voiceCheckMsg) + '</div>' : '';
  const fallbackHtml = lastFallbackNote ? '<div class="voice-warn">' + esc(lastFallbackNote) + '</div>' : '';
  const consentHtml = state?.serverInfo?.geminiConfigured
    ? '<label class="consent-bar"><input type="checkbox" id="cloud-consent" ' + (cloudConsent?'checked':'') + '><span>' + T('Auto mic · తెలుగు + English + हिन्दी. Allow Gemini to transcribe fictional demo audio each turn. Off uses one browser mic language.', 'ఆటో మైక్ · నమూనా ఆడియో మాత్రమే. తెలుగు/హిందీ/ఇంగ్లీష్ గుర్తింపు కోసం Geminiకి ఆడియో పంపడానికి అనుమతించండి.', 'ऑटो माइक · केवल काल्पनिक ऑडियो। बहुभाषी ट्रांसक्रिप्शन के लिए Gemini को ऑडियो भेजने की अनुमति दें।') + '</span></label>'
    : '';

  show(
    L.talk,
    '<div class="mitra-meta"><span id="state-pill" class="state-pill ' + sessionState + '">' + sessionState + '</span><span class="badge-mode">' + modeLabel + '</span></div>' +
    '<div class="speech-prefs">' +
    '<label id="single-mic" style="display:'+(cloudConsent?'none':'inline-flex')+'">' + T('Browser mic', 'మైక్ భాష', 'माइक भाषा') + ' <select id="draft-hint">' +
    [['te-IN', 'తెలుగు'], ['hi-IN', 'हिन्दी'], ['en-IN', 'English']].map(([v, n]) => '<option value="' + v + '" ' + (draftHint === v ? 'selected' : '') + '>' + n + '</option>').join('') +
    '</select></label>' +
    '<label>' + T('Reply', 'సమాధానం', 'जवाब') + ' <select id="reply-pref">' +
    [['auto', 'Auto'], ['te-IN', 'తెలుగు'], ['hi-IN', 'हिन्दी'], ['en-IN', 'English']].map(([v, n]) => '<option value="' + v + '" ' + (replyPreference === v ? 'selected' : '') + '>' + n + '</option>').join('') +
    '</select></label>' +
    (detectedSpeech ? '<span class="badge-mode badge-ok">' + esc(detectedSpeech) + '</span>' : '') +
    '</div>' +
    consentHtml +
    '<div id="voice-stage" class="voice-stage" data-state="' + sessionState + '">' +
    '<div class="voice-orb-wrap"><span class="voice-ring"></span><span class="voice-ring r2"></span><div class="voice-orb" aria-hidden="true"></div></div>' +
    '<p class="voice-subtitle" aria-live="polite" dir="auto">' + esc(question) + '</p>' +
    '<div class="mic-meter-row"><small>' + T('Mic', 'మైక్', 'माइक') + '</small><meter id="mic-meter" max="0.15" value="0"></meter></div>' +
    '<div id="live-draft" class="draft-box" dir="auto">' + esc(liveDraftText || T(cloudConsent?'Auto mic · Telugu, English, Hindi or mixed':'Live draft appears here while speaking…', 'మాట్లాడేటప్పుడు డ్రాఫ్ట్ ఇక్కడ కనిపిస్తుంది…', 'बोलते समय ड्राफ्ट यहाँ दिखेगा…')) + '</div>' +
    '<span id="tts-provider-chip" class="voice-provider-chip">' + esc(lastTtsProvider === 'pending' ? ('Voice · ' + selectedTtsVoice) : lastTtsProvider) + '</span>' +
    '</div>' +
    transcriptHtml() +
    buttonsHtml +
    '<form id="chat" class="row"><input id="input" autocomplete="off" aria-label="Message" placeholder="' + T('Ask Mitra in Telugu, English, Hindi, or mixed…', 'తెలుగు, ఇంగ్లీష్ లేదా హిందీలో అడగండి…', 'तेलुगु, अंग्रेज़ी या हिन्दी में पूछें…') + '"><button type="submit" class="primary" aria-label="Send">' + icon('arrow') + '</button></form>' +
    '<div class="mitra-controls">' +
    btn('listen', icon('mic', 18) + T('Speak', 'మాట్లాడండి', 'बोलें'), 'soft') +
    btn('finish-turn', T('Finish turn', 'పూర్తయింది', 'पूरा हुआ'), 'soft') +
    btn('repeat', icon('sound', 18) + T('Repeat', 'మళ్లీ విను', 'दोहराएँ'), 'soft') +
    btn('stop-audio', icon('close', 18) + T('Interrupt', 'ఆపండి', 'रोकें'), '') +
    btn('toggle-mute', voiceMuted ? T('Unmute', 'అన్‌మ్యూట్', 'अनम्यूट') : T('Mute', 'మ్యూట్', 'म्यूट'), '') +
    btn('help', icon('sos', 18) + L.help, 'sos') +
    '</div>' +
    '<p id="notice" role="status" class="muted" style="font-size:14px;margin:8px 0 0"></p>' +
    voiceWarnHtml + fallbackHtml + voicePreviewDrawerHtml() + activityDrawerHtml()
  );

  if ($('reply-pref')) $('reply-pref').onchange = e => { replyPreference=e.target.value };
  if ($('cloud-consent')) $('cloud-consent').onchange = e=>{
    cloudConsent=e.target.checked
    stopAudioAndMic()
    $('single-mic').style.display=cloudConsent?'none':'inline-flex'
    $('live-draft').textContent=''
    setSessionState('idle')
    if(cloudConsent)startListening()
    else if($('notice'))$('notice').textContent=T('Auto mic off. Choose a browser mic language and tap Speak.','మైక్ భాష ఎంచుకుని మాట్లాడండి.','माइक भाषा चुनें और बोलें।')
  }
  const log=panel.querySelector('.transcript-box')
  if(log)log.scrollTop=log.scrollHeight
  if($('draft-hint'))$('draft-hint').onchange=e=>{
    draftHint=e.target.value
    localStorage.mitraBrowserMic32=draftHint
    if(!cloudConsent&&draftHint&&sessionState==='listening')startListening()
  }


  setSessionState(conv.step === 'confirm' ? 'awaiting' : 'idle');
  $('chat').onsubmit = (e) => {
    e.preventDefault();
    const val = $('input').value;
    if (val.trim()) {
      acceptTurn(val,'',false);
    }
  };

  if (readAloud && handsfree) {
    speakText(question, () => {
      resumeVoice(turnEpoch);
    }, lineId);
  } else if (!handsfree) {
    $('input')?.focus();
  }
}

function startListening() {
  if(!panel.open||!$('voice-stage')||voiceMuted||document.hidden||careStep?.stage==='committing')return
  stopAudioAndMic();
  handsfree = true;
  const notice = $('notice');
  if(cloudConsent && (!window.MitraTurn || !state?.serverInfo?.geminiConfigured)){
    setSessionState('error')
    if(notice)notice.textContent=T('Auto mic unavailable. Choose a browser language or type.','ఆటో మైక్ అందుబాటులో లేదు. టైప్ చేయండి.','ऑटो माइक उपलब्ध नहीं है। टाइप करें।')
    return
  }
  if (cloudConsent) {
    if (!turnSession) {
      turnSession = window.MitraTurn.create({
        onState: (s) => {
          if (s === 'opening' || s === 'listening') setSessionState('listening');
          else if (s === 'transcribing') {setSessionState('interpreting');if($('notice'))$('notice').textContent='Transcribing…'}
          else if (s === 'idle') setSessionState('idle');
        },
        onLevel: (v) => {
          const m = $('mic-meter');
          if (m) m.value = v;
        },
        onDraft: (d) => {
          // A monolingual preview is useful for an early safety check only.
          liveDraftText = ''
          const el = $('live-draft')
          if(el)el.textContent=T('Auto mic · Your words will appear after you pause.','ఆటో మైక్ · మీరు మాట్లాడటం ఆపిన తర్వాత మీ మాటలు కనిపిస్తాయి.','ऑटो माइक · रुकने के बाद आपके शब्द दिखेंगे।')
          // Instant local red-flag check even during live interim draft!
          if (d && isUrgentPhrase(d.toLowerCase())) {
            chooseStyle(d,draftHint)
            openEmergency(true);
          }
        },
        onError: (err) => {
          setSessionState('error');
          if($('live-draft'))$('live-draft').textContent=T('No verified transcript. Please try again.','మళ్లీ మాట్లాడండి.','फिर से बोलें।')
          if ($('notice')) $('notice').textContent = T('Voice capture issue (' + err + '). Uncheck cloud audio for browser speech, or type below.', 'మైక్ సమస్య (' + err + '). మళ్లీ Speak నొక్కండి లేదా టైప్ చేయండి.', 'माइक समस्या (' + err + ')। पुनः बोलें या टाइप करें।');
        },
        onFinal: (r) => {
          liveDraftText = '';
          if(r.unclear){
            chooseStyle(r.text,r.language)
            if(isUrgentPhrase(r.text.toLowerCase()))return openEmergency(true)
            renderMitraChat(phrases[speechStyle].clarify,'',false)
            $('input').value=r.text
            if(handsfree)playClips(['clarify'],speechStyle,null)
            return
          }
          acceptTurn(r.text,r.language)
        },
      });
    }
    if (notice) notice.textContent = T('Listening (Telugu, Hindi, English, mixed)… pause when done.', 'వింటున్నాను (తెలుగు, హిందీ, ఇంగ్లీష్)…', 'सुन रही हूँ (तेलुगु, हिन्दी, अंग्रेज़ी)…');
    turnSession.start({ preview: draftHint, cloudConsent: true });
    return;
  }

  // Fallback to browser SpeechRecognition if no cloud consent or server offline
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const retry = !state?.serverInfo?.geminiConfigured ? T('Check mic permission and Browser mic language, or type your message.','మైక్ అనుమతి, భాష చూడండి లేదా టైప్ చేయండి.','माइक की अनुमति और भाषा देखें या टाइप करें।') : T(
    'Tick the consent box above for multilingual audio capture, or tap Speak with browser recognition / type below.',
    'బహుభాషా ఆడియో గుర్తింపు కోసం పైన ఉన్న అనుమతి బాక్స్ టిక్ చేయండి, లేదా కింద టైప్ చేయండి.',
    'बहुभाषी ऑडियो के लिए ऊपर सहमति दें, या नीचे टाइप करें।'
  );
  if (!Rec) {
    setSessionState('error');
    if (notice) notice.textContent = retry;
    return;
  }
  try {
    const rec=voiceRec=new Rec(), epoch=turnEpoch
    let submitted=false
    rec.lang=draftHint
    rec.interimResults=true;rec.continuous=false;rec.maxAlternatives=1
    const valid=()=>rec===voiceRec&&epoch===turnEpoch&&!submitted
    setSessionState('listening')
    if(notice)notice.textContent='Browser mic · '+rec.lang+' · '+T('Fictional speech only','డెమో మాత్రమే','केवल डेमो')
    rec.onresult=e=>{
      if(!valid())return
      const list=Array.from(e.results)
      const draft=list.map(r=>r[0].transcript).join(' ').trim()
      if($('live-draft'))$('live-draft').textContent=draft
      if(isUrgentPhrase(draft.toLowerCase())){chooseStyle(draft,rec.lang);return openEmergency(true)}
      if(!draft||!list.every(r=>r.isFinal))return
      submitted=true
      acceptTurn(draft,rec.lang)
    }
    rec.onerror=()=>{if(valid()){setSessionState('error');if(notice)notice.textContent=retry}}
    rec.onend=()=>{if(valid()&&sessionState==='listening')setSessionState('idle')}
    rec.start()
  } catch {
    setSessionState('error');
    if (notice) notice.textContent = retry;
  }
}

const timeToMinutes = (t) => {
  const m = String(t || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return 9999;
  let hh = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') hh += 12;
  return hh * 60 + Number(m[2]);
};

function voiceLabels(){
  const index=detectedSpeech?locale.indexOf(lastSpokenLocale):lang
  const T=(...words)=>words[index]||words[0]
  return {T,L:labels(T),dateLabel:day=>dateLabel(day,locale[index])}
}
function openSlotsForBooking(targetDate, doctorId = 'doc-1', extra = {}) {
  const {T,L,dateLabel}=voiceLabels()
  actionTicket=null;careStep=null
  const date = targetDate || state.serverInfo?.istTomorrow || istDay(1);
  const booked = new Set((state.bookings || []).filter((b) => b.status !== 'cancelled').map((b) => b.slotId));
  const avail = (state.slots || [])
    .filter((s) => s.date === date && s.doctorId === doctorId && !s.blocked && !booked.has(s.id))
    .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));

  conv = {
    step: 'pick',
    slotId: null,
    date,
    time: null,
    doctorId,
    remindAt: extra.remindAt !== undefined ? extra.remindAt : conv.remindAt,
    remindDate: extra.remindDate !== undefined ? extra.remindDate : conv.remindDate,
    notifyFamily: extra.notifyFamily !== undefined ? extra.notifyFamily : conv.notifyFamily,
    idempotencyKey: null,
    availableSlots: avail,
  };

  if (!avail.length) {
    renderMitraChat(
      T('No open slots left on ', 'ఖాళీ స్లాట్లు లేవు: ', 'कोई खाली स्लॉट नहीं: ') + dateLabel(date) + '. ' + T('Try tomorrow or ask the hospital desk to add a slot.', 'రేపు చూడండి లేదా ఆసుపత్రి డెస్క్‌ను అడగండి.', 'कल देखें या अस्पताल डेस्क से कहें।'),
      btn('book-tomorrow', L.tomorrow, 'soft') + btn('role-hospital', L.hospital, 'soft')
    );
    return;
  }

  const slotBtns = avail.map((s, i) => btn('slot-idx-' + i, (i + 1) + '. ' + s.time, 'soft')).join('');
  const extraHint = (conv.remindAt ? ' ' + T('Reminder noted: ', 'రిమైండర్: ', 'अनुस्मारक: ') + conv.remindAt + '.' : '') +
    (conv.notifyFamily ? ' ' + T('Will update Ravi.', 'రవికి తెలియజేస్తాము.', 'रवि को बताएँगे।') : '');
  renderMitraChat(
    L.dr + ' · ' + L.clinic + '. ' + dateLabel(date) + '. ' +
    T('Choose a time. Say first, second or third:', 'సమయం ఎంచుకోండి. మొదటి, రెండో లేదా మూడో చెప్పండి:', 'समय चुनें। पहला, दूसरा या तीसरा बोलें:') +
    ' ' + avail.map((s) => s.time).join(', ') + '.' + extraHint,
    row(slotBtns, 'wrap')
  );
}

function proposeSlot(index) {
  const {T,L,dateLabel}=voiceLabels()
  const s = conv.availableSlots[index];
  if (!s) return;
  conv.slotId = s.id;
  conv.date = s.date;
  conv.time = s.time;
  conv.step = 'confirm';
  conv.idempotencyKey = newIdemKey(); // changing detail invalidates prior confirmation!

  const sideEffects = [];
  if (conv.remindAt) sideEffects.push(T('reminder at ', 'రిమైండర్ ', 'अनुस्मारक ') + conv.remindAt + (conv.remindDate ? ' (' + dateLabel(conv.remindDate) + ')' : ' (' + T('same day', 'అదే రోజు', 'उसी दिन') + ')'));
  if (conv.notifyFamily) sideEffects.push(T('update Ravi Devi (demo)', 'రవి దేవికి అప్‌డేట్', 'रवि देवी को अपडेट'));
  const existing = (state.bookings || []).find((b) => b.patientId === 'AM-2048' && b.status !== 'cancelled');

  const summary =
    L.dr + ' · ' + L.clinic + '. ' + dateLabel(s.date) + ' · ' + s.time + '. ' +
    T('Fee: Free demo visit.', 'ఫీజు: ఉచిత డెమో.', 'शुल्क: मुफ़्त डेमो।') +
    (sideEffects.length ? ' ' + T('Also: ', 'అలాగే: ', 'साथ में: ') + sideEffects.join(', ') + '.' : '') + ' ' +
    (existing ? T('Replace your existing visit? Say yes or no.', 'పాత అపాయింట్‌మెంట్ మార్చాలా? అవును లేదా కాదు చెప్పండి.', 'पुरानी मुलाकात बदलें? हाँ या नहीं बोलें।') : T('Confirm this booking? Say yes or no.', 'ఖరారు చేయాలా? అవును లేదా కాదు చెప్పండి.', 'पुष्टि करें? हाँ या नहीं बोलें।'));

  renderMitraChat(summary, row(btn('confirm-booking', icon('check', 18) + L.yes, 'primary') + btn('book', L.back, 'soft') + btn('close', L.no, ''), 'wrap'));
}

async function commitBooking() {
  const {T,L,dateLabel}=voiceLabels()
  if (conv.step !== 'confirm' || !conv.slotId) return;
  conv.step='committing';
  setSessionState('acting');
  const res = await api('/api/bookings', 'POST', {
    slotId: conv.slotId,
    patientId: 'AM-2048',
    replaceExisting: true,
    idempotencyKey: conv.idempotencyKey,
    source: handsfree ? 'voice' : lastModeBadge,
    remindAt: conv.remindAt,
    remindDate: conv.remindDate || conv.date,
    notifyFamily: conv.notifyFamily,
  });

  if (res.status === 409 && res.data.availableSlots) {
    conv.availableSlots = res.data.availableSlots;
    conv.step = 'pick';
    conv.slotId = null;
    conv.idempotencyKey = null;
    const slotBtns = conv.availableSlots.map((s, i) => btn('slot-idx-' + i, (i + 1) + '. ' + s.time, 'soft')).join('');
    renderMitraChat(res.data.error + ' ' + T('Fresh choices:', 'కొత్త సమయాలు:', 'नए समय:'), row(slotBtns, 'wrap'));
    return;
  }

  if (!res.ok) {
    setSessionState('error');
    renderMitraChat(res.data.error || T('Booking failed. Please try again.', 'బుకింగ్ విఫలమైంది.', 'बुकिंग विफल हुई।'), btn('book', L.back, 'soft'));
    return;
  }

  const bk = res.data.booking;
  conv.step = 'done';
  render();
  const confirmMsg = T('Visit confirmed', 'అపాయింట్‌మెంట్ ఖరారైంది', 'अपॉइंटमेंट तय हो गई') + ' · #' + bk.token + ' · ' + dateLabel(bk.date) + ' ' + bk.time;
  const extras =
    (res.data.reminder ? '<div class="badge-mode badge-ok">' + icon('bell', 14) + T('Reminder saved: ', 'రిమైండర్ సేవ్: ', 'अनुस्मारक सहेजा: ') + esc(res.data.reminder.time) + '</div> ' : '') +
    (res.data.familyUpdate ? '<div class="badge-mode badge-ok">' + icon('check', 14) + T('Family update posted', 'కుటుంబ అప్‌డేట్ పోస్ట్ అయింది', 'परिवार अपडेट भेजा गया') + '</div>' : '') +
    (res.data.familyWarning ? '<div class="voice-warn">' + esc(res.data.familyWarning) + '</div>' : '');

  show(confirmMsg, visitDetailsFor(bk) + '<div class="wrap" style="margin:12px 0">' + extras + '</div>' + btn('close', icon('check') + L.done, 'primary') + activityDrawerHtml());
  if (handsfree) {
    if (lastSpokenLocale === 'te-IN' && window.MitraVoice) speakText(window.MitraVoice.lines.booked, null, 'booked');
    else speakText(confirmMsg);
  }
}

function isUrgentPhrase(s) {
  if(/^(no[, ]*)?(i (have no|don.t have) )?(no )?(chest pain|trouble breathing|breathing problems?|confusion|stiff neck)( or (chest pain|trouble breathing|confusion|a stiff neck))?[.!, ]*$/.test(s)&&/^(no |no,|i (have no|don.t have) )/.test(s))return false
  return /emergency|stiff neck|sudden confusion|మెడ బిగుసు|ఛాతీ|श्वास|साँस|confusion|confused|గందరగోళ|अचानक उलझन|unable to wake|unconscious|chest pain|can'?t breathe|trouble breathing|breath|heart attack|ఛాతి|గుండె నొప్పి|ఊపిరి|అత్యవసర|सांस|सीने|छाती|आपात|दिल का दौरा|sos/.test(s);
}

async function interpretInput(raw, detectedLang = '', targetLocale = '') {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return;
  setSessionState('interpreting');

  // 1. Urgent safeguard runs locally ALWAYS — zero wait for model/network!
  if (isUrgentPhrase(s)) return openEmergency(true);

  const replyLoc = targetLocale || (window.MitraTurn ? window.MitraTurn.responseLanguage(detectedLang || detectedSpeech, replyPreference, lastSpokenLocale) : locale[lang]);

  const modelEpoch=turnEpoch;
  // 2. Live Gemini 2.5 Flash multi-turn reasoning & function calling when configured!
  const ticket=actionTicket
  actionTicket=null
  const discardDraft=/^(?:please )?(?:cancel|discard|drop) (?:the |my |this )?(?:proposed|pending|suggested) (?:appointment|visit|booking|slot)[.! ]*$/i.test(s)
  if(discardDraft&&!ticket){
    careStep=null;conv.step='start';conv.slotId=null;conv.availableSlots=[]
    chatHistory.push({role:'user',text:raw})
    return sayCare('cancel','',false)
  }
  if(!ticket&&careStep?.stage==='confirm'&&/^(?:please )?(?:change|move) (?:the |my )?(?:appointment |visit )?(?:time )?to (?:9:00|10:30|11:00)\s*a\.?m[.! ]*$/i.test(s)&&careRoute(s))return
  const localChoice= /^(yes|yes please|confirm|no|ok|okay|cancel|stop|అవును|సరే|లేదు|వద్దు|కాదు|avunu|sare|हाँ|हां|नहीं|ठीक है)[ .!।]*$/i.test(s)
  if(['confirm','screen','care'].includes(careStep?.stage)&&localChoice&&careRoute(s))return
  const manual=(conv.step==='confirm'&&localChoice)||(conv.step==='pick'&&/^(first|second|third|[123]|మొదటి|రెండోది|మూడోది|पहला|दूसरा|तीसरा)( one)?[.! ]*$/.test(s))
  if (!manual && state?.serverInfo?.geminiConfigured) {
    try {
      awaitingModel=new AbortController()
      const res = await api('/api/assistant', 'POST', {
        text: raw,
        detectedLanguage: detectedLang || detectedSpeech,
        replyLocale: replyLoc,
        lang: replyLoc.slice(0, 2),
        history: chatHistory.slice(-12),actionTicket:ticket,
      },AbortSignal.any([awaitingModel.signal,AbortSignal.timeout(22000)]));
      if(modelEpoch!==turnEpoch||!panel.open)return
      if (res.ok && ['model','tool'].includes(res.data.mode) && res.data.reply) {
        lastModeBadge = res.data.mode;
        actionTicket=res.data.actionTicket||null
        careStep=null;conv.step='start';conv.slotId=null
        lastFallbackNote = '';
        const usedTools = (res.data.toolCalls || []).filter((t) => t.ok).map((t) => t.result?.status==='confirmation_required'?'proposal':t.name);
        chatHistory.push({ role: 'user', text: raw });
        chatHistory.push({ role: 'model', text: res.data.reply });
        if (chatHistory.length > 16) chatHistory = chatHistory.slice(-16);
        transcriptLog.push({ role: 'mitra', text: res.data.reply, lang: replyLoc, tools: usedTools });
        render();
        return renderMitraChat(
          res.data.reply,
          actionTicket?yesNo():row(btn('book', L.book, 'soft') + btn('visits', L.visits, 'soft') + btn('meds', L.meds, 'soft'), 'wrap'),
          true
        );
      }
      if (res.data.fallbackReason) {
        lastModeBadge = 'guided';
        lastFallbackNote = res.data.fallbackReason;
      }
    } catch {
      if(modelEpoch!==turnEpoch||!panel.open)return
      lastModeBadge = 'guided';
      lastFallbackNote = 'Model unreachable — switched cleanly to local guided mode.';
    }
  }

  if(ticket&&(localChoice||discardDraft))return sayCare('failed',btn('visits',L.visits,'soft'),false)
  if(!manual&&careRoute(s))return
  // 3. Local deterministic guided fallback (never claims to be live AI)
  if (/^(no|cancel|nope|stop|కాదు|వద్దు|లేదు|క్యాన్సిల్|vaddu|oddu|रद्द|नहीं|मत करो)[ .!]*$/.test(s)) {
    conv.step = 'start';
    conv.slotId = null;
    return closePanel();
  }

  // 3. Extract optional side effects from natural sentence (incl. conversational AP Telugu)
  const wantsFamily = /tell my son|notify|family|ravi|కొడుక్కి|కొడుకుకి|కొడుకు|కుటుంబం|కుటుంబానికి|రవికి|రవి|बेटे|परिवार/.test(s);
  const remMatch = s.match(/remind(?: me)?(?: at)?\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|eight|8|nine|9)/i);
  let remindAt = null;
  if (remMatch) {
    const rawT = remMatch[1].toLowerCase();
    remindAt = rawT.includes('eight') || rawT === '8' ? '8:00 AM' : rawT.includes('nine') || rawT === '9' ? '9:00 AM' : remMatch[1].toUpperCase();
  }
  if (wantsFamily) conv.notifyFamily = true;
  if (remindAt) conv.remindAt = remindAt;

  // 4. Confirm step
  if (conv.step === 'confirm' && /^(yes|yes please|confirm|ok|sure|అవును|సరే|avunu|sare|हाँ|हां|ठीक है)[ .!]*$/.test(s)) {
    return commitBooking();
  }

  // 5. Slot selection or modification ("the second one", "change it to eleven", "రెండోది")
  if (conv.step === 'pick' || conv.step === 'confirm') {
    const eleven = /eleven|11|పదకొండు|ग्यारह/.test(s);
    if (eleven) {
      const idx = conv.availableSlots.findIndex((sl) => sl.time.startsWith('11'));
      if (idx >= 0) return proposeSlot(idx);
    }
    const idx = [
      /first|one|^1$|9:00|nine|మొదటి|ఒకటి|తొమ్మిది|एक|पहला|पहली/,
      /second|two|^2$|10:30|రెండ|రెండు|రెండో|दो|दूसरा|दूसरी/,
      /third|three|^3$|11:00|మూడ|మూడు|మూడో|तीन|तीसरा|तीसरी/,
    ].findIndex((re) => re.test(s));
    if (idx >= 0 && conv.availableSlots[idx]) return proposeSlot(idx);
  }

  // 6. Booking intent (Telugu, Tanglish/Teluglish, Hindi, English)
  if (/appointment|doctor|book|visit|repu|kal|రేపు|డాక్టర్|అపాయింట్|डॉक्टर|बुक|अपॉइंट|कल/.test(s)) {
    const targetDate = /today|ఈరోజు|आज|eroju/.test(s) ? (state.serverInfo?.istToday || istDay(0)) : (state.serverInfo?.istTomorrow || istDay(1));
    return openSlotsForBooking(targetDate, 'doc-1', { remindAt: conv.remindAt, notifyFamily: conv.notifyFamily });
  }

  // 7. Medicines / card / visits
  if (/medicin|tablet|pill|remind|మందు|మందుల|దవా|दवा/.test(s)) return act('meds');
  if (/card|కార్డు|कार्ड/.test(s)) return showPass('AM-2048');
  if (/visit|సందర్శన|मुलाकात/.test(s)) return act('visits');

  chatHistory.push({role:'user',text:raw});careStep={stage:'care'};sayCare('other',yesNo())
}

function updateEmergencyAlertBox(el) {
  const latest = (state.alerts || []).find((a) => a.patientId === 'AM-2048');
  if (!latest) {
    el.className = 'alert-status-box';
    el.textContent = T('No test alert sent yet.', 'డెమో అలర్ట్ పంపలేదు.', 'अभी कोई डेमो अलर्ट नहीं भेजा गया।');
    return;
  }
  el.className = 'alert-status-box ' + latest.status;
  el.innerHTML = '<b>' + esc(latest.status.toUpperCase()) + '</b> — ' + esc(latest.note);
}

function openEmergency(speakNow = false) {
  actionTicket=null
  // Immediately halt any ongoing Gemini Live voice playback when Emergency opens
  window.closeMitraLivePopup?.();
  stopAudioAndMic();
  const guidance = (speakNow?voiceLabels().T:T)(
    'Call 112 for emergencies or 108 for an ambulance in India. Do not wait for family, ASHA, or this app.',
    'అత్యవసరమైతే వెంటనే 112కు లేదా అంబులెన్స్ కోసం 108కు కాల్ చేయండి. కుటుంబం లేదా ఆశా కోసం ఆగకండి.',
    'आपात स्थिति में तुरंत 112 या एम्बुलेंस के लिए 108 मिलाएँ। किसी के जवाब की प्रतीक्षा न करें।'
  );
  show(
    L.help,
    '<p><b>' + guidance + '</b></p>' +
    '<div class="sos-numbers">' +
    '<a class="sos-num" href="tel:112">112<span>' + T('National Emergency', 'జాతీయ అత్యవసరం', 'राष्ट्रीय आपातकाल') + '</span></a>' +
    '<a class="sos-num" href="tel:108">108<span>' + T('Ambulance (AP)', 'అంబులెన్స్', 'एम्बुलेंस') + '</span></a>' +
    '</div>' +
    '<p class="muted" style="font-size:13px">' + T('Tapping 112/108 opens your device dialer immediately. Do not place live calls during a demo.', 'ఇవి నిజమైన నంబర్లు. డెమోలో కాల్ చేయకండి.', 'ये असली नंबर हैं। डेमो में कॉल न करें।') + '</p>' +
    '<div class="divider" style="margin-top:14px;padding-top:12px;display:flex;flex-direction:column;gap:8px">' +
    '<button type="button" data-act="asha-req-open" style="min-height:50px;border-radius:999px;background:#006958;color:#fff;font-weight:700;border:0;cursor:pointer;padding:10px 18px">' + T('Request ASHA assistance (demo)', 'ఆశా కార్యకర్త సహాయం (డెమో)', 'आशा कार्यकर्ता सहायता (डेमो)') + '</button>' +
    '<button type="button" data-act="send-alert" style="min-height:48px;border-radius:999px;background:#ffeedc;color:#6e3a16;font-weight:700;border:1px solid #eccca7;cursor:pointer;padding:10px 18px">' + T('Alert authorized family (demo)', 'కుటుంబానికి సమాచారం (డెమో)', 'परिवार को सूचना (डेमो)') + '</button>' +
    '<button type="button" data-act="nearby-open" style="min-height:48px;border-radius:999px;background:#fff5e8;color:#6e3a16;font-weight:700;border:1px solid #eccca7;cursor:pointer;padding:10px 18px">' + T('Contact nearby relative / helper', 'దగ్గరి బంధువు / సహాయకుడు', 'पास के रिश्तेदार / मददगार') + '</button>' +
    '<button type="button" data-act="share-loc-demo" style="min-height:46px;border-radius:999px;background:#faf8f2;color:#143e39;font-weight:600;border:1px solid #d5ddd6;cursor:pointer;padding:8px 16px">' + T('Share current location (with permission)', 'లొకేషన్ పంచుకోండి (అనుమతితో)', 'वर्तमान स्थान साझा करें (अनुमति से)') + '</button>' +
    '<div id="emergency-alert-status" class="alert-status-box" role="status"></div>' +
    '<small>' + T('Demo dashboard only. Never dispatches ambulances or sends real SMS.', 'డెమో మాత్రమే. బయటకు సందేశాలు వెళ్లవు.', 'केवल डेमो। कोई बाहरी संदेश नहीं जाएगा।') + '</small>' +
    '</div><p id="notice" role="status" class="muted"></p>'
  );
  updateEmergencyAlertBox($('emergency-alert-status'));
  if (speakNow || handsfree) playClips(['emergency'],speechStyle,null);
}

function showPass(patientId = 'AM-2048') {
  const p = (state.patients || []).find((x) => x.id === patientId) || state.patients[0];
  const ref = 'AM-REF:' + p.id;
  const qr = window.mitraQrSvg ? window.mitraQrSvg(ref, 118) : '';
  show(
    L.card,
    '<div class="pass">' +
    '<div class="pass-grid"><div>' +
    '<div class="row logo">' + logo + 'AarogyaMitra</div>' +
    '<h2 style="margin:14px 0 4px">' + esc(p.name) + '</h2>' +
    '<b>' + esc(p.id) + '</b><br>' +
    '<small>' + esc(p.locality || '') + ' · ' + esc(p.contactPreference) + '</small>' +
    '</div><div>' + qr + '<div style="text-align:center;font-size:11px;color:#556863;margin-top:4px">' + T('Opaque ref only', 'రెఫరెన్స్ కోడ్', 'रेफरेंस कोड') + '</div></div></div>' +
    '<p style="margin:12px 0 0;font-size:13px">' + L.demo + ' · ' + T('No health details inside QR code.', 'QR లో ఆరోగ్య వివరాలు లేవు.', 'QR में स्वास्थ्य जानकारी नहीं है।') + '</p>' +
    '</div>' +
    (p.contactPreference === 'none' ? '<div class="voice-warn">' + T('No phone listed — hand this printed bilingual pass to the patient with their follow-up date.', 'ఫోన్ లేదు — ఈ ప్రింటెడ్ కార్డును రోగికి ఇవ్వండి.', 'फ़ोन नहीं — यह प्रिंट कार्ड मरीज़ को दें।') + '</div>' : '') +
    '<div class="wrap">' + btn('print', T('Print card', 'ప్రింట్ చేయండి', 'प्रिंट करें'), 'primary') + btn('close', L.done, 'soft') + '</div>'
  );
}

function openSlotSheet(slotId) {
  const slot = (state.slots || []).find((s) => s.id === slotId);
  if (!slot) return;
  const doctor = (state.doctors || []).find((d) => d.id === slot.doctorId) || {};
  const bk = (state.bookings || []).find((b) => b.slotId === slot.id && b.status !== 'cancelled');

  let body = '<p class="status"><b>' + dateLabel(slot.date) + ' · ' + esc(slot.time) + '</b><br>' + esc(doctor.name || '') + ' (' + esc(doctor.room || '') + ')</p>';
  if (bk) {
    body += '<p><b>' + esc(bk.patientName) + '</b> · Token #' + bk.token + ' · <span class="badge-mode">' + esc(bk.status) + '</span> · <span class="badge-mode">' + esc(bk.source) + '</span></p>' +
      '<div class="wrap">' +
      (bk.status === 'confirmed' ? btn('bk-checkin-' + esc(bk.id), icon('check', 16) + T('Check in', 'హాజరు', 'चेक इन'), 'primary') : '') +
      btn('bk-cancel-' + esc(bk.id), T('Cancel booking', 'రద్దు చేయండి', 'रद्द करें'), 'sos') +
      '</div>';
  } else {
    body += '<p>' + (slot.blocked ? T('This slot is currently blocked.', 'ఈ స్లాట్ బ్లాక్ చేయబడింది.', 'यह स्लॉट ब्लॉक है।') : T('This slot is open for bookings.', 'ఈ స్లాట్ ఖాళీగా ఉంది.', 'यह स्लॉट खाली है।')) + '</p>' +
      btn('slot-toggle-' + esc(slot.id), slot.blocked ? T('Unblock slot', 'అన్‌బ్లాక్ చేయి', 'अनलॉक करें') : T('Block slot', 'బ్లాక్ చేయి', 'ब्लॉक करें'), slot.blocked ? 'primary' : 'soft');
  }
  show(T('Slot details', 'స్లాట్ వివరాలు', 'स्लॉट विवरण'), body);
}

function openRegisterForm(dupMatches = null, prevValues = {}) {
  const dupHtml = dupMatches
    ? '<div class="dup-warn"><b>' + T('Possible duplicate detected — review before creating a new ID:', 'నకిలీ రోగి అవకాశం — తనిఖీ చేయండి:', 'संभावित डुप्लीकेट मरीज़:') + '</b><ul>' +
      dupMatches.map((m) => '<li>' + esc(m.name) + ' · ' + esc(m.id) + ' (' + esc(m.locality) + ')</li>').join('') +
      '</ul>' + btn('reg-confirm-dup', T('Create separate demo ID anyway', 'కొత్త డెమో ఐడీ సృష్టించు', 'नई डेमो आईडी बनाएँ'), 'soft') + '</div>'
    : '';

  show(
    T('Assisted patient registration', 'రోగి నమోదు', 'मरीज़ पंजीकरण'),
    dupHtml +
    '<form id="reg-form" class="form-stack">' +
    '<div class="form-field"><label for="reg-name">' + T('Full name (fictional)', 'పూర్తి పేరు (నమూనా)', 'पूरा नाम (काल्पनिक)') + '</label><input id="reg-name" required maxlength="60" value="' + esc(prevValues.name || '') + '"></div>' +
    '<div class="compare-grid">' +
    '<div class="form-field"><label for="reg-age">' + T('Age (optional)', 'వయసు', 'आयु') + '</label><input id="reg-age" type="number" min="0" max="120" value="' + esc(prevValues.age || '') + '"></div>' +
    '<div class="form-field"><label for="reg-locality">' + T('Locality / village', 'ప్రాంతం / గ్రామం', 'इलाका / गाँव') + '</label><input id="reg-locality" value="' + esc(prevValues.locality || '') + '"></div>' +
    '</div>' +
    '<div class="form-field"><label>' + T('Contact preference (no phone/email/Aadhaar required)', 'సంప్రదింపు విధానం', 'संपर्क विकल्प') + '</label>' +
    '<div class="radio-row">' +
    ['smartphone', 'keypad', 'none'].map((pref) =>
      '<label class="radio-pill ' + ((prevValues.contactPreference || 'none') === pref ? 'selected' : '') + '"><input type="radio" name="cpref" value="' + pref + '" ' + ((prevValues.contactPreference || 'none') === pref ? 'checked' : '') + '>' +
      (pref === 'smartphone' ? T('Smartphone', 'స్మార్ట్‌ఫోన్', 'स्मार्टफ़ोन') : pref === 'keypad' ? T('Keypad', 'కీప్యాడ్', 'कीपैड') : T('No phone', 'ఫోన్ లేదు', 'फ़ोन नहीं')) + '</label>'
    ).join('') + '</div></div>' +
    '<div class="form-field"><label for="reg-cg">' + T('Caregiver name (optional)', 'సంరక్షకుడి పేరు (ఐచ్ఛికం)', 'देखभालकर्ता नाम (वैकल्पिक)') + '</label><input id="reg-cg" value="' + esc(prevValues.caregiverName || '') + '"></div>' +
    '<button type="submit" class="primary">' + T('Issue demo health card', 'డెమో ఆరోగ్య కార్డు ఇవ్వు', 'डेमो स्वास्थ्य कार्ड जारी करें') + '</button>' +
    '</form>'
  );

  const form = $('reg-form');
  form.dataset.lastVals = JSON.stringify(prevValues);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const vals = {
      name: $('reg-name').value.trim(),
      age: $('reg-age').value ? Number($('reg-age').value) : null,
      locality: $('reg-locality').value.trim(),
      contactPreference: form.querySelector('input[name="cpref"]:checked')?.value || 'none',
      caregiverName: $('reg-cg').value.trim(),
      caregiverConsented: Boolean($('reg-cg').value.trim()),
    };
    window.__lastRegVals = vals;
    const res = await api('/api/patients', 'POST', vals);
    if (res.status === 409 && res.data.code === 'POSSIBLE_DUPLICATE') {
      return openRegisterForm(res.data.matches, vals);
    }
    if (res.ok) {
      render();
      showPass(res.data.patient.id);
    }
  };
}

async function phonePress(key) {
  const pt = (state.patients || []).find((p) => p.id === phoneState.patientId) || state.patients[0];
  if (key === '1') {
    phoneState.screen = 'EMERGENCY SHORTCUT\nCall 112 or 108 in India.\nDo not wait for this demo.';
    phoneState.stage = 'done';
    await api('/api/phone/log', 'POST', { direction: 'inbound', outcome: 'emergency_shortcut', note: 'Pressed 1 for emergency guidance.' });
    render();
    return speakText(T('For emergencies call 112 or 108 in India.', 'అత్యవసరమైతే 112 లేదా 108కు కాల్ చేయండి.', 'आपात स्थिति में 112 या 108 मिलाएँ।'));
  }
  if (phoneState.mode === 'inbound' && phoneState.stage === 'menu') {
    if (key === '2') {
      const tomorrow = state.serverInfo?.istTomorrow || istDay(1);
      const booked = new Set((state.bookings || []).filter((b) => b.status !== 'cancelled').map((b) => b.slotId));
      const avail = (state.slots || []).filter((s) => s.date === tomorrow && !s.blocked && !booked.has(s.id)).slice(0, 3);
      phoneState.slots = avail;
      phoneState.stage = 'book';
      phoneState.screen = avail.length
        ? 'Tomorrow slots:\n' + avail.map((s, i) => (i + 1) + ') ' + s.time).join('\n') + '\nPress digit (1-' + avail.length + ')'
        : 'No open slots tomorrow.\nPress 0 for menu.';
      await api('/api/phone/log', 'POST', { direction: 'inbound', outcome: 'slots_offered', note: 'Pressed 2 to book visit.' });
      return render();
    }
    if (key === '3') {
      const bk = (state.bookings || []).find((b) => b.patientId === pt.id && b.status !== 'cancelled');
      phoneState.screen = bk ? 'Upcoming visit:\n' + dateLabel(bk.date) + '\n' + bk.time + ' · #' + bk.token + '\nPress 0 for menu.' : 'No upcoming visits.\nPress 2 to book.';
      await api('/api/phone/log', 'POST', { direction: 'inbound', outcome: 'visits_read', note: 'Pressed 3 for upcoming visits.' });
      return render();
    }
    if (key === '0') {
      phoneState.screen = 'Demo Helpline (Verified)\n1: Emergency help\n2: Book tomorrow visit\n3: Upcoming visits\n0: Repeat menu';
      return render();
    }
  }
  if (phoneState.mode === 'inbound' && phoneState.stage === 'book') {
    if (key === '0') {
      phoneState.stage = 'menu';
      phoneState.screen = 'Demo Helpline (Verified)\n1: Emergency help\n2: Book tomorrow visit\n3: Upcoming visits\n0: Repeat menu';
      return render();
    }
    const idx = Number(key) - 1;
    const chosen = phoneState.slots[idx];
    if (chosen) {
      const res = await api('/api/bookings', 'POST', {
        slotId: chosen.id,
        patientId: pt.id,
        replaceExisting: true,
        idempotencyKey: newIdemKey(),
        source: 'keypad_phone',
      });
      if (res.ok) {
        phoneState.stage = 'done';
        phoneState.screen = 'CONFIRMED!\nToken #' + res.data.booking.token + '\n' + dateLabel(chosen.date) + ' · ' + chosen.time;
        await api('/api/phone/log', 'POST', { direction: 'inbound', outcome: 'booked_by_digits', note: 'Booked #' + res.data.booking.token + ' via keypad digits.' });
      } else {
        phoneState.screen = 'Slot unavailable.\nPress 2 to retry.';
      }
      return render();
    }
  }
}

async function act(a) {
  if (a.startsWith('role-')) {
    closePanel();
    role = normalizeRole(a.slice(5));
    location.hash = role;
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (a.startsWith('slot-idx-')) return proposeSlot(Number(a.slice(9)));
  if (a.startsWith('slot-sheet-')) return openSlotSheet(a.slice(11));
  if (a.startsWith('slot-toggle-')) {
    await api('/api/slots/toggle-block', 'POST', { slotId: a.slice(12) });
    closePanel();
    return render();
  }
  if (a.startsWith('bk-checkin-')) {
    await api('/api/bookings/' + a.slice(11) + '/check-in', 'POST');
    closePanel();
    return render();
  }
  if (a.startsWith('bk-cancel-')) {
    await api('/api/bookings/' + a.slice(10) + '/cancel', 'POST', { reason: 'Cancelled from desk sheet' });
    closePanel();
    return render();
  }
  if (a.startsWith('pass-id-')) return showPass(a.slice(8));
  if (a.startsWith('ack-')) {
    await api('/api/alerts/' + a.slice(4) + '/acknowledge', 'POST');
    return render();
  }
  if (a.startsWith('doc-sel-')) {
    docPatientId = a.slice(8);
    externalRecordsState = null;
    return render();
  }
  if (a.startsWith('doc-tab-')) {
    docTab = a.slice(8);
    return render();
  }
  if (a.startsWith('cns-req-')) {
    await api('/api/consents/request', 'POST', { patientId: a.slice(8), durationMinutes: 30 });
    return render();
  }
  if (a.startsWith('cns-approve-')) {
    await api('/api/consents/' + a.slice(12) + '/decide', 'POST', { decision: 'approved', method: 'patient_confirmed_demo' });
    return render();
  }
  if (a.startsWith('cns-inperson-')) {
    await api('/api/consents/' + a.slice(13) + '/decide', 'POST', { decision: 'approved', method: 'in_person_documented' });
    return render();
  }
  if (a.startsWith('cns-deny-')) {
    await api('/api/consents/' + a.slice(9) + '/decide', 'POST', { decision: 'denied' });
    externalRecordsState = null;
    return render();
  }
  if (a.startsWith('cns-revoke-')) {
    await api('/api/consents/' + a.slice(11) + '/decide', 'POST', { decision: 'revoked' });
    externalRecordsState = null;
    return render();
  }
  if (a.startsWith('cns-expire-')) {
    await api('/api/consents/' + a.slice(11) + '/decide', 'POST', { decision: 'expired' });
    externalRecordsState = null;
    return render();
  }
  if (a.startsWith('ext-load-')) {
    const pid = a.slice(9);
    const res = await api('/api/records/' + pid);
    externalRecordsState = res.ok ? { patientId: pid, records: res.data.records } : null;
    return render();
  }
  if (a.startsWith('rx-verify-')) {
    const rxId = a.slice(10);
    const rx = (state.prescriptions || []).find((r) => r.id === rxId);
    if (!rx) return;
    const items = rx.items.map((it, idx) => ({
      ...it,
      medicine:$('care-med-'+rxId+'-'+idx)?.value.trim()||'', duration:$('care-days-'+rxId+'-'+idx)?.value.trim()||'', reminderText:'',
      dose: $('rxv-dose-' + rxId + '-' + idx)?.value.trim() || '',
      timing: $('rxv-time-' + rxId + '-' + idx)?.value.trim() || '',
    }));
    if(!confirm('Clinician review only. Check each entry against the original. This REPLACES the entire active plan. Each daily time starts at its next occurrence in IST. Continue?'))return
    const res = await api('/api/prescriptions/' + rxId + '/verify', 'POST', { items });
    if (!res.ok) return show(T('Verification incomplete', 'నిర్ధారణ అసంపూర్ణం', 'सत्यापन अधूरा'), '<p>' + esc(res.data.error) + '</p>' + btn('close', L.done, 'primary'));
    return render();
  }
  if (a.startsWith('rx-disc-')) {
    await api('/api/prescriptions/' + a.slice(8) + '/discontinue', 'POST');
    return render();
  }
  if (a.startsWith('ph-key-')) {
    const k = a.slice(7);
    return phonePress(k === 'star' ? '*' : k === 'hash' ? '#' : k);
  }

  if (a.startsWith('preview-voice-')) {
    selectedTtsVoice = a.slice(14);
    localStorage.mitraTtsVoice = selectedTtsVoice;
    stopAudioAndMic();
    updateTtsBadge(`Testing ${selectedTtsVoice}…`);
    await speakText(VOICE_PREVIEW_TE, null, null, true);
    return;
  }
  switch (a) {
    case 'care-test':playClips(['intro'],speechStyle,null);break
    case 'care-start':acceptTurn(phrases[speechStyle].start,speechTag(speechStyle),false);break
    case 'care-fever':acceptTurn(phrases[speechStyle].fever,speechTag(speechStyle),false);break
    case 'care-yes':case 'care-no':{
      const answer={en:['yes','no'],hi:['हाँ','नहीं'],te:['అవును','లేదు'],mix:['yes','no']}[speechStyle][a==='care-yes'?0:1]
      acceptTurn(answer,speechTag(speechStyle),false);break
    }
    case 'finish-turn':
      if (cloudConsent&&turnSession) turnSession.finish();else voiceRec?.stop();
      break;
    case 'toggle-mute':
      voiceMuted = !voiceMuted;
      if (voiceMuted){stopAudioAndMic();setSessionState('idle')}
      panel.querySelector('[data-act=toggle-mute]').textContent=voiceMuted?T('Unmute','అన్‌మ్యూట్','अनम्यूट'):T('Mute','మ్యూట్','म्यूट')
      break;
    case 'roles':
      show(L.roles, '<p>' + L.demo + '</p>' + row(roleButtons(), 'wrap') + '<div class="divider" style="margin-top:14px;padding-top:12px">' + btn('reset', T('Reset demo records', 'డెమో రీసెట్', 'डेमो रीसेट'), 'ticket') + '</div>');
      break;
    case 'reset':
      show(T('Confirm reset', 'రీసెట్ నిర్ధారణ', 'रीसेट पुष्टि'), '<p>' + T('Clear all demo changes and restore original fictional seeded records?', 'అన్ని మార్పులు తొలగించి నమూనా రికార్డులు పునరుద్ధరించాలా?', 'क्या सभी बदलाव मिटाकर मूल काल्पनिक डेटा वापस लाएँ?') + '</p>' + row(btn('clear-confirmed', L.yes, 'primary') + btn('close', L.no, 'soft'), 'wrap'));
      break;
    case 'clear-confirmed':
      await api('/api/reset', 'POST', { confirm: true });
      externalRecordsState = null;
      closePanel();
      render();
      break;
    case 'hosp-day-today': hospDay = 'today'; render(); break;
    case 'hosp-day-tomorrow': hospDay = 'tomorrow'; render(); break;
    case 'hosp-tab-desk': hospTab = 'desk'; render(); break;
    case 'hosp-tab-dir': hospTab = 'dir'; render(); break;
    case 'register': openRegisterForm(); break;
    case 'reg-confirm-dup':
      if (window.__lastRegVals) {
        const res = await api('/api/patients', 'POST', { ...window.__lastRegVals, confirmDuplicate: true });
        if (res.ok) { render(); showPass(res.data.patient.id); }
      }
      break;
    case 'add-slot':
      show(
        T('Add open slot', 'కొత్త స్లాట్ జోడించు', 'नया स्लॉट जोड़ें'),
        '<form id="slot-form" class="form-stack">' +
        '<div class="form-field"><label for="sl-time">' + T('Time (e.g. 11:30 AM)', 'సమయం', 'समय') + '</label><input id="sl-time" required value="11:30 AM"></div>' +
        '<div class="form-field"><label for="sl-doc">' + T('Doctor', 'వైద్యులు', 'डॉक्टर') + '</label><select id="sl-doc">' + (state.doctors || []).map((d) => '<option value="' + esc(d.id) + '">' + esc(d.name) + ' (' + esc(d.room) + ')</option>').join('') + '</select></div>' +
        '<button type="submit" class="primary">' + T('Create slot', 'స్లాట్ సృష్టించు', 'स्लॉट बनाएँ') + '</button></form>'
      );
      $('slot-form').onsubmit = async (e) => {
        e.preventDefault();
        const date = hospDay === 'today' ? state.serverInfo?.istToday : state.serverInfo?.istTomorrow;
        await api('/api/slots', 'POST', { date, time: $('sl-time').value.trim(), doctorId: $('sl-doc').value });
        closePanel();
        render();
      };
      break;
    case 'rx-fixture-upload':
      await api('/api/prescriptions', 'POST', { patientId: docPatientId, source: 'fixture_upload', fixtureExtract: true });
      render();
      break;
    case 'patient-upload-rx':
      await api('/api/prescriptions', 'POST', { patientId: 'AM-2048', source: 'patient_upload', fixtureExtract: true });
      show(T('Sent for doctor review', 'వైద్యుల సమీక్షకు పంపబడింది', 'डॉक्टर समीक्षा के लिए भेजा गया'), '<p>' + T('Your fictional upload is in the clinician pending review queue. No reminders are activated until a doctor verifies it.', 'వైద్యులు నిర్ధారించే వరకు రిమైండర్లు ప్రారంభం కావు.', 'डॉक्टर की पुष्टि तक कोई अनुस्मारक शुरू नहीं होगा।') + '</p>' + btn('close', L.done, 'primary'));
      break;
    case 'ph-mode-outbound': {
      phoneState.mode = 'outbound';
      const res = await api('/api/phone/simulate-outbound', 'POST', { patientId: phoneState.patientId, outcome: 'ringing' });
      if (res.data.noPhone) {
        phoneState.screen = 'NO PHONE ON FILE\nUse printable follow-up card.';
        phoneState.stage = 'idle';
      } else if (!res.ok) {
        phoneState.screen = res.data.error || 'No active reminder.';
        phoneState.stage = 'idle';
      } else {
        phoneState.stage = 'ringing';
        phoneState.screen = 'INCOMING REMINDER...\n' + (res.data.reminder?.label || 'Medicine reminder') + '\nPress Call to listen.';
      }
      render();
      break;
    }
    case 'ph-miss':
      phoneState.mode = 'outbound';
      phoneState.stage = 'idle';
      phoneState.screen = 'Missed call logged.\nNo retry loop started.';
      await api('/api/phone/simulate-outbound', 'POST', { patientId: phoneState.patientId, outcome: 'missed' });
      render();
      break;
    case 'ph-mode-inbound':
      phoneState.mode = 'inbound';
      phoneState.stage = 'menu';
      phoneState.screen = 'Demo Helpline (Verified)\n1: Emergency help\n2: Book tomorrow visit\n3: Upcoming visits\n0: Repeat menu';
      await api('/api/phone/log', 'POST', { direction: 'inbound', outcome: 'menu', note: 'Voluntary helpline call started.' });
      render();
      break;
    case 'ph-answer':
      if (phoneState.mode === 'outbound' && phoneState.stage === 'ringing') {
        phoneState.stage = 'playing';
        const rem = (state.reminders || []).find((r) => r.patientId === phoneState.patientId && r.status === 'active');
        const msg = rem?.message || 'One-way reminder: follow your doctor’s instructions.';
        phoneState.screen = 'ONE-WAY PLAYBACK\n(Mic OFF)\n' + msg;
        await api('/api/phone/simulate-outbound', 'POST', { patientId: phoneState.patientId, outcome: 'answered' });
        const spoke = await new Promise(resolve=>playClips(['reminder'],langCodes[lang],()=>resolve(true),()=>resolve(false)));
        if(spoke&&phoneState.stage==='playing'){
          await api('/api/phone/simulate-outbound', 'POST', { patientId: phoneState.patientId, outcome: 'playback_completed', speechMode: 'voice' });
          phoneState.screen = 'Playback completed.\nCall ended.\n(Not proof taken)';
          phoneState.stage = 'idle';
          render();
        }
        if (!spoke) {
          if(phoneState.stage==='playing'){phoneState.stage='idle';phoneState.screen='Audio unavailable. Call ended.'}
        }
        render();
      } else {
        await act('ph-mode-inbound');
      }
      break;
    case 'ph-hangup':
      stopAudioAndMic();
      phoneState.stage = 'idle';
      phoneState.screen = 'Call ended.\nPress Call for helpline.';
      render();
      break;
    case 'ph-clock':
      await api('/api/phone/advance-clock', 'POST', { minutes: 60 });
      phoneState.screen = 'Demo clock advanced +1h.\nCheck Activity log.';
      render();
      break;
    case 'close': closePanel(); break;
    case 'stop-audio': handsfree=false;stopAudioAndMic(); setSessionState('idle'); break;
    case 'repeat': if (audioPlan)playClips(audioPlan.keys,audioPlan.style,null);else if (lastPrompt) speakText(lastPrompt); break;
    case 'help': openEmergency(false); break;
    case 'send-alert': {
      const res = await api('/api/alerts', 'POST', { patientId: 'AM-2048' });
      const el = $('emergency-alert-status');
      if (el) updateEmergencyAlertBox(el);
      break;
    }
    case 'talk':
      resetVoice();handsfree = true;
      conv = { step: 'start', slotId: null, date: null, time: null, doctorId: 'doc-1', remindAt: null, remindDate: null, notifyFamily: false, idempotencyKey: null, availableSlots: [] };
      sayCare('intro',sampleControls())
      break;
    case 'type':
      resetVoice();handsfree = false;
      conv = { step: 'start', slotId: null, date: null, time: null, doctorId: 'doc-1', remindAt: null, remindDate: null, notifyFamily: false, idempotencyKey: null, availableSlots: [] };
      renderMitraChat(
        T('Type what you need. Try “Repu morning doctor appointment kavali”.', 'మీకు కావాల్సింది టైప్ చేయండి. “రేపు అపాయింట్‌మెంట్ కావాలి” అని రాయండి.', 'अपनी ज़रूरत लिखें। जैसे “कल सुबह डॉक्टर से मिलना है।”'),
        row(btn('book', L.book, 'soft') + btn('meds', L.meds, 'soft'), 'wrap'),
        false
      );
      break;
    case 'listen': startListening(); break;
    case 'book': careStep=null;openSlotsForBooking(state.serverInfo?.istTomorrow || istDay(1)); break;
    case 'book-tomorrow': openSlotsForBooking(state.serverInfo?.istTomorrow || istDay(1)); break;
    case 'confirm-booking': await commitBooking(); break;
    case 'visits': {
      const bk = (state.bookings || []).find((b) => b.patientId === 'AM-2048' && b.status !== 'cancelled');
      show(L.visits, visitDetailsFor(bk) + opt('book'));
      break;
    }
    case 'meds': {
      const pid = window.mitraActivePatientId || 'AM-2048';
      const active = (state.reminders || []).filter((r) => r.patientId === pid && r.status === 'active');
      const today = state.serverInfo?.istToday || istDay(0);
      const acks = (state.medicineAcks || []).filter((a) => a.patientId === pid && a.date === today);
      const cards = active.map((r) => {
        const doneAck = acks.find((a) => a.reminderId === r.id && a.action === 'taken');
        const isEve = /evening|pm|night/i.test((r.label || '') + ' ' + (r.time || ''));
        return '<div class="ticket" style="display:flex;flex-direction:column;gap:8px;align-items:stretch;text-align:left;cursor:default">' +
          '<div style="display:flex;align-items:center;gap:10px">' +
            '<span class="symbol ' + (isEve ? 'warm' : '') + '" style="font-size:20px">' + (isEve ? '🌙' : '☀️') + '</span>' +
            '<div><b>' + medLabel(r.label) + '</b><br><small>' + esc(r.time || '') + ' · ' + T('Food instruction: follow doctor’s label', 'ఆహార సూచన: డాక్టర్ లేబుల్ ప్రకారం', 'भोजन निर्देश: डॉक्टर के लेबल अनुसार') + '</small></div>' +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px">' +
            (doneAck
              ? '<span class="badge-mode badge-ok">' + T('Taken today', 'ఈ రోజు వేసుకున్నారు', 'आज ले ली गई') + '</span>'
              : '<button type="button" class="primary" style="min-height:42px;padding:6px 14px;font-size:14px" data-mack="taken" data-rid="' + esc(r.id) + '" data-lbl="' + esc(r.label) + '" data-tm="' + esc(r.time || '') + '">' + T('Taken', 'వేసుకున్నాను', 'ले ली') + '</button>') +
            '<button type="button" class="soft" style="min-height:42px;padding:6px 12px;font-size:13px" data-act="remind">' + T('Listen', 'వినండి', 'सुनें') + '</button>' +
            '<button type="button" class="soft" style="min-height:42px;padding:6px 12px;font-size:13px" data-mack="later" data-rid="' + esc(r.id) + '" data-lbl="' + esc(r.label) + '" data-tm="' + esc(r.time || '') + '">' + T('Remind later', 'తర్వాత గుర్తుచేయి', 'बाद में याद दिलाएँ') + '</button>' +
            '<button type="button" class="soft" style="min-height:42px;padding:6px 12px;font-size:13px" data-act="asha-req-open">' + T('Need help', 'సహాయం కావాలి', 'मदद चाहिए') + '</button>' +
          '</div></div>';
      }).join('');
      show(L.meds, (cards || medRows()) +
        '<div class="care-inline-actions">' +
          '<button type="button" class="primary" style="min-height:48px;background:#006958" data-act="open-set-rem">⏰ ' + T('Set medicine reminder', 'మందుల రిమైండర్ సెట్ చేయండి', 'दवा अनुस्मारक सेट करें') + '</button>' +
          '<button type="button" class="soft" style="min-height:48px" data-act="enable-bg-push">🔔 ' + T('Enable Background Notifications', 'బ్యాక్‌గ్రౌండ్ నోటిఫికేషన్లు', 'बैकग्राउंड सूचना चालू करें') + '</button>' +
          '<button type="button" class="soft" style="min-height:48px" data-act="test-bg-push-1m">⏱ ' + T('Test in 1 Minute', '1 నిమిషంలో టెస్ట్', '1 मिनट में परीक्षण') + '</button>' +
          btn('care-upload-rx', icon('plus', 18) + T('Upload prescription', 'ప్రిస్క్రిప్షన్ పంపండి', 'पर्चा अपलोड करें'), 'soft') +
        '</div>' +
        '<div id="push-ui-msg" role="status" class="muted" style="font-size:13px;margin:6px 0"></div>' +
        '<p class="muted" style="font-size:12.5px;margin-top:8px">' + T('Unacknowledged reminders are never treated as missed doses. Never double your dose.', 'గుర్తించని రిమైండర్లు మిస్ అయిన డోస్‌లుగా పరిగణించబడవు. డోస్ రెట్టింపు చేయకండి.', 'बिना पुष्टि वाले अनुस्मारक छूटी खुराक नहीं माने जाते। खुराक दोगुनी न करें।') + '</p>' +
        '<small>' + L.demo + '</small>');
      panel.querySelectorAll('[data-mack]').forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          await api('/api/medicines/ack', 'POST', {
            patientId: pid,
            reminderId: b.dataset.rid,
            label: b.dataset.lbl,
            time: b.dataset.tm,
            action: b.dataset.mack,
          });
          act('meds');
        };
      });
      break;
    }
    case 'open-set-rem': {
      const pid = window.mitraActivePatientId || 'AM-2048';
      const rems = (state.reminders || []).filter((r) => r.patientId === pid);
      show(
        T('Set medicine reminder', 'మందుల రిమైండర్ సెట్ చేయండి', 'दवा अनुस्मारक सेट करें'),
        '<div class="form-stack">' +
          '<div class="form-field"><label>' + T('Medicine / reminder title', 'మందు / రిమైండర్ పేరు', 'दवा / अनुस्मारक नाम') + '</label>' +
          '<input id="srem-label" value="Medicine A (fictional demo)" placeholder="e.g., Morning BP tablet"></div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
            '<div class="form-field"><label>' + T('Time', 'సమయం', 'समय') + '</label><input id="srem-time" value="8:00 PM" placeholder="8:00 PM"></div>' +
            '<div class="form-field"><label>' + T('Repeat', 'పునరావృతం', 'दोहराएँ') + '</label>' +
              '<select id="srem-rep"><option value="daily">Daily</option><option value="today">Today only</option><option value="days">Selected days</option></select></div>' +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
            '<button type="button" class="primary" id="srem-save">' + T('Save reminder', 'సేవ్ చేయండి', 'सहेजें') + '</button>' +
            '<button type="button" class="soft" id="srem-1min">⏱ ' + T('Remind me in 1 minute', '1 నిమిషంలో గుర్తుచేయి', '1 मिनट में याद दिलाएँ') + '</button>' +
            '<button type="button" class="soft" id="srem-test">' + T('Test alert', 'పరీక్షించండి', 'परीक्षण') + '</button>' +
          '</div>' +
        '</div>' +
        '<div id="srem-msg" role="status" class="muted" style="margin:8px 0"></div>' +
        '<div class="sec-label">' + T('Existing reminders', 'ప్రస్తుత రిమైండర్లు', 'मौजूदा अनुस्मारक') + '</div>' +
        (rems.map((r) =>
          '<div class="ticket" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0">' +
            '<div><b>' + esc(r.label) + '</b><br><small>' + esc(r.time) + ' · ' + esc(r.repeat || 'daily') + ' · ' + esc(r.status) + '</small></div>' +
            '<div style="display:flex;gap:6px">' +
              '<button type="button" class="soft" style="min-height:36px;padding:4px 10px;font-size:12px" data-rpause="' + esc(r.id) + '" data-rst="' + esc(r.status) + '">' + (r.status === 'paused' ? 'Resume' : 'Pause') + '</button>' +
              '<button type="button" class="sos" style="min-height:36px;padding:4px 10px;font-size:12px" data-rdel="' + esc(r.id) + '">Delete</button>' +
            '</div>' +
          '</div>'
        ).join('') || '<p class="muted">No reminders yet.</p>') +
        '<small style="display:block;margin-top:8px">Foreground reminders use Asia/Kolkata (IST). Background push while closed is not guaranteed on free sleeping hosts.</small>'
      );
      const saveFn = async (inMinutes = null) => {
        const msg = $('srem-msg');
        const label = $('srem-label').value.trim() || 'Medicine reminder';
        const time = $('srem-time').value.trim() || '8:00 PM';
        const repeat = $('srem-rep').value;
        const r = await api('/api/reminders', 'POST', { patientId: pid, label, time, repeat, inMinutes });
        if (r.ok) {
          msg.textContent = inMinutes ? '1-minute demo reminder scheduled (' + r.data.reminder.time + ' IST).' : 'Reminder saved (' + r.data.reminder.time + ' IST).';
          setTimeout(() => act('open-set-rem'), 650);
        } else msg.textContent = r.data?.error || 'Could not save reminder.';
      };
      $('srem-save').onclick = () => saveFn(null);
      $('srem-1min').onclick = () => saveFn(1);
      $('srem-test').onclick = () => {
        if (window.Notification?.permission === 'granted') {
          try { new Notification('AarogyaMitra Reminder', { body: $('srem-label').value.trim() || 'Time for your medicine (demo).' }); } catch {}
        }
        $('srem-msg').textContent = 'Test alert shown (foreground demo notification).';
      };
      panel.querySelectorAll('[data-rpause]').forEach((b) => {
        b.onclick = async () => {
          await api('/api/reminders/' + encodeURIComponent(b.dataset.rpause), 'PATCH', { status: b.dataset.rst === 'paused' ? 'active' : 'paused' });
          act('open-set-rem');
        };
      });
      panel.querySelectorAll('[data-rdel]').forEach((b) => {
        b.onclick = async () => {
          await api('/api/reminders/' + encodeURIComponent(b.dataset.rdel), 'DELETE');
          act('open-set-rem');
        };
      });
      break;
    }
    case 'enable-bg-push': {
      const m = $('push-ui-msg');
      if (m) m.textContent = 'Requesting permission…';
      const out = await window.mitraSubscribeWebPush?.(window.mitraActivePatientId || 'AM-2048', langCodes[lang]);
      if (m) m.textContent = out?.message || 'Done.';
      break;
    }
    case 'test-bg-push-1m': {
      const m = $('push-ui-msg');
      const r = await api('/api/push/test', 'POST', {
        patientId: window.mitraActivePatientId || 'AM-2048',
        lang: langCodes[lang],
        eventType: 'medicine_due',
        inMinutes: 1,
      });
      if (m) m.textContent = r.ok
        ? (r.data.configured ? 'Background push scheduled in 1 minute (lock screen / minimize to test).' : 'Scheduled in 1 minute (foreground only — VAPID not configured on this host).')
        : 'Could not schedule test push.';
      break;
    }
    case 'care-upload-rx': window.openCarePhotoModal?.(); break;
    case 'care-enable-alerts': window.enableCareAlerts?.(); break;
    case 'care-nearby-edit': window.openNearbyContactsModal?.(); break;
    case 'scroll-history': document.getElementById('hm-timeline')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
    case 'remind': {
      const teLine = window.MitraVoice?.lines?.reminder || 'నమస్కారం అండి. మీ డాక్టర్ సూచించిన మందులు వేసుకునే సమయం అయింది.';
      const msg = T('Hello Lakshmi. This is your scheduled medicine reminder. Please follow your doctor’s instructions.', teLine, 'नमस्ते लक्ष्मी जी। यह आपकी दवा का अनुस्मारक है। अपने डॉक्टर के निर्देशों का पालन करें।');
      show(L.incoming, '<p>' + msg + '</p><small>' + L.demo + '</small><p id="notice"></p>' + btn('close', L.done, 'primary'));
      // One-way reminder: NEVER resume microphone after playback!
      playClips(['reminder'],langCodes[lang],null);
      break;
    }
    case 'asha-req-open': window.openAshaRequestModal?.('urgent_community'); break;
    case 'nearby-open': window.openNearbyHelpersModal?.(); break;
    case 'share-loc-demo': {
      const box = $('emergency-alert-status');
      if (!navigator.geolocation) {
        if (box) box.textContent = T('GPS unavailable — use Request ASHA assistance to share a landmark.', 'GPS అందుబాటులో లేదు — ల్యాండ్‌మార్క్ ఇవ్వండి.', 'GPS उपलब्ध नहीं — लैंडमार्क दर्ज करें।');
        break;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => { if (box) box.textContent = 'Consented location: ' + pos.coords.latitude.toFixed(4) + ', ' + pos.coords.longitude.toFixed(4) + ' (local only, not auto-sent).'; },
        () => { if (box) box.textContent = T('Location permission denied. Emergency 112/108 still works immediately.', 'లొకేషన్ అనుమతి లేదు. 112/108 వెంటనే వాడండి.', 'स्थान की अनुमति नहीं मिली। 112/108 तुरंत काम करेगा।'); },
        { timeout: 4000 }
      );
      break;
    }
    case 'family': show(L.family, '<p class="status">Ravi Devi · ' + T('Son', 'కుమారుడు', 'बेटा') + '</p>' +
      btn('asha-req-open', icon('plus', 18) + T('Request ASHA assistance', 'ఆశా కార్యకర్త సహాయం', 'आशा कार्यकर्ता सहायता'), 'ticket') +
      btn('nearby-open', icon('plus', 18) + T('Trusted nearby helpers', 'దగ్గరి సహాయకులు', 'पास के मददगार'), 'ticket') +
      btn('role-asha', L.asha + icon('right', 18), 'ticket') +
      opt('role-care', 'care') + opt('help')); break;
    case 'records':
      show(L.records, opt('card') + opt('meds') + opt('visits') + btn('patient-upload-rx', icon('plus', 18) + T('Upload prescription for doctor review (demo)', 'మందుల చీటీ సమీక్షకు అప్‌లోడ్ చేయండి', 'डॉक्टर समीक्षा के लिए पर्चा अपलोड करें'), 'ticket'));
      break;
    case 'card': showPass('AM-2048'); break;
    case 'print': window.print(); break;
  }
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.act;
  if (a) act(a);
});

window.onhashchange = () => {
  closePanel();
  role = normalizeRole(location.hash.slice(1) || 'patient');
  render();
};

window.speechSynthesis?.getVoices?.();

// Foreground Smart Medicine Reminder Ticker (handles one-time dueAtMs reminders without repeating daily)
const firedRemIds = new Set();
function playGentleChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = 523.25;
    g.gain.setValueAtTime(0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.45);
  } catch {}
}
function showDueReminderBanner(rem) {
  let b = document.getElementById('mitra-due-banner');
  if (!b) {
    b = document.createElement('div');
    b.id = 'mitra-due-banner';
    b.style.cssText = 'position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:1001;width:min(480px,94vw);background:#fffefa;border:2px solid #006958;border-radius:20px;padding:16px 18px;box-shadow:0 16px 40px #143e3936;color:#143e39;font:15px/1.45 system-ui,sans-serif';
    document.body.appendChild(b);
  }
  b.innerHTML = '<b>⏰ ' + T('Medicine reminder', 'మందుల రిమైండర్', 'दवा अनुस्मारक') + ': ' + esc(rem.label) + '</b>' +
    '<div style="font-size:13px;color:#556863;margin:4px 0 10px">' + esc(rem.time || '') + ' IST · ' + T('Follow your doctor’s verified label.', 'డాక్టర్ నిర్ధారించిన లేబుల్ ప్రకారం వేసుకోండి.', 'डॉक्टर के सत्यापित लेबल का पालन करें।') + '</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button type="button" id="due-taken" class="primary" style="min-height:42px;padding:6px 14px;font-size:14px">' + T('Taken', 'వేసుకున్నాను', 'ले ली') + '</button>' +
      '<button type="button" id="due-snooze" class="soft" style="min-height:42px;padding:6px 12px;font-size:13px">' + T('Snooze 5m', '5 ని. ఆపు', '5 मि. बाद') + '</button>' +
      '<button type="button" id="due-skip" class="soft" style="min-height:42px;padding:6px 12px;font-size:13px">' + T('Skip', 'వదిలేయి', 'छोड़ें') + '</button>' +
    '</div>';
  playGentleChime();
  if (window.Notification?.permission === 'granted') {
    try { new Notification('AarogyaMitra Reminder', { body: rem.label + ' (' + (rem.time || '') + ' IST)', tag: 'rem-' + rem.id }); } catch {}
  }
  document.getElementById('due-taken').onclick = async () => {
    await api('/api/medicines/ack', 'POST', { patientId: rem.patientId, reminderId: rem.id, label: rem.label, time: rem.time || '', action: 'taken' });
    b.remove();
  };
  document.getElementById('due-snooze').onclick = async () => {
    await api('/api/reminders', 'POST', { patientId: rem.patientId, label: rem.label, inMinutes: 5 });
    b.remove();
  };
  document.getElementById('due-skip').onclick = async () => {
    await api('/api/medicines/ack', 'POST', { patientId: rem.patientId, reminderId: rem.id, label: rem.label, time: rem.time || '', action: 'later' });
    b.remove();
  };
}
setInterval(() => {
  if (!state || !Array.isArray(state.reminders)) return;
  const pid = window.mitraActivePatientId || 'AM-2048';
  const now = Date.now();
  for (const r of state.reminders) {
    if (r.patientId !== pid || r.status !== 'active' || !r.dueAtMs || firedRemIds.has(r.id)) continue;
    if (now >= r.dueAtMs && now - r.dueAtMs < 5 * 60000) {
      firedRemIds.add(r.id);
      showDueReminderBanner(r);
    }
  }
}, 5000);

bootstrap();
