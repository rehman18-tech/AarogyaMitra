const {readdirSync}=require('node:fs')
const assert=require('node:assert/strict')
const names=readdirSync(__dirname+'/audio').filter(f=>f.endsWith('.mp3'))
async function main(){
 const errors=[]
 const base='http://127.0.0.1:'+(Number(process.env.PORT)||8137)
 for(const file of names){
  const r=await fetch(base+'/audio/'+file)
  if(!r.ok||r.headers.get('content-type')!=='audio/mpeg'||(await r.arrayBuffer()).byteLength<500)errors.push(file)
 }
 console.log(names.length-errors.length,'of',names.length,'MP3 routes passed. Failed:',errors)
 assert.equal(names.length,172);assert.equal(errors.length,0)
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
