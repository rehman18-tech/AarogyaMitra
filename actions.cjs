// The model can only propose changes. Consume each ticket once on the next turn.
const {randomUUID}=require('node:crypto')
const pending=new Map()
const writes=new Set(['book_appointment','reschedule_appointment','cancel_appointment','schedule_reminder','notify_authorized_family'])
const yes=/^(yes( please| confirm| book it)?|please do|confirm|book it|అవును|అవునండి|నిర్ధారించు|సరే|avunu|sare|हाँ|हां|जी हाँ|ठीक है)[.!। ]*$/i
const no=/^(no|cancel|no thanks|వద్దు|లేదు|కాదు|नहीं|रद्द)[.!। ]*$/i
function actions({state,patientId,dispatch,lang,mix}){
 const loc=(en,te,hi,mixed=te)=>lang==='en'?en:lang==='hi'?hi:mix?mixed:te
 const visits=()=>state.bookings.filter(b=>b.patientId===patientId&&b.status==='confirmed').map(b=>b.id)
 const family=loc('Family update','కుటుంబానికి సమాచారం','परिवार को जानकारी','Family update')
 const reminder=loc('Reminder','రిమైండర్','रिमाइंडर','Reminder')
 const failed=loc('Could not verify this action. Check your dashboard before trying again.','పని జరిగిందో నిర్ధారించలేకపోయాను. డాష్‌బోర్డ్ చూడండి.','पुष्टि नहीं हो सकी। डैशबोर्ड देखें।')
 const response=(reply,toolCalls=[])=>({mode:'tool',aiConnected:false,reply,toolCalls})
 function propose(name,params){
   let args={...params,confirmed:false}
   let summary,proposal
   if(name==='schedule_reminder'){
     if(!args.time||!args.date)return {error:'Ask for date and time.'}
     args={date:args.date,time:args.time,label:String(args.label||reminder).slice(0,100),message:String(args.message||args.label||reminder).slice(0,240)}
     summary=[reminder,args.date,args.time,args.label,args.message].filter((v,i,a)=>a.indexOf(v)===i).join(' · ')
   }else if(name==='notify_authorized_family'){
     const person=state.patients.find(p=>p.id===patientId)?.caregiver
     if(!person?.consented||!args.message)return {error:'Need a consented contact and message.'}
     args={message:String(args.message).slice(0,240)}
     summary=[family,person.name,args.message].join(' · ')
   }else{
     const out=dispatch(name,args)
     if(!out.ok)return {error:out.error}
     proposal=out.proposal
     const p=proposal
     if(name==='cancel_appointment'){
       args={bookingId:p.bookingId}
       summary=loc('Cancel visit','అపాయింట్‌మెంట్ రద్దు','अपॉइंटमेंट रद्द करें','Cancel visit')+' #'+p.token+' · '+p.date+' · '+p.time
     }else{
       args={slotId:p.slotId,date:p.date,remindAt:p.remindAt,notifyFamily:p.notifyFamily,expectedVisitIds:visits(),idempotencyKey:randomUUID()}
       summary=[p.doctor,p.clinic,p.date,p.time,p.fee,p.remindAt&&reminder+' '+p.remindAt,p.notifyFamily&&family,visits().length&&loc('Replaces your existing visit','మీ ప్రస్తుత అపాయింట్‌మెంట్ మారుతుంది','आपकी मौजूदा अपॉइंटमेंट बदल जाएगी','మీ existing visit మారుతుంది')].filter(Boolean).join(' · ')
     }
   }
   const id=randomUUID()
   for(const [key,v] of pending)if(v.until<Date.now()||pending.size>=128)pending.delete(key)
   pending.set(id,{patientId,name,args,until:Date.now()+180000})
   return {id,proposal,reply:summary+'. '+loc('Shall I confirm?','ఖరారు చేయమంటారా అండి?','क्या मैं पुष्टि करूँ?','Confirm చేయమంటారా అండి?')}
 }
 function answer(id,text){
   if(/^(?:please )?(?:cancel|discard|drop) (?:the |my |this )?(?:proposed|pending|suggested) (?:appointment|visit|booking|slot)[.! ]*$/i.test(text)){
     if(pending.get(id)?.patientId===patientId)pending.delete(id)
     return response(loc('No booking changed.','బుకింగ్ మారలేదు.','बुकिंग में कोई बदलाव नहीं हुआ।'))
   }
   if(!id)return null
   const item=pending.get(id)
   pending.delete(id)
   if(no.test(text))return response(loc('Okay, nothing changed.','సరే, ఏ మార్పూ చేయలేదు.','ठीक है, कोई बदलाव नहीं हुआ।'))
   const change=text.match(/^(?:please )?(?:change|move) (?:the |my )?(?:appointment |visit )?(?:time )?to (1[0-2]|0?[1-9])(?::([0-5][0-9]))?\s*([ap])\.?m[.! ]*$/i)
   if(change){
     if(!item||item.patientId!==patientId||item.until<Date.now()||!['book_appointment','reschedule_appointment'].includes(item.name))return response(failed)
     const slot=state.slots.find(s=>s.id===item.args.slotId)
     if(!slot)return response(failed)
     const time=Number(change[1])+':'+(change[2]||'00')+' '+change[3].toUpperCase()+'M'
     const next=propose(item.name,{date:slot.date,doctorId:slot.doctorId,time,notifyFamily:item.args.notifyFamily,remindAt:item.args.remindAt})
     if(!next.id)return response(loc('I could not verify that time. No booking changed.','ఆ సమయాన్ని నిర్ధారించలేకపోయాను. బుకింగ్ మారలేదు.','उस समय की पुष्टि नहीं हुई। बुकिंग नहीं बदली।'))
     return {...response(next.reply,[{name:item.name,ok:true,result:{status:'confirmation_required'}}]),actionTicket:next.id}
   }
   if(!yes.test(text))return null
   if(!item||item.patientId!==patientId||item.until<Date.now())return response(failed)
   const {name,args}=item
   const result=dispatch(name,{...args,confirmed:true})
   const calls=[{name,ok:result.ok,result:{status:result.status,token:result.booking?.token}}]
   if(!result.ok)return response(failed,calls)
   let reply=loc('Saved in the demo.','డెమోలో నమోదు చేశాను.','डेमो में दर्ज किया गया।')
   if(result.booking){
     const b=result.booking
     reply=(b.status==='cancelled'?loc('Visit cancelled','రద్దు చేశాను','अपॉइंटमेंट रद्द हो गई','Visit cancel చేశాను'):loc('Demo visit booked','డెమో అపాయింట్‌మెంట్ ఖరారైంది','डेमो अपॉइंटमेंट बुक हो गई','Demo visit book చేశాను'))+' · '+b.date+' · '+b.time+' · #'+b.token+'.'
     if(args.notifyFamily)reply+=' '+family+(result.familyUpdate?' ✓':' ✗')
     if(args.remindAt)reply+=' '+reminder+(result.reminder?' ✓':' ✗')
   }
   return response(reply,calls)
 }
 return {propose,answer}
}
module.exports={writes,actions,clear:()=>pending.clear()}
