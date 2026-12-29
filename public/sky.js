// 조종석 창밖 풍경. WebGL 셰이더 하나로 그린다.
// 바다: Gerstner 방향파 + Fresnel 반사 + 달빛 specular. 안개: domain-warped fBm + 거리 감쇠. 불빛: bloom 흉내.
import { CONFIG, FLIGHT } from './config.js';
import { newFlight, nudge, settle, stepFlight } from './flight.js';

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime, uRoll, uProg, uFog, uAlarm; uniform vec3 uSway; uniform vec4 uT[8];
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
const vec3 MOON=vec3(.36,.115,.92);
vec3 sky(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(vec3(.17,.20,.27),vec3(.018,.030,.065),pow(h,.42));
  float m=max(dot(d,normalize(MOON)),0.);
  c+=vec3(.75,.80,.90)*(smoothstep(.9990,.9994,m)+.16*pow(m,220.)+.10*pow(m,18.));
  return c;
}
float stars(vec3 d){ vec2 q=d.xy/d.z*46.; vec2 g=floor(q); float r=hash(g); vec2 o=vec2(hash(g+7.),hash(g+13.))*.7+.15; return step(.90,r)*smoothstep(.10,.0,length(fract(q)-o))*(.4+.6*hash(g+3.))*(.8+.2*sin(uTime*2.+r*90.)); }
vec2 wave(vec2 p,float fade){ // 네 방향으로 흐르는 파도의 기울기
  vec2 n=vec2(0.); float t=uTime;
  vec2 d; float k,a;
  d=vec2(.28,.96); k=.55; a=.050; n+=d*a*cos(dot(d,p)*k-t*1.1);
  d=vec2(-.62,.78); k=.95; a=.042; n+=d*a*cos(dot(d,p)*k-t*1.5);
  d=vec2(.86,.51); k=1.7; a=.036; n+=d*a*cos(dot(d,p)*k-t*2.1);
  d=vec2(-.2,.98); k=3.1; a=.030; n+=d*a*cos(dot(d,p)*k-t*2.9);
  n+=(vec2(noise(p*2.3+t*.6),noise(p*2.3-t*.5+9.))-.5)*.16;
  return n*fade;
}
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.x; // 가로가 -1..1
  float s=sin(uRoll),c=cos(uRoll); p=mat2(c,s,-s,c)*p;
  p+=uSway.xy;
  vec3 rd=normalize(vec3(p.x*.62,p.y*.62-.035,1.));
  float alt=mix(15.,3.0,uProg)*(1.+uSway.z), D=mix(330.,16.,pow(uProg,.75)), len=mix(120.,150.,uProg), W=5.2;
  float dens=uFog*mix(.0100,.0016,uProg);
  vec3 col; float t=2000.;
  vec3 lamp=vec3(1.,.72,.36);
  if(rd.y<0.){
    t=alt/-rd.y; vec2 w=rd.xz*t; vec2 z=vec2(w.x,w.y+uTime*(1.-uProg)*3.);
    vec2 n=wave(z*.55,1./(1.+t*.012)); vec3 N=normalize(vec3(-n.x,1.,-n.y));
    vec3 R=reflect(rd,N); R.y=abs(R.y);
    float F=.02+.98*pow(1.-max(dot(-rd,N),0.),5.);
    col=mix(vec3(.010,.028,.042),sky(R),clamp(F,0.,.85));
    col+=vec3(.95,.93,.82)*pow(max(dot(R,normalize(MOON)),0.),150.)*1.1;
    col+=lamp*.55*exp(-abs(w.x+n.x*30.)*.16)*smoothstep(D-70.,D,w.y)*step(w.y,D)*(.35+2.2*max(n.y+.06,0.)*5.);
    // 섬과 활주로
    float edge=(noise(w*.05+3.)-.5)*16.+(noise(w*.22)-.5)*4.;
    float in1=1.-smoothstep(-1.5,1.5,length(vec2(w.x*.9,(w.y-D-len*.5)*.62))-len*.44+edge);
    vec3 land=mix(vec3(.030,.045,.040),vec3(.050,.066,.052),noise(w*.6));
    float rw=(1.-smoothstep(W,W+.25,abs(w.x)))*step(D,w.y)*step(w.y,D+len);
    float aa=1.+t*.02;
    vec3 tar=vec3(.055,.060,.068)*(.85+.3*noise(w*2.));
    tar+=vec3(.42)*(1.-smoothstep(.13,.13+.05*aa,abs(w.x)))*step(.45,fract((w.y-D)*.09));
    tar+=vec3(.42)*step(.35,fract(w.x*.8))*step(abs(w.x),W*.86)*step(D+1.5,w.y)*step(w.y,D+7.);
    col=mix(col,mix(land,tar,rw),max(in1,rw));
  } else {
    col=sky(rd)+vec3(.85,.9,1.)*stars(rd);
    float dd=D+len*.72,x=rd.x/rd.z*dd,y=alt+rd.y/rd.z*dd; // 섬 능선. 멀리서 보면 웅크린 고양이
    float h=15.*exp(-pow((x+26.)/24.,2.))+7.*(noise(vec2(x*.09,2.))-.3)*exp(-pow(x/52.,2.));
    h=max(h,12.*exp(-pow((x-24.)/10.,2.))+max(0.,7.-abs(x-18.)*2.)+max(0.,7.-abs(x-30.)*2.));
    h=max(h,0.)*(1.-smoothstep(44.,60.,abs(x)));
    if(y<h) { col=vec3(.026,.040,.042)+.02*noise(vec2(x,y)*.7); t=dd; }
    float cl=fbm(rd.xy/rd.z*vec2(3.,8.)+vec2(uTime*.012,0.)+fbm(rd.xy*6.)*.8);
    if(t>1999.) col=mix(col,vec3(.13,.155,.20),smoothstep(.45,.85,cl)*.65);
  }
  // 안개
  float low=exp(-max(rd.y,0.)*mix(7.,16.,uProg));
  float f=(1.-exp(-min(t,420.)*dens))*low;
  vec2 q=rd.xy/rd.z*vec2(2.2,5.); vec2 wq=vec2(fbm(q+uTime*.05),fbm(q+vec2(5.2,1.3)-uTime*.04));
  float mist=fbm(q+wq*2.2+vec2(uTime*.07,uTime*.02));
  float band=exp(-abs(rd.y+.02)*mix(5.,14.,uProg));
  f=clamp(f*(.55+.9*mist)+uFog*mix(.62,.10,uProg)*band*smoothstep(.25,.75,mist),0.,.97);
  vec3 fogc=mix(vec3(.20,.235,.29),vec3(.34,.37,.42),mist)+vec3(.12,.13,.15)*pow(max(dot(rd,normalize(MOON)),0.),8.);
  fogc+=lamp*.30*exp(-length((rd.xy/rd.z-vec2(0.,-alt/D))*vec2(1.,1.7))*9.)*mix(.6,.35,uProg);
  col=mix(col,fogc*.72,f);
  // 활주로 불빛
  vec3 L=vec3(0.); float px=1.6/uRes.x;
  for(int i=0;i<13;i++) for(int k=0;k<2;k++){
    float zz=D+float(i)*len/12.; vec2 g=vec2((k==0?-W:W)/zz,-alt/zz); vec2 e=rd.xy/rd.z-g;
    float r=dot(e,e), size=.0000026+.0009/(zz*zz)*.4+px*px*.25;
    vec3 tint=i==0?vec3(.25,1.,.45):i>10?vec3(1.,.28,.18):lamp;
    L+=tint*(size/(r+size*.35))*exp(-zz*dens*.55)*.55;
  }
  for(int i=1;i<8;i++){ float zz=D-float(i)*mix(6.,1.6,uProg); if(zz<2.) continue; vec2 e=rd.xy/rd.z-vec2(0.,-alt/zz); // 진입등이 활주로 쪽으로 달린다
    float run=.45+1.5*smoothstep(.75,1.,fract(uTime*.9+float(i)*.14)); float size=.0000022+px*px*.25; L+=vec3(.85,.92,1.)*run*(size/(dot(e,e)+size*.35))*exp(-zz*dens*.55)*.4; }
  // 다른 비행기의 항법등: 왼쪽 빨강, 오른쪽 초록, 흰 섬광
  for(int i=0;i<8;i++){ vec4 a=uT[i]; if(a.w<.01) continue; vec2 g=a.xy/a.z; float sp=.55/a.z; vec2 e=rd.xy/rd.z;
    float size=.000012/(1.+a.z*.08)+px*px*.3, fade=a.w*exp(-a.z*.012);
    vec2 u=(e-g)/sp; float body=(1.-smoothstep(.055,.085,abs(u.y+.03*abs(u.x))))*step(abs(u.x),1.)+(1.-smoothstep(.15,.19,length(u)))+(1.-smoothstep(.03,.06,abs(u.x)))*step(0.,u.y)*step(u.y,.42);
    col=mix(col,vec3(.022,.028,.036),clamp(body,0.,1.)*.92*fade);
    vec2 A=e-g+vec2(sp,0.),B=e-g-vec2(sp,0.),S=e-g-vec2(0.,sp*.42);
    float bl=.12+2.6*step(.88,fract(uTime*.8+float(i)*.37));
    L+=fade*(vec3(1.,.14,.10)*size/(dot(A,A)+size*.4)+vec3(.12,1.,.42)*size/(dot(B,B)+size*.4)+vec3(1.)*bl*size/(dot(S,S)+size*.4))*.8; }
  col+=L;
  col+=vec3(.5,.03,.02)*uAlarm*(.35+.25*sin(uTime*7.))*smoothstep(.2,1.3,length(p));
  col=1.-exp(-col*2.05); col=pow(col,vec3(.86));
  col*=1.-.25*dot(p,p)*.6; col+=(hash(gl_FragCoord.xy+fract(uTime))-.5)*.014;
  gl_FragColor=vec4(col,1.);
}`;
const canvas = document.createElement('canvas');
canvas.className = 'sky'; canvas.setAttribute('aria-hidden', 'true');
const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const flight = newFlight();
let onSway = () => {}, was = null;
const want = { prog: 0, fog: 1, alarm: 0 }, cur = { ...want };
let loc, traffic = [], shown = [], prev = 0, scale = 1, slow = 0, queued = false;

function setup() {
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, make(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }')); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'a'), 2, gl.FLOAT, false, 0, 0);
  loc = Object.fromEntries(['uRes', 'uTime', 'uRoll', 'uProg', 'uFog', 'uAlarm', 'uSway', 'uT'].map(n => [n, gl.getUniformLocation(pr, n)]));
}
function draw(ms) {
  queued = false;
  if (!canvas.isConnected || document.hidden) return;
  if (!still) plan();
  const dt = Math.min(.1, (ms - prev) / 1000);
  if (!still && ms - prev < 30) return; // 초당 30장이면 충분하다
  if (!still) { slow = slow * .9 + (ms - prev > 60 ? 1 : 0) * .1; if (slow > .6 && scale > .5) { scale *= .8; slow = 0; } } // 느린 폰에서는 해상도를 낮춘다
  prev = ms;
  const k = still ? 1 : 1 - Math.exp(-dt * 1.7);
  for (const n in want) cur[n] += (want[n] - cur[n]) * k;
  shown = shown.filter(a => a.on > .02 || a.live);
  for (const a of shown) { a.z += (a.to - a.z) * k; a.on += ((a.live ? 1 : 0) - a.on) * k; }
  if (still) settle(flight); else stepFlight(flight, dt);
  onSway(flight.roll.x / FLIGHT.tilt); // 자세계도 창밖과 함께 움직인다
  if (!loc) return;
  const r = canvas.getBoundingClientRect(), q = Math.min(devicePixelRatio || 1, 1.5) * scale, w = Math.max(2, Math.round(r.width * q)), h = Math.max(2, Math.round(r.height * q));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0, 0, w, h);
  gl.uniform2f(loc.uRes, w, h); gl.uniform1f(loc.uTime, still ? 12 : ms / 1000 % 3600); gl.uniform1f(loc.uRoll, flight.roll.x); gl.uniform3f(loc.uSway, flight.yaw.x, flight.pitch.x, flight.heave.x); gl.uniform1f(loc.uProg, cur.prog); gl.uniform1f(loc.uFog, cur.fog); gl.uniform1f(loc.uAlarm, cur.alarm);
  const t = new Float32Array(32); shown.slice(0, 8).forEach((a, i) => t.set([a.x * a.z, a.y * a.z, a.z, a.on], i * 4));
  gl.uniform4fv(loc.uT, t); gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function plan() { if (!queued) { queued = true; requestAnimationFrame(draw); } }
if (gl) {
  try { setup(); } catch (e) { console.warn(e); }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); loc = null; });
  canvas.addEventListener('webglcontextrestored', () => { setup(); plan(); });
  document.addEventListener('visibilitychange', plan); addEventListener('resize', plan);
}
// 게임 상태를 풍경의 목표값으로 옮긴다
export function setSky({ pos = 0, tilt = 0, planes = [], fog = 1, alarm = 0, runway = 6, gears = 0, flaps = 0, landed = false, live = false }) {
  Object.assign(want, { prog: pos / runway, fog, alarm });
  flight.target = -tilt * FLIGHT.tilt;
  flight.calm = landed ? FLIGHT.ground : Math.abs(tilt) === CONFIG.tiltCrash - 1 ? FLIGHT.danger : 1;
  if (live && was) { // 방금 달라진 일에 맞춰 기체가 출렁인다
    if (pos > was.pos) nudge(flight, 'forward');
    if (gears > was.gears) nudge(flight, 'gear');
    if (flaps > was.flaps) nudge(flight, 'flap');
    if (landed && !was.landed) nudge(flight, 'touchdown');
    if (alarm && !was.alarm) nudge(flight, 'crash');
  }
  was = live ? { pos, gears, flaps, landed, alarm } : null;
  const list = planes.flatMap((n, i) => i < pos ? [] : Array.from({ length: n }, (_, j) => ({ id: i * 10 + j, to: 2.4 + (i - pos) * 5, x: [-.24, .27, -.10, .20, -.30, .12, -.18][i] + (j ? .22 * (i % 2 ? -1 : 1) : 0), y: .015 + (i * 7 % 4) * .02 + j * .035 })));
  for (const a of shown) a.live = false;
  for (const a of list) { const o = shown.find(b => b.id === a.id); if (o) Object.assign(o, { to: a.to, live: true }); else shown.push({ ...a, z: a.to, on: 0, live: true }); }
  plan();
}
export const watchSway = fn => { onSway = fn; };
export function mountSky(host) { if (host && canvas.parentNode !== host) host.prepend(canvas); plan(); }
