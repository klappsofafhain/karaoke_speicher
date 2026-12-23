(()=>{
 const c=document.getElementById('fireworks');if(!c)return;
 const ctx=c.getContext('2d');if(!ctx)return;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const colors=[0,24,48,105,165,195,225,275,315,340];
 let w=0,h=0,particles=[],raf=0,last=0,next=0;
 function resize(){w=c.clientWidth;h=c.clientHeight;const d=Math.min(devicePixelRatio||1,2);c.width=Math.round(w*d);c.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0)}
 function burst(){const x=w*(.12+Math.random()*.76),y=h*(.12+Math.random()*.72),hue=colors[Math.floor(Math.random()*colors.length)],n=w<600?76:100,scale=Math.min(1.25,Math.max(.7,w/550));for(let i=0;i<n;i++){const a=i/n*Math.PI*2+Math.random()*.12,s=(35+Math.random()*110)*scale;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,hue:i%4===0?(hue+45)%360:hue,life:1,decay:.33+Math.random()*.15,r:1.2+Math.random()*1.1})}}
 function frame(t){const dt=Math.max(0,Math.min((t-last)/1000,.05));last=t;if(t>=next){burst();if(Math.random()<.3)burst();next=t+950+Math.random()*1250}ctx.clearRect(0,0,w,h);for(const p of particles){const ox=p.x,oy=p.y;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=20*dt;p.vx*=Math.pow(.72,dt);p.vy*=Math.pow(.85,dt);p.life-=dt*p.decay;const a=Math.max(0,p.life);ctx.strokeStyle=`hsla(${p.hue},100%,62%,${a*.55})`;ctx.lineWidth=p.r;ctx.beginPath();ctx.moveTo(ox-p.vx*.045,oy-p.vy*.045);ctx.lineTo(p.x,p.y);ctx.stroke();ctx.fillStyle=`hsla(${p.hue},100%,65%,${a*.83})`;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.fillStyle=`hsla(${p.hue},100%,85%,${a*.35})`;ctx.beginPath();ctx.arc(p.x,p.y,p.r*2.1,0,Math.PI*2);ctx.fill()}particles=particles.filter(p=>p.life>0).slice(-650);raf=requestAnimationFrame(frame)}
 function sync(){cancelAnimationFrame(raf);particles=[];ctx.clearRect(0,0,w,h);if(!motion.matches&&!document.hidden){last=performance.now();next=last;raf=requestAnimationFrame(frame)}}
 resize();addEventListener('resize',resize);document.addEventListener('visibilitychange',sync);motion.addEventListener('change',sync);sync();
})();
