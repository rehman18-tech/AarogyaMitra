// Local speech worker bridge for the Antigravity server. No cloud access.
const {spawn}=require('node:child_process'),path=require('node:path'),fs=require('node:fs'),{createInterface}=require('node:readline')
const dir=path.join(__dirname,'speech')
// Reuse the adjacent Windows 3.1 installation without moving its virtual environment.
const relativePython=process.platform==='win32'?'Scripts/python.exe':'bin/python'
const candidates=[process.env.MITRA_SPEECH_DIR,dir]
if(process.platform==='win32'){
  candidates.push(path.resolve(__dirname,'../../Mitra-Voice-3.1/AarogyaMitra/speech'))
  if(process.env.USERPROFILE)candidates.push(path.join(process.env.USERPROFILE,'Desktop','arogyamitra','Mitra-Voice-3.1','AarogyaMitra','speech'))
}
const models=['te_IN-google-medium','hi_IN-priyamvada-medium','en_US-ljspeech-medium']
const installation=candidates.filter(Boolean).find(folder=>fs.existsSync(process.env.MITRA_PYTHON||path.join(folder,'.venv',relativePython))&&models.every(m=>['.onnx','.onnx.json'].every(ext=>fs.existsSync(path.join(folder,m+ext)))))
const python=process.env.MITRA_PYTHON||path.join(installation||dir,'.venv',relativePython)
let child, tail = Promise.resolve(), lastErr = null
function runOne(text, lang) {
  return new Promise((resolve, reject) => {
    if (!child) {
      const env = { ...process.env, MITRA_MODEL_DIR: installation || dir, PYTHONIOENCODING: 'utf-8' }
      delete env.GEMINI_API_KEY
      child = spawn(python, ['-u', path.join(dir, 'worker.py')], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env })
      child.queue = createInterface({ input: child.stdout })
      const thisProc = child
      thisProc.stderr.on('data', d => {
        const msg = d.toString().trim()
        if (msg) lastErr = msg.slice(0, 240)
      })
      child.on('exit', () => { if (child === thisProc) child = null })
      child.stdin.on('error', () => {})
    }
    const c = child
    let done = false
    const finish = (err, result) => {
      if (done) return
      done = true
      clearTimeout(timer)
      c.queue.off('line', answer); c.off('error', fail); c.off('exit', fail)
      if (err) reject(err); else resolve(result)
    }
    const fail = (reason) => {
      if (child === c) {
        child = null
        try { c.kill() } catch {}
      }
      finish(Error(reason || lastErr || 'local speech failed'))
    }
    const answer = line => {
      if (line === 'ERROR') return fail('worker returned ERROR')
      const buf = Buffer.from(line, 'base64')
      if (buf.toString('ascii', 0, 4) !== 'RIFF') return fail('invalid WAV header from worker')
      finish(null, buf)
    }
    const timer = setTimeout(() => fail('local speech timeout'), 20000)
    c.once('error', () => fail('worker spawn error'))
    c.once('exit', () => fail('worker exited unexpectedly'))
    c.queue.once('line', answer)
    try {
      c.stdin.write(JSON.stringify({ text, lang }) + '\n')
    } catch {
      fail('worker stdin error')
    }
  })
}
function synth(text, lang) {
  if (!['te', 'en', 'hi', 'mix'].includes(lang) || typeof text !== 'string' || !text.trim() || text.length > 600) {
    return Promise.reject(Error('invalid'))
  }
  if (!fs.existsSync(python)) return Promise.reject(Error('Install local speech first'))
  // Serialize requests cleanly instead of rejecting concurrent calls with busy -> HTTP 503
  const next = tail.then(() => runOne(text, lang), () => runOne(text, lang))
  tail = next.catch(() => {})
  return next
}
module.exports={installed:!!installation,synth,stop(){child?.kill()}}
