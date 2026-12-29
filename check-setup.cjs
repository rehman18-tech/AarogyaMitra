// Read-only questions for the running demo. No direct access to server credentials.
const base='http://127.0.0.1:'+(Number(process.env.PORT)||8137)
const samples={en:'Mitra can help you find a clinic.',te:'మీరు ఏ భాషలోనైనా మాట్లాడవచ్చు.',mix:'మీకు morning appointment కావాలా?',hi:'आप किस समय आना चाहेंगे?'}
const post=(path,body)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(28000)})
async function check(){
 const h=await (await fetch(base+'/api/health')).json()
 if(h.voiceVersion!=='3.2')throw Error('Wrong server. Open Voice 3.2 on port 8137.')
 console.log('Voice 3.2 | Piper files:',h.localSpeechInstalled?'found':'missing','| Gemini configured:',h.geminiConfigured)
 if(h.localSpeechInstalled){
  for(const [lang,text] of Object.entries(samples)){
   const begin=Date.now(),r=await post('/api/local-voice',{lang,text})
   const bytes=Buffer.from(await r.arrayBuffer())
   const ok=r.ok&&bytes.length>5000&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WAVE'
   console.log('Piper',lang,ok?'WAV OK':'unavailable',Date.now()-begin,'ms')
   if(!ok)process.exitCode=1
  }
 }else console.log('Bundled clips are available. To reuse Piper set MITRA_SPEECH_DIR in the new .env to the previous speech folder and restart.')
 if(!h.geminiConfigured){
  console.log('GUIDED MODE. Use Setup-AI.cmd privately and restart. No provider call made.')
  return
 }
 if(!process.argv.includes('--live')){
  console.log('Key present only. Run node check-setup.cjs --live for one fictional conversation using your API quota.')
  return
 }
 const result=await (await post('/api/assistant',{text:'Show available general physician slots tomorrow. Just check availability. Do not book or make any changes.',detectedLanguage:'en-IN',replyLocale:'en-IN',history:[]})).json()
 const lookup=result.toolCalls?.some(t=>t.name==='check_available_slots'&&t.ok)
 const active=result.mode==='model'&&result.aiConnected
 console.log('Live Gemini reply:',active?'YES':'NO','| Slot lookup:',lookup?'YES':'NO','| Model:',result.model||'unavailable')
 if(!active||!lookup){console.log(result.fallbackReason||'No verified live slot lookup. Check your selected free model and quota.');process.exitCode=1}
}
check().catch(e=>{console.error('Check failed. Start the Voice 3.2 server first.',e.name);process.exitCode=1})
