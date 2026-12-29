// 조종석 창밖 풍경. WebGL 셰이더 하나로 그린다.
// 거인: raymarched SDF + fBm displacement + ambient occlusion + 붉은 달의 rim light.
// 비행기: raymarched SDF + smooth union + rim light. 달: maria(어두운 바다), 크레이터, terminator, limb darkening.
// 섬: heightfield raymarching + ridged multifractal, 경사에 따른 재질(slope-based material), 해안 포말(shoreline foam).
// 바다: Gerstner 방향파 + Fresnel 반사 + 달빛 specular. 안개: domain-warped fBm + 거리 감쇠. 불빛: bloom 흉내.
import { CONFIG, CRUISE, FLIGHT, TRAFFIC } from './config.js';
import { newFlight, nudge, settle, stepFlight } from './flight.js';

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime, uRoll, uProg, uFog, uAlarm; uniform vec3 uSway; uniform float uFlow, uD, uLand; uniform vec4 uI[7]; uniform float uA[7]; uniform vec4 uT[10]; uniform float uPlace, uWind, uFlash, uGust; uniform vec2 uBolt; uniform vec4 uShade;
// 공항마다 다른 풍경. 0 고양이섬, 1 구름시장(노을, 계단 언덕, 풍등), 2 등대섬(달 없는 밤, 절벽, 큰 등대),
// 3 바람골(모래빛 새벽, 협곡, 날리는 모래바람), 4 천둥고개(먹구름, 비, 번개), 5 얼음섬(오로라, 눈 덮인 산, 유빙),
// 6 폐공항(녹슨 달, 짙은 안개, 꺼져 가는 불빛, 바다에 서 있는 그림자)
#define MARKET (uPlace>.5&&uPlace<1.5)
#define NIGHT (uPlace>1.5&&uPlace<2.5)
#define CANYON (uPlace>2.5&&uPlace<3.5)
#define STORM (uPlace>3.5&&uPlace<4.5)
#define AURORA (uPlace>4.5&&uPlace<5.5)
#define HAUNT (uPlace>5.5)
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
const float MR=.066; // 달의 크기
uniform float uSide; // 부기장 창에서는 달이 반대쪽 유리에 뜬다
#define MOON vec3(.35*uSide,.078,.92)
// 오로라: 출렁이는 커튼 세 겹. 아래쪽은 초록, 위로 갈수록 보라
vec3 curtain(vec3 d){
  vec3 s=vec3(0.); vec2 q=d.xy/max(d.z,.2);
  for(int i=0;i<3;i++){ float fi=float(i),x=q.x+fi*.37,b=.055+fi*.045+.045*sin(x*4.2+uTime*.13+fi*2.)+.05*(noise(vec2(x*3.+uTime*.05,fi*7.))-.5),h=q.y-b;
    float ray=.45+.75*noise(vec2(x*26.+uTime*.25,fi*5.+h*2.)),v=smoothstep(-.012,.02,h)*exp(-max(h,0.)*(9.-fi*1.6));
    s+=mix(vec3(.10,.95,.50),vec3(.48,.22,.85),smoothstep(.02,.20,h))*v*ray*(.55-.12*fi)*(.6+.6*noise(vec2(x*1.7-uTime*.07,fi+3.))); }
  return s*.62;
}
vec3 sky(vec3 d){ // 달 원반은 따로 그린다
  float h=max(d.y,0.);
  vec3 c=mix(vec3(.17,.20,.27),vec3(.018,.030,.065),pow(h,.42));
  if(MARKET) c=mix(vec3(.36,.215,.135),vec3(.034,.034,.095),pow(h,.40));
  if(CANYON) c=mix(vec3(.36,.315,.225),vec3(.040,.085,.115),pow(h,.36));
  if(STORM) return mix(vec3(.105,.125,.130),vec3(.020,.026,.036),pow(h,.38))*(1.+uFlash*3.2);
  if(AURORA) return mix(vec3(.050,.095,.120),vec3(.006,.014,.034),pow(h,.42))+curtain(d);
  if(HAUNT) return mix(vec3(.066,.078,.070),vec3(.010,.013,.014),pow(h,.40))+vec3(.30,.075,.045)*(.30*pow(max(dot(d,normalize(MOON)),0.),60.)+.10*pow(max(dot(d,normalize(MOON)),0.),9.));
  if(NIGHT) return mix(vec3(.070,.095,.145),vec3(.007,.012,.032),pow(h,.40));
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
// 안개 속 거인. 키가 1. raymarched SDF + smooth union + fBm displacement. 해진 두건과 젖은 천을 두른 모습
float limb(vec3 p,vec3 a,vec3 b,float ra,float rb){ vec3 q=p-a,d=b-a; float h=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*h)-mix(ra,rb,h); }
float blob(vec3 p,vec3 r){ return (length(p/r)-1.)*min(r.x,min(r.y,r.z)); }
float giant(vec3 p){
  float y=clamp(p.y,0.,1.); p.x+=sin(uTime*.33)*.016*y*y; p.z+=.085*y*y; // 앞으로 굽은 등
  float an=atan(p.z,p.x),low=smoothstep(.62,.0,y);
  float r=mix(.066,.120,low*low)+.016*smoothstep(.50,.72,y); // 어깨에서 바닥까지 이어진 망토
  r+=(.25+.75*low)*(.013*sin(an*7.+noise(vec2(an*2.,y*4.))*5.)+.009*sin(an*15.+y*7.)); // 늘어진 주름
  float d=max(length(p.xz*vec2(1.,1.30))-r,p.y-.735)*.70;
  d=smin(d,limb(p,vec3(-.070,.742,0.),vec3(.070,.735,0.),.030,.032),.060); // 처진 어깨
  vec3 h=p-vec3(.006,.885,.035); h.xy=mat2(.985,.17,-.17,.985)*h.xy; // 기울어진 머리
  float hood=blob(h,vec3(.056,.080,.064)); hood=smin(hood,limb(h,vec3(0.,.05,-.03),vec3(0.,-.12,-.035),.026,.068),.045);
  hood=max(hood,-blob(h-vec3(0.,-.012,.050),vec3(.036,.056,.050))); d=smin(d,hood,.030); // 두건 속은 비어 있다
  for(int i=0;i<2;i++){ float g=i==0?-1.:1.,u=i==0?0.:.045; // 땅에 끌릴 듯 긴 팔과 손가락
    vec3 A=vec3(g*.080,.735,0.),B=vec3(g*(.122+u*.5),.530+u*.6,.020),C=vec3(g*(.124+u),.325+u,.060+u);
    d=smin(d,limb(p,A,B,.026,.022),.040); d=smin(d,limb(p,B,C,.022,.0085),.020);
    for(int j=0;j<3;j++){ float f=float(j)-1.; vec3 K=C+vec3(f*.012,-.060,.010); d=smin(d,limb(p,C,K,.0085,.0060),.008); d=smin(d,limb(p,K,K+vec3(f*.009,-.066,-.012),.0055,.0016),.004); } }
  float rag=noise(vec2(an*5.+p.x*20.,p.y*17.))*.55+noise(vec2(an*11.+4.,p.y*38.))*.45; // 해진 천의 결
  return d-(rag-.5)*mix(.009,.030,low);
}
// 섬 지형. 좌표는 (가로, 활주로 입구에서의 거리)
float ridge(vec2 p){ float a=.5,s=0.,w=1.; for(int i=0;i<3;i++){ float n=1.-abs(noise(p)*2.-1.); n*=n*w; w=clamp(n*1.8,0.,1.); s+=a*n; p=mat2(1.7,1.1,-1.1,1.7)*p+3.7; a*=.5; } return s*1.25; }
vec2 seed(float i){ return vec2(i*17.3,i*9.1); } // 바위섬마다 다른 모양. 무늬는 섬과 함께 움직인다
float coast(vec2 p,vec4 k){ return length(p-k.xy)/k.z+(noise(p*.21+k.xy)-.5)*.5+(noise(p*.75)-.5)*.16; } // 1이 물가
// y는 광선의 높이. 땅이 닿을 수 없는 높이면 무늬 계산을 건너뛰고 상한만 돌려준다
float isleH(vec2 p,vec4 k,float y){ float c=coast(p,k),b=1.-c*c; if(b<0.) return b; float env=k.w*pow(b,.62)*1.5+.4; if(y>env) return env; return k.w*pow(b,.62)*(.30+.95*ridge(p*.13+k.xy*.7))+noise(p*1.9)*.35*b; }
float mainEdge(vec2 p,float len){ float e=(noise(vec2(p.x,p.y)*.05+3.)-.5)*16.+(noise(p*.22)-.5)*4.; return length(vec2(p.x*.9,(p.y-len*.5)*.62))-len*.44+e; } // 음수가 땅
const vec2 BIG=vec2(-25.,.56); // 등대섬의 큰 등대: 가로, 활주로 길이에 대한 거리
float mainH(vec2 p,float len,float y){
  float side=smoothstep(8.,20.,abs(p.x)); if(side<=0.) return -.2;
  vec2 q=p-vec2(0.,len*.66);
  if(uPlace>.5){
    float h,env,top=0.;
    if(MARKET){ h=15.*exp(-pow((q.x+31.)/17.,2.)-pow(q.y/34.,2.))+13.*exp(-pow((q.x-33.)/16.,2.)-pow(q.y/30.,2.)); env=(h*1.35+3.4)*side; }
    else if(CANYON){ float x=abs(p.x)-31.+4.*(noise(vec2(p.y*.05,sign(p.x)*3.))-.5); h=(p.x<0.?21.:18.)*smoothstep(-15.,-3.,x)*(.78+.35*noise(vec2(p.y*.035+3.,sign(p.x))))*smoothstep(len*.485,len*.37,length(p-vec2(0.,len*.60))+(noise(p*.09)-.5)*7.); env=(h*1.12+2.6)*side; }
    else if(STORM){ h=25.*exp(-pow((q.x+33.)/12.,2.)-pow((q.y-4.)/24.,2.))+15.*exp(-pow((q.x-28.)/8.,2.)-pow((q.y+12.)/18.,2.))+21.*exp(-pow((q.x-42.)/10.,2.)-pow((q.y-12.)/26.,2.)); env=(h*1.75+2.)*side; }
    else if(AURORA){ h=26.*exp(-pow((q.x+38.)/19.,2.)-pow((q.y-10.)/34.,2.))+24.*exp(-pow((q.x-40.)/18.,2.)-pow((q.y-6.)/36.,2.)); env=(h*1.55+2.)*side; }
    else if(HAUNT){ h=13.*exp(-pow((q.x+38.)/15.,2.)-pow(q.y/40.,2.))+17.*exp(-pow((q.x-36.)/13.,2.)-pow((q.y-8.)/30.,2.)); env=(h*1.6+4.)*side; }
    else { top=smoothstep(9.,4.5,length(p-vec2(BIG.x,len*BIG.y))); h=24.*exp(-pow((q.x+36.)/13.,2.)-pow((q.y-8.)/28.,2.))+19.*exp(-pow((q.x-31.)/11.,2.)-pow(q.y/32.,2.)); env=(h*1.75+2.)*side+top*14.; }
    if(y>env) return env;
    float in1=smoothstep(0.,-9.,mainEdge(p,len)); if(in1<=0.) return -.2;
    if(MARKET){ h*=.60+.55*ridge(p*.045+4.); float st=h/2.6; h=(floor(st)+smoothstep(.62,1.,fract(st)))*2.6+smoothstep(.55,.70,noise(p*.16+2.))*(.5+1.1*noise(p*1.1)); } // 계단 언덕
    else if(CANYON){ float n=noise(p*.35)*.8+noise(p*.55+4.)*1.2; float st=h/4.2; h=(floor(st)+smoothstep(.30,.95,fract(st)))*4.2; h=max(0.,h-1.1+n*step(.6,h)); } // 층층이 깎인 붉은 벽
    else if(AURORA) h*=.34+.95*ridge(p*.052+2.4);
    else if(HAUNT){ h*=.40+.90*ridge(p*.07+9.4); float dead=noise(p*1.25+5.); h+=step(.70,dead)*smoothstep(.45,.62,noise(p*.13))*3.2; } // 말라 죽은 나무
    else if(STORM) h*=.20+1.2*ridge(p*.095+8.3);
    else { h*=.22+1.15*ridge(p*.080+6.1); h+=noise(p*.8)*.5; h=mix(h,12.,top); } // 깎아지른 절벽
    return h*side*in1-.12;
  }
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
  vec3 K=vec3(.66*uSide,.66,.35); float up=N.y;
  float strata=.78+.44*noise(vec2(P.y*2.6+noise(P.xz*.3)*2.2,P.x*.12));
  vec3 rock=mix(vec3(.115,.118,.125),vec3(.235,.225,.215),noise(P.xz*.8+P.y*.9))*strata;
  vec3 wood=mix(vec3(.020,.045,.034),vec3(.070,.110,.062),noise(P.xz*2.1)*noise(P.xz*.5+4.)*1.7);
  vec3 grass=mix(vec3(.060,.085,.052),vec3(.105,.120,.070),noise(P.xz*.45));
  float veg=smoothstep(.50,.80,up+(noise(P.xz*.6)-.5)*.30+(i<.5?smoothstep(4.,1.,P.y)*.5:0.))*max(smoothstep(.45,1.5,P.y+noise(P.xz*.5)),1.-step(.5,i));
  vec3 al=mix(rock,mix(grass,wood,smoothstep(.30,.62,noise(P.xz*.22+2.))),veg);
  al=mix(al,vec3(.30,.27,.21),smoothstep(.75,.25,P.y+(noise(P.xz)-.5)*.5)*smoothstep(.6,.9,up)*step(.5,i)); // 모래
  if(i>.5) al*=mix(.42,1.,smoothstep(.02,.42,P.y+(noise(P.xz*1.3+uTime*.05)-.5)*.2)); // 젖은 물가
  float ao=clamp(.45+.12*P.y+.35*up,0.,1.),dif=max(dot(N,normalize(K)),0.),fre=pow(1.-max(dot(N,-d),0.),4.);
  if(CANYON){ float band=noise(vec2(P.y*1.7+noise(P.xz*.12)*2.,3.)); al=mix(al,mix(vec3(.26,.125,.070),vec3(.42,.27,.165),band)*(.75+.4*noise(P.xz*1.4+P.y)),smoothstep(.93,.72,up)*.92); return al*(vec3(1.18,.98,.72)*dif*1.1+vec3(.23,.25,.27)*ao)+vec3(.24,.20,.14)*fre*.35*dif; }
  if(STORM) return al*(vec3(.36,.42,.48)*dif+vec3(.19,.22,.26)*ao+vec3(1.5,1.65,2.)*uFlash*(.3+dif))+vec3(.12,.14,.17)*fre*.4;
  if(HAUNT) return al*vec3(.80,.80,.74)*(vec3(.40,.24,.20)*dif+vec3(.14,.16,.15)*ao)+vec3(.10,.07,.06)*fre*.35;
  if(AURORA){ float snow=smoothstep(.40,.66,up+(noise(P.xz*.9)-.5)*.32)*smoothstep(.2,1.,P.y+noise(P.xz*.6)); al=mix(al*.9,vec3(.62,.70,.80),snow); return al*(vec3(.40,.54,.55)*dif+vec3(.20,.27,.33)*ao)+vec3(.06,.16,.13)*fre*.5; }
  if(MARKET) return al*(vec3(1.10,.76,.62)*dif*1.05+vec3(.30,.21,.29)*ao)+vec3(.30,.17,.16)*fre*.35*dif;
  if(NIGHT) return al*(vec3(.42,.50,.66)*dif+vec3(.17,.21,.30)*ao)+vec3(.09,.12,.18)*fre*.35;
  return al*(vec3(.80,.86,.95)*dif*1.05+vec3(.20,.24,.31)*ao)+vec3(.16,.19,.25)*fre*.35*dif;
}
mat3 pose(vec4 a,float i){ // 비스듬히 위에서 본 자세. 저마다 조금씩 흔들린다
  float y=(a.x<0.?1.:-1.)*.46,q=.30,r=sin(uTime*.55+i*2.1)*.07,cy=cos(y),sy=sin(y),cq=cos(q),sq=sin(q),cr=cos(r),sr=sin(r);
  return mat3(cr,sr,0.,-sr,cr,0.,0.,0.,1.)*mat3(1.,0.,0.,0.,cq,sq,0.,-sq,cq)*mat3(cy,0.,sy,0.,1.,0.,-sy,0.,cy);
}
float stars(vec3 d){ vec2 q=d.xy/d.z*46.; vec2 g=floor(q); float r=hash(g); vec2 o=vec2(hash(g+7.),hash(g+13.))*.7+.15; return step(NIGHT||AURORA?.78:STORM||HAUNT?1.1:CANYON?.96:MARKET?.95:.90,r)*smoothstep(.10,.0,length(fract(q)-o))*(.4+.6*hash(g+3.))*(.8+.2*sin(uTime*2.+r*90.)); }
float tiled(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 a=mod(i,289.),b=mod(i+1.,289.); return mix(mix(hash(a),hash(vec2(b.x,a.y)),f.x),mix(hash(vec2(a.x,b.y)),hash(b),f.x),f.y); }
vec2 wave(vec2 p,float fade){ // 네 방향으로 흐르는 파도의 기울기
  vec2 n=vec2(0.); float t=uTime;
  vec2 d; float k,a;
  d=vec2(.28,.96); k=.55; a=.050; n+=d*a*cos(dot(d,p)*k-t*1.1);
  d=vec2(-.62,.78); k=.95; a=.042; n+=d*a*cos(dot(d,p)*k-t*1.5);
  d=vec2(.86,.51); k=1.7; a=.036; n+=d*a*cos(dot(d,p)*k-t*2.1);
  d=vec2(-.2,.98); k=3.1; a=.030; n+=d*a*cos(dot(d,p)*k-t*2.9);
  n+=(vec2(tiled(p*2.3+t*.6),tiled(p*2.3-t*.5+9.))-.5)*.16;
  return n*fade;
}
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.x; // 가로가 -1..1
  float s=sin(uRoll),c=cos(uRoll); p=mat2(c,s,-s,c)*p;
  p+=uSway.xy;
  vec3 rd=normalize(vec3(p.x*.62,p.y*.62-.035,1.));
  float alt=mix(15.,3.0,uProg)*(1.+uSway.z)*(1.-.45*uLand), D=uD, len=mix(120.,150.,uProg), W=5.2;
  float dens=uFog*mix(.0100,.0016,uProg);
  vec3 col; float t=2000.,veil=0.,fogPatch=0.;
  vec3 lamp=vec3(1.,.72,.36); float moon=NIGHT||STORM||AURORA?0.:1.; if(HAUNT) lamp=vec3(.84,.80,.40);
  if(rd.y<0.){
    t=alt/-rd.y; vec2 w=rd.xz*t; vec2 z=vec2(w.x,w.y+uFlow);
    vec2 n=wave(z*.55,1./(1.+t*.012)); vec3 N=normalize(vec3(-n.x,1.,-n.y));
    vec3 R=reflect(rd,N); R.y=abs(R.y);
    float F=.02+.98*pow(1.-max(dot(-rd,N),0.),5.);
    col=mix(vec3(.010,.028,.042),sky(R),clamp(F,0.,.85));
    if(AURORA){ float fl=tiled(z*vec2(.085,.12))*.8+tiled(z*.40)*.2,wd=.015+t*.0006,ed=smoothstep(.64-wd,.64+wd,fl); col=mix(col,vec3(.24,.32,.37)*(.85+.3*tiled(z*.9)),ed*.8*smoothstep(260.,90.,t)); } // 떠다니는 유빙
    if(STORM) col+=vec3(.20,.23,.29)*uFlash*F;
    col+=vec3(.95,.93,.82)*pow(max(dot(R,normalize(MOON)),0.),150.)*1.1*moon*(HAUNT?vec3(.55,.14,.08):vec3(1.));
    col+=lamp*.55*exp(-abs(w.x+n.x*30.)*.16)*smoothstep(D-70.,D,w.y)*step(w.y,D)*(.35+2.2*max(n.y+.06,0.)*5.);
    // 섬과 활주로
    vec2 lp=vec2(w.x,w.y-D); float me=mainEdge(lp,len),aw=.25+t*.012,in1=smoothstep(aw,-aw,me),shore=me;
    for(int i=0;i<7;i++){ vec4 k=uI[i]; if(uA[i]<.02||abs(w.x-k.x)>k.z*1.7||abs(w.y-k.y)>k.z*1.7) continue; vec2 sd=seed(float(i+1)); float c=(coast(w-k.xy+sd,vec4(sd,k.zw))-1.)*k.z; shore=min(shore,mix(9.,c,uA[i])); }
    if(HAUNT&&uShade.w>.02&&uShade.y<D-30.){ // 거인의 다리에 부딪는 물결과 물에 비친 모습
      vec2 g=w-uShade.xy; shore=min(shore,mix(9.,length(g)-uShade.z*.125,uShade.w)); float up=(uShade.y/w.y-1.)*alt/uShade.z,sx=(w.x*uShade.y/w.y-uShade.x)/uShade.z+n.x*(.35+up*1.6);
      col*=1.-.72*uShade.w*step(0.,up)*smoothstep(1.,.15,up)*smoothstep(mix(.15,.09,smoothstep(0.,.8,up)),.02,abs(sx)); }
    float fn=noise(lp*1.7+vec2(uTime*.25,-uTime*.2)),roll=sin(shore*1.5+uTime*1.15+noise(lp*.3)*5.);
    float foam=smoothstep(4.2,.0,shore)*smoothstep(-1.2,.2,shore)*smoothstep(.15,.95,roll*.45+fn*.75)+smoothstep(.9+aw,.0,abs(shore))*(.35+.55*fn);
    col=mix(col,vec3(.06,.125,.135),smoothstep(6.,0.,shore)*.45); // 얕은 물
    col=mix(col,vec3(.50,.56,.62),clamp(foam,0.,1.)*.80/(1.+t*.004));
    float patchy=tiled(vec2(z.x*.045,z.y*.028)); fogPatch=smoothstep(.50,.90,patchy*.7+tiled(z*.11)*.3)*smoothstep(330.,60.,t)*smoothstep(6.,26.,t); // 수면에 깔린 안개 조각도 뒤로 흐른다
    vec3 land=mix(vec3(.030,.048,.034),vec3(.082,.098,.060),noise(w*.6)*.6+fbm(w*.13)*.6)*(.85+.3*noise(w*3.));
    if(CANYON) land=mix(land,vec3(.17,.125,.080)*(.8+.4*noise(w*1.3)),.75); if(AURORA) land=mix(land,vec3(.30,.37,.43)*(.85+.25*noise(w*.8)),.35+.6*smoothstep(.40,.62,noise(w*.16)));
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
    col=sky(rd); float disc=dot(rd,mz)>0.&&moon>.5?1.-smoothstep(1.-22./uRes.x,1.+16./uRes.x,ml):0.;
    if(ml<1.1&&disc>0.) { col=mix(col,col*.92+moonFace(mu)*(MARKET?vec3(.98,.80,.60):CANYON?vec3(.80,.76,.62):HAUNT?vec3(.62,.17,.10):vec3(.92)),disc); veil=disc; }
    col+=vec3(.85,.9,1.)*stars(rd)*(1.-disc);
    float cl=fbm(rd.xy/rd.z*(CANYON?vec2(1.6,17.):vec2(3.,8.))+vec2(uTime*(CANYON?.10:STORM?.04:.012),0.)+fbm(rd.xy*6.)*.8);
    if(NIGHT){ float mw=dot(rd.xy/rd.z-vec2(.12,.20),vec2(.50,.866)); col+=vec3(.20,.24,.36)*exp(-mw*mw*70.)*smoothstep(.28,.80,fbm(rd.xy/rd.z*9.+3.))*.75; } // 은하수
    if(t>1999.) col=mix(col,MARKET?vec3(.30,.185,.17):NIGHT?vec3(.045,.060,.090):CANYON?vec3(.32,.27,.19):STORM?vec3(.040,.048,.058)+vec3(.55,.62,.80)*uFlash*exp(-abs(rd.x/rd.z-uBolt.x)*2.4):AURORA?vec3(.03,.05,.07):HAUNT?vec3(.050,.056,.052):vec3(.13,.155,.20),smoothstep(MARKET?.34:STORM?.22:.45,STORM?.62:.85,cl)*(NIGHT?.45:AURORA?.3:STORM?.9:.65));
    if(uFlash>.01){ // 번개 줄기: 아래로 갈수록 가늘게 꺾인다
      vec2 e=rd.xy/rd.z; float y=e.y*22.,j=(noise(vec2(y,uBolt.y))-.5)*.10+(noise(vec2(y*3.7,uBolt.y+5.))-.5)*.035,k=abs(e.x-uBolt.x-j),br=abs(e.x-uBolt.x-j-(.26-e.y)*.42*step(e.y,.26)-(noise(vec2(y*2.9,uBolt.y+9.))-.5)*.05);
      col+=vec3(.78,.86,1.)*uFlash*(.0011/(k+.0006)*1.1+.0004/(br+.0006)*step(.10,e.y)*.8); }
  }
  // 섬마다 감싼 원기둥 안에서만 광선을 전진시킨다
  float best=t; vec2 az=rd.xz/length(rd.xz); float hz=length(rd.xz);
  for(int i=0;i<8;i++){
    float fi=float(i),al=1.; vec4 k; vec2 o; // o: 화면 좌표에서 섬 좌표로 옮기는 값
    if(i==0){ k=vec4(0.,len*.60,len*.50,24.); o=vec2(0.,D); } else { vec4 u=uI[i-1]; al=uA[i-1]; if(al<.02) continue; k=vec4(seed(fi),u.zw); o=u.xy-k.xy; }
    vec2 c=k.xy+o; float R=k.z*(i==0?1.:1.18);
    float b=dot(c,az),q=dot(c,c)-b*b; if(q>R*R) continue; float e=sqrt(R*R-q); if(b+e<1.) continue;
    float ta=max(b-e,.6)/hz,tb=(b+e)/hz,top=k.w*1.25;
    if(rd.y<0.&&t<1999.&&t<ta){ // 물에 비친 섬 그림자
      float y=(b/hz-t)*-rd.y,pr=i==0?0.:k.w*.75*(1.-q/(k.z*k.z)); col*=1.-.50*al*smoothstep(pr,pr*.3,y+(noise(rd.xz*t*.6+uTime*.6)-.5)*1.6)*step(.01,pr); continue; }
    if(alt+rd.y*ta>top&&rd.y>=0.) continue; if(alt+rd.y*tb>top&&rd.y>0.) tb=(top-alt)/rd.y; tb=min(tb,best); if(ta>=tb) continue;
    float s0=ta,s1=ta,hit=0.,mn=i==0?.55:.30;
    for(int j=0;j<80;j++){ if(s1>tb) break; vec3 P=vec3(0.,alt,0.)+rd*s1; float g=P.y-landH(P.xz-o,k,fi,len,P.y); if(g<0.){ hit=1.; break; } s0=s1; s1+=max(mn+s1*.009,g*.72); }
    if(hit<.5) continue;
    for(int j=0;j<6;j++){ float m=(s0+s1)*.5; vec3 P=vec3(0.,alt,0.)+rd*m; if(P.y<landH(P.xz-o,k,fi,len,P.y)) s1=m; else s0=m; }
    vec3 P=vec3(0.,alt,0.)+rd*s1; P.xz-=o; if(P.y<.02) continue; float ep=.10+s1*.0022;
    vec3 N=normalize(vec3(landH(P.xz-vec2(ep,0.),k,fi,len,-99.)-landH(P.xz+vec2(ep,0.),k,fi,len,-99.),2.*ep,landH(P.xz-vec2(0.,ep),k,fi,len,-99.)-landH(P.xz+vec2(0.,ep),k,fi,len,-99.)));
    col=mix(col,landColor(P,N,rd,fi,s1),al); if(al>.5){ best=t=s1; veil=0.; }
  }
  // 등대. 첫째 바위섬 위에 하나, 등대섬에는 활주로 옆에 큰 것이 하나 더 있다
  vec4 bk[2]; vec2 ba; { vec4 k=uI[0]; vec2 sd=seed(1.); bk[0]=vec4(k.x,isleH(sd,vec4(sd,k.zw),-99.)-.4,k.y,1.); ba=vec2(uA[0]*step(3.,k.y),NIGHT?1.:0.); bk[1]=vec4(BIG.x,11.4,D+len*BIG.y,2.3); }
  for(int j=0;j<2;j++){
    vec4 B=bk[j]; float al=j==0?ba.x:ba.y,zz=B.z; if(al<.02||zz<3.) continue;
    vec2 e=(rd.xy/rd.z*zz-vec2(B.x,B.y-alt))/B.w; float hh=clamp(e.y/5.,0.,1.),wd=mix(.62,.40,hh),aa=zz*.004/B.w;
    float tower=smoothstep(wd+aa,wd-aa,abs(e.x))*step(0.,e.y)*step(e.y,5.),room=smoothstep(.36+aa,.36-aa,abs(e.x))*step(5.,e.y)*step(e.y,5.8),deck=step(abs(e.x),.62)*step(abs(e.y-5.),.09),cap=step(5.8,e.y)*step(abs(e.x),.5*(6.4-e.y)/.6),any=max(max(tower,room),max(deck,cap));
    if(zz<t+(j==0?uI[0].z:7.)&&any>0.){
      float sh=clamp(.35+.75*(e.x/wd*.5+.5),0.,1.1); vec3 pc=mix(vec3(.62,.63,.62),vec3(.42,.07,.05),step(.5,fract(e.y*.4+.1)))*sh*(NIGHT?.42:.62);
      if(j==1) pc+=lamp*.9*step(abs(e.x),.09)*step(.80,fract(e.y*.8))*step(e.y,4.6); // 창문
      pc=mix(pc,vec3(.05),max(deck,cap)); pc=mix(pc,HAUNT?vec3(.02):lamp*1.6,room*(1.-cap)); col=mix(col,pc,al*any); t=zz; veil=0.; }
  }
  if(HAUNT){ // 버려진 관제탑. 창 하나만 붉다
    float zz=D+len*.40; vec2 e=rd.xy/rd.z*zz-vec2(-17.,-alt); e.x+=e.y*.045; float w=e.y<11.?.95:e.y<11.8?2.3:e.y<14.4?1.75+(e.y-11.8)*.22:2.5; float aa=zz*.003,m=smoothstep(w+aa,w-aa,abs(e.x))*step(0.,e.y)*step(e.y,14.9)+smoothstep(.06+aa,.06,abs(e.x-.7))*step(14.9,e.y)*step(e.y,18.5);
    if(m>0.&&zz<t+20.){ float pane=step(11.9,e.y)*step(e.y,14.1)*step(.14,fract(e.x*.9)); vec3 c=vec3(.050,.052,.050)*(.7+.6*noise(e*2.3))*(.75+.35*smoothstep(-w,w,e.x)); c=mix(c,vec3(.016,.022,.022),pane); c+=vec3(.75,.10,.04)*pane*step(.55,e.x)*step(e.x,1.7)*(.55+.45*noise(vec2(uTime*1.1,2.))); col=mix(col,c,min(m,1.)); t=min(t,zz); veil=0.; } }
  if(HAUNT&&uShade.w>.004){
    float H=uShade.z; vec3 o=vec3(-uShade.x,alt,-uShade.y)/H; o.x*=1.; float Y=(uShade.x<0.?.45:-.45),cy=cos(Y),sy=sin(Y); // 우리 쪽을 비스듬히 바라본다
    vec3 c0=vec3(0.,.48,0.),oc=o-c0; float bb=dot(oc,rd),cc=dot(oc,oc)-.33,hh=bb*bb-cc;
    if(hh>0.){
      mat3 M=mat3(cy,0.,sy,0.,1.,0.,sy,0.,-cy); // 얼굴(+z)이 카메라를 향하게 돌린다
      vec3 ro=M*o,d=M*rd; float q=max(-bb-sqrt(hh),0.),q1=-bb+sqrt(hh),near=1.,qn=q,ap=1.5/uRes.x*uShade.y/H;
      for(int j=0;j<56;j++){ vec3 P=ro+d*q; float e=giant(P); if(e<near){ near=e; qn=q; } if(e<ap*.3||q>q1) break; q+=max(e*.72,.0025); }
      float cov=(1.-smoothstep(ap*.2,ap*1.3,near))*step(qn*H,t+3.); vec3 P=ro+d*qn; cov*=smoothstep(-.015,.03,P.y);
      if(cov>0.){
        vec2 E=vec2(max(ap*.7,.0035),0.); vec3 N=normalize(vec3(giant(P+E.xyy)-giant(P-E.xyy),giant(P+E.yxy)-giant(P-E.yxy),giant(P+E.yyx)-giant(P-E.yyx))+1e-6);
        vec3 K=M*normalize(MOON),U=vec3(0.,1.,0.); float ao=clamp(giant(P+N*.05)/.05,0.,1.)*clamp(giant(P+N*.014)/.014*.6+.4,0.,1.);
        float cloth=noise(vec2(atan(P.z,P.x)*9.,P.y*46.))*.5+noise(P.xy*95.)*.5,wet=smoothstep(.42,.05,P.y);
        vec3 al=mix(vec3(.060,.062,.056),vec3(.115,.108,.092),cloth)*mix(1.,.55,wet); // 바래고 젖은 천
        float fre=pow(1.-max(dot(N,-d),0.),2.6),back=smoothstep(-.35,.75,dot(N,K));
        vec3 c=al*(vec3(.52,.62,.56)*(.35+.65*max(dot(N,normalize(vec3(-.35,.75,.55))),0.))*ao); // 안개에 퍼진 차가운 빛
        c+=vec3(.95,.23,.11)*fre*back*.62*(.45+.55*ao); // 붉은 달이 만드는 테두리 빛
        c+=vec3(.40,.46,.44)*pow(max(dot(reflect(d,N),normalize(vec3(-.2,.8,.5))),0.),22.)*wet*.35;
        col=mix(col,c,cov*uShade.w); t=mix(t,qn*H,step(.5,cov*uShade.w)); veil=.40*cov*uShade.w; }
    } }
  // 안개
  float low=exp(-max(rd.y,0.)*mix(7.,16.,uProg));
  float f=(1.-exp(-min(t,420.)*dens))*low;
  vec2 q=rd.xy/rd.z*vec2(2.2,5.); vec2 wq=vec2(fbm(q+uTime*.05),fbm(q+vec2(5.2,1.3)-uTime*.04));
  float mist=fbm(q+wq*2.2+vec2(uTime*.07,uTime*.02));
  float band=exp(-abs(rd.y+.02)*mix(5.,14.,uProg));
  f+=fogPatch*uFog*mix(.30,.14,uProg);
  f=clamp(f*(.55+.9*mist)+uFog*mix(.62,.10,uProg)*band*smoothstep(.25,.75,mist),0.,.97);
  vec3 fogc=mix(vec3(.20,.235,.29),vec3(.34,.37,.42),mist)+vec3(.12,.13,.15)*moon*pow(max(dot(rd,normalize(MOON)),0.),8.);
  if(HAUNT) fogc=mix(vec3(dot(fogc,vec3(.34))),fogc,.35)*vec3(.60,.67,.60);
  if(MARKET) fogc*=vec3(1.16,.94,.84); if(NIGHT) fogc*=vec3(.50,.56,.68); if(CANYON) fogc*=vec3(1.18,1.02,.76); if(STORM) fogc=fogc*vec3(.62,.70,.74)+vec3(.20,.23,.30)*uFlash; if(AURORA) fogc=fogc*vec3(.42,.62,.68)+vec3(0.,.035,.022);
  fogc+=lamp*.30*exp(-length((rd.xy/rd.z-vec2(0.,-alt/D))*vec2(1.,1.7))*9.)*mix(.6,.35,uProg);
  col=mix(col,fogc*.72,f*(1.-.55*veil));
  // 활주로 불빛
  vec3 L=vec3(0.); float px=1.6/uRes.x;
  for(int i=0;i<13;i++) for(int k=0;k<2;k++){
    float zz=D+float(i)*len/12.; if(zz<1.5) continue; vec2 g=vec2((k==0?-W:W)/zz,-alt/zz); vec2 e=rd.xy/rd.z-g;
    float r=dot(e,e), size=.0000026+.0009/(zz*zz)*.4+px*px*.25;
    vec3 tint=i==0?vec3(.25,1.,.45):i>10?vec3(1.,.28,.18):lamp;
    if(HAUNT){ float h1=hash(vec2(float(i),float(k)+.5)); tint*=h1<.34?0.:.35+.65*smoothstep(.25,.6,noise(vec2(uTime*(.8+h1),h1*40.))); } // 몇 개는 꺼졌고 나머지는 꺼져 간다
    L+=tint*(size/(r+size*.35))*exp(-zz*dens*.55)*.55;
  }
  for(int i=1;i<8;i++){ float zz=D-float(i)*mix(6.,1.6,uProg); if(zz<2.) continue; vec2 e=rd.xy/rd.z-vec2(0.,-alt/zz); // 진입등이 활주로 쪽으로 달린다
    float run=.45+1.5*smoothstep(.75,1.,fract(uTime*.9+float(i)*.14)); float size=.0000022+px*px*.25; L+=vec3(.85,.92,1.)*run*(size/(dot(e,e)+size*.35))*exp(-zz*dens*.55)*.4; }
  if(!HAUNT) for(int j=0;j<2;j++){ // 등대 불빛이 돌며 안개를 훑는다
    vec4 B=bk[j]; float al=j==0?ba.x:ba.y,zz=B.z; if(al<.02||zz<3.) continue;
    vec2 e=rd.xy/rd.z-vec2(B.x,B.y+5.35*B.w-alt)/zz; float th=uTime*(j==0?.75:.55)+float(j)*2.,face=max(0.,-cos(th)),at=exp(-zz*dens*(j==0?.5:.22))*al;
    float sz=.000010*(j==0?1.:2.2)+px*px*.3; L+=lamp*(.5+2.2*pow(face,24.))*sz/(dot(e,e)+sz*.35)*at;
    float dir=sin(th),along=e.x*sign(dir),beam=exp(-abs(e.y-e.x*.03)*mix(90.,26.,clamp(along*1.6,0.,1.)))*smoothstep(0.,.02,along)*exp(-along*(j==0?2.2:1.1))*abs(dir);
    L+=vec3(1.,.88,.62)*beam*(j==0?.17:.34)*max(uFog,.45)*at*(.6+.8*mist); }
  if(MARKET) for(int i=0;i<16;i++){ // 시장에서 떠오르는 풍등
    float fi=float(i),h1=hash(vec2(fi,3.1)),h2=hash(vec2(fi,7.7)),up=fract(uTime*.012*(.7+.6*h2)+h1); float zz=D+len*(.05+.6*h2); if(zz<3.) continue;
    vec2 e=rd.xy/rd.z-vec2((mod(fi,2.)<.5?-1.:1.)*(9.+27.*hash(vec2(fi,1.9)))+sin(uTime*.2+fi)*1.5,2.+up*44.-alt)/zz; float r=1.05/zz+px*.5,on=smoothstep(0.,.08,up)*smoothstep(1.,.75,up)*exp(-zz*dens*.18);
    e.x*=1.25; vec3 tint=mix(vec3(1.,.42,.16),vec3(1.,.72,.34),h1); L+=tint*on*(smoothstep(r,r*.55,length(e))*.75*(1.-.4*smoothstep(-r,r,e.y))+.16*r*r/(dot(e,e)+r*r*.35)); }
  if(!HAUNT) for(int i=0;i<5;i++){ float fi=float(i); vec3 w=vec3(-13.5-fi*2.3,1.1+hash(vec2(fi,2.))*.8,D+len*(.10+.055*fi)); if(w.z<2.) continue; vec2 e=rd.xy/rd.z-vec2(w.x,w.y-alt)/w.z; // 활주로 옆 마을 불빛
    float sz=.0000016+px*px*.16; L+=lamp*.45*sz/(dot(e,e)+sz*.4)*exp(-w.z*dens*.55); }
  // 다른 비행기의 항법등: 왼쪽 빨강, 오른쪽 초록, 흰 섬광
  for(int i=0;i<10;i++){ vec4 a=uT[i]; if(a.w<.01) continue; float fi=float(i);
    const float SP=${TRAFFIC.wing.toFixed(3)}; float fade=a.w,haze=1.-exp(-a.z*.020*uFog),size=(.0000075/(1.+a.z*.10)+px*px*.22);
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
  { vec2 g=(gl_FragCoord.xy*2.-uRes)/uRes.x; // 창밖을 스치는 바람과 비
    if(uGust>.02){ float dir=uWind<0.?-1.:1.; vec2 u=vec2(g.x*1.6-dir*uTime*2.6,g.y*30.+sin(g.x*3.+uTime)*.8); float st=smoothstep(.70,.95,tiled(u)*.72+tiled(u*vec2(2.3,1.9)+7.)*.32); col=mix(col,CANYON?vec3(.34,.27,.17):AURORA?vec3(.30,.40,.46):vec3(.2),st*.42*uGust); }
    if(STORM) for(int i=0;i<2;i++){ float k=1.+float(i)*.7; vec2 u=vec2(g.x+g.y*.16,g.y)*vec2(46.,3.2)*k; u.y+=uTime*(9.+4.*float(i)); float r=hash(floor(vec2(u.x,u.y+hash(vec2(floor(u.x),2.))*9.))); col+=vec3(.20,.24,.29)*step(.86,r)*smoothstep(.5,.1,abs(fract(u.x)-.5))*(.115+uFlash*.4)/k; }
    if(AURORA) for(int i=0;i<2;i++){ float k=1.+float(i)*.8; vec2 u=g*7.*k+vec2(uTime*(-.3-uWind*uGust*1.4),uTime*(.8+.3*float(i))); vec2 c=floor(u); vec2 o=vec2(hash(c),hash(c+9.))*.7+.15; col+=vec3(.55,.62,.68)*smoothstep(.075,.02,length(fract(u)-o))*step(.45,hash(c+4.))*.38/k; } // 눈송이
  }
  col=1.-exp(-col*2.05); col=pow(col,vec3(.86));
  col*=1.-.25*dot(p,p)*.6; col+=(hash(gl_FragCoord.xy+fract(uTime))-.5)*.014;
  gl_FragColor=vec4(col,1.);
}`;
const canvas = document.createElement('canvas');
canvas.className = 'sky'; canvas.style.opacity = 0; canvas.setAttribute('aria-hidden', 'true');
const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const flight = newFlight();
let onSway = () => {}, was = null;
const want = { prog: 0, fog: 1, alarm: 0, land: 0, flare: 0 }, cur = { ...want };
let touching = null; // 착륙 장면: { at: 시작한 때, d: 그때의 거리 }
let loc, shown = [], prev = 0, scale = 1, slow = 0, queued = false;

// 전진하는 느낌. 바다와 바위섬은 끝없이 흐르고, 활주로는 지금 칸에 맞는 거리에서 조금만 더 다가온다
const place = CRUISE.islets.map(([x, z, r, h]) => ({ x, z, r, h, a: 1, wait: 0 }));
let blowing = false, wind = 0, gusting = 0, strike = 0, bolt = { x: 0, seed: 0, at: -99, next: 3 };
let shade = { x: 18, z: 70, at: -99, next: 0 };
let scene = 0, right = false, flow = 0, stage = 0, runway = 6, since = 0;
const distance = () => 330 - 314 * cur.prog ** .75 - cur.land * CRUISE.rollout;
const length = () => 120 + 30 * cur.prog;
function reset() { touching = null; Object.assign(cur, want); CRUISE.islets.forEach(([x, z, r, h], i) => Object.assign(place[i], { x, z, r, h, a: z < distance() - CRUISE.coast - r || Math.abs(x) > 100 ? 1 : 0, wait: 0 })); }
function cruise(dt, k) {
  since += dt;
  const near = stage >= runway ? CRUISE.final : (stage + CRUISE.creep * (1 - Math.exp(-since / CRUISE.creepTime))) / runway * CRUISE.final, before = distance();
  want.prog = want.land ? 1 : near;
  if (touching) { // 고른 속도로 내려와 활주로 끝을 넘은 뒤 바퀴가 닿고, 활주로를 달리며 천천히 멈춘다
    const t = (performance.now() - touching.at) / 1000, edge = CRUISE.touch - .8, down = Math.min(1, t / edge), run = Math.min(1, Math.max(0, t - edge) / (CRUISE.stop - edge)), low = Math.max(0, down * 2 - 1);
    cur.prog = ((330 - touching.d + (touching.d - 16) * down) / 314) ** (4 / 3); cur.flare = low * low * (3 - 2 * low); cur.land = run * (2 - run);
    if (t > CRUISE.touch && !touching.hit) { touching.hit = true; nudge(flight, 'touchdown'); }
    flight.calm = touching.hit ? FLIGHT.ground + FLIGHT.rumble * (1 - run) : .5;
    if (run === 1) touching = null;
  } else
  for (const n in want) cur[n] += (want[n] - cur[n]) * (n === 'land' || n === 'flare' ? 1 - Math.exp(-dt * .6) : want.land ? 1 - Math.exp(-dt * .8) : k);
  const gone = Math.max(0, before - distance()) + CRUISE.speed * (want.land ? 0 : 1) * dt, shore = distance() - CRUISE.coast;
  flow += gone;
  for (const [i, p] of place.entries()) {
    const side = Math.abs(p.x) > 100;
    p.z -= gone;
    p.a = Math.min(1, p.a + dt / 5);
    if (p.z + p.r > 0) continue;
    // 지나간 섬은 잠시 뒤 먼 안개 속에서 다시 나타난다. 가운데 섬은 해안까지 바다가 남아 있을 때만
    p.a = 0; p.wait -= dt;
    const far = side ? 300 + Math.random() * 60 : shore - p.r - 8 - Math.random() * 20;
    if (p.wait > 0 || (!side && far < 58)) continue;
    const [x] = CRUISE.islets[i];
    if (place.some(o => o !== p && o.z > 0 && Math.hypot(o.x - x, o.z - far) < (o.r + p.r) * 1.6)) continue;
    Object.assign(p, { z: far, x: x + (side ? Math.sign(x) * Math.random() * 14 : (Math.random() - .5) * 6), wait: 1 + Math.random() * 5 });
  }
}
// 셰이더 준비는 오래 걸릴 수 있다. 화면을 먼저 띄우고, 다 될 때까지 기다리는 동안에도 버튼은 눌린다
function setup() {
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram(), later = gl.getExtension('KHR_parallel_shader_compile'), parts = [];
  parts.push(make(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }'), make(gl.FRAGMENT_SHADER, FRAG));
  for (const s of parts) gl.attachShader(pr, s);
  gl.linkProgram(pr);
  const check = () => {
    if (gl.isContextLost()) return;
    if (later && !gl.getProgramParameter(pr, later.COMPLETION_STATUS_KHR)) return setTimeout(check, 50);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return console.warn(parts.map(s => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(pr));
    arrange(pr); plan();
  };
  check();
}
function arrange(pr) {
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'a'), 2, gl.FLOAT, false, 0, 0);
  loc = Object.fromEntries(['uRes', 'uTime', 'uRoll', 'uProg', 'uFog', 'uAlarm', 'uSway', 'uFlow', 'uD', 'uLand', 'uI', 'uA', 'uT', 'uPlace', 'uWind', 'uFlash', 'uGust', 'uBolt', 'uShade', 'uSide'].map(n => [n, gl.getUniformLocation(pr, n)]));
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
  if (still) { want.prog = want.land ? 1 : stage / runway * CRUISE.final; reset(); } else cruise(dt, k);
  shown = shown.filter(a => a.on > .02 || a.live);
  for (const a of shown) { a.z += (a.to - a.z) * k; a.on += ((a.live ? 1 : 0) - a.on) * k; }
  if (still) settle(flight); else stepFlight(flight, dt);
  onSway((flight.target + (flight.roll.x - flight.target) * .12) / FLIGHT.tilt); // 자세계도 창밖과 함께 움직인다. 바람의 흔들림은 조금만 보여야 '수평'과 헷갈리지 않는다
  if (!loc) return;
  const r = canvas.getBoundingClientRect(), q = Math.min(devicePixelRatio || 1, 2, Math.sqrt((r.width > 480 ? 900000 : 320000) / (r.width * r.height || 1))) * scale, w = Math.max(2, Math.round(r.width * q)), h = Math.max(2, Math.round(r.height * q));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0, 0, w, h);
  gl.uniform2f(loc.uRes, w, h); gl.uniform1f(loc.uTime, still ? 12 : ms / 1000 % 3600); gl.uniform1f(loc.uRoll, flight.roll.x); gl.uniform3f(loc.uSway, flight.yaw.x, flight.pitch.x, flight.heave.x); gl.uniform1f(loc.uProg, cur.prog); gl.uniform1f(loc.uFog, cur.fog); gl.uniform1f(loc.uAlarm, cur.alarm);
  gl.uniform1f(loc.uPlace, scene); gl.uniform1f(loc.uSide, right ? -1 : 1);
  { // 거인: 서서히 나타났다 사라진다. 바다에 선 것은 물과 함께 다가오고, 활주로가 가까우면 활주로 옆 땅에 선다
    const now = ms / 1000, D = distance();
    const rushing = !still && Math.abs(want.prog - cur.prog) > .015; // 빠르게 나아가는 동안에는 나타나지 않는다
    if (scene === 6 && !rushing && now > shade.next) { const side = Math.random() < .5 ? -1 : 1, land = D < 128; shade = { land, x: side * (land ? 14 : 15 + Math.random() * 9), z: land ? D + 26 : Math.min(112, D - 46), at: now, next: now + 20 + Math.random() * 14, flow }; shade.from = shade.z; }
    const age = now - shade.at, on = still ? 1 : age > 0 && age < 8 ? Math.min(1, Math.sin(Math.PI * age / 8) * 1.5) ** 1.5 : 0;
    if (shade.land) shade.z = D + 26; else if (!still) shade.z = shade.from - (flow - shade.flow);
    if (!still && shade.z < 26 && now - shade.at < 8) shade.next = Math.min(shade.next, now + 4); // 제대로 보이기 전에 지나쳤으면 곧 다시
    gl.uniform4f(loc.uShade, shade.x, shade.z, 19, scene === 6 && !cur.land ? on * Math.max(0, Math.min(1, (shade.z - 26) / 14)) : 0);
  }
  { // 번개는 5~12초에 한 번만, 한 번 밝아졌다 부드럽게 사라진다. 눈이 부시지 않게 깜빡이지는 않는다
    const now = ms / 1000; gusting += ((blowing ? 1 : 0) - gusting) * k;
    if (scene >= 4 && !still && now > bolt.next && (scene === 4 || (scene === 5 && !bolt.next))) bolt = { x: (Math.random() - .5) * .9, seed: Math.random() * 50, at: now, next: now + 5 + Math.random() * 7 };
    const age = now - bolt.at, flash = still || age < 0 ? 0 : Math.min(1, age / .06) * Math.exp(-age * 2.4);
    gl.uniform1f(loc.uWind, wind); gl.uniform1f(loc.uGust, gusting); gl.uniform1f(loc.uFlash, scene >= 4 && flash > .004 ? flash * .8 : 0); gl.uniform2f(loc.uBolt, bolt.x, bolt.seed);
  } gl.uniform1f(loc.uFlow, flow); gl.uniform1f(loc.uD, distance()); gl.uniform1f(loc.uLand, cur.flare);
  gl.uniform4fv(loc.uI, new Float32Array(place.flatMap(p => [p.x, p.z, p.r, p.h]))); gl.uniform1fv(loc.uA, new Float32Array(place.map(p => p.a)));
  const t = new Float32Array(40); shown.sort((a, b) => a.to - b.to).slice(0, 10).forEach((a, i) => { const w = still ? 0 : ms / 1000, x = a.x + Math.sin(w * .31 + a.id) * .012, y = a.y + Math.sin(w * .47 + a.id * 2.3) * .007, z = a.z * (1 + Math.sin(w * .19 + a.id * 1.7) * .05); t.set([x * z, y * z, z, a.on], i * 4); });
  gl.uniform4fv(loc.uT, t); gl.drawArrays(gl.TRIANGLES, 0, 3); canvas.style.opacity = 1;
}
function plan() { if (!queued) { queued = true; requestAnimationFrame(draw); } }
if (gl) {
  requestAnimationFrame(() => setTimeout(setup)); // 첫 화면이 그려진 다음에
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); loc = null; });
  canvas.addEventListener('webglcontextrestored', setup);
  document.addEventListener('visibilitychange', plan); addEventListener('resize', plan);
}
// 게임 상태를 풍경의 목표값으로 옮긴다
export function setSky({ pos = 0, tilt = 0, planes = [], fog = 1, alarm = 0, runway: goal = 6, gears = 0, flaps = 0, landed = false, live = false, place: to = 0, wind: blow = 0, strike: hit = 0, seat = 0 }) {
  right = seat === 1;
  if (blow) wind = blow; else if (gusting < .05) wind = 0;
  scene = to; blowing = !!blow;
  if (hit && hit !== strike) bolt.next = shade.next = 0; // 이번 라운드의 번개가 친다
  strike = hit;
  if (pos !== stage) { const back = pos < stage; stage = pos; since = 0; if (back) { want.prog = pos / goal * CRUISE.final; want.land = want.flare = 0; reset(); } }
  runway = goal; Object.assign(want, { fog, alarm, land: landed ? 1 : 0, flare: landed ? 1 : 0 });
  flight.target = -tilt * FLIGHT.tilt;
  flight.calm = landed ? FLIGHT.ground : Math.abs(tilt) === CONFIG.tiltCrash - 1 ? FLIGHT.danger : 1;
  if (blow && !landed) flight.calm *= FLIGHT.windy;
  if (live && was) { // 방금 달라진 일에 맞춰 기체가 출렁인다
    if (pos > was.pos) nudge(flight, 'forward');
    if (gears > was.gears) nudge(flight, 'gear');
    if (flaps > was.flaps) nudge(flight, 'flap');
    if (landed && !was.landed && !still) touching = { at: performance.now(), d: distance() };
    if (alarm && !was.alarm) nudge(flight, 'crash');
  }
  was = live ? { pos, gears, flaps, landed, alarm } : null;
  const list = planes.flatMap((n, i) => i < pos || i - pos >= TRAFFIC.ahead ? [] : Array.from({ length: n }, (_, j) => ({ id: i * 10 + j, to: TRAFFIC.near + (i - pos) * TRAFFIC.step, x: TRAFFIC.lanes[i][j][0], y: TRAFFIC.lanes[i][j][1] })));
  for (const a of shown) a.live = false;
  for (const a of list) { const o = shown.find(b => b.id === a.id); if (o) Object.assign(o, { to: a.to, live: true }); else shown.push({ ...a, z: a.to, on: 0, live: true }); }
  plan();
}
export const watchSway = fn => { onSway = fn; };
export function mountSky(host) { if (host && canvas.parentNode !== host) host.prepend(canvas); plan(); }
