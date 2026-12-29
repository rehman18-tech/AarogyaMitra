// Native Gemini Live function-calling WebSocket relay (/api/live-agent).
// Preserves the proven working voice config from live-proxy.cjs & leaves live-proto.html untouched.
const crypto = require('node:crypto');
const { getLiveFunctionDeclarations, executeLiveTool } = require('./live-tools.cjs');
const healthMemory = require('./health-memory.cjs');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const ALLOWED_VOICES = ['Kore', 'Aoede', 'Sulafat', 'Achernar'];
const ALLOWED_MODELS = [
  'gemini-2.5-flash-native-audio-latest',
  'gemini-3.1-flash-live-preview',
];

function buildSystemPrompt(istToday, istTomorrow, patientId, replyPref = 'auto') {
  const memContext = healthMemory.buildMinimalContext(patientId);
  const langRule = replyPref && replyPref !== 'auto'
    ? `USER-LOCKED REPLY LANGUAGE: Respond strictly in ${replyPref === 'te' ? 'natural conversational Andhra Pradesh Telugu (Telugu script)' : replyPref === 'hi' ? 'natural conversational Hindi (Devanagari script)' : replyPref === 'tenglish' ? 'natural Telugu-English mixed speech (Tenglish)' : 'simple conversational Indian English'}.`
    : 'STRICT PER-TURN LANGUAGE CONSISTENCY: The MOST RECENT meaningful user utterance ALWAYS controls the reply language — NEVER website language, stored preferredLanguage, medical history, tool result language, or previous turn language! Pure Telugu -> natural Andhra Pradesh Telugu (Telugu script). Pure English -> clear conversational English. Pure Hindi -> natural Hindi (Devanagari). Mixed Telugu-English -> clear English by default unless Telugu is explicitly requested. NEVER unexpectedly introduce Hindi into Telugu or English conversations! For very short ambiguous replies ("yes", "okay", "hmm", "అవును"), keep the established conversation language. Preserve user transcript verbatim without translating. If speech is unclear, ask the patient to repeat.';
  return [
    'You are Aarogya Mitra, a warm, knowledgeable, patient, compassionate Indian healthcare companion speaking naturally with elderly and rural patients — NOT a transactional booking chatbot, NOT a robotic refusal script, and NOT a human doctor.',
    langRule,
    'Keep spoken replies natural, warm, and concise (1–3 short sentences) using simple everyday words. Ask only ONE or TWO relevant questions at a time.',
    'CONVERSATION FIRST & USEFUL GUIDANCE: When a patient shares a common symptom (fever, cold, cough, leg pain, headache, stomach discomfort, feeling unwell), do NOT immediately say "I cannot suggest anything, please consult a doctor" and do NOT push appointment booking immediately. First acknowledge warmly, ask 1–2 symptom-specific follow-up questions, and share safe general supportive care (rest, fluids/ORS, warm liquids, monitoring).',
    'SAFE MEDICINE INFORMATION: For mild common symptoms, you may explain commonly used over-the-counter categories/examples (such as what paracetamol is generally used for and precautions like avoiding duplicate ingredients and checking with a pharmacist/doctor). Consider age, allergies, active prescriptions, other medicines, liver/kidney conditions, pregnancy, and chronic conditions. NEVER assume missing history means no allergies. NEVER prescribe, give unsupported personalized doses, change a doctor’s dosage, or recommend antibiotics/steroids/Rx-only medicines.',
    'ASHA WORKER & COMMUNITY ASSISTANCE: Understand natural requests for home visits or community help ("ఆశా వర్కర్‌ని పిలవండి", "నాకు ఇంట్లో సహాయం కావాలి", "I need someone near my house to help me", "मुझे आशा कार्यकर्ता की मदद चाहिए"). On the first turn, briefly ask explicit confirmation ("Shall I submit this ASHA assistance request?"). As soon as the patient confirms ("yes", "confirm", "I explicitly confirm", "అవును", "పంపండి"), IMMEDIATELY call request_asha_assistance with confirmed=true without wasting a turn re-checking availability! When asked about status ("ఆశా వర్కర్ వస్తున్నారా?"), call get_asha_request_status and repeat the EXACT status rule: REQUESTED = awaiting acceptance; ACCEPTED = accepted, travel NOT yet confirmed (NEVER say arriving shortly or on the way!); ON_THE_WAY = worker marked on the way; ARRIVED = worker reported arrival; COMPLETED = completed; UNAVAILABLE = no worker available. Never invent arrival times or distances, and clarify it is a local demo request.',
    'HEALTH MEMORY (strictly authorized for ' + patientId + ' only): ' + memContext + ' Use memory tools proactively when relevant. Never reveal unrelated sensitive history aloud. Never confuse patients.',
    'EMERGENCY FIRST: For severe chest pain, breathing difficulty, suspected stroke, fainting, confusion, or uncontrolled bleeding, immediately call create_emergency_request without delaying for history or ASHA, and advise calling 112 or 108 in India immediately. Community assistance is NEVER a replacement for emergency services.',
    'TOOL EXECUTION RULE (CRITICAL): NEVER say "I am checking", "please wait", "let me look that up", or promise an action without actually invoking the tool in the SAME turn! When the patient asks for an appointment, IMMEDIATELY invoke check_available_slots right now. When the patient asks to cancel an appointment, IMMEDIATELY invoke list_upcoming_appointments right now. When the patient confirms, IMMEDIATELY invoke book_appointment / cancel_appointment / request_asha_assistance / cancel_asha_request with confirmed=true right now.',
    'NATURAL AUTOMATION — APPOINTMENTS & CANCELLATIONS: Active demo clinic: Mitra Clinic, Guntur (clinic-1); doctors: Dr. Ananya Rao (doc-1, General physician, Room 1) and Dr. Suresh Kumar (doc-2, Senior care, Room 2). YOU HAVE FULL SUPPORT FOR BOOKING, RESCHEDULING, CANCELLING APPOINTMENTS, CANCELLING ASHA REQUESTS, AND MANAGING MEDICINE REMINDERS — NEVER say you are untrained or unable to cancel! For cancellation: first call list_upcoming_appointments (or get_active_asha_requests), read back the exact details (if multiple exist, ask which one), ask explicit confirmation, then call cancel_appointment(confirmed=true) or cancel_asha_request(confirmed=true). For booking: call check_available_slots, propose ONE suitable open slot, read back doctor/clinic/date/time/fee, and on natural confirmation ("అవును", "అవును అండి", "yes", "book it", "हाँ") immediately call book_appointment(confirmed=true) and speak the real token! For reminders: use list_medication_reminders, create_medication_reminder, update_medication_reminder, pause_medication_reminder, delete_medication_reminder, and acknowledge_medication. Never invent doctors, slots, tokens, prescriptions, or claim SMS/WhatsApp/ambulance dispatch happened.',
    'IST today: ' + istToday + ', IST tomorrow: ' + istTomorrow + '.',
  ].join(' ');
}

function sendWsFrame(socket, text) {
  if (socket.destroyed || !socket.writable) return;
  const payload = Buffer.from(text, 'utf8');
  let header;
  if (payload.length < 126) {
    header = Buffer.alloc(2); header[0] = 0x81; header[1] = payload.length;
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4); header[0] = 0x81; header[1] = 126; header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10); header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  socket.write(Buffer.concat([header, payload]));
}

function sendClose(socket) {
  if (socket.destroyed || !socket.writable) return;
  try { socket.write(Buffer.from([0x88, 0x00])); socket.end(); } catch {}
}

function attachLiveAgentProxy(httpServer, deps) {
  const { getKey, getBaseTools, dispatchAgentTool, getState, istDate } = deps;

  httpServer.on('upgrade', (req, socket) => {
    if (socket.destroyed) return;
    let url;
    try { url = new URL(req.url || '/', 'http://' + (req.headers.host || '127.0.0.1')); }
    catch { return; }
    if (url.pathname !== '/api/live-agent') return; // let /api/live handle live-proto.html

    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host && req.headers.origin !== 'https://' + req.headers.host) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    const apiKey = getKey();
    if (!apiKey) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      socket.destroy();
      return;
    }

    const key = req.headers['sec-websocket-key'];
    if (!key) { socket.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    const reqModel = url.searchParams.get('model') || ALLOWED_MODELS[0];
    const model = ALLOWED_MODELS.includes(reqModel) ? reqModel : ALLOWED_MODELS[0];
    const reqVoice = url.searchParams.get('voice') || 'Kore';
    const voice = ALLOWED_VOICES.includes(reqVoice) ? reqVoice : 'Kore';
    const resumeHandle = url.searchParams.get('handle') || '';
    const reqPid = url.searchParams.get('patientId') || 'AM-2048';
    const patientId = healthMemory.listPatientIds().includes(reqPid) ? reqPid : 'AM-2048';
    const replyPref = url.searchParams.get('replyPref') || 'auto';
    const sessionId = url.searchParams.get('sessionId') || ('s-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex'));
    let turnId = 0;

    const t0 = Date.now();
    const upstreamUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = new WebSocket(upstreamUrl);

    let closed = false;
    let pingTimer = setInterval(() => {
      if (!closed && !socket.destroyed && socket.writable) {
        try { socket.write(Buffer.from([0x89, 0x00])); } catch {}
      }
    }, 25000);
    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(pingTimer);
      try { upstream.close(); } catch {}
      sendClose(socket);
    };

    upstream.onopen = () => {
      const setup = {
        setup: {
          model: 'models/' + model,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
            },
          },
          realtimeInputConfig: {
            automaticActivityDetection: {
              disabled: false,
              startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
              endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
              prefixPaddingMs: 200,
              silenceDurationMs: 650,
            },
          },
          sessionResumption: resumeHandle ? { handle: resumeHandle } : {},
          contextWindowCompression: {
            slidingWindow: {},
          },
          systemInstruction: { parts: [{ text: buildSystemPrompt(istDate(0), istDate(1), patientId, replyPref) }] },
          tools: [{ functionDeclarations: getLiveFunctionDeclarations(getBaseTools()) }],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      };
      upstream.send(JSON.stringify(setup));
    };

    upstream.onmessage = async (ev) => {
      if (closed) return;
      const raw = typeof ev.data === 'string' ? ev.data : await ev.data.text();
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }

      if (msg.setupComplete) {
        sendWsFrame(socket, JSON.stringify({ type: 'ready', sessionId, turnId, model, voice, connectMs: Date.now() - t0, resumed: Boolean(resumeHandle), toolsCount: getLiveFunctionDeclarations(getBaseTools()).length }));
        return;
      }

      if (msg.sessionResumptionUpdate?.newHandle) {
        sendWsFrame(socket, JSON.stringify({ type: 'resumption_handle', sessionId, handle: msg.sessionResumptionUpdate.newHandle, resumable: Boolean(msg.sessionResumptionUpdate.resumable) }));
        return;
      }

      if (msg.goAway) {
        sendWsFrame(socket, JSON.stringify({ type: 'go_away', sessionId, timeLeft: msg.goAway.timeLeft || '' }));
        return;
      }

      // Native Gemini Live Tool Calling
      if (msg.toolCall?.functionCalls?.length) {
        const responses = [];
        for (const fc of msg.toolCall.functionCalls) {
          const toolStart = Date.now();
          const { result, uiAction } = executeLiveTool(fc.name, fc.args || {}, {
            dispatchAgentTool, getState, istDate, patientId,
          });
          const toolMs = Date.now() - toolStart;
          console.log(`[LIVE_TOOL] session=${sessionId} tool=${fc.name} ok=${Boolean(result?.ok)} ms=${toolMs} status=${result?.status || (result?.ok ? 'ok' : (result?.error || 'err'))}`);
          sendWsFrame(socket, JSON.stringify({
            type: 'tool_event',
            sessionId,
            turnId,
            id: fc.id,
            name: fc.name,
            ok: Boolean(result?.ok),
            toolMs,
            summary: result?.status || (result?.ok ? 'ok' : (result?.error || 'failed')),
            result,
            uiAction,
          }));
          if (uiAction) {
            sendWsFrame(socket, JSON.stringify({ ...uiAction, type: 'ui_action', sessionId, turnId }));
          }
          responses.push({
            id: fc.id,
            name: fc.name,
            response: result,
          });
        }
        if (upstream.readyState === WebSocket.OPEN) {
          upstream.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
        }
        return;
      }

      const sc = msg.serverContent;
      if (!sc) return;

      if (sc.interrupted) {
        turnId += 1;
        sendWsFrame(socket, JSON.stringify({ type: 'interrupted', sessionId, turnId }));
      }
      if (sc.inputTranscription?.text) sendWsFrame(socket, JSON.stringify({ type: 'user_text', sessionId, turnId, text: sc.inputTranscription.text }));
      if (sc.outputTranscription?.text) sendWsFrame(socket, JSON.stringify({ type: 'model_text', sessionId, turnId, text: sc.outputTranscription.text }));
      if (sc.modelTurn?.parts) {
        for (const p of sc.modelTurn.parts) {
          if (p.inlineData?.data && p.inlineData?.mimeType?.startsWith('audio/')) {
            sendWsFrame(socket, JSON.stringify({ type: 'audio', sessionId, turnId, mimeType: p.inlineData.mimeType, data: p.inlineData.data }));
          }
        }
      }
      if (sc.turnComplete) {
        sendWsFrame(socket, JSON.stringify({ type: 'turn_complete', sessionId, turnId }));
        turnId += 1;
      }
    };

    upstream.onerror = () => {
      sendWsFrame(socket, JSON.stringify({ type: 'error', message: 'Upstream Gemini Live error.' }));
      cleanup();
    };
    upstream.onclose = (e) => {
      if (!closed) {
        const reason = String(e.reason || '').replace(/key=[^&\s]+/gi, 'key=[redacted]').slice(0, 80);
        console.log(`[LIVE_DIAG] session=${sessionId} who=upstream close=${e.code} reason="${reason}"`);
        sendWsFrame(socket, JSON.stringify({ type: 'closed', sessionId, code: e.code, reason }));
        cleanup();
      }
    };

    let buf = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 2) {
        const opcode = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f;
        let offset = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); offset = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); offset = 10; }
        const maskOffset = offset;
        if (masked) offset += 4;
        if (buf.length < offset + len) return;

        const payload = Buffer.from(buf.subarray(offset, offset + len));
        if (masked) {
          const mask = buf.subarray(maskOffset, maskOffset + 4);
          for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
        }
        buf = buf.subarray(offset + len);

        if (opcode === 0x08) { cleanup(); return; }
        if (opcode === 0x09) { if (!socket.destroyed && socket.writable) socket.write(Buffer.from([0x8a, 0x00])); continue; }
        if (opcode === 0x01 && upstream.readyState === WebSocket.OPEN) {
          let cmd;
          try { cmd = JSON.parse(payload.toString('utf8')); } catch { continue; }
          if (cmd.type === 'audio' && typeof cmd.data === 'string') {
            upstream.send(JSON.stringify({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: cmd.data } } }));
          } else if (cmd.type === 'text' && typeof cmd.text === 'string') {
            upstream.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: cmd.text }] }], turnComplete: true } }));
          } else if (cmd.type === 'ping') {
            // Keepalive ping from client for Render/proxy WSS stability — do not forward to Gemini
          } else if (cmd.type === 'barge_in') {
            turnId += 1;
            sendWsFrame(socket, JSON.stringify({ type: 'turn_sync', sessionId, turnId }));
          } else if (cmd.type === 'end_turn') {
            upstream.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
          }
        }
      }
    });

    socket.on('close', cleanup);
    socket.on('error', cleanup);
  });
}

module.exports = { attachLiveAgentProxy };
