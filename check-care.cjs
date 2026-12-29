const c=require('./care-service.cjs'),assert=require('node:assert/strict')
assert(!c.valid([{timing:'after lunch',duration:'3 days'}]))
assert(!c.valid([{timing:'8:00 AM & 08:00 AM',duration:'3 days'}]))
assert(c.valid([{timing:'8:00 AM & 8:00 PM',duration:'3 days'}]))
const s={reminders:[{days:2,type:'medicine',status:'active',patientId:'a',date:'2026-12-01',time:'8:00 AM'}],patients:[{id:'a',contactPreference:'keypad'}],phoneEvents:[]}
for(const day of [1,1,2,2,3])c.due(s,()=>1,Date.UTC(2026,11,day,2,30))
assert.equal(s.phoneEvents.length,2);assert.equal(s.reminders[0].status,'completed')
console.log('Dose times and keypad simulation passed')
