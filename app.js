import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {URL,KEY,YOUTUBE} from './config.js';
const admin=!!document.querySelector('#login'), $=id=>document.getElementById(id), db=createClient(URL,KEY,{auth:{storageKey:admin?'karaoke-admin':'karaoke-guest'}});
const msg=t=>$('message').textContent=t;
function button(label,fn){let b=document.createElement('button');b.textContent=label;b.onclick=async()=>{try{await fn()}catch(e){msg(e.message)}};return b}
function check(r){if(r.error)throw r.error;return r.data}
// Nur für die Farbauswahl. Der angezeigte und der gespeicherte Name bleiben gleich.
function singerKey(name) {
  return String(name ?? '').normalize('NFC').trim().toLocaleLowerCase('de-DE')
    .replace(/\s+/gu, ' ')
    .split(/\s*[/&+]\s*|\s+und\s+/u)
    .map(part => part.trim()).filter(Boolean).sort().join('/');
}

// Feste Farben in Grad auf dem HSL-Farbkreis. Solo und Duett sind getrennt.
const fixedHues = new Map([
  [singerKey('Andi'), 165],           // bisheriges Grün
  [singerKey('Kathleen/Alma'), 328],  // Pink
  [singerKey('Kathleen'), 272],       // Violett
  [singerKey('Alma'), 43],            // Gold
]);

function tileColors(rows) {
  const colors = new Map(fixedHues);
  const used = [...colors.values()].sort((a,b) => a-b);
  // Dieselbe Reihenfolge auf allen Geräten, auch bei identischen Zeitstempeln.
  // Neue Wünsche ändern die Farben der bereits vorhandenen Kacheln nicht.
  const ordered = [...rows].sort((a,b) => {
    const time = Date.parse(a.created_at) - Date.parse(b.created_at);
    if (time) return time;
    const left = String(a.id), right = String(b.id);
    return left < right ? -1 : left > right ? 1 : 0;
  });
  for (const song of ordered) {
    const key = singerKey(song.guest);
    if (colors.has(key)) continue;
    // Mitte der größten noch freien Lücke wählen, auch über 360° hinweg.
    let index = 0, gap = 0;
    for (let i=0; i<used.length; i++) {
      const next = i+1 < used.length ? used[i+1] : used[0]+360;
      if (next-used[i] > gap) {
        gap = next-used[i];
        index = i;
      }
    }
    const hue = (used[index]+gap/2) % 360;
    used.splice(hue < used[0] ? 0 : index+1, 0, hue);
    colors.set(key, hue);
  }
  return colors;
}
function videoLink(song){
  const a=document.createElement('a');
  a.href='https://www.youtube.com/watch?v='+encodeURIComponent(song.video_id);
  a.target='_blank';a.rel='noopener noreferrer';
  return a;
}
async function load(){
  const session=check(await db.auth.getSession()).session;
  if(!session)return;
  const uid=session.user.id;
  const rows=check(await db.from('songs').select('*').order('created_at'));
  const colors = admin ? null : tileColors(rows);
  const fragment=document.createDocumentFragment();
  for(const s of rows){
    const a=document.createElement('article');
    const l=videoLink(s);
    if(admin){
      const t=document.createElement('div');
      t.textContent=s.guest+' · '+s.title+' · '+s.status;
      l.textContent='Video öffnen';
      a.append(t,l);
      a.append(button('Entfernen',async()=>{check(await db.from('songs').delete().eq('id',s.id));await load()}));
      a.append(button(s.status==='offen'?'Als gesungen markieren':'Wieder öffnen',async()=>{check(await db.from('songs').update({status:s.status==='offen'?'gesungen':'offen'}).eq('id',s.id));await load()}));
    }else{
      a.className='song-tile';
      a.style.setProperty('--song-hue',String(colors.get(singerKey(s.guest))));
      const art=document.createElement('div');art.className='song-art';art.textContent='♫';
      const text=document.createElement('div');text.className='song-info';
      const title=document.createElement('strong');title.className='song-title';title.textContent=s.title;
      const singer=document.createElement('span');singer.className='song-singer';singer.textContent='🎤 '+s.guest;
      text.append(title,singer);
      if(s.status==='gesungen'){const flag=document.createElement('span');flag.className='sung-label';flag.textContent='✓ Gesungen';text.append(flag)}
      l.className='song-play';l.textContent='▶';l.setAttribute('aria-label','Video öffnen: '+s.title);l.title='Video öffnen';
      a.append(art,text,l);
      if(s.owner===uid){const b=button('×',async()=>{if(!confirm('Diesen Song aus dem Speicher entfernen?'))return;check(await db.from('songs').delete().eq('id',s.id));await load()});b.className='song-remove';b.title='Song entfernen';b.setAttribute('aria-label','Song entfernen: '+s.title);a.append(b)}
    }
    fragment.append(a);
  }
  if(!admin){
    const count=$('song-count');if(count)count.textContent=rows.length===1?'1 Song':rows.length+' Songs';
    if(!rows.length){const empty=document.createElement('p');empty.className='empty-songs';empty.textContent='Noch keine Songwünsche. Leg los und speichere den ersten Song!';fragment.append(empty)}
  }
  $('songs').replaceChildren(fragment);
}
async function run(fn){try{await fn()}catch(e){msg(e.message)}}
if(admin){$('login').onsubmit=e=>{e.preventDefault();run(async()=>{check(await db.auth.signInWithPassword({email:$('email').value,password:$('password').value}));msg('Angemeldet');await load()})};$('refresh').onclick=()=>run(load);$('logout').onclick=()=>run(async()=>{await db.auth.signOut();$('songs').replaceChildren();msg('Abgemeldet')});run(async()=>{if((await db.auth.getSession()).data.session)await load()})}else{ $('guest').value=localStorage.getItem('karaoke-name')||'';$('guest').oninput=()=>localStorage.setItem('karaoke-name',$('guest').value);let ready=run(async()=>{if(!(await db.auth.getSession()).data.session)check(await db.auth.signInAnonymously());await load()});$('search').onsubmit=e=>{e.preventDefault();run(async()=>{await ready;msg('Suche läuft…');let p=new URLSearchParams({part:'snippet',type:'video',videoEmbeddable:'true',maxResults:'10',q:$('query').value+' karaoke',key:YOUTUBE});let r=await fetch('https://www.googleapis.com/youtube/v3/search?'+p);let j=await r.json();if(!r.ok)throw Error(j.error?.message||'Suche fehlgeschlagen');$('results').replaceChildren();for(const v of j.items){let a=document.createElement('article'),i=document.createElement('img'),t=document.createElement('div');i.src=v.snippet.thumbnails.medium.url;i.alt='';i.loading='lazy';t.textContent=v.snippet.title;a.append(i,t,button('Vorschau',()=>{let f=a.querySelector('iframe');if(f){f.remove();return}f=document.createElement('iframe');f.src='https://www.youtube.com/embed/'+v.id.videoId;f.allowFullscreen=true;a.append(f)}),button('+ Speichern',async()=>{let guest=$('guest').value.trim();if(!guest)throw Error('Bitte zuerst deinen Namen eingeben.');check(await db.from('songs').insert({guest,title:v.snippet.title,video_id:v.id.videoId}));msg('Song gespeichert');await load()}));$('results').append(a)}msg(j.items.length?'':'Keine Ergebnisse')})}}

if(!admin)setInterval(()=>run(load),15000);
