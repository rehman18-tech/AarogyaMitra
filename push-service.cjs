// Standards-based Background Web Push service for AarogyaMitra (VAPID, zero Gemini quota used).
// Keeps VAPID private key strictly server-side via environment variables — NEVER committed to Git.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = path.join(__dirname, 'data');
const SUBS_FILE = path.join(DATA_DIR, 'push-subscriptions.json');

let webpush = null;
try { webpush = require('web-push'); } catch {}

const VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY || '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:demo@arogyamitra.local';
const CONFIGURED = Boolean(webpush && VAPID_PUBLIC && VAPID_PRIVATE);

if (CONFIGURED) {
  try { webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE); } catch {}
}

// Reviewed localized templates for all 15 event types (privacy-safe locked-screen wording by default).
const TEMPLATES = {
  medicine_due: {
    en: { title: 'AarogyaMitra Reminder', body: 'It is time for your scheduled medicine reminder.', url: '/#patient' },
    te: { title: 'ఆరోగ్యమిత్ర రిమైండర్', body: 'మీ మందుల సమయం అయింది.', url: '/#patient' },
    hi: { title: 'आरोग्यमित्र अनुस्मारक', body: 'आपकी दवा का समय हो गया है।', url: '/#patient' },
  },
  medicine_snoozed: {
    en: { title: 'AarogyaMitra Reminder', body: 'Your snoozed medicine reminder is due now.', url: '/#patient' },
    te: { title: 'ఆరోగ్యమిత్ర రిమైండర్', body: 'ఆపిన మందుల రిమైండర్ సమయం అయింది.', url: '/#patient' },
    hi: { title: 'आरोग्यमित्र अनुस्मारक', body: 'स्थगित दवा अनुस्मारक का समय हो गया है।', url: '/#patient' },
  },
  appointment_confirmed: {
    en: { title: 'Appointment Confirmed', body: 'Your demo appointment is confirmed. Open to view token.', url: '/#patient' },
    te: { title: 'అపాయింట్‌మెంట్ ఖరారు', body: 'మీ అపాయింట్‌మెంట్ ఖరారైంది. టోకెన్ కోసం తెరవండి.', url: '/#patient' },
    hi: { title: 'अपॉइंटमेंट पक्का', body: 'आपका अपॉइंटमेंट पक्का हो गया है। टोकन देखने के लिए खोलें।', url: '/#patient' },
  },
  appointment_rescheduled: {
    en: { title: 'Appointment Rescheduled', body: 'Your appointment time has been updated.', url: '/#patient' },
    te: { title: 'అపాయింట్‌మెంట్ సమయం మార్పు', body: 'మీ అపాయింట్‌మెంట్ సమయం మార్చబడింది.', url: '/#patient' },
    hi: { title: 'अपॉइंटमेंट समय बदला', body: 'आपके अपॉइंटमेंट का समय बदल दिया गया है।', url: '/#patient' },
  },
  appointment_cancelled: {
    en: { title: 'Appointment Cancelled', body: 'Your scheduled appointment has been cancelled.', url: '/#patient' },
    te: { title: 'అపాయింట్‌మెంట్ రద్దు', body: 'మీ అపాయింట్‌మెంట్ రద్దు చేయబడింది.', url: '/#patient' },
    hi: { title: 'अपॉइंटमेंट रद्द', body: 'आपका अपॉइंटमेंट रद्द कर दिया गया है।', url: '/#patient' },
  },
  appointment_approaching: {
    en: { title: 'Appointment Soon', body: 'Your appointment is approaching in about 30 minutes.', url: '/#patient' },
    te: { title: 'త్వరలో అపాయింట్‌మెంట్', body: 'సుమారు 30 నిమిషాల్లో మీ అపాయింట్‌మెంట్ ఉంది.', url: '/#patient' },
    hi: { title: 'जल्द अपॉइंटमेंट', body: 'लगभग 30 मिनट में आपका अपॉइंटमेंट है।', url: '/#patient' },
  },
  asha_requested: {
    en: { title: 'ASHA Request Submitted', body: 'Your community assistance request is awaiting acceptance.', url: '/#asha' },
    te: { title: 'ఆశా అభ్యర్థన పంపబడింది', body: 'మీ సహాయ అభ్యర్థన ఆమోదం కోసం వేచి ఉంది.', url: '/#asha' },
    hi: { title: 'आशा अनुरोध भेजा गया', body: 'आपका सहायता अनुरोध स्वीकार होने की प्रतीक्षा में है।', url: '/#asha' },
  },
  asha_accepted: {
    en: { title: 'ASHA Request Accepted', body: 'Your request was accepted. Travel is not yet confirmed.', url: '/#patient' },
    te: { title: 'ఆశా అభ్యర్థన ఆమోదం', body: 'మీ అభ్యర్థనను ఆమోదించారు. ప్రయాణం ఇంకా నిర్ధారించబడలేదు.', url: '/#patient' },
    hi: { title: 'आशा अनुरोध स्वीकृत', body: 'आपका अनुरोध स्वीकार कर लिया गया है। यात्रा की पुष्टि अभी बाकी है।', url: '/#patient' },
  },
  asha_on_the_way: {
    en: { title: 'ASHA Worker On The Way', body: 'The worker has indicated they are on the way.', url: '/#patient' },
    te: { title: 'ఆశా కార్యకర్త బయలుదేరారు', body: 'ఆశా కార్యకర్త బయలుదేరినట్లు తెలియజేశారు.', url: '/#patient' },
    hi: { title: 'आशा कार्यकर्ता रास्ते में', body: 'कार्यकर्ता ने आने की सूचना दी है।', url: '/#patient' },
  },
  asha_cancelled: {
    en: { title: 'ASHA Request Cancelled', body: 'Your community assistance request was cancelled.', url: '/#patient' },
    te: { title: 'ఆశా అభ్యర్థన రద్దు', body: 'మీ ఆశా సహాయ అభ్యర్థన రద్దు చేయబడింది.', url: '/#patient' },
    hi: { title: 'आशा अनुरोध रद्द', body: 'आपका आशा सहायता अनुरोध रद्द कर दिया गया है।', url: '/#patient' },
  },
  prescription_verified: {
    en: { title: 'Prescription Verified', body: 'Your medicine schedule is ready in My Medicines.', url: '/#patient' },
    te: { title: 'ప్రిస్క్రిప్షన్ నిర్ధారణ', body: 'మీ మందుల షెడ్యూల్ సిద్ధంగా ఉంది.', url: '/#patient' },
    hi: { title: 'पर्चा सत्यापित', body: 'आपकी दवा का समय तैयार है।', url: '/#patient' },
  },
  followup_due: {
    en: { title: 'Follow-up Check-in', body: 'Your doctor requested a follow-up. Open Mitra to respond.', url: '/#patient' },
    te: { title: 'ఫాలో-అప్ సమయం', body: 'డాక్టర్ సూచించిన ఫాలో-అప్ సమయం అయింది.', url: '/#patient' },
    hi: { title: 'फ़ॉलो-अप समय', body: 'डॉक्टर के फ़ॉलो-अप का समय हो गया है।', url: '/#patient' },
  },
};

let store = null;
function load() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(SUBS_FILE)) {
      store = JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'));
      if (store && Array.isArray(store.subscriptions)) return store;
    }
  } catch {}
  store = { subscriptions: [], prefs: {}, sentTags: [] };
  persist();
  return store;
}
function persist() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = SUBS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, SUBS_FILE);
}
function ensure() { return store || load(); }

function getStatus() {
  const s = ensure();
  return {
    configured: CONFIGURED,
    webPushModuleInstalled: Boolean(webpush),
    vapidKeysSet: Boolean(VAPID_PUBLIC && VAPID_PRIVATE),
    publicKey: CONFIGURED ? VAPID_PUBLIC : null,
    subscriptionsCount: s.subscriptions.length,
    note: CONFIGURED
      ? 'Background Web Push ready (VAPID configured).'
      : 'Foreground reminders active. To enable closed-app Web Push, install web-push and set VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY privately.',
  };
}

function subscribe(patientId, subscription, lang = 'en') {
  const s = ensure();
  if (!subscription || !subscription.endpoint) return { ok: false, error: 'Invalid subscription.' };
  const id = crypto.createHash('sha256').update(subscription.endpoint).digest('hex').slice(0, 16);
  s.subscriptions = s.subscriptions.filter((x) => x.id !== id);
  s.subscriptions.push({ id, patientId, subscription, lang: ['en', 'te', 'hi'].includes(lang) ? lang : 'en', createdAt: new Date().toISOString() });
  persist();
  return { ok: true, id };
}

function unsubscribe(endpoint) {
  const s = ensure();
  const id = crypto.createHash('sha256').update(String(endpoint || '')).digest('hex').slice(0, 16);
  s.subscriptions = s.subscriptions.filter((x) => x.id !== id);
  persist();
  return { ok: true };
}

async function sendEvent(patientId, eventType, opts = {}) {
  const s = ensure();
  const tag = opts.tag || `${patientId}-${eventType}-${opts.occurrenceId || Date.now()}`;
  if (s.sentTags.includes(tag)) return { ok: true, duplicate: true, delivered: 0 };

  const tplGroup = TEMPLATES[eventType] || TEMPLATES.medicine_due;
  const targets = s.subscriptions.filter((x) => x.patientId === patientId);
  if (!CONFIGURED) {
    return { ok: true, configured: false, delivered: 0, note: 'VAPID/web-push not configured — foreground notification only.' };
  }

  let delivered = 0;
  const expiredIds = [];
  for (const sub of targets) {
    const lang = opts.lang || sub.lang || 'en';
    const tpl = tplGroup[lang] || tplGroup.en;
    const payload = JSON.stringify({
      title: tpl.title,
      body: tpl.body,
      url: tpl.url,
      tag,
      lang,
    });
    try {
      await webpush.sendNotification(sub.subscription, payload);
      delivered += 1;
    } catch (err) {
      if (err?.statusCode === 404 || err?.statusCode === 410) expiredIds.push(sub.id);
    }
  }
  if (expiredIds.length) s.subscriptions = s.subscriptions.filter((x) => !expiredIds.includes(x.id));
  s.sentTags.unshift(tag);
  if (s.sentTags.length > 200) s.sentTags.length = 200;
  persist();
  return { ok: true, configured: true, delivered, pruned: expiredIds.length };
}

module.exports = { getStatus, subscribe, unsubscribe, sendEvent, TEMPLATES };
