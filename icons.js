// Functional, single-colour interface controls.
const paths={
 menu:'M3 5h18M3 12h18M3 19h18',
 down:'m6 9 6 6 6-6',
 history:'M3 11a9 9 0 1 1 2 7M3 4v7h7m2-4v6l4 2',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.6 2.5Q12 12.3 12 14m0 3h.01',
 settings:'M10 2h4l.6 2.3 2 .9 2.2-1.1 2.8 3-1.2 2 .7 2.1L23 12v3l-2.5.5-.9 1.8.6 2.5-3.2 1.9-1.7-1.8-2.5.4L12 22H9l-.6-2.4-2-1-2.2.7-2-3 1.6-1.8-.3-2.4L1 11V8l2.8-.2 1.3-2-.5-2L8 2.5 9.5 4ZM15.8 12a3.8 3.8 0 1 1-7.6 0 3.8 3.8 0 1 1 7.6 0',
 layers:'m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5',
 cursor:'M4 3l16 10-7.7 1.2L8 21Z',
 hand:'M7 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6.5a1.5 1.5 0 1 1 3 0V12 7a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.4q-3.5 0-5-3L2 12q1-3 5 0Z',
 brush:'M10 14 19 3a1.6 1.6 0 0 1 2 2l-9 11M2 21c4-2 1-5 5-7 5-1 7 7-1 7Z',
 erase:'m3 13 10-10q1-1 2 0l6 6q1 1 0 2L11 21H8l-5-5q-1.5-1.5 0-3ZM8 8l8 8M10 21h11',
 undo:'M9 5 3 11l6 6M3 11h11q7 0 7 8',
 redo:'m15 5 6 6-6 6m6-6H10q-7 0-7 8',
 plus:'M12 5v14M5 12h14',minus:'M5 12h14',
 target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 2v4m0 12v4M2 12h4m12 0h4M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 play:'M6 4v16l13-8Z',pause:'M7 4v16M17 4v16',
 cards:'M6 17 3 6q-.3-1.3 1-1.6L13 2m-3 5 10 1q1 .2.9 1.4l-1.4 12L8 20Z',
 close:'m6 6 12 12M6 18 18 6',check:'m4 13 5 5L20 6',
 flag:'M5 22V3c6-4 8 4 15 0v11c-6 4-10-4-15 0',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2q-9 10 0 20 9-10 0-20Z',
 dice:'M3 5Q3 3 5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19ZM7 7h.01M17 17h.01M7 17h.01M17 7h.01M12 12h.01',
 edit:'M4 15 16 3l5 5L9 20l-6 1ZM13 6l5 5',
 save:'M4 3h13l4 4v14H3V3ZM8 3v6h8V3M7 21v-7h10v7',
 load:'M3 19V5h7l2 3h9v11Z',
 export:'M12 16V3M6 10l6 6 6-6M3 16v5h18v-5',
 back:'M20 12H4m7-7-7 7 7 7',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 more:'M5 12h.1m6.9 0h.1m6.9 0h.1'
}
export function icon(name,size=21){
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="'+(name==='pause'?4:name==='dice'?2.3:1.8)+'" stroke-linejoin="round" stroke-linecap="round" fill="'+(name==='play'||name==='cursor'?'currentColor':'none')+'"><path d="'+paths[name]+'"/></svg>'
}
document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon)})

