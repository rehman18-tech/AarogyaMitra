// No imports. One live capture at a time. No tool execution in this module.
(function(){
function wav(frames,hz){
 const n=frames.reduce((s,a)=>s+a.length,0),all=new Float32Array(n)
 let pos=0;for(const a of frames){all.set(a,pos);pos+=a.length}
 const l=Math.floor(n*16000/hz), buf=new ArrayBuffer(44+2*l), d=new DataView(buf)
 function tag(p,s){for(let i=0;i<s.length;i++)d.setUint8(p+i,s.charCodeAt(i))}
 tag(0,'RIFF');d.setUint32(4,buf.byteLength-8,true);tag(8,'WAVEfmt ');d.setUint32(16,16,true)
 d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,16000,true);d.setUint32(28,32000,true)
 d.setUint16(32,2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,l*2,true)
 for(let i=0;i<l;i++){
  const a=Math.floor(i*hz/16000), b=Math.max(a+1,Math.floor((i+1)*hz/16000))
  let v=0;for(let j=a;j<b;j++)v+=all[j]
  d.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,v/(b-a)))*32767),true)
 }
 return buf
}
const responseLanguage=(detected,preference='auto',previous='te-IN')=>{
 if(['te-IN','hi-IN','en-IN'].includes(preference))return preference
 return ({'te-en':'te-IN','hi-en':'hi-IN','en-IN':'en-IN','te-IN':'te-IN','hi-IN':'hi-IN'})[detected]||previous
}
function create({onState=()=>{},onDraft=()=>{},onFinal=()=>{},onError=()=>{},onLevel=()=>{}}={}){
 let active=null
 const current=t=>active===t
 function release(t){
  clearTimeout(t.timer)
  if(t.rec){t.rec.onresult=null;try{t.rec.abort()}catch{}}
  if(t.node){t.node.onaudioprocess=null;t.node.disconnect()}
  t.stream?.getTracks().forEach(track=>track.stop())
  if(t.ctx&&t.ctx.state!=='closed')t.ctx.close().catch(()=>{})
 }
 function cancel(){
  const t=active;if(!t)return
  active=null;t.ctrl.abort();release(t);onLevel(0);onState('idle')
 }
 function fail(t,why){if(current(t)){cancel();onError(why)}}
 async function finish(){
  const t=active
  if(!t||!t.node||t.sent)return
  t.sent=true;release(t);onLevel(0)
  if(t.heard<.24)return fail(t,'no_speech')
  onState('transcribing')
  let result
  try{
   const r=await fetch('/api/voice-transcript',{method:'POST',headers:{'Content-Type':'audio/wav'},body:wav(t.frames,t.hz),signal:t.ctrl.signal})
   if(!r.ok)return fail(t,'transcription_'+r.status)
   result=await r.json()
  }catch{return fail(t,'connection_error')}
  if(!current(t))return
  active=null
  if(!result.text?.trim()||result.language==='unknown'){onState('idle');onError('unclear');return}
  onState('review')
  onFinal({...result,unclear:result.unclear!==false||t.truncated})
 }
 async function start({preview='te-IN',cloudConsent=false}={}){
  cancel()
  if(!cloudConsent){onError('consent_required');return}
  const t=active={ctrl:new AbortController(),frames:[],duration:0,last:0,heard:0,truncated:false}
  onDraft('');onState('opening')
  try{
   t.ctx=new AudioContext()
   await t.ctx.resume()
   if(!current(t))return
   t.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
   if(!current(t)){release(t);return}
   t.hz=t.ctx.sampleRate
   const input=t.ctx.createMediaStreamSource(t.stream)
   t.node=t.ctx.createScriptProcessor(2048,1,1)
   t.node.onaudioprocess=e=>{
    if(!current(t)||t.sent)return
    const f=e.inputBuffer.getChannelData(0).slice()
    t.frames.push(f)
    const seconds=f.length/t.hz
    t.duration+=seconds
    let energy=0;for(const sample of f)energy+=sample*sample
    const level=Math.sqrt(energy/f.length);onLevel(level)
    if(level>.013){t.last=t.duration;t.heard+=seconds}
    if(t.duration>=22){t.truncated=true;finish()}
    else if(t.heard>=.24&&t.duration-t.last>1.55)finish()
    else if(t.heard<.24&&t.duration>8)fail(t,'no_speech')
   }
   input.connect(t.node);t.node.connect(t.ctx.destination)
   t.timer=setTimeout(()=>{t.truncated=true;finish()},25000)
   onState('listening')
   const SR=window.SpeechRecognition||window.webkitSpeechRecognition
   // Browser interim text is a guess in one language, never a command.
   if(preview&&SR)try{
    const rec=t.rec=new SR()
    rec.lang=preview;rec.interimResults=true;rec.continuous=true
    rec.onresult=e=>{if(current(t)&&!t.sent)onDraft(Array.from(e.results,r=>r[0].transcript).join(' '))}
    rec.onerror=()=>{};rec.start()
   }catch{}
  }catch(e){fail(t,e.name==='NotAllowedError'?'mic_denied':'capture_failed')}
 }
 return {start,finish,cancel}
}
window.MitraTurn={create,responseLanguage}
})()
