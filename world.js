// The map: one height function that everything (ground, physics, trees, map) reads from.
export const SIZE=1600,HALF=SIZE/2,CITY={x0:-624,x1:-120,z0:-64,z1:440,h:12,pitch:84,road:12},LAKE={x:130,z:470,r:118,y:7.4},PEAK={x:420,z:-420,h:138};
export const cl=(v,a,b)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,sm=(a,b,x)=>{x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x)},TAU=Math.PI*2;
export const h1=n=>{const s=Math.sin(n*127.1+3.7)*43758.5453;return s-Math.floor(s)};
const h2=(x,y)=>{let n=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)|0;n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
export const vn=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return mix(mix(h2(i,j),h2(i+1,j),u),mix(h2(i,j+1),h2(i+1,j+1),u),v)*2-1};
const inBox=(x,z,m)=>Math.max(CITY.x0-x,x-CITY.x1,CITY.z0-z,z-CITY.z1)-m; // <0 inside
export const cityD=(x,z)=>inBox(x,z,0);
// natural ground, before trails
export function base(x,z){
  const dx=x-PEAK.x,dz=z-PEAK.z,r=Math.hypot(dx,dz)*(1+.12*vn(x*.006,z*.006));
  let y=12+PEAK.h*Math.exp(-Math.pow(r/310,1.75))+vn(x*.0065+3,z*.0065)*9*sm(20,160,cityD(x,z))+vn(x*.019,z*.019)*3.2+vn(x*.05,z*.05)*1.1+vn(x*.13,z*.13)*.32;
  const e=Math.max(Math.abs(x),Math.abs(z));y+=sm(640,800,e)*46*(1+.5*vn(x*.01,z*.01));
  y=9.4+1.6*Math.log1p(Math.exp(Math.min(40,(y-9.4)/1.6)));
  const l=Math.hypot(x-LAKE.x,z-LAKE.z)*(1+.13*vn(x*.017,z*.017)),k=sm(LAKE.r*1.45,LAKE.r*.8,l);y=mix(y,LAKE.y+.9-7*sm(LAKE.r*1.02,LAKE.r*.45,l),k);
  return mix(CITY.h,y,sm(4,55,cityD(x,z)))}
/* ---- trails: smooth curves with jumps carved along them ---- */
export const TRAILS=[
 {id:'fire',name:'קו האש',level:'קפיצות גדולות',color:'#ff4a33',w:1.8,jump:'big',par:[78,95,120],p:[[396,-396],[340,-330],[318,-240],[225,-205],[178,-120],[80,-112],[20,-30],[-70,-18],[-108,-6]]},
 {id:'flow',name:'שביל האורנים',level:'זורם, למתחילים',color:'#3fa9ff',w:1.7,jump:'flow',par:[88,105,135],p:[[402,-432],[310,-465],[225,-395],[130,-420],[70,-320],[-30,-300],[-80,-205],[-40,-125],[-112,-70]]},
 {id:'black',name:'הירידה השחורה',level:'תלול, דרופים',color:'#15151a',w:1.5,jump:'drop',par:[74,90,115],p:[[442,-400],[486,-305],[430,-225],[470,-120],[372,-65],[350,55],[262,120],[232,250],[250,330]]},
 {id:'lake',name:'הקפת האגם',level:'טיול שטח',color:'#5fd08a',w:1.6,jump:'xc',par:[95,115,145],loop:1,p:[[270,420],[300,520],[215,620],[95,635],[-15,560],[-35,440],[40,335],[160,318]]},
 {id:'road',name:'דרך ההר',level:'',color:'#d8c8a0',w:3.2,road:1,p:[[-112,146],[-20,170],[80,95],[175,15],[250,-60],[370,-140],[500,-190],[566,-290],[545,-400],[480,-470],[415,-418]]},
 {id:'link',name:'קישור לאגם',level:'',color:'#d8c8a0',w:2.6,road:1,p:[[-112,314],[-80,330],[-42,420]]}];
const cat=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
const GRID=new Map(),GS=8;
for(const [ti,t] of TRAILS.entries()){const P=t.p,n=P.length,raw=[];for(let i=0;i<(t.loop?n:n-1);i++){const g=k=>t.loop?P[(k+n)%n]:P[cl(k,0,n-1)],[a,b,c,d]=[g(i-1),g(i),g(i+1),g(i+2)];for(let k=0;k<60;k++)raw.push([cat(a[0],b[0],c[0],d[0],k/60),cat(a[1],b[1],c[1],d[1],k/60)])}
  if(!t.loop)raw.push(P[n-1]);else raw.push(raw[0]);
  // wiggle, then resample every metre
  const S=[];let acc=0,next=0;for(let i=1;i<raw.length;i++){const[a,b]=[raw[i-1],raw[i]],l=Math.hypot(b[0]-a[0],b[1]-a[1]);while(next<=acc+l){const f=(next-acc)/(l||1);S.push([mix(a[0],b[0],f),mix(a[1],b[1],f)]);next+=1}acc+=l}
  const L=S.length,w=t.road?0:3.2;t.n=L;t.x=new Float32Array(L);t.z=new Float32Array(L);t.y=new Float32Array(L);t.f=new Float32Array(L);t.k=new Float32Array(L);
  for(let i=0;i<L;i++){const a=S[Math.max(0,i-1)],b=S[Math.min(L-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,o=w*(Math.sin(i/17)+.6*Math.sin(i/9.3+ti))*sm(0,30,i)*sm(0,30,L-i);t.x[i]=S[i][0]-dz/l*o;t.z[i]=S[i][1]+dx/l*o}
  const raw2=[...t.x].map((x,i)=>base(x,t.z[i])),R=t.road?22:11;for(let i=0;i<L;i++){let s=0,c=0;for(let k=-R;k<=R;k++){const j=t.loop?(i+k+L)%L:cl(i+k,0,L-1);s+=raw2[j];c++}t.y[i]=s/c}
  for(let i=0;i<L;i++){const a=cl(i-3,0,L-1),b=cl(i+3,0,L-1),x1=t.x[i]-t.x[a],z1=t.z[i]-t.z[a],x2=t.x[b]-t.x[i],z2=t.z[b]-t.z[i];t.k[i]=(x1*z2-z1*x2)/((Math.hypot(x1,z1)*Math.hypot(x2,z2)||1)*3)}
  // features
  t.feats=[];if(!t.road){let s=t.jump==='xc'?40:46,q=ti*31+5;while(s<L-60){const len=36,curv=Math.max(...Array.from({length:len},(_,i)=>Math.abs(t.k[s+i]))),slope=(t.y[s+len]-t.y[s])/len,r=h1(q++);let k=0;
      if(curv<.055){if(t.jump==='big')k=slope<-.02?(r<.5?1:r<.85?4:2):r<.6?2:0;else if(t.jump==='flow')k=slope<-.01?(r<.4?2:r<.7?1:r<.85?4:0):r<.5?2:0;else if(t.jump==='drop')k=slope<-.03?(r<.62?3:r<.85?1:2):0;else k=r<.3?2:0}
      if(k){t.feats.push([s,k,(t.jump==='big'?1.12:t.jump==='flow'?.72:1)*(.85+h1(q+.5)*.3)]);s+=len+14+(h1(q+.2)*12|0)}else s+=12}}
  for(let i=0;i<L;i++){const X=Math.floor(t.x[i]/GS),Z=Math.floor(t.z[i]/GS);for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){const key=(X+a)*4096+Z+b;let g=GRID.get(key);if(!g)GRID.set(key,g=[]);const e=g[g.length-1];if(e&&e[0]===ti&&e[2]>=i-4)e[2]=i;else g.push([ti,i,i])}}}
function prof(k,s,t){ // cross-section of each jump along the trail
  if(t<0)return 0;if(k===1){const h=1.5*s;if(t<8)return h*Math.pow(t/8,1.75);if(t<9)return h*(1-sm(8,9,t)*1.05);if(t<13.5)return-.05*h;if(t<16)return h*.75*sm(13.5,16,t);if(t<27)return h*.75*(1-sm(16,27,t));return 0}
  if(k===2)return t<30?.4*s*(1-Math.cos(t/30*TAU*4))*sm(0,2,t):0;
  if(k===3){const h=1.55*s;if(t<9)return .4*sm(0,9,t);if(t<9.5)return mix(.4,-h,(t-9)*2);if(t<33)return-h*(1-sm(13,33,t));return 0}
  const h=2.1*s;if(t<10)return h*Math.pow(t/10,1.8);if(t<16)return h*.97;if(t<29)return h*.97*(1-sm(16,29,t));return 0}
const featAt=(t,s)=>{for(const[a,k,q]of t.feats)if(s>=a&&s<a+34)return prof(k,q,s-a);return 0};
// nearest point on trails: [trail, s, signed offset, distance]
const near=[];
function scan(x,z){near.length=0;const g=GRID.get(Math.floor(x/GS)*4096+Math.floor(z/GS));if(!g)return near;
  for(const[ti,a,b]of g){const t=TRAILS[ti];let bd=1e9,bi=a;for(let i=a;i<=b;i+=2){const d=(t.x[i]-x)**2+(t.z[i]-z)**2;if(d<bd){bd=d;bi=i}}
    let i=bi;for(const j of[bi-1,bi+1])if(j>=0&&j<t.n){const d=(t.x[j]-x)**2+(t.z[j]-z)**2;if(d<bd){bd=d;i=j}}
    const p=Math.max(0,i-1),n=Math.min(t.n-1,i+1),dx=t.x[n]-t.x[p],dz=t.z[n]-t.z[p],l=Math.hypot(dx,dz)||1,f=((x-t.x[i])*dx+(z-t.z[i])*dz)/l;let s=i+f;if((s<0||s>t.n-1)&&!t.loop)s=cl(s,0,t.n-1);s=cl(s,0,t.n-1.001);
    const j=s|0,q=s-j,cx=mix(t.x[j],t.x[j+1],q),cz=mix(t.z[j],t.z[j+1],q),u=((x-cx)*-dz+(z-cz)*dx)/l,d=Math.hypot(x-cx,z-cz);const o=near.find(e=>e[0]===t);if(o){if(d<o[3]){o[1]=s;o[2]=u;o[3]=d}}else near.push([t,s,u,d])}
  return near}
export const trailAt=(x,z)=>{let b=null;for(const e of scan(x,z))if(!b||e[3]<b[3])b=[...e];return b};
/* ---- city ---- */
export const BL=[];// blocks: usable area inside the kerb
for(let i=0;i<6;i++)for(let j=0;j<6;j++){const x=CITY.x0+i*CITY.pitch,z=CITY.z0+j*CITY.pitch,m=CITY.road/2;BL.push({i,j,x0:x+m,x1:x+CITY.pitch-m,z0:z+m,z1:z+CITY.pitch-m,kind:i===4&&j===2?'skate':i===3&&j===2?'park':i===3&&j===3?'plaza':'build'})}
const SK=BL.find(b=>b.kind==='skate'),PZ=BL.find(b=>b.kind==='plaza');
export const SKATE=SK,PLAZA=PZ;
function skate(x,z){const w=SK.x1-SK.x0,u=x-SK.x0-6,v=z-SK.z0-10,U=w-12,Vv=w-20;if(u<0||v<0||u>U||v>Vv)return 0;let y=0;
  const qp=(d,h,r)=>d<0?h:d>r?0:h*(1-Math.sqrt(Math.max(0,1-(1-d/r)**2)));y=Math.max(y,qp(u-3,2.4,3.4),qp(U-u-3,2.4,3.4));
  const c=v-13,a=Math.abs(u-U/2);if(Math.abs(c)<5)y=Math.max(y,1.15*sm(0,1,cl((8-a)/4.5,0,1)*1)); // fun box
  const k=v-31;if(Math.abs(k)<2.6){if(u>14&&u<20)y=Math.max(y,1.55*Math.pow((u-14)/6,1.6));if(u>27&&u<36)y=Math.max(y,1.45*(1-(u-27)/9))} // kicker and landing
  const m=v-43;if(Math.abs(m)<3&&u>10&&u<46)y=Math.max(y,.38*(1-Math.cos((u-10)/36*TAU*6))*.9);
  return y}
function plaza(x,z){const cx=(PZ.x0+PZ.x1)/2,cz=(PZ.z0+PZ.z1)/2,u=x-cx,v=z-cz,a=Math.abs(u);if(a>22||Math.abs(v)>20)return 0;const top=1.12;let y=0;
  if(Math.abs(v)<11)y=top;else if(v>=11&&v<15){y=a<7?Math.ceil((15-v)/4*7)/7*top-.16*0:0;if(a>=9&&a<13)y=top*(15-v)/4}else if(v<=-11&&v>-17&&a<6)y=top*(17+v)/6;if(a>20.5&&Math.abs(v)<11)y=0;return y}
export function block(x,z){const u=x-CITY.x0,v=z-CITY.z0;if(u<0||v<0||x>=CITY.x1||z>=CITY.z1)return null;return BL[(u/CITY.pitch|0)*6+(v/CITY.pitch|0)]}
export function cityY(x,z){const b=block(x,z);if(!b)return CITY.h;const d=Math.min(x-b.x0,b.x1-x,z-b.z0,b.z1-z);let y=CITY.h+.14*sm(-.02,.16,d);if(b.kind==='skate')y+=skate(x,z);else if(b.kind==='plaza')y+=plaza(x,z);return y}
export function H(x,z){const cd=cityD(x,z);if(cd<0)return cityY(x,z);
  let y=base(x,z);const o=cd>300&&!GRID.size?0:1;if(o)for(const[t,s,u,d]of scan(x,z)){const w=t.w,wt=1-sm(w,w+7.5,d);if(wt<=0)continue;const i=s|0,f=s-i;let ty=mix(t.y[i],t.y[i+1],f);if(!t.road)ty+=featAt(t,s)*(1-sm(w+.6,w+2.4,d));
    const c=mix(t.k[i],t.k[i+1],f);if(u*c<0&&!t.road)ty+=Math.min(1.05,Math.abs(c)*17)*sm(.7,w+1,d)*(1-sm(w+1.8,w+5,d)); // berms
    ty+=vn(x*1.4,z*1.4)*(t.road?.02:.035);y=mix(y,ty,wt*sm(0,5,cd))}
  return y}
export function masks(x,z){let tr=0,rd=0;if(cityD(x,z)>-1)for(const[t,,,d]of scan(x,z)){const m=1-sm(t.w*.68,t.w*1.35,d+vn(x*.9,z*.9)*.35);if(t.road)rd=Math.max(rd,m);else tr=Math.max(tr,m)}
  const l=Math.hypot(x-LAKE.x,z-LAKE.z),y=l<LAKE.r*1.7?base(x,z):99;const sand=1-sm(LAKE.y+.35,LAKE.y+1.3,y);return[Math.max(tr,rd),rd,sand]}
export const forest=(x,z)=>{const c=cityD(x,z);if(c<10)return 0;const l=Math.hypot(x-LAKE.x,z-LAKE.z);return sm(10,70,c)*sm(LAKE.r*1.12,LAKE.r*1.5,l)*cl(.62+vn(x*.011+40,z*.011)*.85+.25*Math.exp(-(((x-PEAK.x)**2+(z-PEAK.z)**2)/160000)),.04,1)*(1-.75*sm(26,8,Math.hypot(x-PEAK.x,z-PEAK.z)))};
/* ---- buildings: footprints used for drawing, collisions and the map ---- */
export const BUILD=[];
for(const b of BL)if(b.kind==='build'){const s=b.i*7+b.j*13,sw=4.2,X0=b.x0+sw,X1=b.x1-sw,Z0=b.z0+sw,Z1=b.z1-sw,core=1-Math.hypot(b.i-3,b.j-2.5)/4.4;let q=s*3.3;const r=()=>h1(q+=1.37);
  const rows=2,mid=(Z0+Z1)/2;for(let k=0;k<rows;k++){let x=X0;while(x<X1-9){let w=12+Math.floor(r()*4)*3;if(X1-x-w<11)w=X1-x;const gapy=r()<.13;if(!gapy){const dep=r()<.5?24:27,fl=Math.max(2,Math.round(2+r()*4+Math.max(0,core)*r()*14)),z0=k?Z1-dep:Z0,z1=k?Z1:Z0+dep;BUILD.push({x0:x,x1:x+w-.02,z0,z1,h:4+fl*3.2,fl,st:fl>9?(r()<.75?2:1):r()<.5?0:r()<.6?1:3,c:r(),f:k?1:-1})}x+=w+(r()<.25?3:0)}}}
const BG=new Map();for(const b of BUILD)for(let x=Math.floor((b.x0-2)/20);x<=Math.floor((b.x1+2)/20);x++)for(let z=Math.floor((b.z0-2)/20);z<=Math.floor((b.z1+2)/20);z++){const k=x*4096+z;(BG.get(k)||BG.set(k,[]).get(k)).push(b)}
export const buildingsNear=(x,z)=>BG.get(Math.floor(x/20)*4096+Math.floor(z/20))||[];
// push a circle out of the buildings: returns null or [x,z,nx,nz]
export function wall(x,z,r,y=0){for(const b of buildingsNear(x,z)){if(y>CITY.h+b.h)continue;const cx=cl(x,b.x0,b.x1),cz=cl(z,b.z0,b.z1);let dx=x-cx,dz=z-cz,d=Math.hypot(dx,dz);if(d>=r)continue;if(d<1e-4){const e=[x-b.x0,b.x1-x,z-b.z0,b.z1-z],i=e.indexOf(Math.min(...e));dx=i===0?-1:i===1?1:0;dz=i===2?-1:i===3?1:0;return[x+dx*(e[i]+r),z+dz*(e[i]+r),dx,dz]}dx/=d;dz/=d;return[cx+dx*r,cz+dz*r,dx,dz]}return null}
