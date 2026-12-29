const fs=require('fs'),path=require('path')
const files={}
function patch(f,a,b){
 let s=files[f]??fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')
 if(s.split(a).length!==2)throw Error('Review merge in '+f+' near '+a.slice(0,55))
 files[f]=s.replace(a,()=>b)
}
const s='server.cjs',a='app.js'
if(fs.readFileSync(s,'utf8').includes('careModule'))throw Error('Already installed')
patch(s,"  '/app.js':","  '/care-ui.js': 'text/javascript; charset=utf-8',\n  '/app.js':")
patch(s,"  if (pathname === '/api/prescriptions' && method === 'POST') {",`  const careModule=require('./care-service.cjs')
  if(pathname==='/api/read-plan'&&method==='POST'){
    if(req.headers.origin!=='http://'+req.headers.host)return json(res,403,{error:'Local demo only'})
    try{return json(res,200,{items:await careModule.extract(await readBody(req),GEMINI_KEY,GEMINI_MODEL)})}
    catch{return json(res,422,{error:'Could not read this image. Enter manually or retry.'})}
  }
  if (pathname === '/api/prescriptions' && method === 'POST') {`)
patch(s,'    if (incomplete) {',`    if(rx.status!=='pending_review'||!careModule.valid(items))return json(res,400,{error:'Use a pending draft, explicit times like 8:00 AM & 8:00 PM and duration like 3 days (1–90).'})
    if (incomplete) {`)
patch(s,'      const times = String(it.timing).split(/[&,]/).map((s) => s.trim()).filter(Boolean);','      const times = careModule.times(it.timing);')
patch(s,'          date: istDate(1),\n          time: t,',`          date: istDate(careModule.offset(t)),
          days:parseInt(it.duration,10),
          time: t,`)
patch(s,'      \'If only unwell is mentioned',`      'For a new symptom acknowledge it and ask one relevant unanswered follow-up in the current language. Track corrections, duration and any visit request. After the answer, offer a general physician visit when relevant. For explicit booking requests check slots promptly and propose a real slot with the booking tool. For medicine alerts read active verified schedules first. Never infer a dose or time. Local dashboard updates do not imply a phone call or SMS. Emergency instructions take priority.',
      'If only unwell is mentioned`)
patch('index.html','</body>','<script src="care-ui.js"></script></body>')
patch(a,'  bindDynamicForms();','  bindDynamicForms();window.careRender?.();')
patch(a,`    '<div class="sos-numbers">' +`,`    '<div class="sos-numbers">' +`)
patch(a,`    '<div id="emergency-alert-status"`,`    (window.nearLinks?.()||'') +
    '<div id="emergency-alert-status"`)
patch(a,"      dose: $('rxv-dose-'","      medicine:$('care-med-'+rxId+'-'+idx)?.value.trim()||'', duration:$('care-days-'+rxId+'-'+idx)?.value.trim()||'', reminderText:'',\n      dose: $('rxv-dose-'")
patch(a,"    const res = await api('/api/prescriptions/' + rxId + '/verify'",`    if(!confirm('Clinician review only. Check each entry against the original. This REPLACES the entire active plan. Each daily time starts at its next occurrence in IST. Continue?'))return
    const res = await api('/api/prescriptions/' + rxId + '/verify'`)
patch(s,"function commit(eventType = ", "setInterval(()=>{if(require('./care-service.cjs').due(state,uid))commit()},15000).unref()\nfunction commit(eventType = ")
for(const [f,v] of Object.entries(files))if(f.endsWith('js'))new (require('vm').Script)(v)
const backup=path.resolve('..','pre-care-'+Date.now());fs.mkdirSync(backup)
for(const f in files)fs.copyFileSync(f,path.join(backup,f))
for(const f in files)fs.writeFileSync(f,files[f])
console.log('Backup',backup)
