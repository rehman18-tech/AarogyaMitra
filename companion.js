// One utterance identity spans recording, model request, rendering and playback.
let actionTicket=null
let turnEpoch=0, resumeTimer, awaitingModel=null, speechStyle='te', audioPlan=null, careStep=null, lastVoiceText='',lastVoiceAt=0
const speechTag=k=>({te:'te-IN',mix:'te-en',hi:'hi-IN',en:'en-IN'})[k]
const speechLocale=k=>k==='mix'?'te-IN':speechTag(k)
function identifyTurn(text,hint){
 const t=text.trim().toLowerCase()
 if(speechStyle==='mix'&&/^(అవును|లేదు|సరే|కాదు|లేవు|వద్దు)[.! ]*$/.test(t))return 'mix'
 if(/[\u0900-\u097f]/.test(t))return 'hi'
 if(/[\u0c00-\u0c7f]/.test(t))return /[a-z]{2}/i.test(t)||hint==='te-en'?'mix':'te'
 if(/\b(naaku|naku|baaledu|bagaledu|undi|vundi|repu|kavali|kaavali|cheyyi|jwaram|noppi|kalu|kaalu)\b/.test(t))return 'mix'
 if(/\b(mujhe|mera|meri|chahiye|dard|bukhar|bimaar|hai|haan)\b/.test(t))return 'hi'
 if(/^(1|2|3)[.! ]*$/.test(t))return speechStyle
 if(!/[a-z]/.test(t))return ({'te-IN':'te','hi-IN':'hi','te-en':'mix','en-IN':'en'})[hint]||speechStyle
 return 'en'
}
function chooseStyle(t,hint){
 const input=identifyTurn(t,hint)
 speechStyle=replyPreference==='auto'?input:({'te-IN':'te','hi-IN':'hi','en-IN':'en'}[replyPreference]||'te')
 detectedSpeech=speechTag(input);lastSpokenLocale=speechLocale(speechStyle)
}
function resetVoice(){
 stopAudioAndMic()
 actionTicket=null;careStep=null;audioPlan=null;chatHistory=[];transcriptLog=[];liveDraftText='';voiceCheckMsg='';lastFallbackNote='';lastVoiceText='';lastTtsProvider='pending'
 detectedSpeech='';lastModeBadge='ready';voiceMuted=false
 speechStyle=({'te-IN':'te','hi-IN':'hi','en-IN':'en'})[replyPreference==='auto'?draftHint:replyPreference]||'te'
 lastSpokenLocale=speechLocale(speechStyle)
}
function resumeVoice(epoch){
 clearTimeout(resumeTimer)
 resumeTimer=setTimeout(()=>{if(epoch===turnEpoch&&handsfree&&panel.open&&!document.hidden&&!voiceMuted&&$('voice-stage'))startListening()},450)
}
function playClips(keys,style,done,failWait){
 stopAudioAndMic()
 const epoch=turnEpoch
 if(voiceMuted)return
 let at=0
 const next=()=>{
  if(epoch!==turnEpoch)return
  if(at===keys.length){
   currentAudio=null;speaking=false
   setSessionState(careStep?.stage==='confirm'?'awaiting':'idle')
   updateTtsBadge('Local audio · '+speechTag(style)+' ✓')
   done?.(epoch)
   return
  }
  const key=keys[at++]
  const a=currentAudio=new Audio('/audio/'+style+'-'+key+'.mp3')
  a.cancelWait=failWait
  function fail(){
   if(epoch!==turnEpoch||currentAudio!==a)return
   currentAudio=null;speaking=false;failWait?.()
   setSessionState('error')
   updateTtsBadge('Tap Repeat to play')
   if($('notice'))$('notice').textContent='Check tab sound and use Repeat.'
  }
  a.onplaying=()=>{if(epoch===turnEpoch){speaking=true;setSessionState('speaking');updateTtsBadge('Local audio · '+speechTag(style))}}
  a.onended=()=>{if(currentAudio===a)next()}
  a.onerror=fail
  a.play().catch(fail)
 }
 next()
}
function sayCare(keys,buttons='',resume=true,extra=''){
 if(typeof keys==='string')keys=[keys]
 const script=phrases[speechStyle]
 const text=keys.map(k=>script[k]).join(' ')
 lastModeBadge=keys[0]==='intro'?'ready':'guided';voiceCheckMsg=''
 transcriptLog.push({role:'mitra',text,lang:speechTag(speechStyle)})
 if(keys[0]!=='intro')chatHistory.push({role:'model',text})
 renderMitraChat(text,extra+buttons,false)
 audioPlan={keys,style:speechStyle,resume}
 if(handsfree&&!voiceMuted)playClips(keys,speechStyle,resume?resumeVoice:null)
}
function sampleControls(){
 return row(btn('care-test',icon('sound',16)+T('Test voice','వినండి','आवाज़ सुनें'),'soft')+btn('care-start',T('I feel unwell','ఒంట్లో బాగాలేదు','तबीयत खराब है'),'soft'),'wrap')
}
function yesNo(){
 const choice=({te:['అవును','కాదు'],mix:['Yes','No'],en:['Yes','No'],hi:['हाँ','नहीं']})[speechStyle]
 return row(btn('care-yes',choice[0],'primary')+btn('care-no',choice[1],'soft'),'wrap')
}
function choices(){
 return row(btn('care-fever',({te:'జ్వరం',mix:'Fever',hi:'बुखार',en:'Fever'})[speechStyle],'soft')+btn('book',L.book,'soft'),'wrap')
}
const voiceTimeKeys={'9:00 AM':'0900','10:30 AM':'1030','11:00 AM':'1100'}
function offerGeneral(time=''){
 const clinic=state.clinics?.find(c=>c.name==='Mitra Clinic, Guntur')
 const doctor=state.doctors?.find(d=>d.specialty==='General physician'&&d.clinicId===clinic?.id&&d.name==='Dr. Ananya Rao')
 const date=istDay(1)
 const available=(state.slots||[]).filter(s=>doctor&&s.doctorId===doctor.id&&s.date===date&&s.fee==='Free demo visit'&&!s.blocked&&Object.hasOwn(voiceTimeKeys,s.time)&&!state.bookings.some(b=>b.status!=='cancelled'&&b.slotId===s.id)).sort((a,b)=>timeToMinutes(a.time)-timeToMinutes(b.time))
 const slot=time?available.find(v=>v.time===time):available[0]
 if(!slot){careStep=null;return sayCare('full',btn('book',L.book,'soft'),false)}
 const prev=state.bookings.filter(b=>b.patientId==='AM-2048'&&b.status==='confirmed')
 const notify=!!careStep?.notify
 careStep={stage:'confirm',notify,wants:true,slot,key:newIdemKey(),prev:prev.map(b=>b.id)}
 const summary=['offer'+voiceTimeKeys[slot.time]]
 if(notify)summary.push('family')
 summary.push(prev.length?'replace':'final')
 sayCare(summary,yesNo(),true,'<b>'+esc(dateLabel(date))+' · '+slot.time+'</b>')
}
async function commitGeneral(){
 const pending=careStep
 if(pending?.stage!=='confirm')return
 pending.stage='committing'
 const epoch=turnEpoch
 setSessionState('acting')
 if(istDay(1)!==pending.slot.date){careStep=null;return sayCare('full','',false)}
 try{
  const response=await api('/api/bookings','POST',{slotId:pending.slot.id,patientId:'AM-2048',idempotencyKey:pending.key,replaceExisting:true,expectedVisitIds:pending.prev,notifyFamily:pending.notify,source:'guided'})
  if(epoch!==turnEpoch||!panel.open)return
  careStep=null
  const b=response.data.booking
  if(!response.ok||b?.slotId!==pending.slot.id)return sayCare(response.status===409?'full':'failed',btn('visits',L.visits,'soft'),false)
  render()
  const lines=[]
  if(pending.notify) lines.push(response.data.familyUpdate?'sent':'notifyFail')
  lines.push('booked'+voiceTimeKeys[b.time])
  sayCare(lines,btn('visits',L.visits,'soft'),true,'<b class="chip">#'+esc(b.token)+' · '+esc(dateLabel(b.date))+' · '+esc(b.time)+'</b>')
 }catch{if(epoch===turnEpoch){careStep=null;sayCare('failed',btn('visits',L.visits,'soft'),false)}}
}
function careRoute(s){
 const yes=/^(yes|yes please|okay|ok|please do|confirm|book it|అవును|అవునండి|అవును అండి|ఖరారు చేయండి|సరే|నిర్ధారించు|హా|avunu|sare|हाँ|हां|जी हाँ|ठीक है)[.!। ]*$/i.test(s)
 const no=/^(no|no sir|no madam|no issues|no symptoms|అలాంటివి లేవు|లేవండి|nope|no thanks|none|nothing|no i don.t|లేదు|లేదు అండి|లేదండి|కాదు|ledu|లేదు ఏమీ లేవు|లేవు|नहीं|नही|नहीं जी)[.!। ]*$/i.test(s)
 const cancel=/^(cancel|stop|never mind|వద్దు|ఆపు|vaddu|రద్దు|रद्द|मत करो)[.!। ]*$/i.test(s)
 const optOut=/don.t (tell|notify|inform)|do not (tell|notify|inform)|చెప్పొద్దు|చెప్పకు|मत बत/.test(s)
 const family=/tell my son|inform my son|notify|family|కొడుక|అబ్బాయి|కుటుంబ|बेटे|परिवार/.test(s)&&!/don't|do not|వద్దు|मत बत/.test(s)
 const fever=/(fever|jwaram|jvaram|జ్వరము|జ్వరం|జ్వరంగా|జ్వరమ|बुखार|बुख़ार)/.test(s)&&!/no fever|don't have a fever|జ్వరం లేదు|बुखार नहीं/.test(s)
 const unwell=/not feeling|unwell|feeling (ill|sick|bad)|feel (ill|sick|bad)|don.t feel (well|good)|baag?o?ledu|bagaledu|baaledu|బా(గా|గో|గ)?\s*లే|బాలే|ఒంట్లో|तबीयत|ठीक नहीं/.test(s)
 const wants=/appointment|doctor|book|visit|డాక్ట|అపాయింట్|डॉक्टर|बुक|अपॉइंट/.test(s)
 const leg=/(leg|knee|calf|ankle|foot).{0,30}(pain|hurt|ache|sore|swollen)|(pain|hurt|ache|sore).{0,30}(leg|knee|calf|ankle|foot)|కాలి|కాలికి|కాలు|కాళ్ళ|కాళ్ల|మోకా|kaalu|kalu|kaali|పాదం|पैर|टांग|घुटन|पांव/.test(s)
 const other=/pain|ache|hurts|vomit|cough|dizz|rash|నొప్పి|దగ్గు|వాంతి|దురద|दर्द|खांसी|उल्टी/.test(s)
 const issue=leg?'leg':fever?'fever':other?'other':''
 const prior=careStep
 const regularVisit=wants&&!/cancel|reschedul|change|when|where|today|remind|రద్దు|ఈరోజు|आज|रद्द|specialist|evening|afternoon|[0-9]/.test(s)
 if(!prior&&!issue&&!unwell&&(!regularVisit||conv.step!=='start'))return false
 if(prior?.stage==='committing')return true
 const next={responseStyle:speechStyle,wants:wants||prior?.wants,notify:!optOut&&(family||prior?.notify),issue:issue||prior?.issue}
 const logged=()=>chatHistory.push({role:'user',text:s})
 const say=(key,stage,buttons=yesNo(),resume=true)=>{
   logged();conv.step='start';careStep=stage?{...next,stage}:null
   sayCare(key,buttons,resume);return true
 }
 if(cancel)return say('cancel',null,'',false)
 if((leg||prior?.issue==='leg')&&/can.t (walk|stand|put weight)|cannot (walk|stand|put weight)|unable to (walk|stand|put weight)|severe swelling|నడవలే|चल नहीं/.test(s))return say('legUrgent',null,'',false)
 // Identify a changed complaint before interpreting an answer to the previous one.
 if(issue&&issue!==prior?.issue){
   if(issue==='other')return say('generic','care')
   return say(issue==='leg'?'leg':'safety','screen')
 }
 if(prior?.stage==='screen'){
   // Re-express the pending question if the patient repeats the same complaint in another language.
   if(issue===prior.issue&&prior.responseStyle!==speechStyle){
     return say(issue==='leg'?'leg':'safety','screen')
   }
   if(yes){
     if(prior.issue==='leg')return say('legUrgent',null,'',false)
     careStep=null;openEmergency(true);return true
   }
   if(no||/^(no[, ]+|లేదు[, ]+|नहीं[, ]+)(please (book|check)|i can walk|none|nothing|book it|డాక్ట|बुक)/.test(s)||prior.issue==='leg'&&/^(i can (walk|stand)( fine| normally)?|no swelling( and i can walk)?|నడవగలను|चल सकता हूँ)[.! ]*$/.test(s)){
     if(next.wants){logged();careStep=next;offerGeneral();return true}
     return say(prior.issue==='leg'?'legCare':'care','care')
   }
   if(!issue&&/medicine|tablet|records|మందు|दवा/.test(s)){careStep=null;return false}
   if(prior.clarified)return say('generic','care',yesNo(),false)
   const result=say('noAnswer','screen',yesNo(),false)
   careStep.clarified=true
   return result
 }
 if(prior?.stage==='confirm'||prior?.stage==='care'){
   if(no)return say('cancel',null,'',false)
   if(yes){logged();if(prior.stage==='care')offerGeneral();else void commitGeneral();return true}
   if(/10:30|11:00|9:00/.test(s)){logged();careStep=next;offerGeneral(s.match(/10:30|11:00|9:00/)[0]+' AM');return true}
   if(/change|instead|different|మార్చ|వేరే|बदलो|दूसरा/.test(s)){careStep=null;openSlotsForBooking(istDay(1));return true}
   if(optOut||family||regularVisit){logged();careStep=next;offerGeneral();return true}
 }
 if(unwell&&!issue&&(prior?.stage!=='symptoms'||(wants&&!prior.wants)))return say('ask','symptoms',choices())
 if(regularVisit){logged();careStep=next;offerGeneral();return true}
 if(prior?.stage==='symptoms'&&!wants&&!/medicine|records|మందు|दवा/.test(s))return say('generic','care')
 careStep=null;return false
}
function acceptTurn(text,hint='',spoken=true){
 const s=String(text||'').trim()
 if(!s||!panel.open||!$('voice-stage')||careStep?.stage==='committing')return
 if(spoken&&s===lastVoiceText&&performance.now()-lastVoiceAt<1200)return
 lastVoiceText=s;lastVoiceAt=performance.now()
 stopAudioAndMic()
 liveDraftText='';voiceCheckMsg=''
 chooseStyle(s,hint)
 transcriptLog.push({role:'you',text:s,lang:detectedSpeech})
 const draft=$('live-draft')
 if(draft)draft.textContent=s
 if(isUrgentPhrase(s.toLowerCase())){careStep=null;return openEmergency(true)}
 lastFallbackNote=''
 interpretInput(s,detectedSpeech,lastSpokenLocale)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){handsfree=false;stopAudioAndMic();setSessionState('idle')}})
window.addEventListener('pagehide',()=>stopAudioAndMic())
