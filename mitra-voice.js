// Load as a classic script on both the diagnostic page and the app, on the same origin.
window.MitraVoice=(()=>{
  const engine=window.speechSynthesis
  const lines={
    hello:'నమస్కారం అండి! నేను మీ మిత్రని. మీకు ఎలా సహాయం చేయగలను?',
    clinic:'మీరు ఏ ఆసుపత్రికి వెళ్లాలనుకుంటున్నారు?',
    choose:'మీకు ఏ సమయం అనుకూలంగా ఉంటుందో చెప్పండి.',
    confirm:'ఈ అపాయింట్‌మెంట్ ఖరారు చేయమంటారా?',
    booked:'మీ అపాయింట్‌మెంట్ ఖరారైంది.',
    repeat:'క్షమించండి, నాకు సరిగ్గా వినిపించలేదు. ఇంకోసారి చెప్తారా?',
    reminder:'నమస్కారం అండి. మీ డాక్టర్ సూచించిన మందులు వేసుకునే సమయం అయింది.',
    unavailable:'ఆ సమయం ఇప్పుడు అందుబాటులో లేదు. మరో సమయం ఎంచుకుంటారా?'
  }
  const list=()=>engine?.getVoices().filter(v=>/^te([-_]|$)/i.test(v.lang))||[]
  async function voices(){
    if(!engine||list().length)return list()
    return new Promise(res=>{
      const done=()=>{engine.removeEventListener('voiceschanged',on);clearTimeout(timer);res(list())}
      const on=()=>{if(list().length)done()}
      const timer=setTimeout(done,2200)
      engine.addEventListener('voiceschanged',on)
      on()
    })
  }
  const voiceKey='mitra-te-preferred'
  const key=id=>'mitra-te-clip-'+id
  let generation=0,release=null
  function stop(){generation++;release?.('cancelled')}
  async function say(text,id){
    stop()
    const n=generation
    if(!text?.trim())return 'unavailable'
    const clip=id&&lines[id]===text&&localStorage.getItem(key(id))
    const choices=clip?[]:await voices()
    if(n!==generation)return 'cancelled'
    const selected=choices.find(v=>v.voiceURI===localStorage.getItem(voiceKey))||choices[0]
    if(!clip&&!selected)return 'unavailable'
    return new Promise(resolve=>{
      let media,timer,ended=false
      const finish=result=>{
        if(ended)return
        ended=true;clearTimeout(timer);release=null
        if(media instanceof HTMLAudioElement)media.pause()
        else if(result!=='ended')engine?.cancel()
        resolve(result)
      }
      release=finish
      timer=setTimeout(()=>finish('timeout'),45000)
      try{
        if(clip){
          media=new Audio(clip)
          media.onended=()=>finish('ended')
          media.onerror=()=>finish('error')
          media.play().catch(()=>finish('blocked'))
        }else{
          media=new SpeechSynthesisUtterance(text)
          media.lang=selected.lang;media.voice=selected;media.rate=.96
          media.onend=()=>finish('ended')
          media.onerror=()=>finish('error')
          engine.speak(media)
        }
      }catch{finish('error')}
    })
  }
  return {lines,voices,say,stop,key,voiceKey}
})()
