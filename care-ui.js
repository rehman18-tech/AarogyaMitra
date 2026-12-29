;(()=>{
const patient='AM-2048'
const contacts=()=>JSON.parse(localStorage.mitraNearby||'[]')
const labels=()=>[T('Nearby relative','దగ్గరి బంధువు','पास के रिश्तेदार'),T('ASHA worker','ఆశా కార్యకర్త','आशा कार्यकर्ता')]
window.nearLinks=()=>'<p>'+T('Additional help only. Do not delay 112 or 108.','112 లేదా 108కి వెంటనే కాల్ చేయండి.','112 या 108 पर तुरंत कॉल करें।')+'</p>'+contacts().map((n,i)=>/^\+?\d{10,12}$/.test(n)?'<a class="soft" style="display:inline-block;padding:14px" href="tel:'+n+'">☎ '+labels()[i]+'</a>':'').join(' ')
const day=()=>new Date(Date.now()+19800000).toISOString().slice(0,10)
const time=t=>{const [h,m,p]=t.split(/[: ]/);return h%12*60+Number(m)+(p==='PM'?720:0)}
function send(id,msg){
 const key='carealert-'+id
 if(localStorage[key])return
 localStorage[key]='1'
 const el=$('care-feed');if(el)el.textContent=msg
 if(window.Notification?.permission==='granted')try{new Notification('AarogyaMitra',{body:msg,tag:key})}catch{}
}
function tick(){
 if(role!=='patient'||!$('care-feed')||!state)return
 const now=Math.floor(Date.now()/60000+330)%1440
 const rxs=Array.isArray(state.prescriptions)?state.prescriptions:[]
 const rems=Array.isArray(state.reminders)?state.reminders:[]
 const plan=rxs.find(x=>x.patientId===patient&&x.status==='active'&&x.verifiedAt)
 const pending=rxs.find(x=>x.patientId===patient&&x.status==='pending_review')
 if(pending)send(pending.id,T('Prescription received. Awaiting clinician review.','ప్రిస్క్రిప్షన్ అందింది. వైద్యుల సమీక్ష అవసరం.','पर्चा मिला। डॉक्टर की समीक्षा बाकी है।'))
 if(plan)send(plan.id+'ok',T('Your verified medicine schedule is ready.','మందుల సమయాలు సిద్ధంగా ఉన్నాయి.','दवा का समय तैयार है।'))
 const due=[]
 for(const r of rems.filter(r=>r.patientId===patient&&r.status==='active'&&r.type==='medicine'&&r.days&&r.prescriptionId===plan?.id)){
  const diff=(Date.parse(day())-Date.parse(r.date))/86400000
  if(diff>=r.days)continue
  const delta=time(r.time)-now
  if(diff>=0&&delta<=0&&delta> -5)send(r.id+day(),T('Medicine reminder. Check your verified plan.','మందుల సమయం. వైద్యులు నిర్ధారించిన వివరాలు చూడండి.','दवा का समय। अपना पर्चा देखें।'))
  const days=diff<0?-diff:delta<0?1:0
  if(diff+days<r.days)due.push({mins:days*1440+delta,text:(days?T('Tomorrow','రేపు','कल'):T('Today','ఈరోజు','आज'))+' · '+r.time+' IST'})
 }
 $('care-next').textContent=due.sort((a,b)=>a.mins-b.mins)[0]?.text||''
}
window.openCarePhotoModal=()=>{
  const doc=role==='doctor'
  const pid=doc?docPatientId:(window.mitraActivePatientId||patient)
  show('Prescription · '+esc(pid),'<p>Daily schedules only. Send a fictional JPG or PNG to Gemini for transcription. Keep the original for clinician review.</p><input type="file" id="photo-file" accept="image/jpeg,image/png"><button class="primary" id="read-photo">Read draft</button><p id="photo-result" style="white-space:pre-wrap"></p><button hidden id="photo-save">Submit for review</button>')
  const result=$('photo-result'),save=$('photo-save'),read=$('read-photo')
  read.onclick=async()=>{
   read.disabled=true;save.hidden=true;result.textContent='Reading…'
   try{
    const f=$('photo-file').files[0]
    if(!f||f.size>1250000)throw Error('Choose an image under 1.25 MB.')
    const data=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=no;reader.readAsDataURL(f)})
    const r=await api('/api/read-plan','POST',{data,mimeType:f.type})
    if(!r.ok)throw Error(r.data.error)
    const items=r.data.items
    result.textContent=items.map(i=>[i.medicine,i.dose,i.timing,i.duration].map(x=>x||'?').join(' · ')).join('\n')
    save.hidden=false
    save.onclick=async()=>{
     save.disabled=true
     try{const x=await api('/api/prescriptions','POST',{patientId:pid,items,source:doc?'clinician_entry':'patient_upload'})
     if(!x.ok)throw Error()
     result.textContent='Pending clinician review. No new schedule active.';save.hidden=true;render()}catch{result.textContent='Check the review queue before retrying.'}
    }
   }catch(e){result.textContent=e.message}finally{read.disabled=false}
  }
}
window.enableCareAlerts=async()=>{
  let enabled=false
  try{enabled=await Notification.requestPermission()==='granted';if(enabled)new Notification('Mitra · Alerts enabled')}catch{enabled=false}
  const msg=enabled?'Browser alerts enabled. Keep this patient page running.':'In-page alerts only. Keep this page open.'
  if($('care-feed'))$('care-feed').textContent=msg
  else show(T('Medicine alerts','మందుల గుర్తింపులు','दवा अनुस्मारक'),'<p>'+esc(msg)+'</p>'+btn('close',L.done,'primary'))
}
window.openNearbyContactsModal=()=>{
  show(T('Nearby help','దగ్గరి సహాయం','पास की मदद'),labels().map((l,i)=>'<label style="display:block;margin:8px 0">'+l+'<input id="near'+i+'" type="tel" value="'+esc(contacts()[i]||'')+'"></label>').join('')+'<p>Use agreed numbers only. Saved on this browser. Leave blank to remove. No automatic dispatch.</p><button id="save-near" class="primary">Save</button>')
  $('save-near').onclick=()=>{
   const list=[0,1].map(i=>$('near'+i).value.replace(/[ -]/g,''))
   if(list.some(n=>n&&!/^\+?\d{10,12}$/.test(n)))return alert('Check phone numbers')
   localStorage.mitraNearby=JSON.stringify(list);closePanel()
  }
}
window.careRender=()=>{
 if(!['doctor'].includes(role)){
  // On patient homepage, keep the hero clean & above the fold!
  // Upload Prescription & Enable Alerts live inside My Medicines; Nearby/ASHA live inside My Family & Emergency.
  if(role==='patient')tick()
  return
 }
 const doc=true
 const box=document.createElement('section')
 box.style='margin:16px auto;padding:18px;background:#fff7e9;border-radius:20px;max-width:1100px;color:#104d44'
 $('page').prepend(box)
 box.innerHTML='<strong>'+T('Clinician prescription tools','ప్రిస్క్రిప్షన్ సాధనాలు','पर्चा उपकरण')+'</strong> <b id="care-next"></b><div id="care-feed" role="status"></div><div class="row" style="flex-wrap:wrap;margin-top:8px"><button id="care-photo" class="soft">'+T('Upload prescription','ప్రిస్క్రిప్షన్ పంపండి','पर्चा अपलोड करें')+'</button></div>'
 for(const r of (state?.prescriptions||[]).filter(x=>x.status==='pending_review'))r.items.forEach((i,j)=>{
  const suffix=r.id+'-'+j
  const el=$('rxv-dose-'+suffix)
  if(!el)return
  for(const [key,value,label] of [['med',i.medicine,'Medicine'],['days',i.duration,'Duration e.g. 3 days']]){
   const input=document.createElement('input');input.id='care-'+key+'-'+suffix;input.value=value||'';input.placeholder=label;input.setAttribute('aria-label',label);el.before(input)
  }
 })
 $('care-photo').onclick=window.openCarePhotoModal
}
setInterval(tick,10000)
if(typeof state!=='undefined'&&state)window.careRender()
})()
