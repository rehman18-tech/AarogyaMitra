// Local test. Fake audio and mocked provider. No external requests.
const assert=require('node:assert/strict'),http=require('node:http')
const transcribe=require('./transcribe.cjs')
const nativeFetch=global.fetch
global.window={}
require('./voice-turn.js')
const {responseLanguage}=window.MitraTurn
assert.equal(responseLanguage('te-en'),'te-IN')
assert.equal(responseLanguage('hi-IN'),'hi-IN')
assert.equal(responseLanguage('en-IN'),'en-IN')
assert.equal(responseLanguage('te-IN','hi-IN'),'hi-IN')
process.env.GEMINI_API_KEY='test-only'
const fake=Buffer.alloc(32044)
fake.write('RIFF');fake.write('WAVEfmt ',8);fake.writeUInt16LE(1,20);fake.writeUInt16LE(1,22);fake.writeUInt32LE(16000,24);fake.writeUInt16LE(16,34);fake.write('data',36);fake.writeUInt32LE(32000,40)
const server=http.createServer(transcribe)
server.listen(0,'127.0.0.1',async()=>{
 try{
  const send=body=>nativeFetch('http://127.0.0.1:'+server.address().port,{method:'POST',headers:{'Content-Type':'audio/wav'},body})
  global.fetch=async(url,init)=>{
   const a=JSON.parse(init.body).contents[0].parts[1].inlineData
   assert.equal(a.mimeType,'audio/wav')
   assert.deepEqual(Buffer.from(a.data,'base64'),fake)
   const text=JSON.stringify({text:'రేపు morning appointment కావాలి',language:'te-en',unclear:false})
   return Response.json({candidates:[{content:{parts:[{text}]}}]})
  }
  assert.equal((await send('missing')).status,400)
  assert.equal((await (await send(fake)).json()).language,'te-en')
  global.fetch=async()=>new Response('',{status:429})
  assert.equal((await send(fake)).status,429)
  delete process.env.GEMINI_API_KEY
  assert.equal((await send(fake)).status,503)
  console.log('Offline routing, audio request, bad input, quota and missing key tests passed.')
 }finally{server.close()}
})
