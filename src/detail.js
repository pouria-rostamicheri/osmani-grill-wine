// Per-pixel surface detail for food, coal and skin: colour, gloss and fine relief from 3D noise in object space.
const LIB = `
varying vec3 vObj;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return n3(p)*.5+n3(p*2.03+7.)*.27+n3(p*4.1+3.)*.15+n3(p*8.3)*.08;}
vec3 relief(vec3 pos,vec3 N,float h){vec3 sx=dFdx(pos),sy=dFdy(pos);vec3 r1=cross(sy,N),r2=cross(N,sx);float det=dot(sx,r1);
 vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(det)*N-g);}
float fH;float fR;`;

const KIND = {
  // minced lamb: crumbly grain, fat and onion flecks, seared ridges, patches of fat gloss
  mince: `float a=fb(p*9.),g=n3(p*46.),s=n3(p*95.);float cr=g*.6+s*.4;
    c*=.62+.75*a;c*=.72+.5*cr;
    float fat=smoothstep(.74,.86,n3(p*31.+4.));c=mix(c,vec3(.42,.2,.09),fat*.55);
    float herb=smoothstep(.83,.9,n3(p*38.+19.));c=mix(c,vec3(.035,.045,.012),herb*.7);
    float sear=smoothstep(.52,.72,fb(p*vec3(7.,7.,4.)+11.));c=mix(c,vec3(.018,.007,.004),sear*.72);
    fH=cr*.011+a*.012-fat*.002;fR=mix(.62,.26,smoothstep(.42,.64,fb(p*5.+2.)))+sear*.12;`,
  // saffron chicken: fibres, blistered brown edges, wet yellow marinade
  chicken: `float a=fb(p*6.),fi=n3(vec3(p.x*14.,p.y*14.,p.z*62.)),g=n3(p*70.);
    c*=.7+.55*a;c=mix(c,c*vec3(1.15,.8,.45),smoothstep(.45,.7,a));c*=.8+.32*fi;
    float b=smoothstep(.4,.6,fb(p*7.5+5.));c=mix(c,vec3(.2,.055,.008),b*.62);c=mix(c,vec3(.02,.008,.004),smoothstep(.55,.67,fb(p*8.5+5.))*.9);
    float pep=smoothstep(.87,.92,n3(p*52.));c=mix(c,vec3(.03,.015,.01),pep*.7);
    fH=fi*.006+a*.02+g*.003;fR=mix(.58,.2,smoothstep(.4,.62,fb(p*4.+9.)));`,
  // whole cuts of beef and lamb: long fibres, dark crust, pink-brown core tones
  beef: `float a=fb(p*5.),fi=n3(vec3(p.x*16.,p.y*46.,p.z*9.)),g=n3(p*64.);
    c*=.62+.7*a;c*=.72+.45*fi;float s=smoothstep(.4,.62,fb(p*vec3(6.,6.,8.)+3.));c=mix(c,vec3(.03,.012,.007),s*.72);
    c=mix(c,vec3(.03,.028,.01),smoothstep(.88,.93,n3(p*44.+9.))*.6);
    fH=fi*.009+a*.018+g*.004;fR=mix(.58,.22,smoothstep(.4,.6,fb(p*4.+6.)))+s*.1;`,
  // tomato skin: speckle, wrinkles round the burnt spots
  tomato: `float a=fb(p*3.5),sp=n3(p*75.);c*=.72+.5*a;c=mix(c,vec3(.72,.2,.03),smoothstep(.8,.95,sp)*.22);
    float b=fb(p*vec3(5.,3.4,5.)+3.);float k=smoothstep(.44,.55,b);c=mix(c,vec3(.13,.02,.008),smoothstep(.36,.47,b)*.7);c=mix(c,vec3(.012,.006,.005),k*.92);
    fH=smoothstep(.45,.62,b)*.012*n3(p*24.)+k*.01*n3(p*40.);fR=mix(.17,.75,k)+.06*a;`,
  // stacked, shaved meat: thin sheets with crisp edges and juicy gaps
  doner: `float w=fb(p*2.2)*1.6;float y=p.y*13.+w*3.;float sh=n3(vec3(p.x*2.6+floor(y)*7.3,floor(y)*3.1,p.z*2.6));float e=fract(y);
    float g=n3(vec3(p.x*26.,p.y*60.,p.z*26.)),a=fb(p*5.);
    c*=.55+.8*sh;c*=.68+.5*a;c*=.76+.42*g;c=mix(c,c*vec3(.4,.32,.28),smoothstep(.18,.0,e)*.8);
    c=mix(c,vec3(.5,.24,.1),smoothstep(.6,.95,sh)*smoothstep(.3,.9,e)*.3);
    float cr=smoothstep(.54,.72,fb(p*vec3(6.,11.,6.)+8.));c=mix(c,vec3(.03,.011,.005),cr*.72);
    fH=smoothstep(0.,.22,e)*.02+sh*.02+g*.007+a*.02;fR=mix(.7,.42,smoothstep(.42,.62,fb(p*4.)))+cr*.12;`,
  leaf: `float a=fb(p*9.);c*=.7+.6*a;fH=n3(p*30.)*.006;fR=.42+.2*a;`,
  skin: `float a=fb(p*9.),g=n3(p*120.);c*=.93+.14*a;fH=g*.0011+n3(p*60.)*.001;fR=.5-.12*a;`,
  cloth: `float g=n3(p*vec3(140.,60.,140.)),a=fb(p*4.);c*=.8+.22*g+.18*a;fH=g*.0016+a*.012;fR=.88;`,
};

export function detail(mat, kind, relief = 1) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObj = position;
        #ifdef USE_INSTANCING
          vObj += instanceMatrix[3].xyz;
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + LIB)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 p = vObj, c = diffuseColor.rgb; ${KIND[kind]} diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(fR, .08, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = relief(-vViewPosition, normal, fH * ${relief.toFixed(2)});`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#ifdef USE_CLEARCOAT
          clearcoatNormal = normalize(mix(clearcoatNormal, normal, .75));
        #endif`);
  };
  mat.customProgramCacheKey = () => kind + relief;
  return mat;
}
