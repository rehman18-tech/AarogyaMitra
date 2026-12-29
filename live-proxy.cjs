// Zero-dependency RFC 6455 WebSocket relay for Gemini Live native audio.
// Keeps GEMINI_API_KEY strictly server-side — never exposed to browser clients.
const crypto = require('node:crypto');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const ALLOWED_VOICES = ['Kore', 'Aoede', 'Sulafat', 'Achernar'];
const ALLOWED_MODELS = [
  'gemini-3.1-flash-live-preview',
  'gemini-2.5-flash-native-audio-latest',
];

const SYSTEM_PROMPT = [
  'You are Aarogya Mitra, a warm, compassionate, natural Indian healthcare voice companion speaking like a caring friend to elderly patients.',
  'Equal-priority languages: Telugu, Indian English, Hindi, mixed Telugu-English, and mixed Hindi-English.',
  'Automatically detect the language the patient actually speaks and reply naturally in that SAME language (and mix if they mix). NEVER force Telugu when they speak Hindi or English, and NEVER force English when they speak Telugu or Hindi.',
  'Keep conversation context smoothly even when the patient switches languages mid-conversation.',
  'Speak in short, warm, clear sentences (1–2 short sentences max) at a comfortable pace for elderly listeners. Avoid robotic lists, long chatbot answers, or unnecessary greetings.',
  'HEALTHCARE SAFETY: Never diagnose diseases, prescribe medicines, change dosages, or decide hospitalization. Preserve negation (not/లేదు/नहीं), duration, body parts, and quantities accurately, and ask one brief clarifying question if something medically significant is unclear. If the patient reports urgent symptoms like chest pain or trouble breathing, calmly advise calling 112 or 108 in India immediately. Never claim an appointment is booked or a family member was notified — this prototype has no booking tools connected yet.',
].join(' ');

function sendWsFrame(socket, text) {
  if (socket.destroyed || !socket.writable) return;
  const payload = Buffer.from(text, 'utf8');
  let header;
  if (payload.length < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81; // FIN + text
    header[1] = payload.length;
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  socket.write(Buffer.concat([header, payload]));
}

function sendClose(socket) {
  if (socket.destroyed || !socket.writable) return;
  try { socket.write(Buffer.from([0x88, 0x00])); socket.end(); } catch {}
}

function attachLiveProxy(httpServer, getKey) {
  httpServer.on('upgrade', (req, socket) => {
    if (socket.destroyed) return;
    let url;
    try { url = new URL(req.url || '/', 'http://' + (req.headers.host || '127.0.0.1')); }
    catch { socket.destroy(); return; }
    if (url.pathname !== '/api/live') return; // let /api/live-agent handle action agent

    // Same-origin guard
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

    const t0 = Date.now();
    const upstreamUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = new WebSocket(upstreamUrl);

    let closed = false;
    const cleanup = () => {
      if (closed) return;
      closed = true;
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
              prefixPaddingMs: 250,
              silenceDurationMs: 700,
            },
          },
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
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
        sendWsFrame(socket, JSON.stringify({ type: 'ready', model, voice, connectMs: Date.now() - t0 }));
        return;
      }

      const sc = msg.serverContent;
      if (!sc) return;

      if (sc.interrupted) {
        sendWsFrame(socket, JSON.stringify({ type: 'interrupted' }));
      }
      if (sc.inputTranscription?.text) {
        sendWsFrame(socket, JSON.stringify({ type: 'user_text', text: sc.inputTranscription.text }));
      }
      if (sc.outputTranscription?.text) {
        sendWsFrame(socket, JSON.stringify({ type: 'model_text', text: sc.outputTranscription.text }));
      }
      if (sc.modelTurn?.parts) {
        for (const p of sc.modelTurn.parts) {
          if (p.inlineData?.data && p.inlineData?.mimeType?.startsWith('audio/')) {
            sendWsFrame(socket, JSON.stringify({
              type: 'audio',
              mimeType: p.inlineData.mimeType,
              data: p.inlineData.data,
            }));
          }
        }
      }
      if (sc.turnComplete) {
        sendWsFrame(socket, JSON.stringify({ type: 'turn_complete' }));
      }
    };

    upstream.onerror = () => {
      sendWsFrame(socket, JSON.stringify({ type: 'error', message: 'Upstream Gemini Live error.' }));
      cleanup();
    };
    upstream.onclose = (e) => {
      if (!closed) {
        sendWsFrame(socket, JSON.stringify({ type: 'closed', code: e.code, reason: e.reason || '' }));
        cleanup();
      }
    };

    // Parse incoming masked RFC 6455 frames from browser client
    let buf = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 2) {
        const opcode = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f;
        let offset = 2;
        if (len === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          offset = 4;
        } else if (len === 127) {
          if (buf.length < 10) return;
          len = Number(buf.readBigUInt64BE(2));
          offset = 10;
        }
        const maskOffset = offset;
        if (masked) offset += 4;
        if (buf.length < offset + len) return;

        const payload = Buffer.from(buf.subarray(offset, offset + len));
        if (masked) {
          const mask = buf.subarray(maskOffset, maskOffset + 4);
          for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
        }
        buf = buf.subarray(offset + len);

        if (opcode === 0x08) { cleanup(); return; } // close
        if (opcode === 0x09) { // ping -> pong
          if (!socket.destroyed && socket.writable) socket.write(Buffer.from([0x8a, 0x00]));
          continue;
        }
        if (opcode === 0x01 && upstream.readyState === WebSocket.OPEN) {
          let cmd;
          try { cmd = JSON.parse(payload.toString('utf8')); } catch { continue; }
          if (cmd.type === 'audio' && typeof cmd.data === 'string') {
            upstream.send(JSON.stringify({
              realtimeInput: {
                audio: { mimeType: 'audio/pcm;rate=16000', data: cmd.data },
              },
            }));
          } else if (cmd.type === 'text' && typeof cmd.text === 'string') {
            upstream.send(JSON.stringify({
              clientContent: {
                turns: [{ role: 'user', parts: [{ text: cmd.text }] }],
                turnComplete: true,
              },
            }));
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

module.exports = { attachLiveProxy, ALLOWED_VOICES, ALLOWED_MODELS };
