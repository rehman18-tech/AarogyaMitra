function icon(name,w=22){
const lines={
mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6',
close:'M6 6l12 12M18 6L6 18',right:'M9 5l7 7-7 7',down:'M6 9l6 6 6-6',arrow:'M4 12h16m-6-6 6 6-6 6',
globe:'M22 12a10 10 0 1 0-20 0a10 10 0 1 0 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
key:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M9 15h6',
sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2M12 21v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
sos:'M3 20h18M5 20v-6a7 7 0 0 1 14 0v6M12 2v2M3 5l2 2m14 0 2-2M2 14H1m21 0h1M9 15q0-3 2-4',
cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4M8 15h.1m4 0h.1m4 0h.1',
clock:'M22 12a10 10 0 1 0-20 0a10 10 0 1 0 20 0M12 6v6l4 2',
pill:'M4 13L13 4a5 5 0 0 1 7 7l-9 9a5 5 0 0 1-7-7M8 9l7 7',
bell:'M4 17h16l-2-4V9a6 6 0 1 0-12 0v4zM10 20q2 3 4 0M12 3V2',
sound:'M3 9v6h4l5 4V5L7 9zM16 9q3 3 0 6m3-9q6 6 0 12',
check:'M4 12l5 5L20 6',plus:'M5 12h14M12 5v14',pin:'M12 22S4 14 4 10a8 8 0 0 1 16 0q0 4-8 12M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
}
return '<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+lines[name]+'"/></svg>'
}
const logo='<svg viewBox="-24 -24 48 48" width="43" height="43" aria-hidden="true">'+Array.from({length:8},(_,i)=>'<ellipse rx="9" ry="13" cy="-10" fill="#ef6743" transform="rotate('+45*i+')"/>').join('')+'<path d="M0 10C-24-6-6-14 0-6C6-14 24-6 0 10" fill="#fff"/></svg>'
function art(id){
const picture={
book:'<circle cx="39" cy="40" r="35" fill="#ffede3"/><g transform="rotate(-9 40 40)"><rect x="14" y="19" rx="7" width="49" height="46" fill="#c95a37"/><rect x="12" y="16" rx="7" width="49" height="46" fill="#ff7952"/><path fill="white" d="M12 30h49v24q0 8-8 8H20q-8 0-8-8z"/><path stroke="#763a28" stroke-width="4" stroke-linecap="round" d="M24 12v9m24-9v9"/><path stroke="#eda185" stroke-width="5" stroke-dasharray="5 5" d="M19 39h35M19 49h27"/></g><circle cx="58" cy="54" r="14" fill="#127467"/><path d="M52 54h12m-6-6v12" stroke="white" stroke-width="3.5" stroke-linecap="round"/>',
meds:'<circle cx="40" cy="40" r="35" fill="#e2f4ec"/><g transform="rotate(-12 33 40)"><rect x="16" y="20" width="35" height="46" rx="9" fill="#4caf95"/><path d="M41 24q10 5 1 40q9 0 9-10V30q0-7-10-6" fill="#278478"/><rect x="16" y="12" width="35" height="12" rx="4" fill="#10645d"/><path d="M22 15v6m6-6v6m6-6v6m6-6v6m6-6v6" stroke="#4d9e87" stroke-width="2"/><path d="M16 32h35v24H16" fill="#fffbea"/><path d="M26 44h14m-7-7v14" stroke="#138477" stroke-width="5"/></g><g transform="rotate(37 58 54)"><rect x="48" y="34" width="19" height="36" rx="10" fill="#fffbf2" stroke="#f4bca0"/><path d="M48 52v-9a9.5 9.5 0 0 1 19 0v9" fill="#fa7750"/><path d="M53 46v-4" stroke="#ffc097" stroke-width="3" stroke-linecap="round"/></g>',
card:'<circle cx="40" cy="40" r="35" fill="#fcf0cd"/><g transform="rotate(-12 40 40)"><rect x="16" y="14" width="55" height="40" rx="7" fill="#df8c2c"/><rect x="9" y="22" width="59" height="41" rx="7" fill="#ffbb4f"/><rect x="9" y="22" width="59" height="38" rx="7" fill="#ffd879"/><circle cx="26" cy="37" r="6" fill="#9e5934"/><path d="M16 53q1-10 10-10t10 10" fill="#9e5934"/><path d="M42 39h17m-17 7h11" stroke="#995f32" stroke-width="3" stroke-linecap="round"/></g><circle cx="60" cy="53" r="12" fill="#eb724a"/><path stroke="white" stroke-width="4" d="M54 53h12m-6-6v12"/>',
family:'<circle cx="40" cy="40" r="35" fill="#eeebfa"/><path d="M7 58q1-20 18-20t19 24" fill="#7473ae"/><circle cx="25" cy="28" r="11" fill="#7c7ab3"/><path d="M38 58q1-20 17-20t18 20" fill="#b09cda"/><circle cx="55" cy="29" r="10" fill="#b09cda"/><path stroke="#fff5ec" stroke-width="3" d="M40 69C-5 43 28 27 40 41C52 27 85 43 40 69Z" fill="#ed775d"/>',
doc:'<circle cx="40" cy="40" r="40" fill="#f7d9b6"/><path fill="#423936" d="M15 65Q9 9 40 9T64 65Z"/><path d="M10 67q30-37 60 0Q40 94 10 67" fill="#fff"/><path d="M27 51l13 26 13-26" fill="#328573"/><rect x="33" y="39" width="14" height="18" rx="6" fill="#b86441"/><path fill="#cf8454" d="M23 28Q40 26 45 16Q49 23 57 26Q57 49 40 49T23 28"/><path stroke="#403437" stroke-width="3" stroke-linecap="round" d="M33 33h0m14 0h0"/><path stroke="#81351f" fill="none" d="M36 40q4 4 8 0M40 27v2"/><path stroke="#45635b" stroke-width="2" fill="none" d="M31 50q-12 5-7 19M50 50q10 4 7 14"/><circle cx="57" cy="65" r="4" fill="#324e45"/>'
}
return '<svg class="art" aria-hidden="true" viewBox="0 0 80 80">'+picture[id]+'</svg>'
}
