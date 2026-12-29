// 조종석 창밖 풍경. WebGL 셰이더 하나로 그린다.
// 비행기: raymarched SDF + smooth union + rim light. 달: maria(어두운 바다), 크레이터, terminator, limb darkening.
// 섬: heightfield raymarching + ridged multifractal, 경사에 따른 재질(slope-based material), 해안 포말(shoreline foam).
// 바다: Gerstner 방향파 + Fresnel 반사 + 달빛 specular. 안개: domain-warped fBm + 거리 감쇠. 불빛: bloom 흉내.
import { CONFIG, FLIGHT } from './config.js';
import { newFlight, nudge, settle, stepFlight } from './flight.js';

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime, uRoll, uProg, uFog, uAlarm; uniform vec3 uSway; uniform vec4 uT[8];
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
const float MR=.066; // 달의 크기
const vec3 MOON=vec3(.35,.078,.92);
vec3 sky(vec3 d){ // 달 원반은 따로 그린다
  float h=max(d.y,0.);
  vec3 c=mix(vec3(.17,.20,.27),vec3(.018,.030,.065),pow(h,.42));
  float m=max(dot(d,normalize(MOON)),0.);
  c+=vec3(.75,.80,.90)*(.14*pow(m,160.)+.10*pow(m,18.));
  return c;
}
// 달 표면. u는 원반 위의 위치(-1..1)
float sea(vec2 u,vec2 c,vec2 r,float w){ return 1.-smoothstep(.40,1.28,length((u-c)/r)+w); }
float crater(vec2 u,float k,float lim){ // 가장자리가 밝고 안쪽이 어두운 구덩이
  vec2 q=u*k,g=floor(q); float s=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=g+vec2(float(x),float(y)); if(hash(c+k)<lim) continue;
    vec2 e=q-c-.2-.6*vec2(hash(c+1.7),hash(c+4.3)); float r=.16+.24*hash(c+8.1),l=length(e)/r;
    s+=(smoothstep(1.25,1.,l)*smoothstep(.72,1.,l)*.9-smoothstep(.95,.2,l)*.45)+smoothstep(1.,.5,l)*dot(e/r,vec2(-.75,-.35))*.55; }
  return s;
}
vec3 moonFace(vec2 u){
  float r2=dot(u,u); vec3 n=vec3(u,sqrt(max(0.,1.-r2))); vec2 b=u/(.55+.45*n.z); // 가장자리로 갈수록 무늬가 눌린다
  float w=(fbm(b*3.2+3.)-.47)*1.7+(fbm(b*11.)-.47)*.7;
  float m=max(sea(b,vec2(-.30,.42),vec2(.38,.33),w),sea(b,vec2(.22,.36),vec2(.23,.21),w));
  m=max(m,sea(b,vec2(.40,.10),vec2(.29,.24),w)); m=max(m,sea(b,vec2(-.66,.10),vec2(.32,.56),w)*.9);
  m=max(m,sea(b,vec2(.80,.30),vec2(.13,.17),w*.6)); m=max(m,sea(b,vec2(.62,-.16),vec2(.19,.23),w)*.85);
  m=max(m,sea(b,vec2(-.20,-.26),vec2(.31,.23),w)*.85); m=max(m,sea(b,vec2(-.56,-.38),vec2(.16,.16),w)*.9);
  float a=mix(.90,.30,m)+(fbm(b*8.)-.47)*.34+(noise(b*34.)-.5)*.07;
  a+=crater(b,4.3,.62)*.20*(1.-m*.5)+crater(b+3.1,9.,.45)*.17*(1.-m*.5)+crater(b+7.7,19.,.40)*.10;
  vec2 t=b-vec2(-.12,-.72); float tl=length(t),ang=atan(t.y,t.x); // 광조가 뻗는 큰 크레이터
  a+=smoothstep(.09,.06,tl)*.22-smoothstep(.045,.02,tl)*.25+pow(noise(vec2(ang*5.,2.)),3.)*exp(-tl*2.6)*.55*smoothstep(.05,.12,tl);
  float lit=smoothstep(-.10,.42,dot(n,normalize(vec3(.62,.20,.62)))); // 살짝 이지러진 달. 경계는 부드럽게
  return vec3(1.,.965,.89)*max(a,.05)*(lit*(.72+.28*n.z)+.018);
}
// 여객기 SDF. 날개 반 길이가 1, z가 앞쪽
float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float slab(vec3 q,vec3 h){ vec3 e=abs(q)-h; return length(max(e,0.))+min(max(e.x,max(e.y,e.z)),0.); }
float craft(vec3 p){
  float ax=abs(p.x),k=clamp(ax,0.,1.);
  float back=smoothstep(-.30,-1.02,p.z),front=smoothstep(.55,.98,p.z);
  float r=.112*(1.-.80*back)*sqrt(max(.02,1.-front*front));
  float d=max(length(vec2(p.x,p.y-.065*back))-r,abs(p.z+.03)-1.)*.85;
  float wy=-.045+.075*k+.05*k*k; // 상반각과 날개 휨
  float w=slab(vec3(max(ax-.5,-.5)*1.,p.y-wy,p.z-.16+.50*k),vec3(.5,.020*(1.-.72*k),mix(.23,.055,k)))-.006;
  d=smin(d,w*.72,.055);
  float tipz=p.z+.40+(p.y-.08)*.6; d=min(d,(slab(vec3(ax-1.-(p.y-.08)*.22,p.y-.145,tipz),vec3(.006,.075,.045))-.005)*.8); // 윙렛
  float h=clamp((ax)/.38,0.,1.);
  d=smin(d,(slab(vec3(max(ax-.19,-.19),p.y-.085-.03*h,p.z+.80+.18*h),vec3(.19,.009,mix(.105,.045,h)))-.004)*.75,.025);
  float v=clamp((p.y-.07)/.36,0.,1.);
  d=smin(d,(slab(vec3(p.x,p.y-.25,p.z+.74+.24*v),vec3(.010,.18,mix(.150,.065,v)))-.004)*.72,.03);
  vec3 e=vec3(ax-.36,p.y+.105,p.z-.20); float er=.066-.016*smoothstep(.02,-.17,e.z);
  float eng=max(length(e.xy)-er,abs(e.z)-.17); eng=max(eng,-max(length(e.xy)-er+.013,-e.z-.11)); // 속이 빈 엔진
  d=min(d,eng*.85); d=min(d,slab(vec3(ax-.36,p.y+.045,p.z-.13),vec3(.007,.035,.11))*.8);
  return d;
}
// 섬 지형. 좌표는 (가로, 활주로 입구에서의 거리)
float ridge(vec2 p){ float a=.5,s=0.,w=1.; for(int i=0;i<3;i++){ float n=1.-abs(noise(p)*2.-1.); n*=n*w; w=clamp(n*1.8,0.,1.); s+=a*n; p=mat2(1.7,1.1,-1.1,1.7)*p+3.7; a*=.5; } return s*1.25; }
vec4 islet(float i){ // 가로, 거리, 반지름, 높이. 진입로(가운데)는 비워 둔다
  if(i<1.5) return vec4(-29.,-52.,11.,7.5); if(i<2.5) return vec4(45.,-34.,14.,11.); if(i<3.5) return vec4(-25.,-152.,9.,8.);
  if(i<4.5) return vec4(33.,-196.,11.,10.); if(i<5.5) return vec4(-92.,8.,24.,17.); if(i<6.5) return vec4(27.,-88.,5.,7.); return vec4(104.,46.,26.,19.);
}
float coast(vec2 p,vec4 k){ return length(p-k.xy)/k.z+(noise(p*.21+k.xy)-.5)*.5+(noise(p*.75)-.5)*.16; } // 1이 물가
// y는 광선의 높이. 땅이 닿을 수 없는 높이면 무늬 계산을 건너뛰고 상한만 돌려준다
float isleH(vec2 p,vec4 k,float y){ float c=coast(p,k),b=1.-c*c; if(b<0.) return b; float env=k.w*pow(b,.62)*1.5+.4; if(y>env) return env; return k.w*pow(b,.62)*(.30+.95*ridge(p*.13+k.xy*.7))+noise(p*1.9)*.35*b; }
float mainEdge(vec2 p,float len){ float e=(noise(vec2(p.x,p.y)*.05+3.)-.5)*16.+(noise(p*.22)-.5)*4.; return length(vec2(p.x*.9,(p.y-len*.5)*.62))-len*.44+e; } // 음수가 땅
float mainH(vec2 p,float len,float y){
  float side=smoothstep(8.,20.,abs(p.x)); if(side<=0.) return -.2;
  vec2 q=p-vec2(0.,len*.66);
  float h=19.*exp(-pow((q.x+33.)/15.,2.)-pow(q.y/26.,2.))+9.*exp(-pow((q.x-31.)/14.,2.)-pow(q.y/24.,2.));
  float ear=13.*max(max(0.,1.-length((q-vec2(23.,0.))/vec2(6.5,12.))),max(0.,1.-length((q-vec2(38.,0.))/vec2(6.5,12.))));
  float env=(h*1.65+ear*1.27+2.3)*side; if(y>env) return env;
  float in1=smoothstep(0.,-9.,mainEdge(p,len)); if(in1<=0.) return -.2;
  h*=.42+.95*ridge(p*.065+1.3);
  if(ear>0.) h+=ear*(.75+.4*ridge(p*.2)); // 고양이 귀 봉우리
  float wood=smoothstep(.42,.60,noise(p*.085+9.)); h+=wood*(.7+1.5*noise(p*1.15)); // 숲
  return h*side*in1-.12;
}
float landH(vec2 p,vec4 k,float i,float len,float y){ return i<.5?mainH(p,len,y):isleH(p,k,y); }
vec3 landColor(vec3 P,vec3 N,vec3 d,float i,float t){
  const vec3 K=vec3(.66,.66,.35); float up=N.y;
  float strata=.78+.44*noise(vec2(P.y*2.6+noise(P.xz*.3)*2.2,P.x*.12));
  vec3 rock=mix(vec3(.115,.118,.125),vec3(.235,.225,.215),noise(P.xz*.8+P.y*.9))*strata;
  vec3 wood=mix(vec3(.020,.045,.034),vec3(.070,.110,.062),noise(P.xz*2.1)*noise(P.xz*.5+4.)*1.7);
  vec3 grass=mix(vec3(.060,.085,.052),vec3(.105,.120,.070),noise(P.xz*.45));
  float veg=smoothstep(.50,.80,up+(noise(P.xz*.6)-.5)*.30+(i<.5?smoothstep(4.,1.,P.y)*.5:0.))*max(smoothstep(.45,1.5,P.y+noise(P.xz*.5)),1.-step(.5,i));
  vec3 al=mix(rock,mix(grass,wood,smoothstep(.30,.62,noise(P.xz*.22+2.))),veg);
  al=mix(al,vec3(.30,.27,.21),smoothstep(.75,.25,P.y+(noise(P.xz)-.5)*.5)*smoothstep(.6,.9,up)*step(.5,i)); // 모래
  if(i>.5) al*=mix(.42,1.,smoothstep(.02,.42,P.y+(noise(P.xz*1.3+uTime*.05)-.5)*.2)); // 젖은 물가
  float ao=clamp(.45+.12*P.y+.35*up,0.,1.),dif=max(dot(N,normalize(K)),0.),fre=pow(1.-max(dot(N,-d),0.),4.);
  return al*(vec3(.80,.86,.95)*dif*1.05+vec3(.20,.24,.31)*ao)+vec3(.16,.19,.25)*fre*.35*dif;
}
mat3 pose(vec4 a,float i){ // 비스듬히 위에서 본 자세. 저마다 조금씩 흔들린다
  float y=(a.x<0.?1.:-1.)*.46,q=.30,r=sin(uTime*.55+i*2.1)*.07,cy=cos(y),sy=sin(y),cq=cos(q),sq=sin(q),cr=cos(r),sr=sin(r);
  return mat3(cr,sr,0.,-sr,cr,0.,0.,0.,1.)*mat3(1.,0.,0.,0.,cq,sq,0.,-sq,cq)*mat3(cy,0.,sy,0.,1.,0.,-sy,0.,cy);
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
  vec3 col; float t=2000.,veil=0.;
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
    vec2 lp=vec2(w.x,w.y-D); float me=mainEdge(lp,len),aw=.25+t*.012,in1=smoothstep(aw,-aw,me),shore=me;
    for(int i=1;i<8;i++){ vec4 k=islet(float(i)); if(abs(lp.x-k.x)>k.z*1.7||abs(lp.y-k.y)>k.z*1.7) continue; float c=(coast(lp,k)-1.)*k.z; shore=min(shore,c); }
    float fn=noise(lp*1.7+vec2(uTime*.25,-uTime*.2)),roll=sin(shore*1.5+uTime*1.15+noise(lp*.3)*5.);
    float foam=smoothstep(4.2,.0,shore)*smoothstep(-1.2,.2,shore)*smoothstep(.15,.95,roll*.45+fn*.75)+smoothstep(.9+aw,.0,abs(shore))*(.35+.55*fn);
    col=mix(col,vec3(.06,.125,.135),smoothstep(6.,0.,shore)*.45); // 얕은 물
    col=mix(col,vec3(.50,.56,.62),clamp(foam,0.,1.)*.80/(1.+t*.004));
    vec3 land=mix(vec3(.030,.048,.034),vec3(.082,.098,.060),noise(w*.6)*.6+fbm(w*.13)*.6)*(.85+.3*noise(w*3.));
    land=mix(vec3(.165,.155,.125),land,smoothstep(-.5,-4.5,me+(noise(w*.5)-.5)*2.)); // 모래톱
    land=mix(land,vec3(.075,.085,.060),smoothstep(W+4.,W+1.,abs(w.x))*step(-6.,lp.y)*.8);
    float rw=(1.-smoothstep(W,W+.25,abs(w.x)))*step(D,w.y)*step(w.y,D+len);
    float aa=1.+t*.02;
    vec3 tar=vec3(.055,.060,.068)*(.85+.3*noise(w*2.));
    tar+=vec3(.42)*(1.-smoothstep(.13,.13+.05*aa,abs(w.x)))*step(.45,fract((w.y-D)*.09));
    tar+=vec3(.42)*step(.35,fract(w.x*.8))*step(abs(w.x),W*.86)*step(D+1.5,w.y)*step(w.y,D+7.);
    col=mix(col,mix(land,tar,rw),max(in1,rw));
  } else {
    vec3 mz=normalize(MOON),mx=normalize(cross(vec3(0.,1.,0.),mz)),my=cross(mz,mx); vec2 mu=vec2(dot(rd,mx),dot(rd,my))/MR; float ml=length(mu);
    col=sky(rd); float disc=dot(rd,mz)>0.?1.-smoothstep(1.-22./uRes.x,1.+16./uRes.x,ml):0.;
    if(ml<1.1&&disc>0.) { col=mix(col,col*.92+moonFace(mu)*.92,disc); veil=disc; }
    col+=vec3(.85,.9,1.)*stars(rd)*(1.-disc);
    float cl=fbm(rd.xy/rd.z*vec2(3.,8.)+vec2(uTime*.012,0.)+fbm(rd.xy*6.)*.8);
    if(t>1999.) col=mix(col,vec3(.13,.155,.20),smoothstep(.45,.85,cl)*.65);
  }
  // 섬마다 감싼 원기둥 안에서만 광선을 전진시킨다
  float best=t; vec2 az=rd.xz/length(rd.xz); float hz=length(rd.xz);
  for(int i=0;i<8;i++){
    float fi=float(i); vec4 k=i==0?vec4(0.,len*.60,len*.50,24.):islet(fi); vec2 c=vec2(k.x,k.y+D); float R=k.z*(i==0?1.:1.18);
    float b=dot(c,az),q=dot(c,c)-b*b; if(q>R*R) continue; float e=sqrt(R*R-q); if(b+e<1.) continue;
    float ta=max(b-e,.6)/hz,tb=(b+e)/hz,top=k.w*1.25;
    if(rd.y<0.&&t<1999.&&t<ta){ // 물에 비친 섬 그림자
      float y=(b/hz-t)*-rd.y,pr=i==0?0.:k.w*.75*(1.-q/(k.z*k.z)); col*=1.-.50*smoothstep(pr,pr*.3,y+(noise(rd.xz*t*.6+uTime*.6)-.5)*1.6)*step(.01,pr); continue; }
    if(alt+rd.y*ta>top&&rd.y>=0.) continue; if(alt+rd.y*tb>top&&rd.y>0.) tb=(top-alt)/rd.y; tb=min(tb,best); if(ta>=tb) continue;
    float s0=ta,s1=ta,hit=0.,mn=i==0?.55:.30;
    for(int j=0;j<80;j++){ if(s1>tb) break; vec3 P=vec3(0.,alt,0.)+rd*s1; float g=P.y-landH(vec2(P.x,P.z-D),k,fi,len,P.y); if(g<0.){ hit=1.; break; } s0=s1; s1+=max(mn+s1*.009,g*.72); }
    if(hit<.5) continue;
    for(int j=0;j<6;j++){ float m=(s0+s1)*.5; vec3 P=vec3(0.,alt,0.)+rd*m; if(P.y<landH(vec2(P.x,P.z-D),k,fi,len,P.y)) s1=m; else s0=m; }
    vec3 P=vec3(0.,alt,0.)+rd*s1; P.z-=D; if(P.y<.02) continue; float ep=.10+s1*.0022;
    vec3 N=normalize(vec3(landH(P.xz-vec2(ep,0.),k,fi,len,-99.)-landH(P.xz+vec2(ep,0.),k,fi,len,-99.),2.*ep,landH(P.xz-vec2(0.,ep),k,fi,len,-99.)-landH(P.xz+vec2(0.,ep),k,fi,len,-99.)));
    col=landColor(P,N,rd,fi,s1); best=t=s1; veil=0.;
  }
  { // 바위섬 위의 등대
    vec4 k=islet(1.); float zz=k.y+D; if(zz>3.){
      float by=isleH(k.xy,k,-99.)-.4; vec2 e=rd.xy/rd.z*zz-vec2(k.x,by-alt); float hh=clamp(e.y/5.,0.,1.),wd=mix(.62,.40,hh),aa=zz*.004;
      float tower=smoothstep(wd+aa,wd-aa,abs(e.x))*step(0.,e.y)*step(e.y,5.),room=smoothstep(.36+aa,.36-aa,abs(e.x))*step(5.,e.y)*step(e.y,5.8),deck=step(abs(e.x),.62)*step(abs(e.y-5.),.09),cap=step(5.8,e.y)*step(abs(e.x),.5*(6.4-e.y)/.6);
      if(zz<t+k.z&&max(max(tower,room),max(deck,cap))>0.){
        float sh=clamp(.35+.75*(e.x/wd*.5+.5),0.,1.1); vec3 pc=mix(vec3(.62,.63,.62),vec3(.42,.07,.05),step(.5,fract(e.y*.4+.1)))*sh*.62;
        pc=mix(pc,vec3(.05),max(deck,cap)); pc=mix(pc,lamp*1.6,room*(1.-cap)); col=mix(col,pc,max(max(tower,room),max(deck,cap))); t=zz; veil=0.; }
    } }
  // 안개
  float low=exp(-max(rd.y,0.)*mix(7.,16.,uProg));
  float f=(1.-exp(-min(t,420.)*dens))*low;
  vec2 q=rd.xy/rd.z*vec2(2.2,5.); vec2 wq=vec2(fbm(q+uTime*.05),fbm(q+vec2(5.2,1.3)-uTime*.04));
  float mist=fbm(q+wq*2.2+vec2(uTime*.07,uTime*.02));
  float band=exp(-abs(rd.y+.02)*mix(5.,14.,uProg));
  f=clamp(f*(.55+.9*mist)+uFog*mix(.62,.10,uProg)*band*smoothstep(.25,.75,mist),0.,.97);
  vec3 fogc=mix(vec3(.20,.235,.29),vec3(.34,.37,.42),mist)+vec3(.12,.13,.15)*pow(max(dot(rd,normalize(MOON)),0.),8.);
  fogc+=lamp*.30*exp(-length((rd.xy/rd.z-vec2(0.,-alt/D))*vec2(1.,1.7))*9.)*mix(.6,.35,uProg);
  col=mix(col,fogc*.72,f*(1.-.55*veil));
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
  { vec4 k=islet(1.); float zz=k.y+D; if(zz>3.){ // 등대 불빛이 돌며 안개를 훑는다
    vec2 g=vec2(k.x,isleH(k.xy,k,-99.)+4.95-alt)/zz,e=rd.xy/rd.z-g; float th=uTime*.75,face=max(0.,-cos(th)),at=exp(-zz*dens*.5);
    float sz=.000010+px*px*.3; L+=lamp*(.5+2.2*pow(face,24.))*sz/(dot(e,e)+sz*.35)*at;
    float dir=sin(th),along=e.x*sign(dir),beam=exp(-abs(e.y-e.x*.03)*mix(90.,26.,clamp(along*1.6,0.,1.)))*smoothstep(0.,.02,along)*exp(-along*2.2)*abs(dir);
    L+=vec3(1.,.88,.62)*beam*.17*uFog*at*(.6+.8*mist); } }
  for(int i=0;i<5;i++){ float fi=float(i); vec3 w=vec3(-13.5-fi*2.3,1.1+hash(vec2(fi,2.))*.8,D+len*(.10+.055*fi)); vec2 e=rd.xy/rd.z-vec2(w.x,w.y-alt)/w.z; // 활주로 옆 마을 불빛
    float sz=.0000016+px*px*.16; L+=lamp*.45*sz/(dot(e,e)+sz*.4)*exp(-w.z*dens*.55); }
  // 다른 비행기의 항법등: 왼쪽 빨강, 오른쪽 초록, 흰 섬광
  for(int i=0;i<8;i++){ vec4 a=uT[i]; if(a.w<.01) continue; float fi=float(i);
    const float SP=.62; float fade=a.w,haze=1.-exp(-a.z*.030*uFog),size=(.0000075/(1.+a.z*.10)+px*px*.22);
    mat3 M=pose(a,fi); vec3 o=M*(-a.xyz/SP),d=M*rd; float bb=dot(o,d),cc=dot(o,o)-1.32,h=bb*bb-cc;
    if(h>0.){ // 비행기를 감싼 공 안에서만 광선을 전진시킨다
      float q0=-bb-sqrt(h),q1=-bb+sqrt(h),q=q0,near=1.,qn=q0,ap=px*1.1*q0;
      for(int j=0;j<44;j++){ float e=craft(o+d*q); if(e<near){ near=e; qn=q; } if(e<ap*.25||q>q1) break; q+=max(e,.004); }
      float cov=1.-smoothstep(ap*.2,ap*1.2,near);
      if(cov>0.){
        vec3 P=o+d*qn; vec2 E=vec2(max(ap*.6,.0025),0.);
        vec3 N=normalize(vec3(craft(P+E.xyy)-craft(P-E.xyy),craft(P+E.yxy)-craft(P-E.yxy),craft(P+E.yyx)-craft(P-E.yyx))+1e-6);
        vec3 K=M*normalize(vec3(.42,.62,.10)),U=M*vec3(0.,1.,0.); float ax=abs(P.x);
        vec3 al=vec3(.60,.64,.68);
        float body=step(length(vec2(P.x,P.y)),.150)*step(-.75,P.z); // 도장: 꼬리 색, 배 쪽 회색, 날개 이음선
        al=mix(al,fi<.5||mod(fi,3.)<.5?vec3(.62,.20,.12):mod(fi,3.)<1.5?vec3(.10,.28,.48):vec3(.62,.44,.12),step(.12,P.y)*step(P.z,-.55)*step(ax,.05));
        al*=mix(1.,.62,body*step(P.y,-.03));
        float hinge=smoothstep(.012,.004,abs(P.z-.16+.50*ax+mix(.23,.055,ax)*.45))*step(.13,ax)*step(P.z,.3)*step(-.6,P.z);
        al*=1.-.45*hinge;
        float inEng=step(length(vec2(ax-.36,P.y+.105)),.056)*step(P.z,.22); al=mix(al,vec3(.05),inEng);
        float ao=clamp(.35+craft(P+N*.09)/.09*.65,0.,1.),dif=max(dot(N,K),0.),fre=pow(1.-max(dot(N,-d),0.),3.);
        vec3 c=al*(vec3(.62,.66,.70)*dif*.85+mix(vec3(.030,.036,.045),vec3(.125,.150,.190),.5+.5*dot(N,U))*ao);
        c+=vec3(.55,.62,.72)*pow(max(dot(reflect(d,N),K),0.),28.)*.45+vec3(.30,.36,.46)*fre*.34*ao;
        float win=step(abs(P.y-.028),.013)*step(.35,fract(P.z*17.))*step(abs(P.z-.08),.62)*step(.07,ax)*body; c+=lamp*win*.95; // 객실 창문
        c+=vec3(1.,.34,.10)*inEng*.30*exp(-length(vec2(ax-.36,P.y+.105))*22.);
        col=mix(col,mix(c,fogc*.55,haze),cov*fade);
      }
    }
    vec3 lw[3]; lw[0]=vec3(-1.,.08,-.36)*M; lw[1]=vec3(1.,.08,-.36)*M; lw[2]=vec3(0.,.45,-1.02)*M; vec2 e=rd.xy/rd.z;
    float bl=.10+2.4*step(.90,fract(uTime*.8+fi*.37)),g=fade*exp(-a.z*.012)*.62;
    for(int j=0;j<3;j++){ vec3 w=a.xyz+lw[j]*SP; vec2 u=e-w.xy/w.z; vec3 tint=j==0?vec3(1.,.14,.10):j==1?vec3(.12,1.,.42):vec3(bl); L+=g*tint*size/(dot(u,u)+size*.4); } }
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
  if (!still) { slow = slow * .9 + (ms - prev > 45 ? 1 : 0) * .1; if (slow > .6 && scale > .45) { scale *= .82; slow = 0; } } // 느린 폰에서는 해상도를 낮춘다
  prev = ms;
  const k = still ? 1 : 1 - Math.exp(-dt * 1.7);
  for (const n in want) cur[n] += (want[n] - cur[n]) * k;
  shown = shown.filter(a => a.on > .02 || a.live);
  for (const a of shown) { a.z += (a.to - a.z) * k; a.on += ((a.live ? 1 : 0) - a.on) * k; }
  if (still) settle(flight); else stepFlight(flight, dt);
  onSway(flight.roll.x / FLIGHT.tilt); // 자세계도 창밖과 함께 움직인다
  if (!loc) return;
  const r = canvas.getBoundingClientRect(), q = Math.min(devicePixelRatio || 1, 2, Math.sqrt(320000 / (r.width * r.height || 1))) * scale, w = Math.max(2, Math.round(r.width * q)), h = Math.max(2, Math.round(r.height * q));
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
