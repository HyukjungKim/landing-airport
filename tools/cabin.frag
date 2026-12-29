// 조종석 내부. raymarched SDF로 빚은 창틀, 천장 스위치판, 차양에 PBR 재질과 조명을 입힌다. tools/bake.mjs가 읽는다
precision highp float;
uniform vec2 uRes; uniform float uH, uHome; uniform vec3 uSky; uniform vec2 uOff; float guard=1.; // guard: 이웃 칸을 건너뛰지 않게 막는 거리. 그늘 계산에서는 끈다
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
float smax(float a,float b,float k){ float h=clamp(.5+.5*(a-b)/k,0.,1.); return mix(b,a,h)+k*h*(1.-h); }
float smin(float a,float b,float k){ return -smax(-a,-b,k); }
float side(vec2 p,vec2 a,vec2 b){ vec2 d=normalize(b-a); return dot(p-a,vec2(-d.y,d.x)); }
float quad(vec2 p,vec2 a,vec2 b,vec2 c,vec2 d,float k){ return smax(smax(side(p,a,b),side(p,b,c),k),smax(side(p,c,d),side(p,d,a),k),k); }
float T,B; // 창의 위아래
// 정면 유리 두 장과 옆 유리. 음수가 유리 안쪽
float panes(vec2 p){
  p.y+=.045*p.x*p.x; float k=.055;
  float d=quad(p,vec2(-.57,T),vec2(.360,T+.012),vec2(.404,B),vec2(-.80,B-.02),k);
  d=min(d,quad(p,vec2(.452,T+.010),vec2(.80,T-.01),vec2(.945,B+.01),vec2(.494,B),k));
  d=min(d,quad(p,vec2(-1.5,T-.10),vec2(-.715,T-.012),vec2(-.945,B-.03),vec2(-1.5,B-.05),k));
  return min(d,quad(p,vec2(.925,T-.03),vec2(1.5,T-.16),vec2(1.5,B),vec2(1.075,B),k));
}
float box(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float tube(vec3 p,float r,float h,float e){ vec2 d=vec2(length(p.xy)-r+e,abs(p.z-h*.5)-h*.5+e); return min(max(d.x,d.y),0.)+length(max(d,0.))-e; }
float stick(vec3 p,vec3 a,vec3 b,float ra,float rb){ vec3 q=p-a,d=b-a; float h=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*h)-mix(ra,rb,h); }
// 스위치 하나. x와 y는 판 위의 위치, z는 판에서 솟은 높이. 종류: 토글, 다이얼, 불 켜지는 단추, 보호 덮개
float gadget(vec3 q,float h,float up){
  if(h<.36){ float d=min(tube(q,.0125,.005,.0015),tube(q,.0085,.010,.002)); return min(d,stick(q,vec3(0.,0.,.008),vec3(0.,up*.013,.031),.0034,.0056)); }
  if(h<.60){ float a=atan(q.y,q.x),r=.0165+.0009*cos(a*18.); float d=tube(q,r,.017,.003); d=max(d,-box(q-vec3(0.,.010,.018),vec3(.0014,.008,.0025),.0006)); return min(d,tube(q,.0215,.003,.001)); }
  if(h<.90) return min(box(q-vec3(0.,0.,.003),vec3(.0215,.0175,.004),.002),box(q-vec3(0.,0.,.006),vec3(.0175,.0135,.0055),.003));
  float d=box(q-vec3(0.,.002,.010),vec3(.0125,.0185,.011),.005); return min(d,box(q-vec3(0.,0.,.002),vec3(.018,.023,.003),.001));
}
const float CELL=.060;
// 같은 종류끼리 넉 칸씩 줄지어 놓는다. 보호 덮개는 드물게
float kind(vec2 c){ float h=hash(vec2(floor((c.x+22.)/4.),c.y)+2.3); if(hash(c+7.9)>.965) return .95; return h<.40?.2:h<.66?.5:.75; }
vec3 ceilO,ceilV,ceilN;
vec3 onCeil(vec3 p){ vec3 q=p-ceilO; return vec3(q.x,dot(q,ceilV),dot(q,ceilN)); }
float panelEdge(vec2 q){ return max(abs(q.x)-.665,max(.020-q.y,q.y-.60)); }
float zone; // 1 천장, 2 차양, 0 창틀만. 광선마다 필요한 것만 계산한다
vec2 map(vec3 p){
  float pn=panes(p.xy),z=p.z-(1.-.09*p.x*p.x);
  // 창틀: 유리 자리를 파낸 두꺼운 벽. 기둥 가운데가 살짝 부풀었다
  float d=smax(abs(z+.012*smoothstep(0.,.045,pn))-.022,-pn,.016),m=1.;
  float seal=max(abs(pn-.004)-.0065,abs(z+.018)-.010)-.002; if(seal<d){ d=seal; m=2.; }
  if(pn>.0&&pn<.09){ // 기둥을 따라 박힌 납작한 나사
    for(int i=0;i<3;i++){ vec2 a=i==0?vec2(-.642,T):i==1?vec2(.407,T):vec2(.862,T-.02),b=i==0?vec2(-.873,B):i==1?vec2(.450,B):vec2(1.010,B); vec2 u=normalize(b-a); float l=dot(p.xy-a,u),w=dot(p.xy-a,vec2(-u.y,u.x)); l=mod(l,.062)-.031; vec3 q=vec3(l,w,z+.033); float r=length(q.xy)-.0068; float s=max(r,abs(q.z)-.0028)-.0008; s=max(s,-max(abs(q.x*.8+q.y*.6)-.0011,-q.z-.0025)); if(s<d){ d=s; m=4.; } } }
  if(zone>.5&&zone<1.5){
    vec3 q=onCeil(p); float e=panelEdge(q.xy);
    float lining=-q.z+.0; lining=max(lining,-q.z-.03); float shell=abs(q.z+.022)-.022; shell=smax(shell,-(e-.008),.010); if(shell<d){ d=shell; m=1.; } // 천장 마감
    float pl=max(abs(q.z+.012)-.004,e); vec2 mo=vec2(CELL*4.,CELL*3.),g=abs(mod(q.xy-vec2(mo.x*.5,.020)+mo*vec2(0.,0.),mo)-mo*.5); float seam=min(mo.x*.5-g.x,mo.y*.5-g.y); pl+=.0035*(1.-smoothstep(.0,.0028,seam)); if(pl<d){ d=pl; m=5.; }
    if(q.z>-.02&&q.z<.05){ vec2 c=floor(vec2(q.x,q.y-.020)/CELL),f=(fract(vec2(q.x,q.y-.020)/CELL)-.5)*CELL; float h=kind(c); vec3 w=vec3(f.x,f.y+.004,q.z+.008);
      if(abs(q.x)<CELL*11.&&c.y>=0.&&c.y<9.&&hash(c+9.1)>.10){ float s=gadget(w,h,hash(c+1.3)<.7?-1.:1.); if(s<d){ d=s; m=h<.36?6.:h<.60?7.:h<.90?8.:9.; } }
      if(guard>.5) d=min(d,max(CELL*.5-max(abs(f.x),abs(f.y)),.004)+.004); }
  }
  if(zone>1.5){
    // 차양: 가죽을 씌운 둥근 덮개. 아래쪽 앞면은 조작판
    float top=B-.010+.030*(1.-(p.x-.18)*(p.x-.18)); float lip=.880;
    vec3 q=vec3(p.x,p.y-(top-.034),p.z-(lip+.12)); float hood=box(q,vec3(3.,.034,.120),.026); hood+=.0007*noise(p.xz*160.)+.0004*noise(p.xy*230.); if(hood<d){ d=hood; m=10.; }
    float face=box(vec3(p.x,p.y-(top-.30),p.z-(lip+.075)),vec3(3.,.25,.05),.004); if(face<d){ d=face; m=11.; }
  }
  return vec2(d,m);
}
vec3 normal(vec3 p,float e){ vec2 k=vec2(1.,-1.); return normalize(k.xyy*map(p+k.xyy*e).x+k.yyx*map(p+k.yyx*e).x+k.yxy*map(p+k.yxy*e).x+k.xxx*map(p+k.xxx*e).x); }
float occlude(vec3 p,vec3 n){ float s=0.,w=1.; for(int i=1;i<=5;i++){ float h=.004+.013*float(i)*float(i)*.42; s+=(h-map(p+n*h).x)*w; w*=.72; } return clamp(1.-7.5*s,0.,1.); }
float shade(vec3 p,vec3 l){ float r=1.,t=.004; for(int i=0;i<18;i++){ float h=map(p+l*t).x; r=min(r,10.*h/t); t+=clamp(h,.004,.03); if(r<.02||t>.22) break; } return clamp(r,0.,1.); }
vec3 lit(vec3 n,vec3 v,vec3 l,vec3 base,float rough,float metal){ // Cook-Torrance: GGX + Schlick Fresnel
  vec3 h=normalize(v+l); float nl=max(dot(n,l),0.),nv=max(dot(n,v),.02),nh=max(dot(n,h),0.),a=rough*rough,a2=a*a,D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)+1e-4),k=(rough+1.)*(rough+1.)/8.,G=nl/(nl*(1.-k)+k)*nv/(nv*(1.-k)+k);
  vec3 f0=mix(vec3(.04),base,metal),F=f0+(1.-f0)*pow(1.-max(dot(h,v),0.),5.);
  return (base*(1.-metal)*(1.-F)/3.1416+min(D*G/(4.*nl*nv+.01),6.)*F)*nl*3.1416;
}
void main(){
  vec2 s=((gl_FragCoord.xy+uOff)*2.-uRes)/uRes.x; vec3 rd=normalize(vec3(s,1.));
  T=uH*(uHome>.5?.60:.84); B=-uH*(uHome>.5?.80:.62);
  float yA=T+.075,yB=uH*.60; ceilO=vec3(.18,yA,.985); ceilV=normalize(vec3(0.,yB-yA,-.40)); ceilN=normalize(vec3(0.,-.40,-(yB-yA)));
  zone=uHome>.5&&s.y>T-.13?1.:s.y<B+.24?2.:0.;
  float hit=uRes.x>2000.?.25/uRes.x:.0004; // 크게 구울수록 더 바짝 다가가야 물결무늬가 생기지 않는다
  float t=.50,near=1.,tn=t,mt=0.;
  if(zone>.5||panes(s*.96)>-.05||panes(s*1.03)>-.05) for(int i=0;i<320;i++){ vec2 h=map(rd*t); if(h.x<near){ near=h.x; tn=t; mt=h.y; } if(h.x<hit) break; t+=h.x*.5; if(t*rd.z>1.12) break; }
  float px=1.3/uRes.x,cov=1.-smoothstep(px*.4,px*1.6,near);
  float pn; vec3 col=vec3(0.);
  if(cov>0.){
    guard=0.; vec3 p=rd*tn,v=-rd,n=normal(p,max(.0009,px*.8)); float ao=occlude(p,n),m=mt; pn=panes(p.xy);
    float grime=fbm(p.xy*7.+p.z*5.),fine=noise(p.xy*140.+p.z*90.);
    vec3 base=vec3(.150,.188,.200); float rough=.56,metal=0.; vec3 glow=vec3(0.);
    // 모서리가 닳아 드러난 금속
    float curve=clamp(map(p-n*.007).x/.007+1.,0.,1.),wear=smoothstep(.18,.55,curve)*smoothstep(.42,.72,noise(p.xy*26.)*.6+fine*.4);
    if(m<1.5){ base*=.72+.55*grime; rough=.48+.22*fine; base=mix(base,vec3(.34,.35,.34),wear*.55); metal=wear*.7; rough=mix(rough,.34,wear); }
    else if(m<2.5){ base=vec3(.012); rough=.62; }
    else if(m<4.5){ base=vec3(.36,.37,.36)*(.7+.5*fine); metal=.9; rough=.36; }
    else if(m<5.8){ base=vec3(.060,.072,.076)*(.75+.5*grime); rough=.52+.2*fine; base=mix(base,vec3(.28),wear*.35); }
    else if(m<6.5){ base=vec3(.52,.52,.50); metal=.95; rough=.27+.15*fine; }
    else if(m<7.5){ base=vec3(.026,.028,.030); rough=.42; }
    else if(m<8.5){ base=vec3(.030,.032,.034); rough=.33; }
    else if(m<9.5){ base=vec3(.30,.045,.030)*(.7+.5*grime); rough=.45; }
    else if(m<10.5){ base=vec3(.030,.029,.028)*(.8+.5*grime); rough=.66+.2*fine; }
    else { base=vec3(.050,.060,.064)*(.7+.6*grime); rough=.6; }
    // 판의 은은한 글씨 조명과 단추 불빛
    if(m>4.6&&m<9.5){
      bool low=zone>1.5; vec3 q=low?vec3(p.x-.18,p.y-(B-.010+.030*(1.-(p.x-.18)*(p.x-.18))-.118),0.):onCeil(p); vec2 c=low?vec2(floor(q.x/CELL),40.):floor(vec2(q.x,q.y-.020)/CELL),f=low?vec2((fract(q.x/CELL)-.5)*CELL,q.y):(fract(vec2(q.x,q.y-.020)/CELL)-.5)*CELL+vec2(0.,.004);
      float h=kind(c),o=hash(c+5.5);
      vec3 amber=vec3(1.,.58,.22);
      if(m<5.8){ float line=step(abs(f.y+(low?.028:.0265)),.0017)*step(abs(f.x),.012+.007*o)*step(.32,noise(vec2(f.x*900.+c.x*31.,c.y*7.))); glow+=amber*line*(.65+.5*o)*(low?.7:1.); float ring=h<.60&&h>=.36?smoothstep(.0014,.0,abs(length(f)-.0245))*step(.35,fract(atan(f.y,f.x)*2.6)):0.; glow+=amber*ring*.55; glow+=amber*.030*exp(-dot(f,f)*1800.); }
      if(m>6.5&&m<7.5) glow+=vec3(1.,.86,.62)*step(abs(f.x),.0013)*step(.003,f.y)*step(f.y,.017)*.75;
      if(m>7.5&&m<8.5&&n.z*(low?-1.:0.)+dot(n,ceilN)*(low?0.:1.)>.75&&abs(f.x)<.0155&&abs(f.y)<.0115){ vec3 k=o<.60?amber*.55:o<.74?vec3(.16,.80,.40):o<.80?vec3(.95,.12,.06):vec3(.05); float words=step(.42,noise(vec2(f.x*620.+c.x*9.,floor(f.y*300.)*5.)))*step(abs(abs(f.y)-.004),.0021)*step(abs(f.x),.011); glow+=k*(.16+.95*words)*(1.-.55*dot(f,f)/.0003*.3); }
    }
    vec2 e=vec2(.004,0.); vec2 g=vec2(panes(p.xy+e.xy)-panes(p.xy-e.xy),panes(p.xy+e.yx)-panes(p.xy-e.yx)); g/=length(g)+1e-4;
    vec3 win=normalize(vec3(-g*1.0,.62)),flood=normalize(vec3(.25*(.18-p.x),-.75,-.42)),room=normalize(vec3(-.25,.55,-.80));
    float reach=exp(-max(pn,0.)*9.);
    vec3 c=lit(n,v,win,base,rough,metal)*uSky*2.1*reach; // 창으로 들어온 빛
    c+=lit(n,v,room,base,rough,metal)*mix(uSky,vec3(.8,.85,.9),.5)*.30*shade(p+n*.003,room); // 뒤쪽 객실의 약한 빛
    c+=lit(n,v,flood,base,rough,metal)*vec3(1.,.56,.24)*.80*exp(-max(p.y-B,0.)*(uHome>.5?3.4:7.))*(m>9.5?0.:1.); // 계기판에서 올라오는 따뜻한 빛
    if(m>10.5) c+=base*vec3(1.,.60,.28)*2.2*exp(-abs(p.y-(B-.09))*14.);
    if(zone>.5&&zone<1.5) c+=base*vec3(1.,.55,.22)*.55*smoothstep(.10,-.03,panelEdge(onCeil(p).xy))*smoothstep(T+.01,T+.085,p.y);
    c+=base*mix(uSky,vec3(.6),.35)*.30*(.6+.4*n.y);
    c*=mix(.13,1.,ao); c+=glow*mix(.55,1.,ao)*1.05;
    col=sqrt(max(c,0.)*.5);
  }
  gl_FragColor=vec4(col,cov); // 색은 밝기를 눌러 담은 선형 값. 톤은 굽는 쪽에서 입힌다
}
