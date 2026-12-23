import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {URL,KEY,YOUTUBE} from './config.js';
const admin=!!document.querySelector('#login'), $=id=>document.getElementById(id), db=createClient(URL,KEY,{auth:{storageKey:admin?'karaoke-admin':'karaoke-guest'}});
const msg=t=>$('message').textContent=t;
function button(label,fn){let b=document.createElement('button');b.textContent=label;b.onclick=async()=>{try{await fn()}catch(e){msg(e.message)}};return b}
function check(r){if(r.error)throw r.error;return r.data}
// Consistent colour for each singer or duet, without storing additional personal data.
const hues=[280,327,165,42,205,15,243,92];
function singerHue(name){
  let h=0;
  for(const char of name.trim().normalize('NFC').toLocaleLowerCase('de-DE')) h=(Math.imul(h,31)+char.codePointAt(0))>>>0;
  return hues[h%hues.length];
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
      a.style.setProperty('--song-hue',singerHue(s.guest));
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
