import * as THREE from 'three';

export const PAL = {
  ivory: 0xe6d8b8, ox: 0x2c0a0b, green: 0x28463a, buff: 0xd2bd8c, ink: 0x18211d, red: 0xff2a16,
};

export const noiseU = { value: null };

const HEAD = /* glsl */`
uniform highp sampler3D uNoise;
varying vec3 vP; varying float vE;
float n3(vec3 p){ return texture(uNoise,p/32.).r; }
float f3(vec3 p){ return n3(p)*.55+n3(p*2.03+7.1)*.28+n3(p*4.1+3.3)*.17; }
`;

/* 给标准材质接上「实心材料」：按物体坐标取噪声，不依赖 UV，车削件和雕刻件都不会有接缝 */
export function solid(mat, { color = '', rough = '', extra = '', uniforms = {}, coat = false, key }) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNoise = noiseU;
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float edge; varying vec3 vP; varying float vE;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vE=edge;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}\n${extra}\nfloat gCoat=1.;`)
      .replace('#include <map_fragment>', `#include <map_fragment>\nfloat gRough=roughness, gMetal=metalness;\n${color}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=gRough;\n${rough}\nroughnessFactor=clamp(roughnessFactor,.04,1.);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMetal;');
    if (coat) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=gCoat;');
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

const P = (o) => new THREE.MeshPhysicalMaterial(o);
const S = (o) => new THREE.MeshStandardMaterial(o);

export function pieceMaterials() {
  // 牙白：温润，略带黄斑；牛血红：近黑，高光处才看出红
  const ivory = solid(P({ color: PAL.ivory, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.22 }), {
    key: 'ivory', coat: true,
    color: `float m=f3(vP*9.), g=f3(vec3(vP.x*26.,vP.y*3.,vP.z*26.));
      diffuseColor.rgb*=mix(vec3(.86,.78,.64),vec3(1.05,1.03,1.),smoothstep(.25,.7,m)); diffuseColor.rgb*=.93+.12*g;
      diffuseColor.rgb*=mix(.72,1.,smoothstep(.0,.09,vP.y));`,
    rough: 'roughnessFactor+=(f3(vP*17.+4.)-.5)*.28;',
  });
  const ox = solid(P({ color: PAL.ox, roughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.13 }), {
    key: 'ox', coat: true,
    color: `float m=f3(vP*7.), g=f3(vec3(vP.x*34.,vP.y*2.6,vP.z*34.));
      diffuseColor.rgb*=mix(vec3(.55,.5,.5),vec3(1.7,1.25,1.15),smoothstep(.3,.72,g*.7+m*.3));`,
    rough: 'roughnessFactor+=(f3(vP*17.+4.)-.5)*.3;',
  });
  const felt = S({ color: 0x173a2c, roughness: 1 });
  return { ivory, ox, felt };
}

/* ---------- 枪身涂装 ---------- */
export const FINISHES = [
  { id: 'white', name: '白后', note: '象牙白拼牛血红，从枪托往前渐渐散开。', a: 0xe8dabb, b: 0x4a0f10, c: 0xb9a988, pat: 0, rough: 0.36, coat: 0.6, shot: 0xe6d8b8 },
  { id: 'black', name: '黑后', note: '同一块拼板，黑白对调。', a: 0x240809, b: 0xdccda9, c: 0x130405, pat: 0, rough: 0.3, coat: 0.95, shot: 0x3a0f10 },
  { id: 'replay', name: '复盘', note: '枪身抄满这盘棋的记谱，走错的一手用红笔圈着。', a: 0xe3d5b0, b: 0x1f3a2f, c: 0xb3281a, pat: 1, rough: 0.62, coat: 0.12, shot: 0xd8c79c },
  { id: 'clock', name: '读秒', note: '棋钟的刻度绕着枪身走，最后十秒全红。', a: 0x16211c, b: 0xdccda9, c: 0xb4291a, pat: 2, rough: 0.5, coat: 0.3, shot: 0xb4291a },
];

export function rifleMaterials(script) {
  const u = {
    uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() },
    uPat: { value: 0 }, uWear: { value: 0.02 }, uScript: { value: script }, uSwap: { value: 1 }, uR: { value: 0.4 }, uCoat: { value: 0.6 },
    uA2: { value: new THREE.Color() }, uB2: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uPat2: { value: 0 },
  };
  const lac = solid(P({ color: 0xffffff, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.14 }), {
    key: 'lac', coat: true, uniforms: u,
    extra: /* glsl */`
      uniform vec3 uA,uB,uC,uA2,uB2,uC2; uniform float uPat,uPat2,uWear,uSwap,uR,uCoat; uniform sampler2D uScript;
      float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
      vec3 paint(float pat, vec3 A, vec3 B, vec3 C, vec3 p, vec3 N){
        if(pat<.5){ // 实心拼板：三维棋盘被车刀切开
          vec3 q=(p+vec3(.02,.145,.145))/.29, c=floor(q), f=abs(fract(q)-.5);
          float chk=mod(c.x+c.y+c.z,2.);
          float keep=step(h3(c+11.),1.-smoothstep(.6,6.6,p.x));
          float seam=smoothstep(.5,.485,max(f.x,max(f.y,f.z)));
          vec3 col=mix(A,B,chk*keep);
          float near=1.-smoothstep(2.,7.,p.x);
          return mix(mix(col,C,.55*near),col,seam);
        } else if(pat<1.5){ // 记谱
          vec2 uv=abs(N.z)>.55||abs(N.y)<.35 ? vec2(p.x*sign(N.z+.001),p.y) : vec2(p.x,p.z);
          vec4 t=texture2D(uScript,uv*vec2(.19,.38));
          return mix(mix(A,B,t.g),C,t.r);
        }
        // 读秒：绕轴的刻度
        float a=atan(p.z,p.y)/6.28318, s=p.x/.145, k=abs(fract(s)-.5), id=floor(s);
        float five=1.-step(.5,mod(id,5.));
        float band=step(abs(fract(a*2.)-.5),mix(.13,.24,five));
        float tick=smoothstep(mix(.13,.22,five),mix(.09,.18,five),k)*band;
        float red=smoothstep(6.02,6.04,p.x);
        return mix(mix(A,B,tick),mix(C,A,tick),red);
      }`,
    color: /* glsl */`
      vec3 oN=normalize(cross(dFdx(vP),dFdy(vP)));
      float sweep=smoothstep(uSwap*13.4-1.2,uSwap*13.4-1.,vP.x+(n3(vP*3.)-.5)*.8);
      vec3 pc=mix(paint(uPat,uA,uB,uC,vP,oN),paint(uPat2,uA2,uB2,uC2,vP,oN),sweep);
      float n1=f3(vP*2.3), n2=n3(vP*9.), n4=n3(vP*31.);
      float scr=n3(vec3(vP.x*1.4,vP.y*34.,vP.z*34.)), scr2=n3(vec3((vP.x+vP.y*2.)*2.,(vP.y-vP.x*.5)*26.,vP.z*30.));
      float w=uWear;
      float field=vE*(.42+.3*n2)+n1*.42+n2*.12+n4*.1;
      float lim=1.04-pow(w,.8)*.7; float chip=smoothstep(0.,.05,field-lim);
      float scratch=smoothstep(.93-w*.25,.97-w*.21,scr)*smoothstep(.02,.25,w)+smoothstep(.95-w*.23,.985-w*.19,scr2)*smoothstep(.1,.4,w);
      scratch*=smoothstep(.4,.62,n1+w*.2);
      float grime=smoothstep(.45,.8,f3(vP*3.7+9.))*w;
      pc*=mix(vec3(1.),vec3(.62,.55,.44),grime*.75);
      vec3 bare=vec3(.235,.235,.23)*(.7+.6*n2);
      float ex=clamp(chip+scratch*.75,0.,1.);
      float rim=smoothstep(0.,.05,field-lim+.04)*(1.-chip);
      diffuseColor.rgb=mix(mix(pc,pc*.55,rim*.7),bare,ex);
      gMetal=ex*.95; gRough=mix(uR+w*.2+(n2-.5)*.16,.42,ex); gCoat=(1.-ex)*uCoat*(1.-w*.75);
      vec2 o=abs(vP.yz); float cav=step(6.08,vP.x)*step(vP.x,9.05)*(1.-smoothstep(.332,.392,max(max(o.x,o.y),(o.x+o.y)*.7071))); // 护木筒内和槽壁：照不到光
      diffuseColor.rgb*=1.-.93*cav; gMetal*=1.-cav; gRough=mix(gRough,.95,cav); gCoat*=1.-cav;`,
  });
  const steel = solid(S({ color: 0x3a3e40, roughness: 0.4, metalness: 0.92 }), {
    key: 'steel', uniforms: { uWear: u.uWear }, extra: 'uniform float uWear;',
    color: `float m=f3(vP*5.), e=vE*smoothstep(.3-uWear*.25,.75,m+.12); diffuseColor.rgb*=.75+.5*m; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.42,.41),e*(.45+uWear*.4));`,
    rough: 'roughnessFactor+=(f3(vec3(vP.x*3.,vP.yz*22.))-.5)*.3-e*.08;',
  });
  const brass = solid(S({ color: 0xc0904c, roughness: 0.33, metalness: 1 }), {
    key: 'brass', uniforms: { uWear: u.uWear }, extra: 'uniform float uWear;',
    color: `float m=f3(vP*4.+2.), t=smoothstep(.35,.75,m)*(.25+uWear*.75)*(1.-vE*.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.085,.03),t*.6);`,
    rough: 'roughnessFactor+=t*.3+(f3(vP*21.)-.5)*.14;',
  });
  const glass = P({ color: 0x050308, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.0, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 260, iridescenceThicknessMaximum: 420, envMapIntensity: 1.5 });
  const rubber = S({ color: 0x0d0f0e, roughness: 0.82 });
  const inner = S({ color: 0x080908, roughness: 0.75, metalness: 0.3 });
  const felt = S({ color: 0x173a2c, roughness: 1 });
  const shot = P({ color: PAL.ivory, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const set = (f, second = false) => {
    const k = second ? '2' : '';
    u['uA' + k].value.set(f.a); u['uB' + k].value.set(f.b); u['uC' + k].value.set(f.c); u['uPat' + k].value = f.pat;
  };
  return {
    lac, steel, brass, glass, rubber, inner, felt, shot, bolt: steel, boltKnob: shot, u,
    apply(f) { set(f); set(f, true); u.uSwap.value = 1; u.uR.value = f.rough; u.uCoat.value = f.coat; shot.color.set(f.shot); },
    /* 新涂装从枪口往后扫过来：第二套颜色覆盖 x 大于扫描线的部分 */
    begin(f) { set(f, true); u.uSwap.value = 1; this.next = f; },
    sweep(k) { u.uSwap.value = 1 - k; u.uR.value += (this.next.rough - u.uR.value) * 0.08; u.uCoat.value += (this.next.coat - u.uCoat.value) * 0.08; if (k > 0.5) shot.color.set(this.next.shot); },
    end() { this.apply(this.next); },
  };
}
