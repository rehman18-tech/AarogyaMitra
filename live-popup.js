// Centered, warm, auto-starting Gemini Live Native Audio popup modal for AarogyaMitra.
// Upgraded with:
// - Session & turn synchronization (drops stale audio/text callbacks after interrupt, close, or patient switch)
// - Internal latency telemetry (window.mitraLastLatency) — no patient text or raw audio logged
// - Smaller 1024-sample capture buffer + continuous fractional-phase 16 kHz resampler
// - Adaptive ambient noise-floor VAD + natural barge-in interruption
// - Live interim/final transcript bubbles + rich verified Action Cards for real tool results
// - Friendly fallback with Retry & Type instead on connection errors
(function () {
  const CSS = `
  #live-pop-backdrop{position:fixed;inset:0;z-index:999;background:#1a383768;backdrop-filter:blur(6px);display:none;align-items:center;justify-content:center;padding:14px}
  #live-pop-backdrop.open{display:flex}
  #live-pop{width:min(540px,96vw);max-height:92dvh;overflow-y:auto;background:#fffefa;border-radius:26px;padding:20px 20px 18px;box-shadow:0 22px 54px #143e3940;border:1px solid #e3e6df;color:#143e39;font:16px/1.48 "Segoe UI",Arial,"Noto Sans Telugu","Noto Sans Devanagari",sans-serif;display:flex;flex-direction:column;gap:12px}
  #live-pop .lp-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
  #live-pop h2{margin:0;font:500 26px/1.15 Georgia,serif}
  #live-pop .lp-close{width:46px;height:46px;border-radius:50%;border:0;background:#f3f4ef;color:#143e39;font-size:20px;cursor:pointer;display:grid;place-items:center}
  #live-pop .lp-stage{background:linear-gradient(155deg,#fff5e6,#f8ede0 58%,#e8f4ed);border:1px solid #e5ddd0;border-radius:22px;padding:16px 14px;display:flex;flex-direction:column;align-items:center;text-align:center}
  #live-pop .lp-orb{width:70px;height:70px;border-radius:46% 54% 52% 48%/48% 46% 54% 52%;background:radial-gradient(circle at 32% 28%,#ffe0b2,#f59a6e 40%,#0d7a66 88%);box-shadow:0 10px 24px #0d7a662e;animation:lpBreath 3.8s ease-in-out infinite;margin-bottom:8px}
  #live-pop .lp-stage[data-state="listening"] .lp-orb{background:radial-gradient(circle at 32% 28%,#d8f7ea,#3ab091 45%,#006958 92%);animation:lpPulse 1.3s ease-in-out infinite}
  #live-pop .lp-stage[data-state="thinking"] .lp-orb,#live-pop .lp-stage[data-state="acting"] .lp-orb,#live-pop .lp-stage[data-state="reconnecting"] .lp-orb{background:radial-gradient(circle at 30% 30%,#fff0cf,#f0b35e 52%,#c46c2b 95%);animation:lpBreath 1.1s ease-in-out infinite}
  #live-pop .lp-stage[data-state="speaking"] .lp-orb{background:radial-gradient(circle at 32% 28%,#ffefd4,#f59363 40%,#006c5e 88%);animation:lpSpeak .55s ease-in-out infinite alternate}
  #live-pop .lp-stage[data-state="error"] .lp-orb{background:radial-gradient(circle at 32% 28%,#ffd8d4,#cf534d 60%,#8f2521 100%);animation:none}
  @keyframes lpBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
  @keyframes lpPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.13)}}
  @keyframes lpSpeak{0%{transform:scale(.96)}100%{transform:scale(1.14)}}
  #live-pop .lp-wave{width:100%;max-width:340px;height:30px;margin:4px 0 6px;border-radius:8px;background:#ffffff90}
  #live-pop .lp-status{font-weight:700;font-size:15px}
  #live-pop .lp-meta{font-size:11px;color:#556863;margin-top:4px;font-variant-numeric:tabular-nums}
  #live-pop .lp-log{background:#faf7f0;border:1px solid #e3e6df;border-radius:16px;padding:10px;min-height:96px;max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:8px}
  #live-pop .lp-empty{color:#667873;font-size:14px;text-align:center;margin:14px 0}
  #live-pop .lp-b{padding:9px 12px;border-radius:14px;font-size:15px;line-height:1.5;max-width:92%;overflow-wrap:anywhere}
  #live-pop .lp-b.you{align-self:flex-end;background:#e4f4eb}
  #live-pop .lp-b.you.interim{border:1px dashed #69a993;background:#eef9f3}
  #live-pop .lp-b.mitra{align-self:flex-start;background:#fffefa;border:1px solid #e3e6df}
  #live-pop .lp-b.tool{align-self:center;background:#e7eff8;color:#1b4d78;font-size:12px;font-weight:600;border-radius:999px;padding:4px 10px}
  #live-pop .lp-b small{display:block;font-size:10px;font-weight:700;color:#556863;margin-bottom:2px}
  #live-pop .lp-card{align-self:stretch;background:#eef7f1;border:1px solid #b8dcc5;border-radius:14px;padding:10px 12px;font-size:13.5px;color:#143e39}
  #live-pop .lp-card b{display:block;color:#085c48;margin-bottom:3px}
  #live-pop .lp-card.warn{background:#fff6e5;border-color:#ebcf92}
  #live-pop .lp-card.warn b{color:#7a4b00}
  #live-pop .lp-ctrl{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
  #live-pop .lp-ctrl button{min-height:48px;padding:8px 16px;border-radius:999px;border:1px solid #d5ddd6;background:#fffefa;color:#143e39;font:600 14px/1 inherit;cursor:pointer}
  #live-pop .lp-ctrl .lp-sos{background:linear-gradient(135deg,#d84339,#b22622);color:#fff;border:0}
  #live-pop .lp-ctrl .lp-asha{background:#006958;color:#fff;border:0}
  #live-pop .lp-rpref{display:flex;align-items:center;justify-content:center;gap:6px;font-size:12px;color:#556863;margin-top:6px}
  #live-pop .lp-rpref select{border-radius:999px;border:1px solid #cbd6cf;background:#fff;padding:4px 10px;font-size:12px;color:#143e39}
  #live-pop .lp-err-row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px}
  #live-pop .lp-settings{font-size:12px;color:#556863;text-align:center}
  #live-pop .lp-settings summary{cursor:pointer;font-weight:600;padding:4px 8px;display:inline-flex;align-items:center;gap:4px}
  #live-pop .lp-settings-body{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:center;padding-top:8px}
  @media(max-width:420px){#live-pop{padding:14px 12px}#live-pop .lp-ctrl button{min-height:46px;padding:7px 12px;font-size:13px}}
  @media(prefers-reduced-motion:reduce){#live-pop .lp-orb{animation:none!important}}
  `;

  function injectUI() {
    if (document.getElementById('live-pop-backdrop')) return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const wrap = document.createElement('div');
    wrap.id = 'live-pop-backdrop';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'Talk to Mitra');
    wrap.innerHTML = `
      <div id="live-pop">
        <div class="lp-head">
          <h2>Talk to Mitra</h2>
          <button type="button" class="lp-close" id="lp-close" aria-label="Close">✕</button>
        </div>
        <div id="lp-stage" class="lp-stage" data-state="connecting">
          <div class="lp-orb" aria-hidden="true"></div>
          <div id="lp-status" class="lp-status">Getting Mitra ready…</div>
          <canvas id="lp-wave" class="lp-wave" width="340" height="30"></canvas>
          <div id="lp-meta" class="lp-meta">Speak naturally in Telugu, English, or Hindi</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:6px" role="group" aria-label="Conversation language">
            <button type="button" class="lp-lang-chip" data-lpref="auto" style="min-height:30px;padding:3px 10px;border-radius:999px;border:1px solid #b8c7be;background:#006958;color:#fff;font-size:12px;font-weight:700;cursor:pointer">Auto</button>
            <button type="button" class="lp-lang-chip" data-lpref="te" style="min-height:30px;padding:3px 10px;border-radius:999px;border:1px solid #b8c7be;background:#fff;color:#143e39;font-size:12px;font-weight:600;cursor:pointer">తెలుగు</button>
            <button type="button" class="lp-lang-chip" data-lpref="en" style="min-height:30px;padding:3px 10px;border-radius:999px;border:1px solid #b8c7be;background:#fff;color:#143e39;font-size:12px;font-weight:600;cursor:pointer">English</button>
            <button type="button" class="lp-lang-chip" data-lpref="hi" style="min-height:30px;padding:3px 10px;border-radius:999px;border:1px solid #b8c7be;background:#fff;color:#143e39;font-size:12px;font-weight:600;cursor:pointer">हिन्दी</button>
          </div>
          <div id="lp-err-row" class="lp-err-row" hidden>
            <button type="button" id="lp-retry" style="min-height:44px;padding:8px 14px;border-radius:999px;border:0;background:#006958;color:#fff;font:600 14px/1 inherit;cursor:pointer">Retry</button>
            <button type="button" id="lp-type-err" style="min-height:44px;padding:8px 14px;border-radius:999px;border:1px solid #b4c4bb;background:#fff;color:#143e39;font:600 14px/1 inherit;cursor:pointer">Type instead</button>
          </div>
        </div>
        <div id="lp-log" class="lp-log" aria-live="polite"></div>
        <div class="lp-ctrl">
          <button type="button" id="lp-mute">Mute</button>
          <button type="button" id="lp-interrupt">Stop speaking</button>
          <button type="button" id="lp-type">Type</button>
          <button type="button" id="lp-asha" class="lp-asha">ASHA help</button>
          <button type="button" id="lp-sos" class="lp-sos">Emergency</button>
          <button type="button" id="lp-end">End</button>
        </div>
        <details class="lp-settings">
          <summary>⚙ Settings</summary>
          <div class="lp-settings-body">
            <label for="lp-reply-pref">Reply:</label>
            <select id="lp-reply-pref" style="border-radius:999px;border:1px solid #cbd6cf;background:#fff;padding:6px 12px;font-size:13px;color:#143e39">
              <option value="auto">Auto</option>
              <option value="te">తెలుగు</option>
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
              <option value="tenglish">Tenglish</option>
            </select>
            <button type="button" id="lp-done" style="min-height:38px;padding:6px 12px;border-radius:999px;border:1px solid #d5ddd6;background:#fff;color:#143e39;font:600 13px/1 inherit;cursor:pointer">Done speaking</button>
          </div>
        </details>
      </div>`;
    document.body.appendChild(wrap);
  }

  function createResampler(srcRate, dstRate = 16000) {
    let phase = 0, prev = 0;
    const ratio = srcRate / dstRate;
    return {
      push(f) {
        const out = [];
        while (phase < f.length) {
          const i0 = Math.floor(phase), frac = phase - i0;
          const s0 = i0 === 0 ? prev : f[i0 - 1], s1 = f[i0];
          out.push(Math.round(Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac)) * 32767));
          phase += ratio;
        }
        phase -= f.length;
        if (f.length) prev = f[f.length - 1];
        return new Int16Array(out);
      },
    };
  }
  function i16ToB64(i16) {
    let bin = '';
    const b = new Uint8Array(i16.buffer);
    for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
    return btoa(bin);
  }

  let ws = null, micCtx = null, micStream = null, micNode = null, playCtx = null, resampler = null;
  let muted = false, activeSources = [], nextPlayTime = 0;
  let speechActive = false, lastSpeechAt = 0, noiseFloor = 0.006, toolActive = false, bargeFrames = 0;
  let curYou = null, curMitra = null, watchdog = null, turnAudioChunks = 0;
  let intentionalClose = false, resumeHandle = '', reconnectTries = 0, reconnectTimer = null, pingTimer = null;
  let sessionId = '', minAcceptedTurnId = 0, sessionReady = false, lastAudioFrameTs = 0;
  let perf = {};
  const MAX_RECONNECTS = 4;

  function updateDiag(extra = {}) {
    const track = micStream?.getAudioTracks?.()[0];
    window.mitraVoiceDiag = {
      wsState: ws ? ws.readyState : -1,
      sessionReady,
      audioCtxState: playCtx?.state || 'none',
      micCtxState: micCtx?.state || 'none',
      micTrackState: track?.readyState || 'none',
      turnId: minAcceptedTurnId,
      reconnectCount: reconnectTries,
      lastAudioFrameTs,
      ...extra,
    };
  }

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

  function newSessionId() {
    return 's-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  }
  function resetPerf() {
    perf = {
      sessionId,
      micStartMs: 0,
      firstAudioSentMs: 0,
      firstInputTxMs: 0,
      speechEndMs: 0,
      firstModelMsgMs: 0,
      firstAudioRxMs: 0,
      playStartMs: 0,
      toolMs: 0,
      turnTotalMs: 0,
    };
  }
  function publishPerf() {
    window.mitraLastLatency = { ...perf };
  }
  function setStage(s, lbl) {
    if ($('lp-stage')) $('lp-stage').dataset.state = s;
    if ($('lp-status')) $('lp-status').textContent = lbl;
    if ($('lp-err-row')) $('lp-err-row').hidden = s !== 'error';
  }
  function setMeta(txt) {
    if ($('lp-meta')) $('lp-meta').textContent = txt;
  }
  function clearWatchdog() { if (watchdog) { clearTimeout(watchdog); watchdog = null; } }
  function startWatchdog(ms = 14000) {
    clearWatchdog();
    if (!toolActive) setStage('thinking', 'Thinking…');
    watchdog = setTimeout(() => {
      watchdog = null;
      if (toolActive) return;
      if ($('lp-stage')?.dataset.state === 'thinking' && ws && ws.readyState === WebSocket.OPEN) {
        setStage('listening', 'Listening… please speak again');
      }
    }, ms);
  }
  function removeEmptyHint() {
    $('lp-log')?.querySelector('.lp-empty')?.remove();
  }
  function addBub(role, text, append = false, interim = false) {
    const log = $('lp-log');
    if (!log) return;
    removeEmptyHint();
    if (append) {
      const cur = role === 'you' ? curYou : curMitra;
      if (cur) {
        cur.classList.toggle('interim', Boolean(interim));
        const t = cur.querySelector('.t');
        t.textContent += text;
        log.scrollTop = log.scrollHeight;
        return;
      }
    }
    const el = document.createElement('div');
    el.className = 'lp-b ' + role + (interim ? ' interim' : '');
    if (role === 'tool') el.textContent = text;
    else {
      const sm = document.createElement('small');
      sm.textContent = role === 'you' ? (interim ? 'You · listening…' : 'You') : 'Mitra';
      const sp = document.createElement('span');
      sp.className = 't';
      sp.textContent = text;
      el.append(sm, sp);
    }
    log.append(el);
    log.scrollTop = log.scrollHeight;
    if (role === 'you') curYou = el;
    else if (role === 'mitra') curMitra = el;
  }
  function finalizeYouBubble() {
    if (!curYou) return;
    curYou.classList.remove('interim');
    const sm = curYou.querySelector('small');
    if (sm) sm.textContent = 'You';
  }
  function addActionCard(name, result) {
    const log = $('lp-log');
    if (!log || !result?.ok) return;
    removeEmptyHint();
    let html = '';
    if ((name === 'book_appointment' || name === 'reschedule_appointment') && result.booking) {
      const b = result.booking;
      html = `<div class="lp-card"><b>${name === 'reschedule_appointment' ? 'Appointment rescheduled' : 'Appointment confirmed'}</b>` +
        `${esc(b.doctorName || 'Doctor')} · ${esc(b.clinicName || 'Mitra Clinic')}<br>` +
        `${esc(b.date)} at ${esc(b.time)} · Token <b>#${esc(b.token)}</b></div>`;
    } else if (name === 'cancel_appointment' && result.booking) {
      const b = result.booking;
      html = `<div class="lp-card warn"><b>Appointment cancelled</b>${esc(b.date)} at ${esc(b.time)} · Token #${esc(b.token)}</div>`;
    } else if (name === 'notify_authorized_family' && result.familyUpdate) {
      const f = result.familyUpdate;
      html = `<div class="lp-card"><b>Family dashboard updated (demo only)</b>Shared with ${esc(f.caregiverName || 'authorized caregiver')}. No real SMS/WhatsApp sent.</div>`;
    } else if (name === 'schedule_reminder' && result.reminder) {
      const r = result.reminder;
      html = `<div class="lp-card"><b>Reminder scheduled</b>${esc(r.label)} · ${esc(r.date || '')} ${esc(r.time || '')}</div>`;
    } else if (name === 'create_emergency_request') {
      html = `<div class="lp-card warn"><b>Emergency help ready</b>Call <b>112</b> or <b>108</b> directly right now — do not wait for this app.</div>`;
    } else if ((name === 'request_asha_assistance' || name === 'schedule_asha_home_visit') && result.request) {
      const rq = result.request;
      html = `<div class="lp-card"><b>ASHA Assistance ${esc(rq.status)}</b>` +
        `Request ID: <b>${esc(rq.id)}</b><br>` +
        `Assigned worker: ${esc(rq.workerName || 'Pending / unavailable')}<br>` +
        `Demo community request only — no real government dispatch.</div>`;
      window.renderPatientAshaTracker?.();
    } else if (name === 'cancel_asha_request' && result.request) {
      html = `<div class="lp-card warn"><b>ASHA Request Cancelled</b>ID: ${esc(result.request.id)}</div>`;
      window.renderPatientAshaTracker?.();
    }
    if (html) {
      log.insertAdjacentHTML('beforeend', html);
      log.scrollTop = log.scrollHeight;
    }
  }
  function stopPlayback() {
    for (const s of activeSources) {
      try { s.onended = null; s.stop(); s.disconnect(); } catch {}
    }
    activeSources = [];
    if (playCtx) nextPlayTime = playCtx.currentTime;
    updateDiag({ queuedAudioSec: 0 });
  }
  function drawLevel(rms, threshold) {
    const cv = $('lp-wave');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    const bars = 24, mid = cv.height / 2;
    const speakingNow = $('lp-stage')?.dataset.state === 'speaking';
    ctx.fillStyle = speakingNow ? '#e58148' : (rms > threshold ? '#006958' : '#9bb8ac');
    for (let i = 0; i < bars; i++) {
      const h = Math.max(3, Math.min(26, (rms * 380) * (0.4 + 0.6 * Math.sin(Date.now() / 120 + i * 0.6) ** 2)));
      ctx.fillRect(i * (cv.width / bars) + 3, mid - h / 2, 6, h);
    }
  }
  function playPcm24k(b64, mimeType, mySession) {
    if (mySession !== sessionId) return;
    if (!playCtx) playCtx = new AudioContext({ sampleRate: 24000 });
    if (playCtx.state === 'suspended') playCtx.resume().catch(() => {});
    const sr = Number((String(mimeType || '').match(/rate=(\d+)/i) || [])[1] || 24000);
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const i16 = new Int16Array(bytes.buffer), f32 = new Float32Array(i16.length);
    for (let i = 0; i < i16.length; i++) f32[i] = i16[i] / 32768;
    const buf = playCtx.createBuffer(1, f32.length, sr);
    buf.getChannelData(0).set(f32);
    const src = playCtx.createBufferSource();
    src.buffer = buf;
    src.connect(playCtx.destination);
    const t = Math.max(playCtx.currentTime + 0.015, nextPlayTime);
    if (!perf.playStartMs) {
      perf.playStartMs = Date.now();
      publishPerf();
    }
    src.start(t);
    nextPlayTime = t + buf.duration;
    activeSources.push(src);
    updateDiag({ queuedAudioSec: Number(Math.max(0, nextPlayTime - playCtx.currentTime).toFixed(2)) });
    src.onended = () => {
      try { src.disconnect(); } catch {}
      src.onended = null;
      if (mySession !== sessionId) return;
      activeSources = activeSources.filter((x) => x !== src);
      updateDiag({ queuedAudioSec: Number(Math.max(0, nextPlayTime - playCtx.currentTime).toFixed(2)) });
      if (!activeSources.length && ws && ws.readyState === WebSocket.OPEN && !toolActive) {
        setStage('listening', 'Listening…');
      }
    };
  }
  async function ensureMic(mySession) {
    if (micStream && micCtx && micNode) {
      // Mobile browsers may suspend AudioContext after playback — resume safely!
      if (micCtx.state === 'suspended' || micCtx.state === 'interrupted') {
        await micCtx.resume().catch(() => {});
      }
      if (playCtx && (playCtx.state === 'suspended' || playCtx.state === 'interrupted')) {
        playCtx.resume().catch(() => {});
      }
      updateDiag();
      return;
    }
    perf.micStartMs = Date.now();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: false },
    });
    if (mySession !== sessionId || intentionalClose) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    micStream = stream;
    const settings = micStream.getAudioTracks()[0]?.getSettings?.() || {};
    window.mitraMicDiagnostics = { ns: Boolean(settings.noiseSuppression), ec: Boolean(settings.echoCancellation), agc: Boolean(settings.autoGainControl) };
    setMeta('Ready to listen');
    micCtx = new AudioContext();
    await micCtx.resume();
    resampler = createResampler(micCtx.sampleRate, 16000);
    const src = micCtx.createMediaStreamSource(micStream);
    // 1024 samples halves capture buffering delay compared to 2048
    micNode = micCtx.createScriptProcessor(1024, 1, 1);
    micNode.onaudioprocess = (e) => {
      if (mySession !== sessionId || !ws || ws.readyState !== WebSocket.OPEN || muted) {
        drawLevel(0, 0.015);
        return;
      }
      const f = e.inputBuffer.getChannelData(0);
      let sq = 0;
      for (const s of f) sq += s * s;
      const rms = Math.sqrt(sq / f.length);

      if (!speechActive && activeSources.length === 0) {
        noiseFloor = noiseFloor * 0.94 + Math.min(rms, 0.03) * 0.06;
      }
      const threshold = Math.max(0.012, Math.min(0.045, noiseFloor * 2.6));
      drawLevel(rms, threshold);

      // Sustained barge-in guard: require 3 consecutive loud frames so laptop speaker echo never drops live tool turns
      if (activeSources.length > 0 && rms > threshold * 2.8) {
        bargeFrames += 1;
        if (bargeFrames >= 3) {
          bargeFrames = 0;
          triggerInterrupt('Listening…');
        }
      } else {
        bargeFrames = 0;
      }

      if (rms > threshold && activeSources.length === 0) {
        if (!speechActive) {
          perf.firstInputTxMs = 0;
          perf.firstModelMsgMs = 0;
          perf.firstAudioRxMs = 0;
          perf.playStartMs = 0;
          perf.speechEndMs = 0;
        }
        speechActive = true;
        lastSpeechAt = Date.now();
        if ($('lp-stage')?.dataset.state !== 'listening' && !toolActive) {
          setStage('listening', 'Listening…');
        }
      } else if (speechActive && Date.now() - lastSpeechAt > 700 && activeSources.length === 0 && !toolActive) {
        speechActive = false;
        perf.speechEndMs = Date.now();
        finalizeYouBubble();
        startWatchdog(14000);
      }

      const pcm = resampler.push(f);
      if (pcm.length && ws && ws.readyState === WebSocket.OPEN) {
        lastAudioFrameTs = Date.now();
        if (!perf.firstAudioSentMs) perf.firstAudioSentMs = lastAudioFrameTs;
        try { ws.send(JSON.stringify({ type: 'audio', sessionId, data: i16ToB64(pcm) })); } catch {}
      }
    };
    src.connect(micNode);
    micNode.connect(micCtx.destination);
  }
  function triggerInterrupt(label = 'Interrupted — listening…') {
    toolActive = false;
    clearWatchdog();
    stopPlayback();
    curMitra = null;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'barge_in', sessionId }));
    }
    setStage('listening', label);
  }
  function stopMic() {
    if (micNode) { micNode.onaudioprocess = null; micNode.disconnect(); micNode = null; }
    if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; }
    if (micCtx) { micCtx.close().catch(() => {}); micCtx = null; }
  }
  function stopPing() {
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
  }
  function startPing(sock, mySession) {
    stopPing();
    pingTimer = setInterval(() => {
      if (mySession !== sessionId || ws !== sock || sock.readyState !== WebSocket.OPEN) return stopPing();
      try { sock.send(JSON.stringify({ type: 'ping', sessionId })); } catch {}
    }, 15000);
  }
  function closeLivePopup() {
    intentionalClose = true;
    sessionId = '';
    sessionReady = false;
    minAcceptedTurnId = 0;
    clearWatchdog();
    stopPing();
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    stopPlayback();
    stopMic();
    if (ws) { try { ws.close(); } catch {} ws = null; }
    muted = false; speechActive = false; toolActive = false; reconnectTries = 0; resumeHandle = '';
    updateDiag({ lastCloseReason: 'intentional_close' });
    $('live-pop-backdrop')?.classList.remove('open');
  }
  function scheduleReconnect(reason, whoClosed = 'browser') {
    if (intentionalClose || reconnectTimer) return;
    stopPing();
    // If a resumed session failed before becoming ready, clear stale resumeHandle so next try starts clean!
    if (!sessionReady && resumeHandle) {
      resumeHandle = '';
    }
    sessionReady = false;
    if (reconnectTries >= MAX_RECONNECTS) {
      updateDiag({ lastCloseReason: String(reason || 'network').slice(0, 60), whoClosedFirst: whoClosed });
      setStage('error', 'Could not reach Mitra — tap Retry or Type instead');
      return;
    }
    reconnectTries++;
    updateDiag({ lastCloseReason: String(reason || 'network').slice(0, 60), whoClosedFirst: whoClosed });
    const delay = Math.round(700 * Math.pow(1.8, reconnectTries - 1) + Math.random() * 250);
    setStage('reconnecting', `Reconnecting… (${reconnectTries}/${MAX_RECONNECTS})`);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!intentionalClose) connectSocket(false);
    }, delay);
  }
  function connectSocket(sendGreet) {
    if (ws) { try { ws.close(); } catch {} ws = null; }
    const mySession = sessionId;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = new URLSearchParams({
      voice: 'Kore',
      model: 'gemini-2.5-flash-native-audio-latest',
      patientId: window.mitraActivePatientId || 'AM-2048',
      replyPref: localStorage.mitraLiveReplyPref || 'auto',
      sessionId: mySession,
    });
    if (resumeHandle) qs.set('handle', resumeHandle);
    const sock = ws = new WebSocket(`${proto}//${location.host}/api/live-agent?${qs}`);

    sock.onmessage = async (ev) => {
      if (ws !== sock || mySession !== sessionId) return;
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      // Drop stale packets from an earlier session; never drop tool_event or server-synced turn_sync
      if (m.sessionId && m.sessionId !== mySession) return;
      if (m.type === 'turn_sync' && typeof m.turnId === 'number') {
        minAcceptedTurnId = m.turnId;
        return;
      }
      if (typeof m.turnId === 'number' && m.turnId < minAcceptedTurnId && m.type !== 'ready' && m.type !== 'tool_event' && m.type !== 'ui_action') return;

      if (m.type === 'ready') {
        reconnectTries = 0;
        sessionReady = true;
        minAcceptedTurnId = m.turnId || 0;
        startPing(sock, mySession);
        updateDiag({ lastCloseReason: '', whoClosedFirst: '' });
        try {
          await ensureMic(mySession);
          if (mySession !== sessionId) return;
          if (sendGreet && !m.resumed) {
            const langCode = document.documentElement.lang || 'en';
            const greetPrompt = langCode === 'te'
              ? 'Greet the patient warmly in ONE short conversational Telugu sentence asking how they are feeling today and how you can help.'
              : langCode === 'hi'
                ? 'Greet the patient warmly in ONE short conversational Hindi sentence asking how they are feeling today and how you can help.'
                : 'Greet the patient warmly in ONE short friendly sentence asking how they are feeling today and what happened.';
            setStage('thinking', 'Mitra is greeting you…');
            sock.send(JSON.stringify({ type: 'text', sessionId: mySession, text: greetPrompt }));
          } else {
            setStage('listening', m.resumed ? 'Reconnected — listening…' : 'Listening…');
          }
        } catch {
          setStage('error', 'Please allow microphone access');
          addBub('mitra', 'Microphone permission is needed for voice. You can also tap Type instead below.');
        }
      } else if (m.type === 'resumption_handle' && m.handle) {
        resumeHandle = m.handle;
      } else if (m.type === 'go_away') {
        scheduleReconnect('session refresh');
      } else if (m.type === 'tool_event') {
        toolActive = true;
        perf.toolMs = m.toolMs || 0;
        clearWatchdog();
        setStage('acting', 'Working on ' + String(m.name || 'task').replaceAll('_', ' ') + '…');
        addBub('tool', '⚙ ' + m.name + ' → ' + m.summary);
        addActionCard(m.name, m.result);
        curMitra = null;
      } else if (m.type === 'ui_action' && m.view) {
        if (['patient', 'hospital', 'doctor', 'care', 'asha', 'phone'].includes(m.view)) {
          location.hash = m.view;
        }
      } else if (m.type === 'user_text') {
        if (!perf.firstInputTxMs) perf.firstInputTxMs = Date.now();
        addBub('you', m.text, true, true);
      } else if (m.type === 'model_text') {
        if (!perf.firstModelMsgMs) perf.firstModelMsgMs = Date.now();
        finalizeYouBubble();
        addBub('mitra', m.text, true, false);
      } else if (m.type === 'audio') {
        toolActive = false;
        finalizeYouBubble();
        if (!perf.firstAudioRxMs) perf.firstAudioRxMs = Date.now();
        clearWatchdog();
        turnAudioChunks++;
        setStage('speaking', 'Mitra speaking…');
        playPcm24k(m.data, m.mimeType, mySession);
      } else if (m.type === 'interrupted') {
        toolActive = false;
        clearWatchdog();
        stopPlayback();
        curMitra = null;
        if (typeof m.turnId === 'number') minAcceptedTurnId = m.turnId;
        setStage('listening', 'Listening…');
      } else if (m.type === 'turn_complete') {
        toolActive = false;
        clearWatchdog();
        finalizeYouBubble();
        if (perf.speechEndMs) perf.turnTotalMs = Date.now() - perf.speechEndMs;
        publishPerf();
        if (turnAudioChunks === 0 && activeSources.length === 0 && sock.readyState === WebSocket.OPEN) {
          setStage('listening', 'Listening…');
        }
        turnAudioChunks = 0;
        curYou = null;
        curMitra = null;
      } else if (m.type === 'error' || m.type === 'closed') {
        const why = m.code ? 'code ' + m.code : (m.message || 'closed');
        if (!intentionalClose) scheduleReconnect(why, 'upstream');
      }
    };
    sock.onerror = () => {
      if (ws === sock && mySession === sessionId && !intentionalClose) scheduleReconnect('network', 'browser');
    };
    sock.onclose = (e) => {
      if (ws === sock && mySession === sessionId && !intentionalClose) scheduleReconnect('code ' + e.code, 'browser');
    };
  }
  function openLivePopup() {
    injectUI();
    closeLivePopup();
    intentionalClose = false;
    sessionId = newSessionId();
    minAcceptedTurnId = 0;
    reconnectTries = 0;
    resumeHandle = '';
    resetPerf();
    const bd = $('live-pop-backdrop');
    bd.classList.add('open');
    $('lp-log').innerHTML = '<div class="lp-empty">Speak naturally in Telugu, English, or Hindi.</div>';
    curYou = null; curMitra = null; muted = false; turnAudioChunks = 0; speechActive = false; toolActive = false; noiseFloor = 0.006;
    $('lp-mute').textContent = 'Mute';
    setStage('connecting', 'Getting Mitra ready…');

    $('lp-close').onclick = closeLivePopup;
    $('lp-end').onclick = closeLivePopup;
    if ($('lp-retry')) $('lp-retry').onclick = () => {
      reconnectTries = 0;
      setStage('connecting', 'Retrying…');
      connectSocket(true);
    };
    if ($('lp-type-err')) $('lp-type-err').onclick = () => {
      closeLivePopup();
      document.querySelector('button[data-act="type"]')?.click();
    };
    if ($('lp-type')) $('lp-type').onclick = () => {
      closeLivePopup();
      document.querySelector('button[data-act="type"]')?.click();
    };
    if ($('lp-asha')) {
      const lang = document.documentElement.lang || 'en';
      $('lp-asha').textContent = lang === 'te' ? 'ఆశా సహాయం' : lang === 'hi' ? 'आशा मदद' : 'ASHA help';
      $('lp-asha').onclick = () => {
        closeLivePopup();
        window.openAshaRequestModal?.('urgent_community');
      };
    }
    if ($('lp-reply-pref')) {
      $('lp-reply-pref').value = localStorage.mitraLiveReplyPref || 'auto';
      $('lp-reply-pref').onchange = () => {
        localStorage.mitraLiveReplyPref = $('lp-reply-pref').value;
        reconnectTries = 0;
        connectSocket(false);
      };
    }
    const syncLangChips = () => {
      const cur = localStorage.mitraLiveReplyPref || 'auto';
      document.querySelectorAll('.lp-lang-chip').forEach((c) => {
        const active = c.dataset.lpref === cur;
        c.style.background = active ? '#006958' : '#fff';
        c.style.color = active ? '#fff' : '#143e39';
      });
    };
    syncLangChips();
    document.querySelectorAll('.lp-lang-chip').forEach((c) => {
      c.onclick = () => {
        localStorage.mitraLiveReplyPref = c.dataset.lpref;
        if ($('lp-reply-pref')) $('lp-reply-pref').value = c.dataset.lpref;
        syncLangChips();
        reconnectTries = 0;
        connectSocket(false);
      };
    });
    if ($('lp-sos')) $('lp-sos').onclick = () => {
      closeLivePopup();
      const sosBtn = document.querySelector('header .sos');
      if (sosBtn) sosBtn.click();
    };
    $('lp-mute').onclick = () => {
      muted = !muted;
      $('lp-mute').textContent = muted ? 'Unmute' : 'Mute';
      setStage(muted ? 'idle' : 'listening', muted ? 'Mic muted' : 'Listening…');
    };
    $('lp-interrupt').onclick = () => triggerInterrupt('Interrupted — listening…');
    $('lp-done').onclick = () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        speechActive = false;
        perf.speechEndMs = Date.now();
        finalizeYouBubble();
        startWatchdog(14000);
        ws.send(JSON.stringify({ type: 'end_turn', sessionId }));
      }
    };
    bd.onclick = (e) => { if (e.target === bd) closeLivePopup(); };

    connectSocket(true);
  }

  document.addEventListener('click', function (e) {
    const btn = e.target.closest('button[data-act="talk"]');
    if (!btn) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    openLivePopup();
  }, true);

  window.openMitraLivePopup = openLivePopup;
  window.closeMitraLivePopup = closeLivePopup;
  window.addEventListener('pagehide', closeLivePopup);
})();
