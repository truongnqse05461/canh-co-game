import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, lerp, clamp, smooth } from './track.js';
import { bake, bakeLod, getModel, hasImg, models, proc, tex } from './assets.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Cc = (c) => new THREE.Color(c);
export const uTime = { value: 0 };
const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
const PAL = {
  day: {
    top: '#2f86e0',
    mid: '#7fc4f4',
    hor: '#dff3f4',
    fog: '#a9dcd6',
    sun: '#ffedc4',
    sunI: 2.7,
    hemiS: '#b4d8ff',
    hemiG: '#6f9a34',
    hemiI: 0.95,
    g0: '#2a7a14',
    g1: '#a6dc22',
    soil: '#6d4a26',
    cloud: '#ffffff',
    far: 520,
  },
  night: {
    top: '#0b1040',
    mid: '#2a2f86',
    hor: '#8a5fb0',
    fog: '#3b3a80',
    sun: '#a9bcff',
    sunI: 1.5,
    hemiS: '#7f86ff',
    hemiG: '#29406a',
    hemiI: 1.25,
    g0: '#10394a',
    g1: '#4fbf86',
    soil: '#3a2f45',
    cloud: '#7d7fc4',
    far: 430,
  },
};
// Cánh hoa, lá mỏng: cho ánh sáng xuyên qua một phần để mặt dưới không bị tối
const thin = (m, k = 0.34) => {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*${k.toFixed(2)};`,
    );
  };
  return m;
};
export class World {
  constructor(scene, track, quality) {
    this.scene = scene;
    this.track = track;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.L = quality;
    this.lodCells = [];
    const p = (this.p = PAL[track.def.night ? 'night' : 'day']);
    scene.fog = new THREE.Fog(p.fog, 70, p.far * 1.25);
    scene.background = Cc(p.hor);
    this.sun = new THREE.DirectionalLight(p.sun, p.sunI);
    this.sunDir = V(-0.55, 0.72, 0.42).normalize();
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.setScalar(quality.sh);
    Object.assign(s.shadow.camera, {
      left: -75,
      right: 75,
      top: 75,
      bottom: -75,
      near: 1,
      far: 320,
    });
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.12;
    s.shadow.radius = 3;
    this.root.add(s, s.target);
    this.root.add(new THREE.HemisphereLight(p.hemiS, p.hemiG, p.hemiI));
    this.heightMap();
    this.sky();
    this.terrain();
    this.grass();
    this.water();
    this.tunnel();
    this.flora();
    this.fence();
    this.gate();
    this.collect();
    this.motes();
    this.quality(quality);
  }
  // Đổi mức đồ họa ngay lúc đang chạy: cỏ, bóng đổ, số mặt của bụi cây và đạo cụ
  quality(L) {
    this.L = L;
    for (const g of this.grassSets) g.geo.instanceCount = Math.round(g.full * L.grass);
    const s = this.sun.shadow;
    if (s.mapSize.x !== L.sh) {
      s.mapSize.setScalar(L.sh);
      s.map?.dispose();
      s.map = null;
    }
    for (const c of this.lodCells) c.k = -1;
  }
  add(o) {
    this.root.add(o);
    return o;
  }
  // Mỗi ô chọn bản gần hoặc xa theo khoảng cách từ camera tới mép ô, có khoảng đệm để không nhấp nháy
  pickLod(p) {
    for (const c of this.lodCells) {
      const d = Math.hypot(
        Math.max(0, Math.abs(p.x - c.x) - 55),
        Math.max(0, Math.abs(p.z - c.z) - 55),
      );
      c.far = d > (c.far ? 55 : 70);
      const k = Math.min(c.lod.length - 1, this.L.lod[+c.far]);
      if (k !== c.k) {
        c.k = k;
        c.o.geometry = c.lod[k];
      }
    }
  }
  heightMap() {
    const T = this.track;
    const b = T.box;
    const n = 512;
    const d = new Float32Array(n * n * 4);
    const P = 30;
    this.hb = { x0: b.x0 - P, z0: b.z0 - P, w: b.x1 - b.x0 + 2 * P, h: b.z1 - b.z0 + 2 * P };
    const H = this.hb;
    const R = rng(3);
    // bản đồ đường đất: quét theo spline thay vì tìm điểm gần nhất cho từng ô
    const dist = new Float32Array(n * n).fill(99);
    for (const q of T.s) {
      const cx = ((q.x - H.x0) / H.w) * n;
      const cz = ((q.z - H.z0) / H.h) * n;
      const r = Math.ceil((26 / H.w) * n);
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) {
          const x = Math.round(cx + i);
          const z = Math.round(cz + j);
          if (x < 0 || z < 0 || x >= n || z >= n) continue;
          const wx = H.x0 + (x / n) * H.w;
          const wz = H.z0 + (z / n) * H.h;
          const dd = Math.hypot(wx - q.x, wz - q.z);
          if (dd < dist[z * n + x]) dist[z * n + x] = dd;
        }
    }
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const k = z * n + x;
        const wx = H.x0 + (x / n) * H.w;
        const wz = H.z0 + (z / n) * H.h;
        const pd = T.pondDist(wx, wz);
        const nz =
          Math.sin(wx * 0.09) * Math.cos(wz * 0.11 + 1) + Math.sin(wx * 0.031 + wz * 0.043);
        const soil = clamp(
          smooth(0.75, 1.35, nz) * smooth(30, 4, dist[k]) + (1 - smooth(0, 5, pd)) * 0.8,
          0,
          1,
        );
        d[k * 4] = T.ground(wx, wz);
        d[k * 4 + 1] = smooth(-1, 3, pd) * (1 - soil * 0.93);
        d[k * 4 + 2] = soil;
        d[k * 4 + 3] = smooth(4, 20, dist[k]);
      }
    const t = (this.hmap = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.FloatType));
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
  }
  sky() {
    const p = this.p;
    const night = this.track.def.night;
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        a: { value: Cc(p.top) },
        b: { value: Cc(p.mid) },
        c: { value: Cc(p.hor) },
        sd: { value: this.sunDir },
        sc: { value: Cc(p.sun) },
        uTime,
        nt: { value: +night },
      },
      vertexShader:
        'varying vec3 d;void main(){d=position;vec4 q=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=q.xyww;}',
      fragmentShader: `varying vec3 d;uniform vec3 a,b,c,sd,sc;uniform float uTime,nt;${NOISE}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 k=mix(c,b,smoothstep(0.,.22,y));k=mix(k,a,smoothstep(.15,.75,y));float s=max(dot(v,sd),0.);k+=sc*(pow(s,900.)*3.+pow(s,14.)*.22);
      vec2 u=v.xz/(y+.12);float w=vn(u*vec2(1.2,.35)+uTime*.01)*.6+vn(u*vec2(3.,.8))*.4;k=mix(k,vec3(1.),smoothstep(.56,.9,w)*smoothstep(.1,.4,y)*mix(.55,.12,nt));
      if(nt>.5){vec2 g=v.xz/(y+.35)*46.;vec2 i=floor(g);float h=h21(i);float r=length(fract(g)-.5);k+=smoothstep(.985,1.,h)*smoothstep(.22,.0,r)*(.6+.4*sin(uTime*2.+h*900.))*1.6;}
      gl_FragColor=vec4(k,1.);#include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`.replace('gl_FragColor=vec4(k,1.);#include', 'gl_FragColor=vec4(k,1.);\n#include'),
    });
    const s = (this.skyMesh = this.add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m)));
    s.frustumCulled = false;
    s.renderOrder = -10;
    // Mây: ảnh RGBA nền trong suốt nếu có, không thì cụm cầu
    const R = rng(11);
    const B = this.track.box;
    const cx = (B.x0 + B.x1) / 2;
    const cz = (B.z0 + B.z1) / 2;
    this.clouds = new THREE.Group();
    this.add(this.clouds);
    const names = ['cloud1', 'cloud2', 'cloud3'].filter((n) => tex[n]);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.28 + R() * 0.3;
      const r = 430 + R() * 120;
      const sc = 110 + R() * 130;
      const y = 45 + R() * 110;
      let o;
      if (names.length) {
        const t = tex[names[i % names.length]];
        const im = t.image;
        o = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: t,
            color: p.cloud,
            fog: false,
            transparent: true,
            opacity: night ? 0.55 : 0.96,
            depthWrite: false,
          }),
        );
        o.center.set(0.5, 0.2);
        o.scale.set(sc, (sc * im.height) / im.width, 1);
      } else {
        o = new THREE.Group();
        const mt = new THREE.MeshBasicMaterial({ color: p.cloud, fog: false });
        for (let k = 0; k < 6; k++) {
          const q = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), mt);
          q.position.set((k - 2.5) * sc * 0.12, R() * sc * 0.1, 0);
          q.scale.setScalar(sc * (0.1 + R() * 0.08));
          o.add(q);
        }
      }
      o.position.set(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
      o.renderOrder = -5;
      this.clouds.add(o);
    }
  }
  terrain() {
    const T = this.track;
    const H = this.hb;
    const g = new THREE.PlaneGeometry(H.w, H.h, 220, 220).rotateX(-Math.PI / 2);
    g.translate(H.x0 + H.w / 2, 0, H.z0 + H.h / 2);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) P.setY(i, T.ground(P.getX(i), P.getZ(i)));
    g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ color: '#fff' });
    this.patchGround(m);
    const o = this.add(new THREE.Mesh(g, m));
    o.receiveShadow = true;
  }
  patchGround(m) {
    const p = this.p;
    const H = this.hb;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        hm: { value: this.hmap },
        hb: { value: new THREE.Vector4(H.x0, H.z0, H.w, H.h) },
        g0: { value: Cc(p.g0) },
        g1: { value: Cc(p.g1) },
        so: { value: Cc(p.soil) },
      });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 wP;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nwP=(modelMatrix*vec4(transformed,1.)).xyz;',
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 wP;uniform sampler2D hm;uniform vec4 hb;uniform vec3 g0,g1,so;${NOISE}`,
        )
        .replace(
          '#include <color_fragment>',
          `vec4 q=texture2D(hm,(wP.xz-hb.xy)/hb.zw);float n=vn(wP.xz*.12)*.6+vn(wP.xz*.6)*.4;diffuseColor.rgb=mix(mix(g0,g1,.25+.35*n),so*(.75+.5*n),q.b);`,
        );
    };
  }
  // Cỏ: một mảng cỏ quấn quanh camera, độ cao và mật độ lấy từ hmap ngay trong vertex shader
  grass() {
    const p = this.p;
    const H = this.hb;
    this.grassSets = [];
    const mk = (count, span, seg, wid, hgt, near) => {
      const bl = new THREE.PlaneGeometry(1, 1, 1, seg).translate(0, 0.5, 0);
      const A = bl.attributes.position;
      for (let i = 0; i < A.count; i++) A.setX(i, A.getX(i) * (1 - A.getY(i) ** 1.6 * 0.96));
      const g = new THREE.InstancedBufferGeometry();
      g.index = bl.index;
      g.setAttribute('position', bl.attributes.position);
      g.setAttribute('normal', bl.attributes.normal);
      g.setAttribute('uv', bl.attributes.uv);
      const R = rng(count);
      const o = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) o.set([R() * span, R() * span, R(), R()], i * 4);
      g.setAttribute('off', new THREE.InstancedBufferAttribute(o, 4));
      g.instanceCount = count;
      const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
      const c = { value: V(0, 0, 0) };
      const pl = { value: V(0, -99, 0) };
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, {
          uTime,
          hm: { value: this.hmap },
          hb: { value: new THREE.Vector4(H.x0, H.z0, H.w, H.h) },
          ct: c,
          pl,
          g0: { value: Cc(p.g0) },
          g1: { value: Cc(p.g1) },
        });
        s.vertexShader = s.vertexShader
          .replace(
            '#include <common>',
            `#include <common>\nattribute vec4 off;uniform float uTime;uniform sampler2D hm;uniform vec4 hb;uniform vec3 ct,pl;varying vec3 gv;${NOISE}`,
          )
          .replace(
            '#include <beginnormal_vertex>',
            'vec3 objectNormal=normalize(vec3(0.,1.,0.)+.35*vec3(sin(off.z*6.28),0.,cos(off.z*6.28)));',
          )
          .replace(
            '#include <begin_vertex>',
            `float SP=${span.toFixed(1)};vec2 w=mod(off.xy-ct.xz,SP)-SP*.5+ct.xz;vec4 q=texture2D(hm,(w-hb.xy)/hb.zw);float dd=length(w-ct.xz)/(SP*.5);
          float ed=${near ? '1.' : 'smoothstep(.12,.3,dd)'}*(1.-smoothstep(.78,1.,dd));float pat=vn(w*.07);float hh=${hgt.toFixed(2)}*(.45+.75*off.w)*(.55+.9*pat)*mix(.62,1.25,q.a)*ed*step(off.z*.9+.03,q.g);
          float an=off.z*6.283;vec2 dr=vec2(cos(an),sin(an));float yy=position.y;float wi=sin(uTime*1.7+w.x*.12+w.y*.16)*.5+sin(uTime*3.1+w.x*.3+off.w*6.)*.2;vec2 bend=(vec2(.55,.35)*wi+vec2(-dr.y,dr.x)*(off.w-.2)*.9)*yy*yy*hh*.42;
          vec2 pd=w-pl.xz;float pp=exp(-dot(pd,pd)*.10)*smoothstep(5.,1.,abs(pl.y-q.r-2.));bend+=normalize(pd+.001)*pp*yy*hh*.8;
          vec3 transformed=vec3(w.x+dr.x*position.x*${wid.toFixed(2)}*step(.01,hh)+bend.x,q.r+yy*hh*(1.-pp*.45),w.y+dr.y*position.x*${wid.toFixed(2)}*step(.01,hh)+bend.y);gv=vec3(yy,off.w,pat);`,
          )
          .replace(
            '#include <project_vertex>',
            'vec4 mvPosition=viewMatrix*vec4(transformed,1.);gl_Position=projectionMatrix*mvPosition;',
          )
          .replace('#include <worldpos_vertex>', 'vec4 worldPosition=vec4(transformed,1.);');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 gv;uniform vec3 g0,g1;')
          .replace(
            '#include <color_fragment>',
            'diffuseColor.rgb=mix(g0*.8,mix(g1,g1*vec3(1.12,1.02,.7),gv.y*.7),smoothstep(0.,.95,gv.x))*(.8+.35*gv.z);',
          )
          .replace(
            '#include <normal_fragment_begin>',
            'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;',
          );
      };
      const o2 = this.add(new THREE.Mesh(g, m));
      o2.frustumCulled = false;
      o2.receiveShadow = true;
      this.grassSets.push({ c, pl, geo: g, full: count });
    };
    mk(34000, 84, 4, 0.36, 3.0, true);
    mk(62000, 270, 2, 0.75, 3.5, false);
  }
  water() {
    const P = this.track.pond;
    const p = this.p;
    const night = this.track.def.night;
    const g = new THREE.CircleGeometry(P.r * 1.25, 64).rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({
      fog: true,
      transparent: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          c0: { value: Cc(night ? '#0d2a66' : '#0e6fae') },
          c1: { value: Cc(night ? '#3d62c4' : '#3fc0dd') },
          fo: { value: Cc(night ? '#9fb8ff' : '#e9ffff') },
          sd: { value: this.sunDir.clone() },
          P: { value: V(P.x, P.r, P.z) },
        },
      ]),
      vertexShader:
        '#include <fog_pars_vertex>\nvarying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nvarying vec3 w;uniform float uTime;uniform vec3 c0,c1,fo,sd,P;
      vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5);}
      float vor(vec2 x){vec2 n=floor(x),f=fract(x);float a=8.,b=8.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),o=h2(n+g);o=.5+.45*sin(uTime*.9+6.28*o);float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}
      void main(){vec2 u=w.xz*.11+vec2(uTime*.05,0.);u+=.35*sin(u.yx*2.3+uTime*.4);float e=vor(u),e2=vor(u*2.3+4.);vec3 v=normalize(cameraPosition-w);float fr=pow(1.-max(v.y,0.),3.);
      vec3 k=mix(c0,c1,smoothstep(.0,.7,e)*.35+fr*.65);k=mix(k,fo,smoothstep(.085,.03,e)*.62);k=mix(k,fo,smoothstep(.05,.01,e2)*.16);
      vec3 n=normalize(vec3(sin(w.x*.9+uTime*2.)*.12,1.,cos(w.z*.8+uTime*1.7)*.12));k+=pow(max(dot(reflect(-sd,n),v),0.),90.)*1.4;
      float a=atan(w.z-P.z,w.x-P.x),d=length(w.xz-P.xz)-P.y*(1.+.09*sin(a*3.+1.)+.05*sin(a*5.));k=mix(k,fo,smoothstep(-5.5,-2.,d+sin(uTime*1.4+a*20.)*.7)*.7);gl_FragColor=vec4(k,.94);
      #include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}`,
    });
    m.uniforms.uTime = uTime;
    const o = this.add(new THREE.Mesh(g, m));
    o.position.set(P.x, -0.9, P.z);
    o.renderOrder = 1;
  }
  tunnel() {
    const T = this.track;
    const i0 = T.s.findIndex((q) => q.tun > 0.5);
    let i1 = i0;
    while (T.at(i1).tun > 0.5) i1++;
    const seg = 30;
    const rad = 28;
    const R = rng(5);
    const parts = [[], []];
    const ring = (r, inner) => {
      const pos = [];
      const uv = [];
      const idx = [];
      for (let i = 0; i <= seg; i++) {
        const q = T.at(lerp(i0, i1, i / seg));
        const y = T.surface(q.x, q.z) + 5.4;
        for (let j = 0; j <= rad; j++) {
          const a = (j / rad) * 6.2832;
          const rr =
            r *
            (1 +
              0.035 * Math.sin(a * 5 + i * 0.35) +
              (inner ? 0.02 : 0.05) * Math.sin(a * 11 + i * 0.8));
          pos.push(
            q.x + q.rx * Math.cos(a) * rr,
            y + Math.sin(a) * rr,
            q.z + q.rz * Math.cos(a) * rr,
          );
          uv.push((j / rad) * (inner ? 3 : 4), (i / seg) * 4);
        }
      }
      for (let i = 0; i < seg; i++)
        for (let j = 0; j < rad; j++) {
          const a = i * (rad + 1) + j;
          const b = a + rad + 1;
          inner ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const bt = tex.bark;
    if (bt) bt.wrapS = bt.wrapT = THREE.RepeatWrapping;
    const mo = new THREE.MeshStandardMaterial({
      map: bt || null,
      color: bt ? '#ffffff' : '#6b3d20',
      roughness: 0.95,
      side: 2,
    });
    const mi = new THREE.MeshStandardMaterial({
      map: bt || null,
      color: bt ? '#a08070' : '#3d2413',
      roughness: 1,
      side: 2,
      emissive: '#2a1408',
      emissiveIntensity: 0.5,
    });
    const a = this.add(new THREE.Mesh(ring(11, false), mo));
    const b = this.add(new THREE.Mesh(ring(9.2, true), mi));
    a.castShadow = true;
    a.receiveShadow = b.receiveShadow = true;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#e8c48c';
    c.fillRect(0, 0, 256, 256);
    for (let r = 126; r > 90; r -= 6) {
      c.strokeStyle = '#b98a50';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(128, 128, r, 0, 7);
      c.stroke();
    }
    const ct = new THREE.CanvasTexture(cv);
    ct.colorSpace = THREE.SRGBColorSpace;
    for (const [i, s] of [
      [i0, -1],
      [i1, 1],
    ]) {
      const q = T.at(i);
      const o = this.add(
        new THREE.Mesh(
          new THREE.RingGeometry(9, 11.4, 40),
          new THREE.MeshStandardMaterial({ map: ct, side: 2, roughness: 0.9 }),
        ),
      );
      o.position.set(q.x + q.tx * s * 0.1, T.surface(q.x, q.z) + 5.4, q.z + q.tz * s * 0.1);
      o.rotation.y = q.yaw + (s < 0 ? Math.PI : 0);
    }
    for (let k = 1; k < 4; k++) {
      const q = T.at(lerp(i0, i1, k / 4));
      const l = this.add(new THREE.PointLight('#ffb45a', 90, 26, 1.8));
      l.position.set(q.x, T.surface(q.x, q.z) + 11, q.z);
    }
  }
  inst(pairs, list, { shadow = true, sway = 0 } = {}) {
    // list: {x,y,z,s,rot,tilt?,color?}
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const E = new THREE.Euler();
    // chia ô để camera chỉ vẽ phần nhìn thấy
    const cells = {};
    for (const p of list) {
      const k = `${Math.floor(p.x / 110)},${Math.floor(p.z / 110)}`;
      (cells[k] ||= []).push(p);
    }
    for (const L of Object.values(cells))
      for (const [g, m, lod] of pairs) {
        const o = new THREE.InstancedMesh(g, m, L.length);
        L.forEach((p, i) => {
          E.set(p.tilt || 0, p.rot, 0, 'YXZ');
          M.compose(
            V(p.x, p.y, p.z),
            Q.setFromEuler(E),
            typeof p.s === 'number' ? V(p.s, p.s, p.s) : p.s,
          );
          o.setMatrixAt(i, M);
          if (p.color) o.setColorAt(i, Cc(p.color));
        });
        o.castShadow = shadow;
        o.receiveShadow = true;
        o.computeBoundingSphere();
        this.add(o);
        if (lod)
          this.lodCells.push({
            o,
            lod,
            x: Math.floor(L[0].x / 110) * 110 + 55,
            z: Math.floor(L[0].z / 110) * 110 + 55,
            k: -1,
            far: false,
          });
      }
  }
  flora() {
    const T = this.track;
    const by = (t) => T.props.filter((p) => p.type === t);
    const night = T.def.night;
    const sink = (L, k) => L.map((p) => ({ ...p, y: p.y - p.s * k }));
    for (const [n, k] of [
      ['mushroom', 0.03],
      ['pot', 0.02],
      ['can', 0.03],
      ['snail', 0.03],
    ])
      this.inst(bakeLod(n, getModel(n, proc[n])), sink(by(n), k));
    this.inst(bakeLod('bush', getModel('bush', proc.bush)), sink(by('bush'), 0.12));
    this.inst(
      bake(getModel('lotus', proc.lotus, 'center')),
      by('lotus').map((p) => ({ ...p, y: -0.9 + p.s * 0.22 })),
    );
    if (night) {
      const L = by('lantern');
      const mt = new THREE.MeshStandardMaterial({
        color: '#ff9a3c',
        emissive: '#ff8a2a',
        emissiveIntensity: 2.2,
      });
      this.inst(
        [[new THREE.SphereGeometry(1, 14, 10).scale(1, 1.15, 1), mt]],
        L.map((p, i) => ({
          ...p,
          y: p.y + p.s,
          s: 1.15,
          color: ['#ffffff', '#ff8fb0', '#a0ffd8'][i % 3],
        })),
        { shadow: false },
      );
      this.inst(
        [
          [
            new THREE.CylinderGeometry(0.14, 0.2, 1, 6).translate(0, 0.5, 0),
            new THREE.MeshLambertMaterial({ color: '#4a3626' }),
          ],
        ],
        L.map((p) => ({ ...p, s: V(1, p.s, 1) })),
      );
    }
    // Thân + lá + hoa dựng bằng code để uốn lượn và đổi màu
    const stem = new THREE.CylinderGeometry(0.035, 0.05, 1, 7, 4).translate(0, 0.5, 0);
    const leaf = new THREE.PlaneGeometry(0.16, 0.62, 2, 5).translate(0, 0.31, 0);
    {
      const P = leaf.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const y = P.getY(i) / 0.62;
        P.setX(i, P.getX(i) * Math.sin(Math.PI * Math.min(1, y * 0.85 + 0.12)));
        P.setZ(i, y * y * 0.3 + Math.abs(P.getX(i)) * 0.35);
      }
      leaf.computeVertexNormals();
    }
    const l2 = leaf.clone().rotateY(2.4).translate(0, 0.06, 0);
    const green = thin(
      new THREE.MeshLambertMaterial({ color: night ? '#3f8f63' : '#5fae2c', side: 2 }),
      night ? 0.08 : 0.2,
    );
    const stemG = mergeGeometries([stem.toNonIndexed(), leaf.toNonIndexed(), l2.toNonIndexed()]);
    const F = [...by('tulip'), ...by('daisy')];
    this.inst(
      [[stemG, green]],
      F.map((p) => ({ ...p, y: p.y - 0.4, s: V(p.s * 0.75, p.s, p.s * 0.75) })),
    );
    const petal = new THREE.SphereGeometry(1, 12, 10).scale(0.62, 1, 0.3);
    const tp = [];
    for (let i = 0; i < 6; i++)
      tp.push(
        petal
          .clone()
          .translate(0, 0.95, 0.42)
          .rotateX(i % 2 ? 0.02 : -0.05)
          .rotateY((i / 6) * 6.283)
          .scale(1, i % 2 ? 1 : 1.07, 1),
      );
    const tg = mergeGeometries(tp);
    {
      const P = tg.attributes.position;
      const c = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) {
        const y = P.getY(i) / 2;
        const k = lerp(0.72, 1.12, smooth(0, 1, y));
        c.set([k, k, k], i * 3);
      }
      tg.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    const pm = thin(
      new THREE.MeshStandardMaterial({ roughness: 0.55, vertexColors: true, side: 2 }),
      night ? 0.16 : 0.42,
    );
    const TC = ['#e23330', '#ffb51f', '#f06aa8', '#7a3fd0', '#ff7d3a', '#d43b8a'];
    this.inst(
      [[tg, pm]],
      by('tulip').map((p) => ({
        ...p,
        y: p.y + p.s - 0.55,
        s: p.s * 0.125,
        color: TC[Math.floor(p.v * 6)],
      })),
    );
    const dp = [];
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 13; i++) {
        const g = new THREE.PlaneGeometry(0.42, 1.3, 2, 4).translate(0, 0.85, 0);
        const P = g.attributes.position;
        for (let k = 0; k < P.count; k++) {
          const y = P.getY(k) / 1.5;
          P.setX(k, P.getX(k) * (0.55 + 0.75 * Math.sin(Math.min(1, y) * 2.4)));
          P.setZ(k, -0.28 * y * y + Math.abs(P.getX(k)) * 0.25 + r * 0.09);
        }
        g.rotateX(Math.PI / 2 - 0.22 + r * 0.2).rotateY(((i + r * 0.5) / 13) * 6.283);
        g.computeVertexNormals();
        dp.push(g);
      }
    const dg = mergeGeometries(dp);
    {
      const P = dg.attributes.position;
      const c = new Float32Array(P.count * 3).fill(1);
      dg.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    const D = by('daisy').map((p) => ({
      ...p,
      tilt: 0.25,
      y: p.y + p.s - 0.4,
      s: p.s * 0.21,
      color: ['#ffffff', '#ffd23c', '#ff9fc6', '#a98be8', '#ff9a5c'][Math.floor(p.v * 5)],
    }));
    this.inst([[dg, pm]], D);
    this.inst(
      [
        [
          new THREE.SphereGeometry(0.42, 14, 10).scale(1, 0.5, 1),
          new THREE.MeshStandardMaterial({ color: '#e8a01c', roughness: 0.9 }),
        ],
      ],
      D.map((p) => ({ ...p, color: null })),
    );
    // Hoa cúc nhỏ sát đất
    const R = rng(9);
    const sm = [];
    for (let i = 0; i < 1500; i++) {
      const q = T.at(R() * T.N);
      const o = (R() - 0.5) * 80;
      const x = q.x + q.rx * o;
      const z = q.z + q.rz * o;
      if (T.pondDist(x, z) < 3 || q.tun > 0.05) continue;
      sm.push({
        x,
        z,
        y: T.ground(x, z) + 1.5 + R() * 1.2,
        s: 0.5 + R() * 0.55,
        rot: R() * 6,
        tilt: 0.3,
        color: R() < 0.7 ? '#ffffff' : '#ffc4dc',
      });
    }
    this.inst([[dg, pm]], sm, { shadow: false });
    this.inst(
      [
        [
          new THREE.SphereGeometry(0.42, 8, 6).scale(1, 0.5, 1),
          new THREE.MeshLambertMaterial({ color: '#f2b01e' }),
        ],
      ],
      sm.map((p) => ({ ...p, color: null })),
      { shadow: false },
    );
    // Lá sen
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    for (let i = 0; i <= 40; i++) {
      const a = 0.22 + (i / 40) * 5.85;
      sh.lineTo(Math.cos(a), Math.sin(a));
    }
    const pg = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2);
    this.inst(
      [[pg, new THREE.MeshLambertMaterial({ color: night ? '#3f9a72' : '#8fd34a', side: 2 })]],
      by('pad').map((p, i) => ({ ...p, y: -0.74 + (i % 7) * 0.012 })),
      { shadow: false },
    );
    // Cỏ nến
    const cl = [];
    for (let i = 0; i < 4; i++)
      cl.push(
        new THREE.PlaneGeometry(0.05, 0.8 + i * 0.07, 1, 3)
          .translate(0, 0.42, 0)
          .rotateX((i - 1.5) * 0.13)
          .rotateY(i * 1.7)
          .toNonIndexed(),
      );
    const cg = mergeGeometries([
      new THREE.CylinderGeometry(0.012, 0.018, 1, 6).translate(0, 0.5, 0).toNonIndexed(),
      ...cl,
    ]);
    const ct = by('cattail').map((p) => ({ ...p, y: Math.max(p.y, -1.2) }));
    this.inst(
      [
        [cg, green],
        [
          new THREE.CapsuleGeometry(0.045, 0.2, 4, 10).translate(0, 0.86, 0),
          new THREE.MeshLambertMaterial({ color: '#8a4b1f' }),
        ],
      ],
      ct,
    );
    // Đom đóm / phấn hoa bay
  }
  fence() {
    const B = this.track.box;
    const T = this.track;
    const sh = new THREE.Shape();
    sh.moveTo(-0.46, 0);
    sh.lineTo(-0.46, 0.86);
    sh.lineTo(0, 1);
    sh.lineTo(0.46, 0.86);
    sh.lineTo(0.46, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false });
    const L = [];
    const R = rng(4);
    const W = 9.5;
    const m = 22;
    const line = (x0, z0, x1, z1) => {
      const l = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.floor(l / W);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const x = lerp(x0, x1, t);
        const z = lerp(z0, z1, t);
        const h = 47 + R() * 5;
        L.push({
          x,
          z,
          y: T.ground(x, z) - 3,
          rot: Math.atan2(-(z1 - z0), x1 - x0),
          s: V(W, h, W),
          color: ['#c79a63', '#bb8c55', '#d2a672'][i % 3],
        });
      }
    };
    line(B.x0 - m, B.z0 - m, B.x1 + m, B.z0 - m);
    line(B.x1 + m, B.z0 - m, B.x1 + m, B.z1 + m);
    line(B.x1 + m, B.z1 + m, B.x0 - m, B.z1 + m);
    line(B.x0 - m, B.z1 + m, B.x0 - m, B.z0 - m);
    this.inst([[g, new THREE.MeshLambertMaterial({ color: '#fff' })]], L, { shadow: false });
  }
  gate() {
    const T = this.track;
    const q = T.s[0];
    const y = T.surface(q.x, q.z);
    const g = this.add(new THREE.Group());
    g.position.set(q.x, y, q.z);
    g.rotation.y = q.yaw;
    const w = 19;
    const h = 17;
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 64, 256);
    c.fillStyle = '#ef4b3e';
    for (let i = -1; i < 9; i++) {
      c.beginPath();
      c.moveTo(0, i * 32);
      c.lineTo(64, i * 32 + 32);
      c.lineTo(64, i * 32 + 48);
      c.lineTo(0, i * 32 + 16);
      c.fill();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    for (const s of [-1, 1]) {
      const o = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.9, h + 4, 16),
        new THREE.MeshStandardMaterial({ map: t }),
      );
      o.position.set(s * w, h / 2 - 2, 0);
      o.castShadow = true;
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(1.5, 18, 12),
        new THREE.MeshStandardMaterial({ color: '#ffc531', roughness: 0.4 }),
      );
      b.position.set(s * w, h + 1, 0);
      g.add(o, b);
    }
    const k = document.createElement('canvas');
    k.width = 512;
    k.height = 64;
    const x = k.getContext('2d');
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 4; j++) {
        x.fillStyle = (i + j) % 2 ? '#16382a' : '#fff';
        x.fillRect(i * 16, j * 16, 16, 16);
      }
    const kt = new THREE.CanvasTexture(k);
    kt.colorSpace = THREE.SRGBColorSpace;
    const bn = new THREE.Mesh(
      new THREE.BoxGeometry(w * 2, 3.4, 0.4),
      new THREE.MeshStandardMaterial({ map: kt }),
    );
    bn.position.y = h - 1.4;
    bn.castShadow = true;
    g.add(bn);
    const fl = new THREE.Shape();
    fl.moveTo(-0.7, 0);
    fl.lineTo(0.7, 0);
    fl.lineTo(0, -1.7);
    const fg = new THREE.ShapeGeometry(fl);
    const cs = ['#ef4b3e', '#ffc531', '#36b37e', '#3f8efc', '#b569e0'];
    for (let i = 0; i < 24; i++) {
      const u = i / 23;
      const f = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ color: cs[i % 5], side: 2 }));
      f.position.set(lerp(-w, w, u), h - 3.4 - Math.sin(u * Math.PI) * 2.6, 0.3);
      g.add(f);
    }
  }
  collect() {
    // hộp quà, sao, vòng: cập nhật theo sim
    const T = this.track;
    this.boxM = T.boxes.map(() => {
      const o = getModel('gift', proc.gift, 'center');
      o.scale.setScalar(models.gift ? 2.7 : 2.2);
      return this.add(o);
    });
    this.starM = T.stars.map(() => {
      const o = proc.star();
      o.scale.setScalar(0.85);
      return this.add(o);
    });
    this.ringM = T.rings.map((r, i) => {
      const g = this.add(new THREE.Group());
      const c = i % 2 ? '#ff9a3c' : '#4fd2ff';
      const o = new THREE.Mesh(
        new THREE.TorusGeometry(r.r, 0.42, 12, 48),
        new THREE.MeshStandardMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: 0.75,
          transparent: true,
          opacity: 0.92,
        }),
      );
      g.add(o);
      const o2 = new THREE.Mesh(
        new THREE.TorusGeometry(r.r * 0.86, 0.14, 8, 48),
        new THREE.MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0.75 }),
      );
      g.add(o2);
      g.position.set(r.x, r.y, r.z);
      g.rotation.y = r.yaw;
      return g;
    });
  }
  motes() {
    const n = 500;
    const night = this.track.def.night;
    const R = rng(8);
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([R() * 120, R() * 30, R() * 120], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.moteU = {
      uTime,
      ct: { value: V(0, 0, 0) },
      col: { value: Cc(night ? '#d8ff6a' : '#fffbe0') },
      sz: { value: night ? 260 : 110 },
      k: { value: 1 },
      al: { value: night ? 1.6 : 0.6 },
    };
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.moteU,
      vertexShader:
        'uniform float uTime,sz,k;uniform vec3 ct;varying float a;void main(){vec3 p=position+vec3(sin(uTime*.5+position.z),sin(uTime*.7+position.x)*1.5,cos(uTime*.4+position.y))*2.;p.xz=mod(p.xz-ct.xz,120.)-60.+ct.xz;a=.4+.6*sin(uTime*2.+position.x*9.);vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(sz/-v.z,26.)*k;}',
      fragmentShader:
        'uniform vec3 col;uniform float al;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(col,smoothstep(.5,0.,d)*max(a,0.)*al);}',
    });
    const o = this.add(new THREE.Points(g, m));
    o.frustumCulled = false;
  }
  update(dt, cam, focus, sim) {
    uTime.value += dt;
    this.skyMesh.position.copy(cam.position);
    this.moteU.ct.value.copy(cam.position);
    this.clouds.rotation.y += dt * 0.0008;
    const f = V(0, 0, 0);
    cam.getWorldDirection(f);
    f.y = 0;
    f.normalize();
    this.grassSets.forEach((g, i) => {
      g.c.value.copy(cam.position).addScaledVector(f, i ? 95 : 30);
      if (focus) g.pl.value.copy(focus);
    });
    const c = cam.position.clone().addScaledVector(f, 45);
    const tx = 150 / Math.min(2048, this.L.sh);
    c.x = Math.round(c.x / tx) * tx;
    c.z = Math.round(c.z / tx) * tx;
    c.y = 0;
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).addScaledVector(this.sunDir, 160);
    this.pickLod(cam.position);
    const t = uTime.value;
    if (sim && !this.hideItems) {
      sim.boxes.forEach((b, i) => {
        const o = this.boxM[i];
        o.visible = b.t <= 0;
        o.position.set(b.x, b.y + Math.sin(t * 2 + i) * 0.3, b.z);
        o.rotation.y = t * 1.1 + i;
      });
      sim.stars.forEach((b, i) => {
        const o = this.starM[i];
        o.visible = b.t <= 0;
        o.position.set(b.x, b.y, b.z);
        o.rotation.y = t * 2.4 + i * 0.4;
      });
    }
    this.ringM.forEach((g, i) => {
      g.rotation.z = t * 0.8 * (i % 2 ? 1 : -1);
    });
  }
  dispose() {
    this.root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
    this.scene.remove(this.root);
  }
}
