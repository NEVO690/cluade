// Story: characters, missions, markers and cutscenes.
const M=Math,TAU=M.PI*2,cl=(v,a,b)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,$=i=>document.getElementById(i);
export const HERO='Ari Vale';
export const CAST={
 maya:{n:'Maya',sex:'f',look:{sex:'f',outfit:'work',top:'orig',hair:'ponytail01',hairColor:'#6b3a1c',skin:'tan',eyes:'green',shoes:'6'},v:[1.12,1.02]},
 nina:{n:'Nina',sex:'f',look:{sex:'f',outfit:'white',top:'orig',hair:'long01',hairColor:'#15110f',skin:'light',eyes:'brown'},v:[1.3,1.08]},
 dex:{n:'Dex Kane',sex:'m',look:{sex:'m',outfit:'ride',top:'#15161a',bottom:'#15161a',accent:'#e8742a',hair:'short04',hairColor:'#15110f',skin:'dark',eyes:'brown',helmet:'#e8742a'},v:[.75,1]},
 cross:{n:'Victor Cross',sex:'m',look:{sex:'m',outfit:'suit',top:'#23262d',hair:'short01',hairColor:'#b9b4ac',skin:'light',eyes:'blue',beard:true},v:[.55,.9]}};
export const MISSIONS=[
 {t:'Homecoming',at:'plaza',giver:'maya',auto:1,pay:[150,100],intro:[
   ['maya',"Ari Vale. Two years away, and you still ride like you stole it.",'happy'],
   ['ari',"I missed the mountain. Why does everyone in town look so worried?",'calm'],
   ['maya',"Crosspoint bought the ridge. Victor Cross wants to fence off every trail and build a private resort.",'focus'],
   ['ari',"Those trails belong to everyone. My dad dug half of them by hand.",'wow'],
   ['maya',"Then help me prove it. Meet me at my shop.",'happy']],
  steps:[{go:'bikes',r:5,txt:"Ride to Maya's bike shop"},{cut:'maya',l:[
   ['maya',"The council votes this week. If the town shows it still rides, Cross loses.",'focus'],
   ['ari',"So we get everybody's attention.",'calm'],
   ['maya',"Start small. Nina at Bridge Cafe needs a courier, and Nina talks to everyone.",'happy']]}]},
 {t:'Delivery Rush',at:'cafe',giver:'nina',pay:[250,200],intro:[
   ['nina',"Ari! Three orders, no driver, and the coffee is getting cold!",'wow'],
   ['ari',"Give me the bag. Where to?",'happy'],
   ['nina',"Three doors around the centre. Do it fast and I will put a Save the Ridge poster in my window.",'happy']],
  steps:[{time:150},{go:'d1',r:4,txt:'Deliver the first coffee',done:'1 of 3 delivered'},{go:'d2',r:4,txt:'Deliver the second coffee',done:'2 of 3 delivered'},{go:'d3',r:4,txt:'Deliver the last coffee',done:'All delivered!'},{time:0},{go:'cafe',r:4,txt:'Go back to Nina'},{cut:'nina',l:[
   ['nina',"All three customers called me. They want to know who the rider is.",'happy'],
   ['ari',"Tell them it is the one who wants their trails back.",'calm'],
   ['nina',"Then look like a hero, not a mud puddle. Style is two doors from here. Go pick something new.",'happy']]}]},
 {t:'Look the Part',at:'clothes',pay:[150,150],intro:[['ari',"New clothes. Fine. How hard can it be?",'focus']],
  steps:[{ev:'outfit',at:'clothes',txt:'Go inside and change your outfit by the mirror'},{call:1,l:[
   ['maya',"There is a film crew at the skatepark. Go and show them what this town can do.",'happy'],
   ['ari',"On my way.",'happy']]}]},
 {t:'Learn to Fly',at:'skate',giver:'dex',pay:[350,250],intro:[
   ['dex',"So this is the famous Ari Vale. Dex Kane. Crosspoint pays me to be the fastest rider on this mountain.",'calm'],
   ['ari',"They pay you to help them close it?",'focus'],
   ['dex',"They pay me to win. Come on, the camera is rolling. Show me something.",'happy']],
  steps:[{ev:'trick',n:2,at:'skate',txt:'Land tricks or flips'},{ev:'wheelie',min:10,at:'skate',txt:'Hold a wheelie for 10 metres'},{cut:'dex',l:[
   ['dex',"Not bad. For a courier.",'calm'],['ari',"Try me on a real trail.",'focus'],
   ['dex',"Fire Line. Come and find me when you are ready to lose.",'happy']]}]},
 {t:'Pine Run',at:'flow',giver:'maya',pay:[400,300],intro:[
   ['maya',"Before you race Dex, get your trail legs back. Pine Run, top to bottom.",'calm'],
   ['ari',"I learned to ride on this one.",'happy'],
   ['maya',"Then you know the bends. Use the banks and stay off the brakes.",'happy']],
  steps:[{trail:'flow',max:150,txt:'Finish Pine Run in under 2:30'},{call:1,l:[['maya',"That is the Ari I remember! Dex is waiting on Fire Line. Go and get him.",'happy']]}]},
 {t:"Dex's Challenge",at:'fire',giver:'dex',pay:[600,450],intro:[
   ['dex',"First one to the bottom. No excuses, no brakes.",'focus'],
   ['ari',"And when I win?",'calm'],
   ['dex',"When you win, I will tell you something Cross does not want you to know.",'happy']],
  steps:[{race:'fire',txt:'Beat Dex to the finish'},{cut:'dex',l:[
   ['dex',"Nobody beats me on Fire Line.",'pain'],['ari',"Somebody just did. Talk.",'happy'],
   ['dex',"There is a land survey in the Crosspoint office, second floor of City Tower. Cross is hiding it from the council.",'focus'],
   ['dex',"Wear a suit. They never look at anyone in a suit.",'calm']]}]},
 {t:'Paper Trail',at:'clothes',pay:[600,500],intro:[['ari',"A business suit. My dad would laugh at me.",'happy']],
  steps:[{is:'suit',at:'clothes',txt:'Put on the business suit'},{go:'tower',r:4,txt:'Go to City Tower'},{go:'office',r:1.7,dy:1.5,item:1,txt:'Take the lift to the offices and find the survey',done:'You have the survey'},{cut:'cross',l:[
   ['cross',"I do not believe you work here.",'focus'],['ari',"Just making a delivery.",'calm'],
   ['cross',"That folder stays in this building.",'sneer'],
   ['ari',"It says the ridge feeds the lake, and the lake feeds the whole town. It is protected land. You knew.",'focus'],
   ['cross',"Security! Lock the front doors!",'shout']]},{time:75},{go:'tower',r:5,txt:'Get out of the tower'}]},
 {t:'Getaway',at:'tower',giver:'maya',auto:1,pay:[700,500],intro:[
   ['maya',"I heard the alarm from my shop! Take the Comet. It is my uncle's.",'scared'],
   ['ari',"You are letting me drive it?",'wow'],['maya',"Get that survey to the lake. Nina is waiting there. Drive!",'shout']],
  steps:[{car:1,txt:'Get in the Comet'},{time:170},{go:'lake',r:12,by:'car',txt:'Drive to the lake'},{time:0},{cut:'nina',l:[
   ['nina',"This is the spring on the map! It is real!",'wow'],['ari',"Then the council has to see it before they vote.",'focus'],
   ['nina',"Crosspoint is blocking the network in town. Maya says the old mast on the summit still works.",'focus'],
   ['nina',"Oh, and she said to keep the car. Her uncle only ever polished it.",'happy']]}],own:1},
 {t:'Black Night',at:'peak',giver:'maya',pay:[900,700],intro:[
   ['maya',"The survey is uploaded. But Cross has a crew closing the road behind us.",'scared'],
   ['ari',"There is another way down.",'calm'],['maya',"Black Descent? Ari, nobody rides that. The rocks are loose!",'scared'],
   ['ari',"Dad did.",'focus']],
  steps:[{trail:'black',max:200,txt:'Get down Black Descent'},{call:1,l:[
   ['nina',"Ari, bad news. Cross is on the City Tower roof with every reporter in town. He is telling them the survey is fake!",'scared'],
   ['ari',"Then I will go up there. With my bike.",'focus']]}]},
 {t:'The Drop',at:'roof',giver:'cross',pay:[2000,1500],intro:[
   ['cross',"You are too late, Vale. The cameras are here for me.",'happy'],
   ['ari',"Then let us give them something to film.",'calm'],
   ['cross',"That is an eleven storey drop. You would not dare.",'wow'],
   ['ari',"You really do not know this town.",'happy']],
  steps:[{ev:'drop',min:20,at:'ramp',txt:'Ride off the roof ramp'},{wait:2.5},{cut:'maya',also:['nina','dex'],l:[
   ['maya',"You are completely insane. And it was live on every channel!",'shout'],
   ['nina',"They asked Cross about the survey in front of everyone. He ran for the lift!",'happy'],
   ['maya',"The council just voted. Nine to zero. The ridge stays open. Forever.",'happy'],
   ['dex',"I quit Crosspoint, by the way. Rematch?",'happy'],
   ['ari',"Any time. Fire Line. Last one down buys the coffee.",'happy']]}],end:1}];

export function story(g){const{T,S,C,W,V,F,store,pop,sfx}=g,P=store.prog={m:0,xp:0,cash:0,up:{},own:false,...store.prog},act={},fold={};
  let on=false,si=0,left=0,cnt=0,cut=null,fails=0,race=null,waitT=0,inT=0,seen=false;const api={face:{},P};
  const shop=t=>g.open.find(o=>o.open===t&&o.main),front=(t,v=-3.3,du=0)=>{const q=shop(t);return W.loc(q,q.w/2+du,v)};
  const trail=id=>W.TRAILS.find(t=>t.id===id),gate=(id,i=3)=>{const t=trail(id);return[t.x[i],t.z[i]]};
  const at={plaza:()=>[(W.PLAZA.x0+W.PLAZA.x1)/2+3,W.PLAZA.z1-3.4],bikes:()=>front('bikes'),cafe:()=>front('cafe'),clothes:()=>front('clothes'),tower:()=>front('tower',-3.6),skate:()=>[W.SKATE.x0+4,W.SKATE.z0+4.5],flow:()=>gate('flow'),fire:()=>gate('fire'),peak:()=>gate('black',4),lake:()=>{const t=trail('link');return[t.x[t.n-8],t.z[t.n-8]]},
    d1:()=>[W.CITY.x0+84*2+8.2,W.CITY.z0+84*3+40],d2:()=>[W.CITY.x0+84*2+44,W.CITY.z0+84*2+8.2],d3:()=>[W.CITY.x0+84*4+8.2,W.CITY.z0+84*4+30],
    office:()=>{const q=shop('tower');return[...W.loc(q,2.6,9.2),W.levelY(q,2)]},roof:()=>{const q=shop('tower');return[...W.loc(q,q.w/2-3.2,8.2),W.levelY(q,q.fl+1)]},ramp:()=>{const q=shop('tower');return[...W.loc(q,q.w/2,4),W.levelY(q,q.fl+1)]}};
  const pos=k=>{const p=fold[k]??=at[k]();return{x:p[0],z:p[1],y:p[2]??F(p[0],p[1],W.H(p[0],p[1])+.3)}};
  const mis=()=>MISSIONS[P.m],step=()=>on?mis().steps[si]:null;api.idle=()=>!on;api.mission=mis;
  // people are built the first time the story needs them
  const actor=k=>act[k]??=(()=>{const a=new g.Avatar(CAST[k].look,{});a.hat(false);a.root.visible=false;S.add(a.root);return{a,x:0,y:0,z:0,yaw:0,t:M.random()*9,show:0,k}})();api.actor=actor;
  /* markers */
  const mk=new T.Group(),bm=new T.Mesh(new T.CylinderGeometry(1,1,1,32,1,true).translate(0,.5,0),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,fog:false,uniforms:{t:{value:0}},vertexShader:'varying float h;void main(){h=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float h;uniform float t;void main(){float a=pow(1.-h,2.6)*.3;gl_FragColor=vec4(1.,.78,.25,a*(.85+.15*sin(t*3.)));}'})),rg=new T.Mesh(new T.RingGeometry(.86,1,40).rotateX(-M.PI/2),new T.MeshBasicMaterial({color:'#ffce5a',transparent:true,opacity:.9,depthWrite:false,fog:false,side:T.DoubleSide}));rg.position.y=.07;mk.add(bm,rg);mk.visible=false;S.add(mk);
  const doc=new T.Group();{const c=new T.Mesh(new T.BoxGeometry(.24,.025,.32),new T.MeshStandardMaterial({color:'#c79a3a',roughness:.7})),q=new T.Mesh(new T.BoxGeometry(.2,.006,.28),new T.MeshStandardMaterial({color:'#fff',emissive:'#fff',emissiveIntensity:.4}));q.position.y=.016;doc.add(c,q);doc.visible=false;S.add(doc)}
  const target=()=>{if(!mis())return null;if(!on)return{...pos(mis().at),r:3};const s=step();if(!s)return null;if(s.car&&g.comet())return{...g.comet(),r:3};const k=s.go||s.at;if(k)return{...pos(k),r:s.go?s.r:2,far:!s.go};const id=s.trail||s.race;if(id){const t=trail(id),run=race||g.trial()===id;const i=run?t.n-13:9;return{x:t.x[i],z:t.z[i],y:W.H(t.x[i],t.z[i]),r:t.w+1,run}}return null};api.target=target;
  const gain=(xp,cash)=>{const a=api.level();P.xp+=M.round(xp);P.cash+=M.round(cash);const n=api.level();if(n>a){sfx('win');setTimeout(()=>pop('Level '+n+'!','New respect in town'),1400)}};api.gain=gain;api.level=()=>1+M.floor(M.sqrt(P.xp/220));
  const next=()=>{const s=step();if(s?.done){pop(s.done);sfx('ding')}si++;cnt=0;begin()};
  function begin(){const m=mis(),s=m.steps[si];if(!s)return finish();if(s.time!==undefined){left=s.time*(1+fails*.18);return next()}if(s.wait){waitT=s.wait;return}if(s.cut)return play(s.l,s.cut,{also:s.also,then:next});if(s.call)return play(s.l,null,{then:next});if(s.car)g.comet(1);if(s.item){const p=pos(s.go);doc.position.set(p.x,p.y+1.02,p.z);doc.visible=true}if(s.race)startRace(s.race)}
  function start(){const m=mis();on=true;si=-1;left=0;const go=()=>{si=0;begin()};pop(m.t,'Mission '+(P.m+1)+' of '+MISSIONS.length);if(seen===P.m){go();return}seen=P.m;play(m.intro,m.giver,{then:go,title:m.t})}
  function finish(){const m=mis();on=false;left=0;fails=0;P.m++;if(m.own){P.own=true}gain(m.pay[0],m.pay[1]);g.save();sfx('fanfare');pop('Mission complete','+$'+m.pay[1]+'   +'+m.pay[0]+' XP');if(m.end)setTimeout(()=>pop('The End','The mountain is yours. Ride free.'),2600);hud()}
  function fail(why){on=false;left=0;fails++;endRace();doc.visible=false;sfx('fail');pop('Mission failed',why+(mis().auto?' Try again.':' Go back to the marker to try again.'));if(mis().auto)g.back(pos(mis().at));hud()}
  api.reset=()=>{on=false;left=0;fails=0;seen=false;endRace();doc.visible=false;cut=null;$('cut').hidden=true;for(const k in act)act[k].a.root.visible=false;hud()};
  api.load=p=>{api.reset();for(const k in P)delete P[k];Object.assign(P,{m:0,xp:0,cash:0,up:{},own:false,...p});hud()};
  // things that happen in the world
  const evq=[];api.emit=(e,d)=>{if(on)evq.push([e,d])};const event=(e,d)=>{const s=step();if(!s||cut)return;if(s.ev===e){if(s.min&&!(d>=s.min))return;if(++cnt>=(s.n||1))next();else hud()}if(s.trail&&e==='trail'&&d.id===s.trail){if(d.q<=s.max*(1+fails*.12))next();else pop('Too slow','Ride back to the start and try again')}if(s.race&&e==='trail'&&d.id===s.race&&race){race.won=true;const r=race;endRace();r.done=1;next()}if(s.car&&e==='drive'&&d.own)next()};
  /* race */
  function startRace(id){const t=trail(id);g.toStart(id);race={t,s:8,v:0,y:0,vy:0,go:3.2,air:0,cr:0,wh:0,roll:0,lat:1.1};pop('3');sfx('beep')}
  function endRace(){if(race){g.racer(null);race=null}}
  function raceStep(dt){const r=race,t=r.t,o=r.go;if(r.go>0){r.go-=dt;for(const n of[2,1])if(o>n&&r.go<=n){pop(String(n));sfx('beep')}if(r.go<=0){pop('GO!');sfx('win')}}else{const e=W.trailAt(g.focus().x,g.focus().z),mine=e&&e[0]===t?e[1]:r.mine||0;r.mine=mine;const gap=r.s-mine,i=M.min(t.n-3,r.s|0),sl=(t.y[M.min(t.n-1,i+8)]-t.y[i])/8;let v=(t.n/98)*(1-sl*1.4)*(1-cl(M.abs(t.k[i])*2.2,0,.4));v*=gap>18?mix(1,.68,cl((gap-18)/40,0,1)):gap<-18?mix(1,1.16,cl((-gap-18)/40,0,1)):1;v*=1-fails*.05;r.v+=(v-r.v)*(1-M.exp(-dt*1.4));r.s+=r.v*dt;if(r.s>=t.n-12&&!r.won)return fail('Dex got there first.')}
    const i=M.min(t.n-2,r.s|0),f=r.s-i,dx=t.x[i+1]-t.x[i],dz=t.z[i+1]-t.z[i],l=M.hypot(dx,dz)||1;r.lat=mix(r.lat,M.sin(r.s*.05)*.55,dt);r.x=mix(t.x[i],t.x[i+1],f)-dz/l*r.lat;r.z=mix(t.z[i],t.z[i+1],f)+dx/l*r.lat;const hy=W.H(r.x,r.z);if(!r.y0)r.y=hy;r.y0=1;const pv=(hy-(r.hy??hy))/dt;r.hy=hy;r.vy-=9.8*dt;r.y+=r.vy*dt;if(r.y<=hy+.02){r.y=hy;r.vy=cl(pv,-9,5.5);r.air=0}else if(r.y>hy+.12)r.air=1;const yaw=M.atan2(-dx,-dz);const dy=r.yaw===undefined?0:M.atan2(M.sin(yaw-r.yaw),M.cos(yaw-r.yaw));r.yaw=r.yaw===undefined?yaw:r.yaw+dy*M.min(1,dt*7);const X=-M.sin(r.yaw),Z=-M.cos(r.yaw),gp=M.atan2(W.H(r.x+X*.6,r.z+Z*.6)-W.H(r.x-X*.6,r.z-Z*.6),1.2);r.pitch=mix(r.pitch??gp,r.air?M.atan2(r.vy,r.v+4)*.6:gp,1-M.exp(-dt*12));r.roll=mix(r.roll,cl(dy*3,-.5,.5),dt*5);r.cr+=dt*(r.v<1?0:7);r.wh+=r.v*dt/.355;g.racer(r)}
  api.racer=()=>race;
  /* cutscenes */
  const free=(x,z,y,r=.45)=>!W.wall(x,z,r,y)&&M.abs(F(x,z,y+.3)-y)<.45&&!g.hit(x,z,y,r,()=>1);
  function place(k){const h=g.stand(),y=h.y,b=k&&!on||k&&si<0?pos(mis().at):null;let a0=h.yaw;
    if(b&&M.abs(b.y-y)<3){a0=M.atan2(-(b.x-h.x),-(b.z-h.z));const d=M.hypot(b.x-h.x,b.z-h.z);if(d<1||d>4.5){for(let i=0;i<12;i++){const q=a0+M.PI+(i&1?-1:1)*M.ceil(i/2)*.52,x=b.x-M.sin(q)*1.8,z=b.z-M.cos(q)*1.8;if(free(x,z,b.y)){h.x=x;h.z=z;h.y=F(x,z,b.y+.3);break}}}return{h,p:[b.x,b.z,b.y]}}
    for(const d of[1.8,1.4])for(let i=0;i<14;i++){const q=a0+(i&1?-1:1)*M.ceil(i/2)*.45,x=h.x-M.sin(q)*d,z=h.z-M.cos(q)*d;if(free(x,z,y))return{h,p:[x,z,F(x,z,y+.3)]}}return{h,p:[h.x-M.sin(a0)*1.7,h.z-M.cos(a0)*1.7,y]}}
  function play(lines,who,o={}){$('fade').classList.add('on');mk.visible=false;cut={lines,i:-1,t:0,o,who,wait:.3,cast:[]};g.enter();const{h,p}=who?place(who):{h:g.stand()};cut.h=h;
    if(who){const c=actor(who);Object.assign(c,{x:p[0],z:p[1],y:p[2],yaw:M.atan2(-(h.x-p[0]),-(h.z-p[1]))});h.yaw=c.yaw+M.PI;cut.cast.push(c);(o.also||[]).forEach((k,j)=>{const e=actor(k),sd=j?1:-1,q=c.yaw+M.PI/2*sd,x=p[0]-M.sin(q)*.95+M.sin(c.yaw)*.25,z=p[1]-M.cos(q)*.95+M.cos(c.yaw)*.25;Object.assign(e,{x,z,y:F(x,z,p[2]+.3)});e.yaw=M.atan2(-(h.x-x),-(h.z-z));cut.cast.push(e)})}
    for(const k in act)act[k].show=cut.cast.includes(act[k])?2:0;$('cut').hidden=false;$('cn').textContent=o.title||'';$('ctx').textContent=''}
  const say=(k,t)=>{const s=window.speechSynthesis;if(!s||store.mute)return;try{s.cancel();const u=new SpeechSynthesisUtterance(t),c=CAST[k],f=k==='ari'?store.look.sex==='f':c.sex==='f',vs=s.getVoices().filter(v=>/^en/i.test(v.lang)),re=f?/female|samantha|zira|karen|aria|jenny|sfg|tpf|iob|tpc/i:/(^|[^e])male|daniel|david|guy|alex|iom|tpd|iol|gb-x-rjs/i,v=vs.find(v=>re.test(v.name))||vs[0];u.lang='en-US';if(v)u.voice=v;[u.pitch,u.rate]=c?c.v:f?[1.15,1.02]:[.92,1.02];u.volume=1;s.speak(u);cut.sp=u;u.onend=()=>{if(cut&&cut.sp===u)cut.ended=cut.t}}catch(e){}};
  function line(){const c=cut;c.i++;const L=c.lines[c.i];if(!L)return done();c.t=0;c.ended=0;c.L=L;c.len=.9+L[1].length*.052;const q=CAST[L[0]];$('cn').textContent=(q?q.n:HERO)+(q&&!c.cast.some(e=>e.k===L[0])?' (phone)':'');$('ctx').textContent=L[1];c.side=c.i%2?1:-1;c.shot=c.i===0||c.i===c.lines.length-1&&c.lines.length>3?'wide':'close';api.voice?.(L[0],L[1]);say(L[0],L[1])}
  function done(){const o=cut.o;window.speechSynthesis?.cancel();cut=null;$('cut').hidden=true;$('fade').classList.remove('on');for(const k in act)act[k].show=0;g.leave();o.then?.()}
  api.skip=()=>cut&&done();api.tap=()=>{if(cut&&cut.i>=0&&cut.t>.35)line()};api.cutting=()=>!!cut;
  const headOf=(a,v)=>v.setFromMatrixPosition(a.B.Head.matrixWorld),v1=V(),v2=V(),v3=V(),ax=V();
  const emo=(k,f)=>{const talk=cut&&cut.L&&cut.L[0]===k&&cut.t<cut.len&&!cut.ended,o={...(g.FACES[f]||{})};if(talk){const t=g.tm();o.open=(o.open||0)*.3+.1+.38*M.abs(M.sin(t*12.7)*M.sin(t*7.9+1));o.part=.25;o.pucker=.25*M.max(0,M.sin(t*9.1));o.browUp=(o.browUp||0)+.25*M.max(0,M.sin(t*2.3))}return o};
  api.actors=dt=>{const f=g.focus(),m=mis();
    // whoever gives the next mission waits at the marker
    if(!on&&m?.giver&&!cut){const p=pos(m.at),d=M.hypot(p.x-f.x,p.z-f.z);if(d<45&&M.abs(p.y-f.y)<12){const c=actor(m.giver);if(c.show!==1){Object.assign(c,{...p,show:1,yaw:M.atan2(-(f.x-p.x),-(f.z-p.z))})}const y=M.atan2(-(f.x-c.x),-(f.z-c.z));c.yaw+=M.atan2(M.sin(y-c.yaw),M.cos(y-c.yaw))*M.min(1,dt*3)}else if(act[m.giver])act[m.giver].show=0}else if(!cut)for(const k in act)act[k].show=0;
    for(const k in act){const c=act[k],a=c.a;if(race&&k==='dex')continue;a.root.visible=c.show>0;if(!c.show)continue;c.t+=dt;a.root.position.set(c.x,c.y,c.z);a.root.rotation.set(0,c.yaw+M.PI,0);g.clip(a,'Idle',c.t*.45,1);const L=cut?.L,talk=L&&L[0]===k&&cut.t<cut.len;c.g=mix(c.g||0,talk?1:0,1-M.exp(-dt*4));if(c.g>.02){a.root.updateMatrixWorld(true);ax.set(M.cos(c.yaw),0,-M.sin(c.yaw));const s=M.sin(c.t*2.1),s2=M.sin(c.t*1.3+1);g.turn(a.B.RightArm,ax,c.g*(.25+.12*s));g.turn(a.B.RightForeArm,ax,c.g*(.85+.3*s2));if(s2>.2)g.turn(a.B.LeftForeArm,ax,c.g*(s2-.2)*.9);g.turn(a.B.Head,ax,c.g*.05*M.sin(c.t*3.4))}
      a.face=emo(k,cut?(L&&L[0]===k?L[2]:'calm'):'happy');a.update(dt)}
    if(cut)api.face=emo('ari',cut.L&&cut.L[0]==='ari'?cut.L[2]:'calm')};
  api.cam=dt=>{const c=cut;if(!c)return 40;c.t+=dt;if(c.wait>0){c.wait-=dt;if(c.wait<=0){$('fade').classList.remove('on');line()}}else if(c.L&&(c.ended?c.t>c.ended+.7&&c.t>1.6:c.t>c.len+1.5))line();if(!cut)return 50;
    const ha=g.av(),hh=headOf(ha,v1),o=c.cast.find(e=>c.L&&e.k===c.L[0])||c.cast[0];let fov=36;const clear=(x,z,y)=>!W.wall(x,z,.22,y-1.2);
    if(!o){const y=c.h.yaw,s=c.side||1,d=1.25+c.t*.02,q=y+.45*s;C.position.set(hh.x-M.sin(q)*d,hh.y+.04,hh.z-M.cos(q)*d);C.lookAt(hh.x,hh.y+.03,hh.z);return 34}
    const oh=headOf(o.a,v2);if(!c.L||c.shot==='wide'){const mx=(hh.x+oh.x)/2,mz=(hh.z+oh.z)/2,my=(hh.y+oh.y)/2,dx=oh.x-hh.x,dz=oh.z-hh.z,l=M.hypot(dx,dz)||1;let sx=-dz/l,sz=dx/l,d=3.5-c.t*.05;for(const[s,k]of[[1,1],[-1,1],[1,.7],[-1,.7],[1,.5]])if(clear(mx+sx*s*d*k,mz+sz*s*d*k,my)){d*=k;sx*=s;sz*=s;break}C.position.set(mx+sx*d+dx*.12,my+.12,mz+sz*d+dz*.12);C.lookAt(mx,my-.22,mz);fov=40}
    else{const me=c.L[0]==='ari',A2=me?hh:oh,B2=me?oh:hh,dx=B2.x-A2.x,dz=B2.z-A2.z,l=M.hypot(dx,dz)||1,ux=dx/l,uz=dz/l,s=c.side,d=1.3-M.min(.12,c.t*.02);let k=1;let px=A2.x+ux*d-uz*s*.42,pz=A2.z+uz*d+ux*s*.42;if(!clear(px,pz,A2.y)){px=A2.x+ux*.95;pz=A2.z+uz*.95}C.position.set(px,A2.y+.05,pz);C.lookAt(A2.x,A2.y+.02,A2.z);fov=33}
    return fov};
  /* every frame while playing */
  api.update=dt=>{if(cut||g.mode()!=='play')return;const m=mis(),f=g.focus(),who=g.who();bm.material.uniforms.t.value=g.tm();while(evq.length&&!cut)event(...evq.shift());if(cut)return;
    if(left>0&&on){left-=dt;if(left<=0)return fail('Out of time.')}
    const tg=target();mk.visible=!!tg&&!(tg.far&&g.room());if(tg){const d=M.hypot(tg.x-f.x,tg.z-f.z);mk.position.set(tg.x,tg.y,tg.z);const r=tg.r*(tg.run?1:.75);bm.scale.set(r,tg.y>W.CITY.h+4&&g.room()?2.4:mix(5,60,cl(d/160,0,1)),r);rg.scale.setScalar(r);api.dist=d;bm.visible=d>r+6}
    if(!m)return;if(!on){if(m.auto&&!inT){inT=.4}if(m.auto){inT-=dt;if(inT<=.05&&who!=='fall'&&!g.air()){inT=0;const p=pos(m.at);if(P.m>0||M.hypot(p.x-f.x,p.z-f.z)<60)start();else if(M.hypot(p.x-f.x,p.z-f.z)<3)start()}return}const p=pos(m.at);if(who!=='fall'&&!g.air()&&M.hypot(p.x-f.x,p.z-f.z)<3.2&&M.abs(p.y-f.y)<2)start();return}
    const s=step();if(!s)return;if(s.wait){if((waitT-=dt)<=0&&who!=='fall'&&!g.air())next();return}
    if(s.item){doc.rotation.y+=dt*1.6}if(s.is&&store.look.outfit===s.is&&g.mode()==='play')return next();if(s.car&&who==='car'&&g.car()?.own)return next();
    if(s.go){const p=pos(s.go);if(M.hypot(p.x-f.x,p.z-f.z)<s.r&&M.abs(p.y-f.y)<(s.dy||3)&&who!=='fall'&&!g.air()){if(s.by&&who!==s.by)return hud('Bring the car');if(s.item)doc.visible=false;return next()}}
    if(race)raceStep(dt)};
  let ho='';const hud=x=>{const m=mis(),s=step(),o=$('obj');o.hidden=!m;if(!m)return;const t=on?(x||s?.txt||'')+(s?.n>1?` ${cnt}/${s.n}`:''):m.auto||P.m===0?'Meet Maya at the plaza':m.giver?'Meet '+CAST[m.giver].n:'Go to the marker';const d=target()&&api.dist>3?api.dist>999?(api.dist/1000).toFixed(1)+' km':M.round(api.dist)+' m':'',k=m.t+t+d+M.ceil(left);if(k===ho)return;ho=k;$('ot').textContent=m.t;$('ox').textContent=t;$('od').textContent=[left>0?M.floor(left/60)+':'+String(M.floor(left%60)).padStart(2,'0'):'',d].filter(Boolean).join('  ·  ');$('od').style.color=left>0&&left<15?'#ff7a66':''};api.hud=hud;
  api.force=(m,s)=>{P.m=m;on=false;seen=false;fails=0;if(s!==undefined){seen=m;on=true;si=s;begin()}};api.st=()=>({m:P.m,on,si,left,cnt,cut:cut&&{i:cut.i,who:cut.who,n:cut.lines.length},race});api.pos=pos;
  $('cz').onclick=e=>{e.stopPropagation();api.skip()};$('cut').onclick=api.tap;return api}
