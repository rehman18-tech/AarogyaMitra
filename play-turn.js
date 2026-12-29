// Pass your existing /api/tts request as getAudio(signal) -> Promise<Blob>.
// Your caller handles captions and the microphone. This module never starts recognition.
window.MitraPlayback=(()=>{
 let job
 function stop(){
  if(job){const old=job;job=null;old.abort();window.MitraVoice?.stop();window.speechSynthesis?.cancel()}
 }
 async function play({text,locale,getAudio,getLocal,clipId,waitMs=4200,onProvider=()=>{}}){
  stop()
  const t=job=new AbortController()
  const cancelled=()=>job!==t||t.signal.aborted
  async function neural(get=getAudio,name='Gemini',timeout=waitMs){
   const req=new AbortController()
   const abort=()=>req.abort()
   t.signal.addEventListener('abort',abort,{once:true})
   const timer=setTimeout(abort,timeout)
   let blob
   try{blob=await get(req.signal)}
   finally{clearTimeout(timer);t.signal.removeEventListener('abort',abort)}
   if(cancelled()||req.signal.aborted||!(blob instanceof Blob)||blob.size<=44)throw Error('no_audio')
   const url=URL.createObjectURL(blob)
   try{
    return await new Promise(resolve=>{
     const player=new Audio(url)
     const cancel=()=>finish('cancelled')
     function finish(outcome){
      clearTimeout(last);t.signal.removeEventListener('abort',cancel)
      player.onended=player.onerror=null;player.pause();resolve(outcome)
     }
     t.signal.addEventListener('abort',cancel,{once:true})
     const last=setTimeout(()=>finish('timeout'),45000)
     player.onended=()=>finish('ended')
     player.onerror=()=>finish('error')
     player.play().then(()=>{if(!cancelled())onProvider(name)}).catch(()=>finish('blocked'))
    })
   }finally{URL.revokeObjectURL(url)}
  }
  try{
   // Fixed lines can be played instantly even without internet.
   if(locale==='te-IN'&&clipId&&window.MitraVoice?.lines?.[clipId]===text&&localStorage.getItem(window.MitraVoice.key(clipId))){
    onProvider('Recorded Telugu')
    const r=await window.MitraVoice.say(text,clipId)
    if(r==='ended'||cancelled())return cancelled()?'cancelled':r
   }
   try{
    if(getLocal)try{const local=await neural(getLocal,'Local neural',15000);if(['ended','blocked','cancelled'].includes(local))return local}catch{}
    if(cancelled())return 'cancelled'
    const result=await neural()
    if(result==='ended'||result==='cancelled'||result==='blocked')return result
   }catch{}
   if(cancelled())return 'cancelled'
   if(locale==='te-IN'&&window.MitraVoice){
    onProvider('Telugu fallback')
    return await window.MitraVoice.say(text,clipId)
   }
   const engine=window.speechSynthesis
   const voice=engine?.getVoices().find(v=>v.lang.split(/[-_]/)[0]===locale.split('-')[0])
   if(!voice)return 'unavailable'
   onProvider(voice.name)
   return await new Promise(resolve=>{
    const msg=new SpeechSynthesisUtterance(text)
    const timer=setTimeout(()=>{resolve('timeout');engine.cancel()},45000)
    msg.voice=voice;msg.lang=voice.lang
    msg.onend=()=>{clearTimeout(timer);resolve('ended')}
    msg.onerror=()=>{clearTimeout(timer);resolve('error')}
    t.signal.addEventListener('abort',()=>{clearTimeout(timer);resolve('cancelled')},{once:true})
    engine.speak(msg)
   })
  }finally{if(job===t)job=null}
 }
 return {play,stop}
})()
