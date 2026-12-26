import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {URL,KEY,YOUTUBE} from './config.js';
const admin=!!document.querySelector('#login'), $=id=>document.getElementById(id), db=createClient(URL,KEY,{auth:{storageKey:admin?'karaoke-admin':'karaoke-guest'}});
const msg=t=>$('message').textContent=t;
function button(label,fn){let b=document.createElement('button');b.textContent=label;b.onclick=async()=>{try{await fn()}catch(e){msg(e.message)}};return b}
function check(r){if(r.error)throw r.error;return r.data}
// Eingabe und Anzeige bleiben original. Der einzelne Platzhalter x zählt nur
// zusammen mit einem Namen als offene Begleitung. "Alex" bleibt "Alex".
function singerKey(name) {
  const parts = String(name ?? '').normalize('NFC').trim().toLocaleLowerCase('de-DE')
    .replace(/\s+/gu, ' ')
    .split(/\s*[/&+]\s*|\s+und\s+/u)
    .map(part => part.trim()).filter(Boolean);
  const known = parts.filter(part => part !== 'x');
  return known.length ? known.sort().join('/') : (parts[0] || '');
}

// Feste Farben aus der bisherigen Version.
const fixedHues = new Map([
  [singerKey('Andi'), 165],
  [singerKey('Kathleen/Alma'), 328],
  [singerKey('Kathleen'), 272],
  [singerKey('Alma'), 43],
]);

// Die ersten Farben sind auf den dunklen Kacheln deutlich unterscheidbar.
// Anschließend verteilen wir neue Farbtöne zwischen den vorhandenen.
// Der große gelbgrüne bis grüne HSL-Bereich erhält dabei weniger Gewicht.
const palette = [24, 218.5, 294, 356, 190, 245, 57, 110, 312, 10, 201];
function extraHue(used) {
  // Auf dem verkürzten Farbkreis belegen 60° bis 160° nur 25 Einheiten.
  const scale = hue => hue <= 60 ? hue : hue < 160 ? 60 + (hue-60)/4 : hue-75;
  const unscale = step => step <= 60 ? step : step < 85 ? 60 + (step-60)*4 : step+75;
  const steps = used.map(scale).sort((a,b) => a-b);
  let largest = 0, middle = 0;
  for (let i=0; i<steps.length; i++) {
    const gap = (steps[i+1] ?? steps[0]+285) - steps[i];
    if (gap > largest) {
      largest = gap;
      middle = (steps[i]+gap/2) % 285;
    }
  }
  return unscale(middle);
}

function tileColors(rows) {
  const colors = new Map(fixedHues);
  const used = [...colors.values()];
  // Auf allen Geräten zählt die Reihenfolge der ersten Einträge.
  const ordered = [...rows].sort((a,b) => {
    const time = Date.parse(a.created_at) - Date.parse(b.created_at);
    if (time) return time;
    const left = String(a.id), right = String(b.id);
    return left < right ? -1 : left > right ? 1 : 0;
  });
  let next = 0;
  for (const song of ordered) {
    const key = singerKey(song.guest);
    if (colors.has(key)) continue;
    const hue = palette[next++] ?? extraHue(used);
    colors.set(key, hue);
    used.push(hue);
  }
  return colors;
}

// YouTube liefert z.B. &#39; für Apostrophe. Nur als Klartext anzeigen.
function displayTitle(title) {
  const entities = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",'#39':"'",'#039':"'",'#x27':"'",'#34':'"'};
  return String(title ?? '').replace(/&(amp|lt|gt|quot|apos|#39|#039|#x27|#34);/gi,
    (_, key) => entities[key.toLowerCase()]);
}
function videoLink(song){
  const a=document.createElement('a');
  a.href='https://www.youtube.com/watch?v='+encodeURIComponent(song.video_id);
  a.target='_blank';a.rel='noopener noreferrer';
  return a;
}
let lastRender;
async function load(){
  const session=check(await db.auth.getSession()).session;
  if(!session)return;
  const uid=session.user.id;
  const rows=check(await db.from('songs').select('*').order('created_at'));
  // Beim automatischen Aktualisieren geöffnete Titel und Fokus behalten.
  const snapshot = admin ? null : JSON.stringify([uid,rows]);
  if (!admin && snapshot === lastRender) return;
  const colors = admin ? null : tileColors(rows);
  const fragment=document.createDocumentFragment();
  for(const s of rows){
    const a=document.createElement('article');
    const l=videoLink(s);
    if(admin){
      const t=document.createElement('div');
      t.textContent=s.guest+' · '+displayTitle(s.title)+' · '+s.status;
      l.textContent='Video öffnen';
      a.append(t,l);
      a.append(button('Entfernen',async()=>{check(await db.from('songs').delete().eq('id',s.id));await load()}));
      a.append(button(s.status==='offen'?'Als gesungen markieren':'Wieder öffnen',async()=>{check(await db.from('songs').update({status:s.status==='offen'?'gesungen':'offen'}).eq('id',s.id));await load()}));
    }else{
      a.className='song-tile';
      a.dataset.songId = s.id;
      a.style.setProperty('--song-hue',String(colors.get(singerKey(s.guest))));
      const art=document.createElement('div');art.className='song-art';art.textContent='♫';
      const text=document.createElement('div');text.className='song-info';
      const title=document.createElement('strong');title.className='song-title';title.textContent=displayTitle(s.title);
      const singer=document.createElement('span');singer.className='song-singer';singer.textContent='🎤 '+s.guest;
      text.append(title,singer);
      if(s.status==='gesungen'){const flag=document.createElement('span');flag.className='sung-label';flag.textContent='✓ Gesungen';text.append(flag)}
      l.className='song-play';l.textContent='▶';l.setAttribute('aria-label','Video öffnen: '+title.textContent);l.title='Video öffnen';
      a.append(art,text,l);
      if(s.owner===uid){const b=button('×',async()=>{if(!confirm('Diesen Song aus dem Speicher entfernen?'))return;check(await db.from('songs').delete().eq('id',s.id));await load()});b.className='song-remove';b.title='Song entfernen';b.setAttribute('aria-label','Song entfernen: '+title.textContent);a.append(b)}
    }
    fragment.append(a);
  }
  if(!admin){
    const count=$('song-count');
    if(count){
      count.dataset.total = rows.length;
      count.textContent=rows.length===1?'1 Song':rows.length+' Songs';
    }
    if(!rows.length){const empty=document.createElement('p');empty.className='empty-songs';empty.textContent='Noch keine Songwünsche. Leg los und speichere den ersten Song!';fragment.append(empty)}
  }
  $('songs').replaceChildren(fragment);
  lastRender = snapshot;
}
async function run(fn){try{await fn()}catch(e){msg(e.message)}}
if(admin){$('login').onsubmit=e=>{e.preventDefault();run(async()=>{check(await db.auth.signInWithPassword({email:$('email').value,password:$('password').value}));msg('Angemeldet');await load()})};$('refresh').onclick=()=>run(load);$('logout').onclick=()=>run(async()=>{await db.auth.signOut();$('songs').replaceChildren();msg('Abgemeldet')});run(async()=>{if((await db.auth.getSession()).data.session)await load()})}else{ $('guest').value=localStorage.getItem('karaoke-name')||'';$('guest').oninput=()=>localStorage.setItem('karaoke-name',$('guest').value);let ready=run(async()=>{if(!(await db.auth.getSession()).data.session)check(await db.auth.signInAnonymously());await load()});$('search').onsubmit=e=>{e.preventDefault();run(async()=>{await ready;msg('Suche läuft…');let p=new URLSearchParams({part:'snippet',type:'video',videoEmbeddable:'true',maxResults:'10',q:$('query').value+' karaoke',key:YOUTUBE});let r=await fetch('https://www.googleapis.com/youtube/v3/search?'+p);let j=await r.json();if(!r.ok)throw Error(j.error?.message||'Suche fehlgeschlagen');$('results').replaceChildren();for(const v of j.items){let a=document.createElement('article'),i=document.createElement('img'),t=document.createElement('div');i.src=v.snippet.thumbnails.medium.url;i.alt='';i.loading='lazy';t.textContent=displayTitle(v.snippet.title);a.append(i,t,button('Vorschau',()=>{let f=a.querySelector('iframe');if(f){f.remove();return}f=document.createElement('iframe');f.src='https://www.youtube.com/embed/'+v.id.videoId;f.allowFullscreen=true;a.append(f)}),button('+ Speichern',async()=>{let guest=$('guest').value.trim();if(!guest)throw Error('Bitte zuerst deinen Namen eingeben.');check(await db.from('songs').insert({guest,title:v.snippet.title,video_id:v.id.videoId}));msg('Song gespeichert');await load()}));$('results').append(a)}msg(j.items.length?'':'Keine Ergebnisse')})}}

if(!admin)setInterval(()=>run(load),15000);

// Kleine Bildschirme: ganze Seite scrollen, ohne eine zweite Scrollfläche.
function mobileSongs() {
  const songs = $('songs');
  const more = $('songs-more');
  const heading = document.querySelector('.library-heading');
  if (!songs || !more || !heading) return;
  const narrow = matchMedia('(max-width: 600px), (max-height: 500px) and (max-width: 950px) and (pointer: coarse)');
  const expanded = new Set();
  let measuring = true;
  let frame = 0;
  let tiles = [];

  function measureTitles() {
    const visible = new Set();
    tiles = Array.from(songs.querySelectorAll('.song-tile'));
    const infos = tiles.map(tile => tile.querySelector('.song-info'));
    for (const info of infos) {
      info.classList.remove('has-long-title', 'is-expanded');
    }
    const clipped = infos.map(info => {
      if (!narrow.matches) return false;
      const title = info.querySelector('.song-title');
      return title.scrollWidth > title.clientWidth + 1;
    });
    infos.forEach((info,i) => {
      const key = tiles[i].dataset.songId;
      visible.add(key);
      if (clipped[i]) {
        info.classList.add('has-long-title');
        info.setAttribute('role','button');
        info.tabIndex = 0;
        info.setAttribute('aria-expanded', String(expanded.has(key)));
        info.classList.toggle('is-expanded', expanded.has(key));
      } else {
        for (const attr of ['role','tabindex','aria-expanded']) info.removeAttribute(attr);
      }
    });
    for (const key of expanded) if (!visible.has(key)) expanded.delete(key);
  }

  // Die erste noch nicht komplett sichtbare Kachel mit binärer Suche finden.
  function nextIndex() {
    const viewport = window.visualViewport;
    const edge = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
    let lo = 0, hi = tiles.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tiles[mid].getBoundingClientRect().bottom > edge + 1) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  function update() {
    frame = 0;
    if (measuring) { measureTitles(); measuring = false; }
    const left = narrow.matches ? tiles.length - nextIndex() : 0;
    more.hidden = left <= 0;
    if (left > 0) {
      const label = 'Noch ' + left + (left === 1 ? ' Song' : ' Songs');
      if (more.textContent !== label) {
        more.textContent = label;
        more.setAttribute('aria-label', label + ' weiter unten. Nach unten scrollen');
      }
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function reflow() { measuring = true; schedule(); }
  function toggle(event) {
    const info = event.target.closest('.has-long-title');
    if (!info || !narrow.matches) return;
    if (event.type === 'keydown') {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (event.repeat) return;
    }
    const key = info.closest('.song-tile').dataset.songId;
    const open = info.classList.toggle('is-expanded');
    if (open) expanded.add(key); else expanded.delete(key);
    info.setAttribute('aria-expanded', String(open));
    schedule();
  }
  songs.addEventListener('click', toggle);
  songs.addEventListener('keydown', toggle);
  more.addEventListener('click', () => {
    const tile = tiles[nextIndex()];
    if (!tile) return;
    const top = tile.getBoundingClientRect().top;
    const room = (window.visualViewport?.height || window.innerHeight) - heading.offsetHeight - 10;
    const distance = top - heading.offsetHeight - 6;
    window.scrollBy({
      top: distance > 2 ? distance : Math.max(40,room * .8),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    });
  });
  new MutationObserver(reflow).observe(songs, {childList:true});
  if (typeof ResizeObserver !== 'undefined') {
    const resize = new ResizeObserver(schedule);
    resize.observe(document.querySelector('main'));
    resize.observe(songs);
  }
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('resize', reflow);
  window.addEventListener('pageshow', reflow);
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
  if (document.fonts) document.fonts.ready.then(reflow);
  reflow();
}
if (!admin) mobileSongs();
