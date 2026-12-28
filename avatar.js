// People: one rigged body, clothes and hair that fit it, and a face that moves.
import * as T from 'three';
const Q=2.2/32767,cl=(v,a,b)=>Math.max(a,Math.min(b,v)),damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
let D,BIN,tex;const geo=new Map(),mats=new Map();
const TA={i2:Int16Array,u2:Uint16Array,u1:Uint8Array,u4:Uint32Array};
const arr=([o,n,t])=>new TA[t](BIN,o,n);
export function initPeople(buf,textures){const v=new DataView(buf),jl=v.getUint32(12,true);D=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,jl))).extras;BIN=buf.slice(28+jl);tex=textures}
export const OUTFITS={ride:'Race kit',suit:'Business suit',jacket:'Jacket and jeans',tee:'T-shirt',white:'White shirt',shirt:'Striped shirt',work:'Work overalls'};
export const HAIR={none:'Bald',short01:'Short',short02:'Side part',short03:'Messy',short04:'Fade',afro01:'Afro',bob01:'Bob',bob02:'Sleek bob',long01:'Long',ponytail01:'Ponytail'};
// build geometry for a mesh and body type; normals are welded across texture seams
function geom(n,sex,triKey,lo){const key=n+sex+(triKey||'')+(lo?'~':'');if(geo.has(key))return geo.get(key);const e=D.meshes[n],g=new T.BufferGeometry(),q=arr(e.pos[sex]),p=new Float32Array(q.length);for(let i=0;i<q.length;i++)p[i]=q[i]*Q;
  const tri=arr(triKey?(lo?D.bodyLo:D.bodyTri)[triKey]:lo&&e.lo||e.tri),full=arr(e.tri),weld=arr(e.weld),N=new Float32Array(65536*3),nn=new Float32Array(p.length);
  for(let i=0;i<full.length;i+=3){const a=full[i],b=full[i+1],c=full[i+2],ux=p[b*3]-p[a*3],uy=p[b*3+1]-p[a*3+1],uz=p[b*3+2]-p[a*3+2],vx=p[c*3]-p[a*3],vy=p[c*3+1]-p[a*3+1],vz=p[c*3+2]-p[a*3+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;for(const k of[a,b,c]){const w=weld[k]*3;N[w]+=x;N[w+1]+=y;N[w+2]+=z}}
  for(let i=0;i<weld.length;i++){const w=weld[i]*3,l=Math.hypot(N[w],N[w+1],N[w+2])||1;nn[i*3]=N[w]/l;nn[i*3+1]=N[w+1]/l;nn[i*3+2]=N[w+2]/l}
  g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(nn,3));g.setAttribute('uv',new T.BufferAttribute(arr(e.uv),2,true));g.setAttribute('skinIndex',new T.BufferAttribute(arr(e.j),4));g.setAttribute('skinWeight',new T.BufferAttribute(arr(e.w),4,true));g.setAttribute('rest',new T.BufferAttribute(p,3));g.setIndex(new T.BufferAttribute(tri,1));
  geo.set(key,g);return g}
function withMorphs(n,g){if(g.morphAttributes.position||!D.meshes[n].m)return g;const c=g.attributes.position.count,o=[];for(const m of D.morphs){const a=new Float32Array(c*3),e=D.meshes[n].m[m];if(e){const ix=arr(e[0]),d=arr(e[1]);for(let i=0;i<ix.length;i++)for(let k=0;k<3;k++)a[ix[i]*3+k]=d[i*3+k]/32767*.05}o.push(new T.BufferAttribute(a,3))}g.morphAttributes.position=o;g.morphTargetsRelative=true;return g}
const bottoms={tee:'step(rv.y,.572)',white:'step(rv.y,.572)',ride:'step(rv.y,.55)',shirt:'step(.41,rv.y)*step(rv.x,.0)',jacket:'0.',work:'0.',suit:'0.'};
function clothMat(k,o){const m=new T.MeshStandardMaterial({map:tex['c_'+k],roughness:k==='suit'?.72:.86,side:T.DoubleSide,envMapIntensity:.7});if(tex[`c_${k}_n`])m.normalMap=tex[`c_${k}_n`];
  const top=new T.Color(o.tint?o.top||'#fff':'#fff'),bot=new T.Color(o.bottom||'#222'),acc=new T.Color(o.accent||'#fff');const H=o.sex==='f'?1.605:1.748;
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{cT:{value:top},cB:{value:bot},cA:{value:acc}});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 rest;varying vec3 rp;varying vec2 rv;').replace('#include <begin_vertex>','#include <begin_vertex>\nrp=rest/'+H.toFixed(3)+';rv=uv;');
    if(o.cut)s.uniforms.hh=hideHead;s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 rp;varying vec2 rv;uniform vec3 cT,cB,cA;'+(o.cut?'uniform float hh;':'')).replace('void main() {','void main() {\n'+(o.cut?`vec3 ry=rp*${H.toFixed(3)};if(hh>.5&&${o.cut})discard;`:'')).replace('#include <map_fragment>',k==='ride'?`#include <map_fragment>
      float bt=step(rv.y,.58);float lum=clamp(dot(diffuseColor.rgb,vec3(.33))*3.2,.75,1.1);
      float ax=abs(rp.x),sl=rp.y-.70-rp.x*.38;
      vec3 j=cT;j=mix(j,cA,smoothstep(.0,.002,sl)*smoothstep(.034,.032,sl));j=mix(j,vec3(.025),smoothstep(.0,.002,sl-.042)*smoothstep(.016,.014,sl-.042));
      j=mix(j,vec3(.03),smoothstep(.796,.799,rp.y)*step(ax,.115));j=mix(j,vec3(.03),smoothstep(.215,.218,ax));j=mix(j,cA,smoothstep(.198,.2,ax)*smoothstep(.215,.213,ax));
      vec3 q=cB;float kn=smoothstep(.036,.032,abs(rp.y-.285));q=mix(q,vec3(.02),kn*step(.0,rp.z));q=mix(q,cA,smoothstep(.007,.005,abs(rp.y-.36+ax*.6)));q=mix(q,cT,smoothstep(.012,.010,abs(rp.y-.39+ax*.6-.006))*.9);
      diffuseColor.rgb=mix(j*lum,q*lum,bt);`:k==='suit'?`#include <map_fragment>
      float lm=dot(diffuseColor.rgb,vec3(.33)),fab=smoothstep(.16,.09,lm);diffuseColor.rgb=mix(diffuseColor.rgb,cT*(.35+lm*22.),fab*step(rv.x,.98));`:`#include <map_fragment>
      ${o.tint?`float bt=${bottoms[k]};float lm=dot(diffuseColor.rgb,vec3(.33));diffuseColor.rgb=mix(cT*clamp(lm*${k==='white'?'1.5':k==='jacket'?'7.':'7.5'},.3,1.25),diffuseColor.rgb,bt);`:''}`)};
  m.customProgramCacheKey=()=>k+(o.tint?1:0)+o.sex+(o.cut?1:0);return m}
export const MORPHS=()=>D.morphs;
export const DEFAULT={sex:'m',skin:'light',eyes:'brown',hair:'short02',hairColor:'#3a2618',beard:false,outfit:'ride',top:'#c8201a',bottom:'#1c1f26',accent:'#f2f2ee',shoes:'5',helmet:'#e6e6e6'};
export class Avatar{
  constructor(look,opt={}){this.opt=opt;this.root=new T.Group();this.m={};this.face={};this.cur={};this.t=Math.random()*9;this.nextBlink=1;this.blink=0;this.gaze=new T.Vector2();this.gz=new T.Vector2();this.gt=0;this.set({...DEFAULT,...look})}
  set(look){this.fp=undefined;const L=this.look=look;for(const k in this.m)this.m[k].removeFromParent();this.m={};
    if(this.sex!==L.sex){this.sex=L.sex;this.bones?.[0].removeFromParent();const R=D.rest[L.sex];this.B={};this.bones=D.bones.map((n,i)=>{const b=new T.Bone();b.name=n;const p=R[i],q=D.parent[i]<0?[0,0,0]:R[D.parent[i]];b.position.set(p[0]-q[0],p[1]-q[1],p[2]-q[2]);this.B[n]=b;return b});this.bones.forEach((b,i)=>D.parent[i]<0?this.root.add(b):this.bones[D.parent[i]].add(b));this.hipRest=this.bones[0].position.clone();
      this.skel=new T.Skeleton(this.bones,R.map(p=>new T.Matrix4().makeTranslation(-p[0],-p[1],-p[2])));this.R=R}
    const add=(n,mat,tri,mo)=>{let g=geom(n,L.sex,tri,this.opt.simple);if(mo&&!this.opt.simple)withMorphs(n,g);const m=new T.SkinnedMesh(g,mat);m.bind(this.skel,new T.Matrix4());m.frustumCulled=false;m.castShadow=!/brow|lash|teeth|tongue|eyes/.test(n);m.receiveShadow=true;this.root.add(m);this.m[n]=m;return m};
    const mm=(k,f)=>{if(!mats.has(k))mats.set(k,f());return mats.get(k)};
    const sk=`skin_${L.sex}_${L.skin}`,hero=this.opt.hero?1:0,at=n=>this.R[D.bones.indexOf(n)],shX=Math.abs(at('LeftArm')[0]),cut=`ry.y>${(at('Hips')[1]+.02).toFixed(3)}&&abs(ry.x)<${(shX-.005).toFixed(3)}`;add('body',mm(sk+(this.opt.simple?'n':'')+hero,()=>{const m=new T.MeshPhysicalMaterial({map:tex[sk],roughness:.52,sheen:.35,sheenRoughness:.5,sheenColor:new T.Color('#ff9a7a'),specularIntensity:.55,envMapIntensity:.8});if(hero)m.onBeforeCompile=s=>{if(hero)s.uniforms.hh=hideHead;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 rest;varying vec3 ry;').replace('#include <begin_vertex>','#include <begin_vertex>\nry=rest;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float hh;varying vec3 ry;').replace('#include <map_fragment>',`if(hh>.5&&${cut})discard;\n#include <map_fragment>`)};m.customProgramCacheKey=()=>'sk'+L.sex+hero;return m}),L.outfit,1);
    const ck=JSON.stringify([L.outfit,L.top,L.bottom,L.accent,L.sex]);add(L.outfit,mm(ck+hero,()=>clothMat(L.outfit,{...L,tint:L.top!=='orig',cut:hero?cut:''})));
    const sh=L.outfit==='suit'?'3':L.shoes;add('shoe'+sh,mm('s'+sh,()=>new T.MeshStandardMaterial({map:tex['shoe'+sh],roughness:.6})));
    if(!this.opt.simple){add('eyes',mm('e'+L.eyes,()=>new T.MeshPhysicalMaterial({map:tex['eye_'+L.eyes],alphaTest:.5,roughness:.12,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.2})));
      add('teeth',mm('teeth',()=>new T.MeshStandardMaterial({map:tex.teeth,roughness:.35,color:'#e8e2da'})),0,1);add('tongue',mm('tong',()=>new T.MeshStandardMaterial({color:'#a8403f',roughness:.45})),0,1);
      add('lash',mm('lash',()=>new T.MeshStandardMaterial({map:tex.lash,color:'#1a1210',alphaTest:.5,side:T.DoubleSide})),0,1);this.eyeSetup()}
    const hm=(t,c)=>()=>{const m=new T.MeshStandardMaterial({map:tex[t],alphaTest:.38,side:T.DoubleSide,roughness:.48,envMapIntensity:.8});const col=new T.Color(c);m.onBeforeCompile=s=>{s.uniforms.hc={value:col};s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 hc;').replace('#include <map_fragment>','#include <map_fragment>\nfloat hl=dot(diffuseColor.rgb,vec3(.33));diffuseColor.rgb=hc*(.45+pow(hl,.55)*1.9);')};return m};
    add('brow',mm('b'+L.hairColor,()=>new T.MeshStandardMaterial({map:tex.brow,color:new T.Color(L.hairColor).multiplyScalar(.9),transparent:true,depthWrite:false,alphaTest:.05,side:T.DoubleSide})),0,1);
    if(L.hair!=='none')this.hairM=add('hair_'+L.hair,mm('h'+L.hair+L.hairColor,hm('hair_'+L.hair,L.hairColor)));else this.hairM=null;
    if(L.beard&&L.sex==='m')add('beard',mm('bd'+L.hairColor,hm('beard',L.hairColor)),0,1);
    this.hat(this.helmetOn)}
  firstPerson(on){if(this.fp===on)return;this.fp=on;hideHead.value=on?1:0;for(const k in this.m)if(/brow|lash|teeth|tongue|eyes|beard/.test(k))this.m[k].visible=!on;if(this.hairM)this.hairM.visible=!on&&(!this.helmetOn||/long|pony/.test(this.look.hair))}
  hat(on){this.helmetOn=on;if(this.hairM)this.hairM.visible=!on||this.look.hair==='long01'||this.look.hair==='ponytail01'}
  eyeSetup(){ // turn the two eyeballs with their own centres
    const m=this.m.eyes,g=geom('eyes',this.look.sex);if(!g.userData.c){const p=g.attributes.position,a=new Float32Array(p.count*3),c=[[0,0,0,0],[0,0,0,0]];for(let i=0;i<p.count;i++){const k=p.getX(i)>0?1:0;c[k][0]+=p.getX(i);c[k][1]+=p.getY(i);c[k][2]+=p.getZ(i);c[k][3]++}for(const q of c)for(let j=0;j<3;j++)q[j]/=q[3];for(let i=0;i<p.count;i++)a.set(c[p.getX(i)>0?1:0].slice(0,3),i*3);g.setAttribute('ec',new T.BufferAttribute(a,3));g.userData.c=c}
    this.gu={value:this.gz};const gu=this.gu;m.material=m.material.clone();m.material.onBeforeCompile=s=>{s.uniforms.gz=gu;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 ec;uniform vec2 gz;').replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nmat3 ry=mat3(cos(gz.x),0.,-sin(gz.x),0.,1.,0.,sin(gz.x),0.,cos(gz.x)),rx=mat3(1.,0.,0.,0.,cos(gz.y),-sin(gz.y),0.,sin(gz.y),cos(gz.y));objectNormal=ry*rx*objectNormal;').replace('#include <begin_vertex>','vec3 transformed=ry*rx*(position-ec)+ec;')}}
  // expression: any mix of the face shapes; blinking, small eye movements and breathing run by themselves
  update(dt,look){if(this.opt.simple)return;this.t+=dt;const f=this.face,c=this.cur;this.nextBlink-=dt;if(this.nextBlink<0){this.blink=1;this.nextBlink=1.6+Math.random()*3.8}this.blink=Math.max(0,this.blink-dt*6.5);const b=Math.sin(Math.min(1,this.blink)*Math.PI);
    this.gt-=dt;if(this.gt<0){this.gt=.5+Math.random()*1.9;this.gaze.set((Math.random()-.5)*.42,(Math.random()-.5)*.16)}const tg=look||this.gaze;this.gz.x=damp(this.gz.x,cl(tg.x,-.5,.5),22,dt);this.gz.y=damp(this.gz.y,cl(tg.y,-.3,.3),22,dt);
    const idle={smile:.1+.08*Math.sin(this.t*.4),browUp:Math.max(0,Math.sin(this.t*.53))*.18,part:Math.max(0,Math.sin(this.t*.9))*.08};
    D.morphs.forEach((n,i)=>{let v=(f[n]??0)+(idle[n]||0);c[n]=damp(c[n]||0,v,10,dt);let o=c[n];if(n==='blinkL'||n==='blinkR')o=Math.max(o,b);for(const k in this.m){const q=this.m[k].morphTargetInfluences;if(q)q[i]=o}})}
}
const hideHead={value:0};
export const FACES={calm:{},happy:{smile:.85,grin:.3,squint:.08,browUp:.3,part:.2},focus:{browDown:.5,squint:.25,pucker:.15},scared:{wide:.9,browUp:1,open:.65,frown:.2},pain:{squint:.9,blinkL:.55,blinkR:.55,browDown:1,grin:.8,sneer:.7,open:.25},shout:{open:.9,grin:.6,browUp:.5,wide:.4},tired:{part:.5,open:.22,browUp:.3,frown:.3},wow:{open:.5,pucker:.35,browUp:1,wide:.7}};
