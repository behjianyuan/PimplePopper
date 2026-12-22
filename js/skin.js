// Skin: a baked complexion texture plus a live shader for pores, light scattering, pimples, wounds, cream and patches.
import * as THREE from 'three';
import { Q } from './quality.js';
export const MAX_P = 40;
export const NOISE = /* glsl */`
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
vec4 noised(vec3 x){vec3 i=floor(x),w=x-i,u=w*w*w*(w*(w*6.-15.)+10.),du=30.*w*w*(w*(w-2.)+1.);
 float a=h13(i),b=h13(i+vec3(1,0,0)),c=h13(i+vec3(0,1,0)),d=h13(i+vec3(1,1,0)),e=h13(i+vec3(0,0,1)),f=h13(i+vec3(1,0,1)),g=h13(i+vec3(0,1,1)),h=h13(i+vec3(1));
 float k0=a,k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+g,k6=a-b-e+f,k7=-a+b+c-d+e-f-g+h;
 return vec4(k0+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z, du*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y));}
float gs(float x){return exp(-min(x*x,60.));}
float vn(vec3 p){return noised(p).x;}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s/.97;}
float blob(vec3 p,vec3 c,vec3 r){vec3 d=(p-c)/r;return exp(-dot(d,d));}
`;
const LIP_OUT = [[-2.53,-3.52],[-2.1,-3.12],[-1.70,-2.80],[-1.2,-2.56],[-.73,-2.42],[-.35,-2.40],[0,-2.50],[.35,-2.40],[.73,-2.42],[1.2,-2.56],[1.70,-2.80],[2.1,-3.12],[2.53,-3.52],[2.2,-3.82],[1.80,-4.08],[1.03,-4.36],[0,-4.46],[-1.03,-4.36],[-1.80,-4.08],[-2.2,-3.82]];

export class Skin {
  constructor(renderer, head) {
    this.r = renderer; this.head = head;
    this.rt = new THREE.WebGLRenderTarget(...Q.bake, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: Q.aniso, depthBuffer: false });
    this.raw = new THREE.WebGLRenderTarget(...Q.bake, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.creamCanvas = document.createElement('canvas'); this.creamCanvas.width = this.creamCanvas.height = 1024;
    this.cream2d = this.creamCanvas.getContext('2d'); this.creamTex = new THREE.CanvasTexture(this.creamCanvas); this.creamTex.colorSpace = THREE.NoColorSpace; this.clearCream();
    const arr = () => Array.from({ length: MAX_P }, () => new THREE.Vector4(0, 0, -999, 0));
    this.u = { tSkin: { value: this.rt.texture }, tCream: { value: this.creamTex }, uCream: { value: 1 }, uFlush: { value: 1 }, uGel: { value: 0 }, uN: { value: 0 }, uA: { value: arr() }, uB: { value: arr() }, uC: { value: arr() }, uSq: { value: new THREE.Vector4() }, uSqAx: { value: new THREE.Vector3(1, 0, 0) }, uDark: { value: 0 }, uOil: { value: 1 } };
    this.bake = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { skin: { value: new THREE.Color() }, lip: { value: new THREE.Color() }, hair: { value: new THREE.Color() }, scalp: { value: 1 }, beard: { value: 0 }, freckle: { value: 0 }, blush: { value: 1 }, age: { value: 0 }, seed: { value: 0 }, L: { value: LIP_OUT.map(a => new THREE.Vector2(...a)) } },
      vertexShader: `attribute vec3 aCanon;varying vec3 c;void main(){c=aCanon;gl_Position=vec4(uv*2.-1.,0.,1.);}`,
      fragmentShader: NOISE + /* glsl */`varying vec3 c;uniform vec3 skin,lip,hair;uniform float scalp,beard,freckle,blush,age,seed;uniform vec2 L[20];
      float lipd(vec2 p){float d=1e9,s=1.;for(int i=0,j=19;i<20;j=i,i++){vec2 e=L[j]-L[i],w=p-L[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);d=min(d,dot(b,b));bvec3 k=bvec3(p.y>=L[i].y,p.y<L[j].y,e.x*w.y>e.y*w.x);if(all(k)||all(not(k)))s*=-1.;}return s*sqrt(d);}
      void main(){vec3 p=c+seed,m=vec3(abs(c.x),c.yz);vec3 a=skin;
       float big=fbm(p*.45)-.5,mid=fbm(p*2.2+9.)-.5,fine=fbm(p*9.)-.5;
       a*=1.+big*.22+mid*.16+fine*.22;
       a=mix(a,a*vec3(1.05,.80,.76),smoothstep(.02,.28,fbm(p*3.4+40.)-.48)*.55);
       float red=blob(m,vec3(4.6,.2,8.8),vec3(2.3,1.9,3.))*.8+blob(c,vec3(0,.5,12.8),vec3(1.5,1.2,1.7))*.85+blob(m,vec3(1.25,-.6,11.2),vec3(.7,.8,1.2))*.7+blob(c,vec3(0,-6.2,11.),vec3(1.8,1.1,2.))*.35+smoothstep(7.6,8.8,m.x)*step(-3.,c.y)*step(c.y,4.5)*.7;
       a*=mix(vec3(1),vec3(1.03,.74,.70),clamp(red*blush*(.75+mid),0.,1.));
       a*=mix(vec3(1),vec3(.80,.70,.72),blob(m,vec3(2.7,2.35,9.6),vec3(1.5,.62,1.6))*.55+blob(m,vec3(1.6,3.2,9.6),vec3(.7,.8,1.2))*.4);
       a*=mix(vec3(1),vec3(.86,.74,.72),blob(m,vec3(3.1,4.35,9.6),vec3(1.7,.45,1.4))*.6);
       a*=mix(vec3(1),vec3(.93,.98,.93),smoothstep(-3.,-7.5,c.y)*smoothstep(4.,9.,c.z)*beard);
       float rough=.50+fine*.14; rough-=.10*blob(c,vec3(0,1.5,12.),vec3(1.4,3.5,2.5))+.08*blob(c,vec3(0,7.8,10.8),vec3(3.4,1.6,2.));
       // freckles and moles
       vec3 q=p*2.6,iq=floor(q);float fr=0.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)for(int k=-1;k<2;k++){vec3 g=iq+vec3(i,j,k),h=h33(g);float r=mix(.08,.32,h.x*h.x);fr=max(fr,(1.-smoothstep(r*.4,r,length(g+h33(g+5.)-q)))*step(.35,h.z)*(.4+.6*h.y));}
       float fz=blob(m,vec3(3.2,1.,10.),vec3(3.,1.8,4.))+.35*blob(c,vec3(0,7.,10.),vec3(5.,2.4,4.))+.12;a*=mix(vec3(1),vec3(.62,.43,.32),fr*fz*freckle);
       q=p*.42;iq=floor(q);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)for(int k=-1;k<2;k++){vec3 g=iq+vec3(i,j,k),h=h33(g+71.);if(h.x>.72){float r=mix(.02,.05,h.y);a*=mix(vec3(1),vec3(.35,.22,.18),1.-smoothstep(r*.6,r,length(g+h33(g+3.)-q)));}}
       // lips
       float ld=lipd(c.xy+(vec2(vn(p*5.),vn(p*5.+9.))-.5)*.07);float lm=(1.-smoothstep(-.10,.05,ld))*smoothstep(8.6,9.4,c.z);
       float cre=vn(vec3(c.x*9.,c.y*1.4,seed))*.6+vn(vec3(c.x*21.,c.y*2.4,seed+4.))*.4;vec3 lc=lip*(.80+.34*cre)*(1.-.25*smoothstep(-3.1,-3.38,c.y)*smoothstep(-3.8,-3.4,c.y));
       a=mix(a,lc,lm*.86);rough=mix(rough,.36+.14*cre,lm);
       // scalp and stubble
       float bp=c.y-.43*c.z-5.5;float sc=smoothstep(-1.2,-.4,bp);sc=max(sc,smoothstep(-1.6,-2.6,c.z)*smoothstep(-6.,-4.2,c.y)*(1.-smoothstep(6.9,7.4,m.x)*step(-3.,c.z)));
       sc=max(sc,smoothstep(6.1,6.7,m.x)*smoothstep(.9,1.6,c.z)*(1.-smoothstep(2.6,3.7,c.z+.5*vn(p*4.)))*smoothstep(.6,2.6,c.y+.8*vn(p*3.))*.5);
       vec3 bq=p*9.;vec3 bi=floor(bq);float dot_=0.;for(int i=0;i<2;i++)for(int j=0;j<2;j++)for(int k=0;k<2;k++){vec3 g=floor(bq-.5)+vec3(i,j,k),h=h33(g);dot_=max(dot_,1.-smoothstep(.12,.34,length(g+.2+.6*h-bq)));}
       a=mix(a,mix(a*.45,hair,.65),sc*scalp*(.62+.38*dot_));
       float bz=smoothstep(3.2,5.2,c.z+m.x*.25);float jaw=smoothstep(-1.7,-3.6,c.y+max(0.,m.x-3.2)*-.32)*smoothstep(-10.5,-8.2,c.y)*bz;jaw*=1.-smoothstep(.12,-.05,ld)*1.;float must=blob(m,vec3(1.1,-1.95,11.),vec3(1.7,.42,2.));
       float bd=clamp(max(jaw*(1.-.5*blob(m,vec3(4.2,-2.,9.),vec3(1.4,1.4,3.))),must),0.,1.)*(1.-lm);a=mix(a,mix(a*.55,hair,.4),bd*beard*(.24+.72*dot_));
       a=max(a,vec3(.002));gl_FragColor=vec4(sqrt(a),clamp(rough,.2,.9));}` });
    const u = this.u;
    this.mat = new THREE.MeshPhysicalMaterial({ roughness: .5, metalness: 0, ior: 1.42, clearcoat: .22, clearcoatRoughness: .34 });
    this.mat.onBeforeCompile = s => { Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aRest,aCanon;attribute float aAO;varying vec3 vR,vC,vNo;varying vec2 vU;varying float vAO;uniform vec4 uSq;uniform vec3 uSqAx;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vR=aRest;vC=aCanon;vNo=normal;vU=uv;vAO=aAO;{vec3 d=aRest-uSq.xyz;float f=exp(-dot(d,d)/1.3);float al=dot(d,uSqAx);transformed+=(-uSqAx*al*.42*f+normal*f*.16)*max(uSq.w,0.)+normal*f*.22*min(uSq.w,0.);}`);
      let lp = THREE.ShaderChunk.lights_physical_pars_fragment;
      const key = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
      if (!lp.includes(key)) console.warn('skin scattering hook missing in this three.js version');
      lp = lp.replace(key, `{float nl=dot(gSmooth,directLight.direction);vec3 w=vec3(.42,.17,.11);vec3 ss=clamp((nl+w)/(1.+w),0.,1.);ss*=ss*.35+.65;reflectedLight.directDiffuse+=directLight.color*mix(ss,vec3(dotNL),vec3(.25,.5,.6))*diffuseBRDF*(1.-F);}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        ${NOISE}
        #define MP ${MAX_P}
        varying vec3 vR,vC,vNo;varying vec2 vU;varying float vAO;uniform sampler2D tSkin,tCream;uniform float uFlush,uCream,uGel,uDark,uOil;uniform int uN;uniform vec4 uA[MP],uB[MP],uC[MP];vec3 gSmooth;vec3 gGrad;float gRough,gWet,gAO,gCream;`)
        .replace('#include <lights_physical_pars_fragment>', lp)
        .replace('#include <map_fragment>', /* glsl */`
        vec4 sk=texture2D(tSkin,vU);vec3 alb=sk.rgb*sk.rgb;gRough=sk.a;gGrad=vec3(0);gWet=0.;gAO=vAO;gCream=0.;
        float px=length(fwidth(vR)),foll=0.;
        { // pores and fine unevenness
          float zone=.35+blob(vec3(abs(vC.x),vC.yz),vec3(2.6,.6,10.5),vec3(2.6,2.2,3.))+.5*blob(vC,vec3(0,7.,11.),vec3(4.,2.,3.));
          float f1=1.-smoothstep(.022,.075,px);
          if(f1>0.){vec3 q=vR*9.5;vec3 b=floor(q-.5);float md=9.;vec3 mr=vec3(0);for(int i=0;i<2;i++)for(int j=0;j<2;j++)for(int k=0;k<2;k++){vec3 g=b+vec3(i,j,k);vec3 r=g+.2+.6*h33(g)-q;float d=dot(r,r);if(d<md){md=d;mr=r;}}
            float e=exp(-md*9.);gGrad+=mr*e*-1.15*zone*f1;foll=e*f1;alb*=1.-.20*e*zone*f1;gRough+=.10*e*f1;}
          float f2=1.-smoothstep(.05,.2,px);vec4 n1=noised(vR*3.1),n2=noised(vR*17.);gGrad+=n1.yzw*.055+n2.yzw*.085*f2*(1.-smoothstep(.015,.05,px)*.6);
        }
        float wob=vn(vR*7.)-.5,wob2=vn(vR*19.)-.5;
        for(int i=0;i<MP;i++){ if(i>=uN)break; vec4 A=uA[i];vec3 dv=vR-A.xyz;float d2=dot(dv,dv),r=A.w; if(d2>r*r*14.+.6)continue;
          vec4 B=uB[i],C=uC[i];float d0=sqrt(d2)+1e-5;vec3 dir=dv/d0;float d=max(0.,d0+(wob*.55+wob2*.2)*r*min(1.,d0/r));
          // inflamed halo
          float halo=exp(-d*d/(r*r*2.3)),core=exp(-d*d/(r*r*.75));float rd=clamp(B.y*(halo*.62+core*.5),0.,1.2);
          alb*=mix(vec3(1),mix(vec3(.98,.40,.36),vec3(.72,.40,.40),uDark),rd);
          // dome
          float s=r*.72;float e=exp(-d*d/(s*s));gGrad+=dir*(-2.*d/(s*s))*e*B.x;gWet=max(gWet,core*clamp(B.x/(r*.5),0.,1.)*.55);
          float hr=B.z;
          if(hr>.004){ float hd=max(0.,d0+wob2*hr*.35);
            if(B.w<.5){float m=1.-smoothstep(hr*.45,hr*1.2,hd);vec3 pc=mix(vec3(.80,.60,.26),vec3(.90,.80,.50),1.-smoothstep(0.,hr*.8,hd));alb=mix(alb,pc*(.93+.2*wob2),m*.88);
              float q=smoothstep(hr*.55,hr*1.05,hd)*(1.-smoothstep(hr*1.05,hr*1.7,hd));alb*=mix(vec3(1),vec3(.95,.62,.55),q*.6);
              gGrad+=dir*(-2.*hd/(hr*hr))*exp(-hd*hd/(hr*hr))*hr*.42;gWet=max(gWet,m);}
            else {float m=1.-smoothstep(hr*.6,hr*1.05,hd);alb=mix(alb,vec3(.035,.022,.014)+.03*wob2,m*.94);float ring=gs((hd-hr*1.5)/(hr*.6));gGrad+=dir*(-(hd-hr*1.5)/(hr*.6))*ring*.8;alb*=1.-.12*ring;gRough=mix(gRough,.42,m);}
          }
          // opened pore, raw skin, blood
          if(C.x>.004){float wr=r*.36;float m=1.-smoothstep(wr*.5,wr*1.25,d);alb=mix(alb,vec3(.27,.030,.022)*(1.-.35*uDark),m*C.x*.9);gGrad+=dir*gs((d-wr)/(wr*.55))*C.x*.85;gWet=max(gWet,m*C.x);float raw=1.-smoothstep(r*.45,r*.95,d+wob2*r*.5);alb=mix(alb,alb*vec3(1.02,.5,.46),raw*C.x*.6);}
          if(C.y>.02){float br=r*.55*C.y;float m=1.-smoothstep(br*.8,br*1.05,d+wob*r*.2);alb=mix(alb,vec3(.30,.006,.004),m*.95);gGrad+=dir*(-1.6*d/max(br,.01))*m;gWet=max(gWet,m*1.3);}
          // hydrocolloid patch
          if(C.z>0.){float pr=max(r*1.75,.42)*mix(1.25,1.,C.z);float m=1.-smoothstep(pr-.02,pr+.012,d0);float ed=gs((d0-pr+.05)/.035);alb=mix(alb,mix(alb,vec3(.86,.77,.66),.42+.4*(1.-smoothstep(0.,pr*.6,d))),m*C.z);gGrad=mix(gGrad,gGrad*.3+dir*-1.1*ed,m*C.z);gRough=mix(gRough,.33,m*C.z);gAO*=1.-.25*gs((d0-pr-.03)/.05)*C.z;}
        }
        if(vU.x<.5){vec2 cu=vec2(vU.x*2.,vU.y);vec3 mk=texture2D(tCream,cu).rgb;
          if(mk.g>.004){float fl=smoothstep(.0,.85,mk.g*(.72+.56*vn(vR*4.5)))*uFlush;float hot=clamp(fl*(.82+.75*foll),0.,.88);alb*=mix(vec3(1),mix(vec3(1.03,.45,.42),vec3(.92,.36,.33),uDark),hot);gWet=max(gWet,fl*.22);}
          if(mk.b>.02){float w=smoothstep(.12,.55,mk.b);float e=1.5/1024.;vec2 g=vec2(texture2D(tCream,cu+vec2(e,0)).b,texture2D(tCream,cu+vec2(0,e)).b)-mk.b;alb=mix(alb,alb*vec3(.80,.42,.10)+vec3(.20,.075,.004),w*.88);gGrad=mix(gGrad,gGrad*.2+noised(vR*vec3(3.,7.,3.)).yzw*.22,w);gGrad+=normalize(cross(vNo,vec3(0,1,0))+1e-4)*g.x*-5.+vec3(0,1,0)*g.y*-5.;gRough=mix(gRough,.12,w);gWet=max(gWet,w);}}
        if(uCream>0.&&vU.x<.5){vec2 cu=vec2(vU.x*2.,vU.y);float cr=texture2D(tCream,cu).r;if(cr>.003){float e=1.6/1024.;float cx=texture2D(tCream,cu+vec2(e,0)).r-cr,cy=texture2D(tCream,cu+vec2(0,e)).r-cr;
          float st=vn(vR*vec3(5.,16.,5.))*.5+vn(vR*11.)*.5;float cov=smoothstep(.05,.98,cr*(.62+.76*st))*uCream;gCream=cov;vec3 cc=mix(vec3(.90,.89,.86),mix(alb*1.04,vec3(.45,.72,.62),.05),uGel);alb=mix(alb,cc,cov*mix(.80,.8,uGel));gGrad=mix(gGrad,gGrad*.25-(noised(vR*vec3(5.,16.,5.)).yzw*.26)*mix(1.,.5,uGel),cov*.9);gRough=mix(gRough,mix(.42,.12,uGel),cov);gWet=max(gWet,cov*uGel);}}
        { float bp=vC.y-.43*vC.z-5.5; gAO*=1.-.6*gs((bp+1.35)/.42); }
        diffuseColor.rgb=alb;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(mix(gRough,.24,clamp(gWet,0.,1.)*.8),.09,1.);`)
        .replace('#include <normal_fragment_maps>', `gSmooth=normal;{vec3 no=normalize(vNo);vec3 g=gGrad;g-=no*dot(g,no);float gl=length(g);g*=min(1.,1.7/max(gl,1e-4));no=normalize(no-g);normal=normalize(normalMatrix*no);gSmooth=normalize(mix(gSmooth,normal,.35));}`)
        .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\nuniform mat3 normalMatrix;`)
        .replace('#include <clearcoat_normal_fragment_begin>', `vec3 clearcoatNormal=normalize(mix(nonPerturbedNormal,normal,.8));`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nmaterial.clearcoat*=uOil+gWet*2.2;material.clearcoat=min(material.clearcoat,1.);`)
        .replace('#include <aomap_fragment>', `{vec3 ao3=pow(vec3(max(gAO,.001)),vec3(.75,1.05,1.15)*1.25);reflectedLight.indirectDiffuse*=ao3;reflectedLight.directDiffuse*=mix(vec3(1),ao3,.55);float so=gAO*gAO;reflectedLight.indirectSpecular*=so;reflectedLight.directSpecular*=mix(.3,1.,so);clearcoatSpecularIndirect*=so;clearcoatSpecularDirect*=so;}`);
    };
    const g = head.parts.skin.geo; this.mesh = new THREE.Mesh(g, this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.bakeScene = new THREE.Scene(); const bm = new THREE.Mesh(g, this.bake); bm.frustumCulled = false; this.bakeScene.add(bm); this.bakeCam = new THREE.Camera();
    // Cheap second pass: spreads skin colour a few pixels past the texture edges so no seam shows. Empty pixels have alpha 0.
    this.fill = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: this.raw.texture }, base: { value: new THREE.Vector3() } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D t;uniform vec3 base;void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(t,0)-1;vec4 c=texelFetch(t,p,0);for(int r=1;r<9&&c.a<.1;r++)for(int i=0;i<8&&c.a<.1;i++){float a=float(i)*.7853982;c=texelFetch(t,clamp(p+ivec2(round(vec2(cos(a),sin(a))*float(r))),ivec2(0),m),0);}gl_FragColor=c.a<.1?vec4(base,.5):c;}` });
    this.fillScene = new THREE.Scene(); const fq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fill); fq.frustumCulled = false; this.fillScene.add(fq);
  }
  setLook(l) {
    const u = this.bake.uniforms; u.skin.value.set(l.skin); u.lip.value.set(l.lip); u.hair.value.set(l.hair);
    for (const k of ['scalp', 'beard', 'freckle', 'blush', 'seed']) u[k].value = l[k] ?? u[k].value;
    const lum = u.skin.value.r * .3 + u.skin.value.g * .6 + u.skin.value.b * .1; this.u.uDark.value = THREE.MathUtils.clamp(1 - lum / .22, 0, 1) * .8;
    const c = u.skin.value, old = new THREE.Color(), oa = this.r.getClearAlpha(); this.r.getClearColor(old);
    this.r.setRenderTarget(this.raw); this.r.setClearColor(0x000000, 0); this.r.clear(); this.r.render(this.bakeScene, this.bakeCam);
    this.fill.uniforms.base.value.set(Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b)); this.r.setRenderTarget(this.rt); this.r.render(this.fillScene, this.bakeCam); this.r.setRenderTarget(null); this.r.setClearColor(old, oa);
  }
  clearCream() { this.cream2d.globalCompositeOperation = 'source-over'; this.cream2d.fillStyle = '#000'; this.cream2d.fillRect(0, 0, 1024, 1024); this.creamTex.needsUpdate = true; }
  // One canvas holds three masks: red = cream, green = flushed skin, blue = wax.
  paint(u, v, size, rgb, k, op = 'screen') { if (u >= .5) return; const x = u * 2 * 1024, y = (1 - v) * 1024, g = this.cream2d, a = g.createRadialGradient(x, y, 0, x, y, size); a.addColorStop(0, `rgba(${rgb},${k})`); a.addColorStop(.6, `rgba(${rgb},${k * .62})`); a.addColorStop(1, `rgba(${rgb},0)`); g.globalCompositeOperation = op; g.fillStyle = a; g.fillRect(x - size, y - size, size * 2, size * 2); g.globalCompositeOperation = 'source-over'; this.creamTex.needsUpdate = true; }
  dab(u, v, size) { this.paint(u, v, size, '255,0,0', .34); }
  cool(u, v, size) { this.paint(u, v, size, '255,0,255', .10, 'multiply'); }
  wipeWax() { const g = this.cream2d; g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ffff00'; g.fillRect(0, 0, 1024, 1024); g.globalCompositeOperation = 'source-over'; this.creamTex.needsUpdate = true; }
  setPimples(list) {
    this.u.uN.value = list.length;
    list.forEach((p, i) => { this.u.uA.value[i].set(p.rest.x, p.rest.y, p.rest.z, p.r); this.u.uB.value[i].set(p.h, p.red, p.head, p.kind === 'black' ? 1 : 0); this.u.uC.value[i].set(p.wound, p.blood, p.patch, p.seed); });
  }
}
