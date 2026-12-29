import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, lerp, clamp, smoothstep } from './track.js';
import { bakeMeshes, bakeWithLods, getModel, models, fallbackModels, textures } from './assets.js';
const vec3 = (x, y, z) => new THREE.Vector3(x, y, z);
const toColor = (value) => new THREE.Color(value);
export const worldTime = { value: 0 };
const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
const PALETTES = {
  day: {
    top: '#2f86e0',
    mid: '#7fc4f4',
    horizon: '#dff3f4',
    fog: '#a9dcd6',
    sun: '#ffedc4',
    sunIntensity: 2.7,
    hemiSky: '#b4d8ff',
    hemiGround: '#6f9a34',
    hemiIntensity: 0.95,
    grassDark: '#2a7a14',
    grassLight: '#a6dc22',
    soil: '#6d4a26',
    cloud: '#ffffff',
    far: 520,
  },
  night: {
    top: '#0b1040',
    mid: '#2a2f86',
    horizon: '#8a5fb0',
    fog: '#3b3a80',
    sun: '#a9bcff',
    sunIntensity: 1.5,
    hemiSky: '#7f86ff',
    hemiGround: '#29406a',
    hemiIntensity: 1.25,
    grassDark: '#10394a',
    grassLight: '#4fbf86',
    soil: '#3a2f45',
    cloud: '#7d7fc4',
    far: 430,
  },
};
// Cánh hoa, lá mỏng: cho ánh sáng xuyên qua một phần để mặt dưới không bị tối
const makeTranslucent = (material, strength = 0.34) => {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*${strength.toFixed(2)};`,
    );
  };
  return material;
};
export class World {
  constructor(scene, track, quality) {
    this.scene = scene;
    this.track = track;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.level = quality;
    this.lodCells = [];
    const palette = (this.palette = PALETTES[track.def.night ? 'night' : 'day']);
    scene.fog = new THREE.Fog(palette.fog, 70, palette.far * 1.25);
    scene.background = toColor(palette.horizon);
    this.sun = new THREE.DirectionalLight(palette.sun, palette.sunIntensity);
    this.sunDir = vec3(-0.55, 0.72, 0.42).normalize();
    const sun = this.sun;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(quality.shadowSize);
    Object.assign(sun.shadow.camera, {
      left: -75,
      right: 75,
      top: 75,
      bottom: -75,
      near: 1,
      far: 320,
    });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.12;
    sun.shadow.radius = 3;
    this.root.add(sun, sun.target);
    this.root.add(
      new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, palette.hemiIntensity),
    );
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
  quality(level) {
    this.level = level;
    for (const patch of this.grassSets)
      patch.geometry.instanceCount = Math.round(patch.fullCount * level.grass);
    const shadow = this.sun.shadow;
    if (shadow.mapSize.x !== level.shadowSize) {
      shadow.mapSize.setScalar(level.shadowSize);
      shadow.map?.dispose();
      shadow.map = null;
    }
    for (const cell of this.lodCells) cell.current = -1;
  }
  add(object) {
    this.root.add(object);
    return object;
  }
  // Mỗi ô chọn bản gần hoặc xa theo khoảng cách từ camera tới mép ô, có khoảng đệm để không nhấp nháy
  pickLod(position) {
    for (const cell of this.lodCells) {
      const distance = Math.hypot(
        Math.max(0, Math.abs(position.x - cell.x) - 55),
        Math.max(0, Math.abs(position.z - cell.z) - 55),
      );
      cell.far = distance > (cell.far ? 55 : 70);
      const lodIndex = Math.min(cell.lod.length - 1, this.level.lod[+cell.far]);
      if (lodIndex !== cell.current) {
        cell.current = lodIndex;
        cell.mesh.geometry = cell.lod[lodIndex];
      }
    }
  }
  heightMap() {
    const track = this.track;
    const box = track.box;
    const size = 512;
    const data = new Float32Array(size * size * 4);
    const padding = 30;
    this.bounds = {
      x0: box.x0 - padding,
      z0: box.z0 - padding,
      w: box.x1 - box.x0 + 2 * padding,
      h: box.z1 - box.z0 + 2 * padding,
    };
    const bounds = this.bounds;
    // bản đồ đường đất: quét theo spline thay vì tìm điểm gần nhất cho từng ô
    const roadDistance = new Float32Array(size * size).fill(99);
    for (const sample of track.samples) {
      const centerX = ((sample.x - bounds.x0) / bounds.w) * size;
      const centerZ = ((sample.z - bounds.z0) / bounds.h) * size;
      const radius = Math.ceil((26 / bounds.w) * size);
      for (let j = -radius; j <= radius; j++)
        for (let i = -radius; i <= radius; i++) {
          const x = Math.round(centerX + i);
          const z = Math.round(centerZ + j);
          if (x < 0 || z < 0 || x >= size || z >= size) continue;
          const worldX = bounds.x0 + (x / size) * bounds.w;
          const worldZ = bounds.z0 + (z / size) * bounds.h;
          const distance_ = Math.hypot(worldX - sample.x, worldZ - sample.z);
          if (distance_ < roadDistance[z * size + x]) roadDistance[z * size + x] = distance_;
        }
    }
    for (let z = 0; z < size; z++)
      for (let x = 0; x < size; x++) {
        const k = z * size + x;
        const worldX = bounds.x0 + (x / size) * bounds.w;
        const worldZ = bounds.z0 + (z / size) * bounds.h;
        const pondDistance = track.pondDist(worldX, worldZ);
        const noise =
          Math.sin(worldX * 0.09) * Math.cos(worldZ * 0.11 + 1) +
          Math.sin(worldX * 0.031 + worldZ * 0.043);
        const soil = clamp(
          smoothstep(0.75, 1.35, noise) * smoothstep(30, 4, roadDistance[k]) +
            (1 - smoothstep(0, 5, pondDistance)) * 0.8,
          0,
          1,
        );
        data[k * 4] = track.ground(worldX, worldZ);
        data[k * 4 + 1] = smoothstep(-1, 3, pondDistance) * (1 - soil * 0.93);
        data[k * 4 + 2] = soil;
        data[k * 4 + 3] = smoothstep(4, 20, roadDistance[k]);
      }
    const texture = (this.heightTexture = new THREE.DataTexture(
      data,
      size,
      size,
      THREE.RGBAFormat,
      THREE.FloatType,
    ));
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
  }
  sky() {
    const palette = this.palette;
    const night = this.track.def.night;
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        a: { value: toColor(palette.top) },
        b: { value: toColor(palette.mid) },
        c: { value: toColor(palette.horizon) },
        sd: { value: this.sunDir },
        sc: { value: toColor(palette.sun) },
        uTime: worldTime,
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
    const mesh = (this.skyMesh = this.add(
      new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), material),
    ));
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    // Mây: ảnh RGBA nền trong suốt nếu có, không thì cụm cầu
    const random = rng(11);
    const box = this.track.box;
    const centerX = (box.x0 + box.x1) / 2;
    const centerZ = (box.z0 + box.z1) / 2;
    this.clouds = new THREE.Group();
    this.add(this.clouds);
    const names = ['cloud1', 'cloud2', 'cloud3'].filter((name) => textures[name]);
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * 6.28 + random() * 0.3;
      const radius = 430 + random() * 120;
      const size = 110 + random() * 130;
      const y = 45 + random() * 110;
      let cloud;
      if (names.length) {
        const texture = textures[names[i % names.length]];
        const image = texture.image;
        cloud = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: texture,
            color: palette.cloud,
            fog: false,
            transparent: true,
            opacity: night ? 0.55 : 0.96,
            depthWrite: false,
          }),
        );
        cloud.center.set(0.5, 0.2);
        cloud.scale.set(size, (size * image.height) / image.width, 1);
      } else {
        cloud = new THREE.Group();
        const material_ = new THREE.MeshBasicMaterial({ color: palette.cloud, fog: false });
        for (let puffIndex = 0; puffIndex < 6; puffIndex++) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), material_);
          puff.position.set((puffIndex - 2.5) * size * 0.12, random() * size * 0.1, 0);
          puff.scale.setScalar(size * (0.1 + random() * 0.08));
          cloud.add(puff);
        }
      }
      cloud.position.set(centerX + Math.cos(angle) * radius, y, centerZ + Math.sin(angle) * radius);
      cloud.renderOrder = -5;
      this.clouds.add(cloud);
    }
  }
  terrain() {
    const track = this.track;
    const bounds = this.bounds;
    const geometry = new THREE.PlaneGeometry(bounds.w, bounds.h, 220, 220).rotateX(-Math.PI / 2);
    geometry.translate(bounds.x0 + bounds.w / 2, 0, bounds.z0 + bounds.h / 2);
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++)
      positions.setY(i, track.ground(positions.getX(i), positions.getZ(i)));
    geometry.computeVertexNormals();
    const material = new THREE.MeshLambertMaterial({ color: '#fff' });
    this.patchGround(material);
    const mesh = this.add(new THREE.Mesh(geometry, material));
    mesh.receiveShadow = true;
  }
  patchGround(material) {
    const palette = this.palette;
    const bounds = this.bounds;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        hm: { value: this.heightTexture },
        hb: { value: new THREE.Vector4(bounds.x0, bounds.z0, bounds.w, bounds.h) },
        g0: { value: toColor(palette.grassDark) },
        g1: { value: toColor(palette.grassLight) },
        so: { value: toColor(palette.soil) },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 wP;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nwP=(modelMatrix*vec4(transformed,1.)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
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
    const palette = this.palette;
    const bounds = this.bounds;
    this.grassSets = [];
    const addPatch = (count, span, segments, width, height, near) => {
      const blade = new THREE.PlaneGeometry(1, 1, 1, segments).translate(0, 0.5, 0);
      const positions = blade.attributes.position;
      for (let i = 0; i < positions.count; i++)
        positions.setX(i, positions.getX(i) * (1 - positions.getY(i) ** 1.6 * 0.96));
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.index = blade.index;
      geometry.setAttribute('position', blade.attributes.position);
      geometry.setAttribute('normal', blade.attributes.normal);
      geometry.setAttribute('uv', blade.attributes.uv);
      const random = rng(count);
      const offsets = new Float32Array(count * 4);
      for (let i = 0; i < count; i++)
        offsets.set([random() * span, random() * span, random(), random()], i * 4);
      geometry.setAttribute('off', new THREE.InstancedBufferAttribute(offsets, 4));
      geometry.instanceCount = count;
      const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
      const center = { value: vec3(0, 0, 0) };
      const focus = { value: vec3(0, -99, 0) };
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, {
          uTime: worldTime,
          hm: { value: this.heightTexture },
          hb: { value: new THREE.Vector4(bounds.x0, bounds.z0, bounds.w, bounds.h) },
          ct: center,
          pl: focus,
          g0: { value: toColor(palette.grassDark) },
          g1: { value: toColor(palette.grassLight) },
        });
        shader.vertexShader = shader.vertexShader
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
          float ed=${near ? '1.' : 'smoothstep(.12,.3,dd)'}*(1.-smoothstep(.78,1.,dd));float pat=vn(w*.07);float hh=${height.toFixed(2)}*(.45+.75*off.w)*(.55+.9*pat)*mix(.62,1.25,q.a)*ed*step(off.z*.9+.03,q.g);
          float an=off.z*6.283;vec2 dr=vec2(cos(an),sin(an));float yy=position.y;float wi=sin(uTime*1.7+w.x*.12+w.y*.16)*.5+sin(uTime*3.1+w.x*.3+off.w*6.)*.2;vec2 bend=(vec2(.55,.35)*wi+vec2(-dr.y,dr.x)*(off.w-.2)*.9)*yy*yy*hh*.42;
          vec2 pd=w-pl.xz;float pp=exp(-dot(pd,pd)*.10)*smoothstep(5.,1.,abs(pl.y-q.r-2.));bend+=normalize(pd+.001)*pp*yy*hh*.8;
          vec3 transformed=vec3(w.x+dr.x*position.x*${width.toFixed(2)}*step(.01,hh)+bend.x,q.r+yy*hh*(1.-pp*.45),w.y+dr.y*position.x*${width.toFixed(2)}*step(.01,hh)+bend.y);gv=vec3(yy,off.w,pat);`,
          )
          .replace(
            '#include <project_vertex>',
            'vec4 mvPosition=viewMatrix*vec4(transformed,1.);gl_Position=projectionMatrix*mvPosition;',
          )
          .replace('#include <worldpos_vertex>', 'vec4 worldPosition=vec4(transformed,1.);');
        shader.fragmentShader = shader.fragmentShader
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
      const inner = this.add(new THREE.Mesh(geometry, material));
      inner.frustumCulled = false;
      inner.receiveShadow = true;
      this.grassSets.push({ center, focus, geometry: geometry, fullCount: count });
    };
    addPatch(34000, 84, 4, 0.36, 3.0, true);
    addPatch(62000, 270, 2, 0.75, 3.5, false);
  }
  water() {
    const pond = this.track.pond;
    const night = this.track.def.night;
    const geometry = new THREE.CircleGeometry(pond.r * 1.25, 64).rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      fog: true,
      transparent: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          c0: { value: toColor(night ? '#0d2a66' : '#0e6fae') },
          c1: { value: toColor(night ? '#3d62c4' : '#3fc0dd') },
          fo: { value: toColor(night ? '#9fb8ff' : '#e9ffff') },
          sd: { value: this.sunDir.clone() },
          P: { value: vec3(pond.x, pond.r, pond.z) },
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
    material.uniforms.uTime = worldTime;
    const mesh = this.add(new THREE.Mesh(geometry, material));
    mesh.position.set(pond.x, -0.9, pond.z);
    mesh.renderOrder = 1;
  }
  tunnel() {
    const track = this.track;
    const firstIndex = track.samples.findIndex((sample) => sample.tunnel > 0.5);
    let lastIndex = firstIndex;
    while (track.at(lastIndex).tunnel > 0.5) lastIndex++;
    const segments = 30;
    const radialSegments = 28;
    const makeTube = (radius, inner) => {
      const positions = [];
      const uvs = [];
      const indices = [];
      for (let i = 0; i <= segments; i++) {
        const sample = track.at(lerp(firstIndex, lastIndex, i / segments));
        const y = track.surface(sample.x, sample.z) + 5.4;
        for (let j = 0; j <= radialSegments; j++) {
          const angle = (j / radialSegments) * 6.2832;
          const wavyRadius =
            radius *
            (1 +
              0.035 * Math.sin(angle * 5 + i * 0.35) +
              (inner ? 0.02 : 0.05) * Math.sin(angle * 11 + i * 0.8));
          positions.push(
            sample.x + sample.rightX * Math.cos(angle) * wavyRadius,
            y + Math.sin(angle) * wavyRadius,
            sample.z + sample.rightZ * Math.cos(angle) * wavyRadius,
          );
          uvs.push((j / radialSegments) * (inner ? 3 : 4), (i / segments) * 4);
        }
      }
      for (let i = 0; i < segments; i++)
        for (let j = 0; j < radialSegments; j++) {
          const current = i * (radialSegments + 1) + j;
          const next = current + radialSegments + 1;
          inner
            ? indices.push(current, current + 1, next, next, current + 1, next + 1)
            : indices.push(current, next, current + 1, next, next + 1, current + 1);
        }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    };
    const bark = textures.bark;
    if (bark) bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
    const outerMaterial = new THREE.MeshStandardMaterial({
      map: bark || null,
      color: bark ? '#ffffff' : '#6b3d20',
      roughness: 0.95,
      side: 2,
    });
    const innerMaterial = new THREE.MeshStandardMaterial({
      map: bark || null,
      color: bark ? '#a08070' : '#3d2413',
      roughness: 1,
      side: 2,
      emissive: '#2a1408',
      emissiveIntensity: 0.5,
    });
    const outer = this.add(new THREE.Mesh(makeTube(11, false), outerMaterial));
    const inner_ = this.add(new THREE.Mesh(makeTube(9.2, true), innerMaterial));
    outer.castShadow = true;
    outer.receiveShadow = inner_.receiveShadow = true;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e8c48c';
    ctx.fillRect(0, 0, 256, 256);
    for (let radius = 126; radius > 90; radius -= 6) {
      ctx.strokeStyle = '#b98a50';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(128, 128, radius, 0, 7);
      ctx.stroke();
    }
    const rings = new THREE.CanvasTexture(canvas);
    rings.colorSpace = THREE.SRGBColorSpace;
    for (const [i, side] of [
      [firstIndex, -1],
      [lastIndex, 1],
    ]) {
      const sample = track.at(i);
      const cap = this.add(
        new THREE.Mesh(
          new THREE.RingGeometry(9, 11.4, 40),
          new THREE.MeshStandardMaterial({ map: rings, side: 2, roughness: 0.9 }),
        ),
      );
      cap.position.set(
        sample.x + sample.forwardX * side * 0.1,
        track.surface(sample.x, sample.z) + 5.4,
        sample.z + sample.forwardZ * side * 0.1,
      );
      cap.rotation.y = sample.yaw + (side < 0 ? Math.PI : 0);
    }
    for (let k = 1; k < 4; k++) {
      const sample = track.at(lerp(firstIndex, lastIndex, k / 4));
      const light = this.add(new THREE.PointLight('#ffb45a', 90, 26, 1.8));
      light.position.set(sample.x, track.surface(sample.x, sample.z) + 11, sample.z);
    }
  }
  inst(pairs, list, { shadow = true } = {}) {
    // list: {x,y,z,s,rot,tilt?,color?}
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    // chia ô để camera chỉ vẽ phần nhìn thấy
    const cells = {};
    for (const item of list) {
      const key = `${Math.floor(item.x / 110)},${Math.floor(item.z / 110)}`;
      (cells[key] ||= []).push(item);
    }
    for (const items of Object.values(cells))
      for (const [geometry, material, lod] of pairs) {
        const mesh = new THREE.InstancedMesh(geometry, material, items.length);
        items.forEach((item, i) => {
          euler.set(item.tilt || 0, item.rot, 0, 'YXZ');
          matrix.compose(
            vec3(item.x, item.y, item.z),
            quaternion.setFromEuler(euler),
            typeof item.scale === 'number' ? vec3(item.scale, item.scale, item.scale) : item.scale,
          );
          mesh.setMatrixAt(i, matrix);
          if (item.color) mesh.setColorAt(i, toColor(item.color));
        });
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        this.add(mesh);
        if (lod)
          this.lodCells.push({
            mesh,
            lod,
            x: Math.floor(items[0].x / 110) * 110 + 55,
            z: Math.floor(items[0].z / 110) * 110 + 55,
            current: -1,
            far: false,
          });
      }
  }
  flora() {
    const track = this.track;
    const ofType = (texture) => track.props.filter((prop) => prop.type === texture);
    const night = track.def.night;
    const sinkBy = (items, ratio) =>
      items.map((item) => ({ ...item, y: item.y - item.scale * ratio }));
    for (const [name, ratio] of [
      ['mushroom', 0.03],
      ['pot', 0.02],
      ['can', 0.03],
      ['snail', 0.03],
    ])
      this.inst(
        bakeWithLods(name, getModel(name, fallbackModels[name])),
        sinkBy(ofType(name), ratio),
      );
    this.inst(
      bakeWithLods('bush', getModel('bush', fallbackModels.bush)),
      sinkBy(ofType('bush'), 0.12),
    );
    this.inst(
      bakeMeshes(getModel('lotus', fallbackModels.lotus, 'center')),
      ofType('lotus').map((item) => ({ ...item, y: -0.9 + item.scale * 0.22 })),
    );
    if (night) {
      const lanterns = ofType('lantern');
      const material = new THREE.MeshStandardMaterial({
        color: '#ff9a3c',
        emissive: '#ff8a2a',
        emissiveIntensity: 2.2,
      });
      this.inst(
        [[new THREE.SphereGeometry(1, 14, 10).scale(1, 1.15, 1), material]],
        lanterns.map((item, i) => ({
          ...item,
          y: item.y + item.scale,
          scale: 1.15,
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
        lanterns.map((item) => ({ ...item, scale: vec3(1, item.scale, 1) })),
      );
    }
    // Thân + lá + hoa dựng bằng code để uốn lượn và đổi màu
    const stem = new THREE.CylinderGeometry(0.035, 0.05, 1, 7, 4).translate(0, 0.5, 0);
    const leaf = new THREE.PlaneGeometry(0.16, 0.62, 2, 5).translate(0, 0.31, 0);
    {
      const positions = leaf.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const y = positions.getY(i) / 0.62;
        positions.setX(i, positions.getX(i) * Math.sin(Math.PI * Math.min(1, y * 0.85 + 0.12)));
        positions.setZ(i, y * y * 0.3 + Math.abs(positions.getX(i)) * 0.35);
      }
      leaf.computeVertexNormals();
    }
    const secondLeaf = leaf.clone().rotateY(2.4).translate(0, 0.06, 0);
    const green = makeTranslucent(
      new THREE.MeshLambertMaterial({ color: night ? '#3f8f63' : '#5fae2c', side: 2 }),
      night ? 0.08 : 0.2,
    );
    const stemGeometry = mergeGeometries([
      stem.toNonIndexed(),
      leaf.toNonIndexed(),
      secondLeaf.toNonIndexed(),
    ]);
    const flowers = [...ofType('tulip'), ...ofType('daisy')];
    this.inst(
      [[stemGeometry, green]],
      flowers.map((item) => ({
        ...item,
        y: item.y - 0.4,
        scale: vec3(item.scale * 0.75, item.scale, item.scale * 0.75),
      })),
    );
    const petal = new THREE.SphereGeometry(1, 12, 10).scale(0.62, 1, 0.3);
    const tulipPetals = [];
    for (let i = 0; i < 6; i++)
      tulipPetals.push(
        petal
          .clone()
          .translate(0, 0.95, 0.42)
          .rotateX(i % 2 ? 0.02 : -0.05)
          .rotateY((i / 6) * 6.283)
          .scale(1, i % 2 ? 1 : 1.07, 1),
      );
    const tulipGeometry = mergeGeometries(tulipPetals);
    {
      const positions = tulipGeometry.attributes.position;
      const colors = new Float32Array(positions.count * 3);
      for (let i = 0; i < positions.count; i++) {
        const y = positions.getY(i) / 2;
        const shade = lerp(0.72, 1.12, smoothstep(0, 1, y));
        colors.set([shade, shade, shade], i * 3);
      }
      tulipGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    const petalMaterial = makeTranslucent(
      new THREE.MeshStandardMaterial({ roughness: 0.55, vertexColors: true, side: 2 }),
      night ? 0.16 : 0.42,
    );
    const TULIP_COLORS = ['#e23330', '#ffb51f', '#f06aa8', '#7a3fd0', '#ff7d3a', '#d43b8a'];
    this.inst(
      [[tulipGeometry, petalMaterial]],
      ofType('tulip').map((item) => ({
        ...item,
        y: item.y + item.scale - 0.55,
        scale: item.scale * 0.125,
        color: TULIP_COLORS[Math.floor(item.variant * 6)],
      })),
    );
    const daisyPetals = [];
    for (let layer = 0; layer < 2; layer++)
      for (let i = 0; i < 13; i++) {
        const petalGeometry = new THREE.PlaneGeometry(0.42, 1.3, 2, 4).translate(0, 0.85, 0);
        const positions = petalGeometry.attributes.position;
        for (let k = 0; k < positions.count; k++) {
          const y = positions.getY(k) / 1.5;
          positions.setX(k, positions.getX(k) * (0.55 + 0.75 * Math.sin(Math.min(1, y) * 2.4)));
          positions.setZ(k, -0.28 * y * y + Math.abs(positions.getX(k)) * 0.25 + layer * 0.09);
        }
        petalGeometry
          .rotateX(Math.PI / 2 - 0.22 + layer * 0.2)
          .rotateY(((i + layer * 0.5) / 13) * 6.283);
        petalGeometry.computeVertexNormals();
        daisyPetals.push(petalGeometry);
      }
    const daisyGeometry = mergeGeometries(daisyPetals);
    {
      const positions = daisyGeometry.attributes.position;
      const colors = new Float32Array(positions.count * 3).fill(1);
      daisyGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    const daisies = ofType('daisy').map((item) => ({
      ...item,
      tilt: 0.25,
      y: item.y + item.scale - 0.4,
      scale: item.scale * 0.21,
      color: ['#ffffff', '#ffd23c', '#ff9fc6', '#a98be8', '#ff9a5c'][Math.floor(item.variant * 5)],
    }));
    this.inst([[daisyGeometry, petalMaterial]], daisies);
    this.inst(
      [
        [
          new THREE.SphereGeometry(0.42, 14, 10).scale(1, 0.5, 1),
          new THREE.MeshStandardMaterial({ color: '#e8a01c', roughness: 0.9 }),
        ],
      ],
      daisies.map((item) => ({ ...item, color: null })),
    );
    // Hoa cúc nhỏ sát đất
    const random = rng(9);
    const smallDaisies = [];
    for (let i = 0; i < 1500; i++) {
      const sample = track.at(random() * track.sampleCount);
      const offset = (random() - 0.5) * 80;
      const x = sample.x + sample.rightX * offset;
      const z = sample.z + sample.rightZ * offset;
      if (track.pondDist(x, z) < 3 || sample.tunnel > 0.05) continue;
      smallDaisies.push({
        x,
        z,
        y: track.ground(x, z) + 1.5 + random() * 1.2,
        scale: 0.5 + random() * 0.55,
        rot: random() * 6,
        tilt: 0.3,
        color: random() < 0.7 ? '#ffffff' : '#ffc4dc',
      });
    }
    this.inst([[daisyGeometry, petalMaterial]], smallDaisies, { shadow: false });
    this.inst(
      [
        [
          new THREE.SphereGeometry(0.42, 8, 6).scale(1, 0.5, 1),
          new THREE.MeshLambertMaterial({ color: '#f2b01e' }),
        ],
      ],
      smallDaisies.map((item) => ({ ...item, color: null })),
      { shadow: false },
    );
    // Lá sen
    const padShape = new THREE.Shape();
    padShape.moveTo(0, 0);
    for (let i = 0; i <= 40; i++) {
      const angle = 0.22 + (i / 40) * 5.85;
      padShape.lineTo(Math.cos(angle), Math.sin(angle));
    }
    const padGeometry = new THREE.ShapeGeometry(padShape).rotateX(-Math.PI / 2);
    this.inst(
      [
        [
          padGeometry,
          new THREE.MeshLambertMaterial({ color: night ? '#3f9a72' : '#8fd34a', side: 2 }),
        ],
      ],
      ofType('pad').map((item, i) => ({ ...item, y: -0.74 + (i % 7) * 0.012 })),
      { shadow: false },
    );
    // Cỏ nến
    const cattailLeaves = [];
    for (let i = 0; i < 4; i++)
      cattailLeaves.push(
        new THREE.PlaneGeometry(0.05, 0.8 + i * 0.07, 1, 3)
          .translate(0, 0.42, 0)
          .rotateX((i - 1.5) * 0.13)
          .rotateY(i * 1.7)
          .toNonIndexed(),
      );
    const cattailGeometry = mergeGeometries([
      new THREE.CylinderGeometry(0.012, 0.018, 1, 6).translate(0, 0.5, 0).toNonIndexed(),
      ...cattailLeaves,
    ]);
    const cattails = ofType('cattail').map((item) => ({ ...item, y: Math.max(item.y, -1.2) }));
    this.inst(
      [
        [cattailGeometry, green],
        [
          new THREE.CapsuleGeometry(0.045, 0.2, 4, 10).translate(0, 0.86, 0),
          new THREE.MeshLambertMaterial({ color: '#8a4b1f' }),
        ],
      ],
      cattails,
    );
    // Đom đóm / phấn hoa bay
  }
  fence() {
    const box = this.track.box;
    const track = this.track;
    const plankShape = new THREE.Shape();
    plankShape.moveTo(-0.46, 0);
    plankShape.lineTo(-0.46, 0.86);
    plankShape.lineTo(0, 1);
    plankShape.lineTo(0.46, 0.86);
    plankShape.lineTo(0.46, 0);
    const geometry = new THREE.ExtrudeGeometry(plankShape, { depth: 0.08, bevelEnabled: false });
    const planks = [];
    const random = rng(4);
    const PLANK_WIDTH = 9.5;
    const margin = 22;
    const line = (x0, z0, x1, z1) => {
      const length = Math.hypot(x1 - x0, z1 - z0);
      const count = Math.floor(length / PLANK_WIDTH);
      for (let i = 0; i < count; i++) {
        const texture = (i + 0.5) / count;
        const x = lerp(x0, x1, texture);
        const z = lerp(z0, z1, texture);
        const height = 47 + random() * 5;
        planks.push({
          x,
          z,
          y: track.ground(x, z) - 3,
          rot: Math.atan2(-(z1 - z0), x1 - x0),
          scale: vec3(PLANK_WIDTH, height, PLANK_WIDTH),
          color: ['#c79a63', '#bb8c55', '#d2a672'][i % 3],
        });
      }
    };
    line(box.x0 - margin, box.z0 - margin, box.x1 + margin, box.z0 - margin);
    line(box.x1 + margin, box.z0 - margin, box.x1 + margin, box.z1 + margin);
    line(box.x1 + margin, box.z1 + margin, box.x0 - margin, box.z1 + margin);
    line(box.x0 - margin, box.z1 + margin, box.x0 - margin, box.z0 - margin);
    this.inst([[geometry, new THREE.MeshLambertMaterial({ color: '#fff' })]], planks, {
      shadow: false,
    });
  }
  gate() {
    const track = this.track;
    const start = track.samples[0];
    const y = track.surface(start.x, start.z);
    const gate = this.add(new THREE.Group());
    gate.position.set(start.x, y, start.z);
    gate.rotation.y = start.yaw;
    const halfSpan = 19;
    const height = 17;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 64, 256);
    ctx.fillStyle = '#ef4b3e';
    for (let i = -1; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 32);
      ctx.lineTo(64, i * 32 + 32);
      ctx.lineTo(64, i * 32 + 48);
      ctx.lineTo(0, i * 32 + 16);
      ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.9, height + 4, 16),
        new THREE.MeshStandardMaterial({ map: texture }),
      );
      post.position.set(side * halfSpan, height / 2 - 2, 0);
      post.castShadow = true;
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(1.5, 18, 12),
        new THREE.MeshStandardMaterial({ color: '#ffc531', roughness: 0.4 }),
      );
      ball.position.set(side * halfSpan, height + 1, 0);
      gate.add(post, ball);
    }
    const checkerCanvas = document.createElement('canvas');
    checkerCanvas.width = 512;
    checkerCanvas.height = 64;
    const checkerCtx = checkerCanvas.getContext('2d');
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 4; j++) {
        checkerCtx.fillStyle = (i + j) % 2 ? '#16382a' : '#fff';
        checkerCtx.fillRect(i * 16, j * 16, 16, 16);
      }
    const checkerTexture = new THREE.CanvasTexture(checkerCanvas);
    checkerTexture.colorSpace = THREE.SRGBColorSpace;
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(halfSpan * 2, 3.4, 0.4),
      new THREE.MeshStandardMaterial({ map: checkerTexture }),
    );
    banner.position.y = height - 1.4;
    banner.castShadow = true;
    gate.add(banner);
    const flagShape = new THREE.Shape();
    flagShape.moveTo(-0.7, 0);
    flagShape.lineTo(0.7, 0);
    flagShape.lineTo(0, -1.7);
    const flagGeometry = new THREE.ShapeGeometry(flagShape);
    const FLAG_COLORS = ['#ef4b3e', '#ffc531', '#36b37e', '#3f8efc', '#b569e0'];
    for (let i = 0; i < 24; i++) {
      const fraction = i / 23;
      const flag = new THREE.Mesh(
        flagGeometry,
        new THREE.MeshLambertMaterial({ color: FLAG_COLORS[i % 5], side: 2 }),
      );
      flag.position.set(
        lerp(-halfSpan, halfSpan, fraction),
        height - 3.4 - Math.sin(fraction * Math.PI) * 2.6,
        0.3,
      );
      gate.add(flag);
    }
  }
  collect() {
    // hộp quà, sao, vòng: cập nhật theo sim
    const track = this.track;
    this.boxMeshes = track.boxes.map(() => {
      const gift = getModel('gift', fallbackModels.gift, 'center');
      gift.scale.setScalar(models.gift ? 2.7 : 2.2);
      return this.add(gift);
    });
    this.starMeshes = track.stars.map(() => {
      const star = fallbackModels.star();
      star.scale.setScalar(0.85);
      return this.add(star);
    });
    this.ringMeshes = track.rings.map((ring, i) => {
      const group = this.add(new THREE.Group());
      const color = i % 2 ? '#ff9a3c' : '#4fd2ff';
      const outer = new THREE.Mesh(
        new THREE.TorusGeometry(ring.r, 0.42, 12, 48),
        new THREE.MeshStandardMaterial({
          color: color,
          emissive: color,
          emissiveIntensity: 0.75,
          transparent: true,
          opacity: 0.92,
        }),
      );
      group.add(outer);
      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(ring.r * 0.86, 0.14, 8, 48),
        new THREE.MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0.75 }),
      );
      group.add(inner);
      group.position.set(ring.x, ring.y, ring.z);
      group.rotation.y = ring.yaw;
      return group;
    });
  }
  motes() {
    const count = 500;
    const night = this.track.def.night;
    const random = rng(8);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++)
      positions.set([random() * 120, random() * 30, random() * 120], i * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.moteUniforms = {
      uTime: worldTime,
      ct: { value: vec3(0, 0, 0) },
      col: { value: toColor(night ? '#d8ff6a' : '#fffbe0') },
      sz: { value: night ? 260 : 110 },
      k: { value: 1 },
      al: { value: night ? 1.6 : 0.6 },
    };
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.moteUniforms,
      vertexShader:
        'uniform float uTime,sz,k;uniform vec3 ct;varying float a;void main(){vec3 p=position+vec3(sin(uTime*.5+position.z),sin(uTime*.7+position.x)*1.5,cos(uTime*.4+position.y))*2.;p.xz=mod(p.xz-ct.xz,120.)-60.+ct.xz;a=.4+.6*sin(uTime*2.+position.x*9.);vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(sz/-v.z,26.)*k;}',
      fragmentShader:
        'uniform vec3 col;uniform float al;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(col,smoothstep(.5,0.,d)*max(a,0.)*al);}',
    });
    const points = this.add(new THREE.Points(geometry, material));
    points.frustumCulled = false;
  }
  update(delta, camera, focus, sim) {
    worldTime.value += delta;
    this.skyMesh.position.copy(camera.position);
    this.moteUniforms.ct.value.copy(camera.position);
    this.clouds.rotation.y += delta * 0.0008;
    const forward = vec3(0, 0, 0);
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    this.grassSets.forEach((patch, i) => {
      patch.center.value.copy(camera.position).addScaledVector(forward, i ? 95 : 30);
      if (focus) patch.focus.value.copy(focus);
    });
    const target = camera.position.clone().addScaledVector(forward, 45);
    const texelSize = 150 / Math.min(2048, this.level.shadowSize);
    target.x = Math.round(target.x / texelSize) * texelSize;
    target.z = Math.round(target.z / texelSize) * texelSize;
    target.y = 0;
    this.sun.target.position.copy(target);
    this.sun.position.copy(target).addScaledVector(this.sunDir, 160);
    this.pickLod(camera.position);
    const texture = worldTime.value;
    if (sim && !this.hideItems) {
      sim.boxes.forEach((box, i) => {
        const mesh = this.boxMeshes[i];
        mesh.visible = box.t <= 0;
        mesh.position.set(box.x, box.y + Math.sin(texture * 2 + i) * 0.3, box.z);
        mesh.rotation.y = texture * 1.1 + i;
      });
      sim.stars.forEach((star, i) => {
        const mesh = this.starMeshes[i];
        mesh.visible = star.t <= 0;
        mesh.position.set(star.x, star.y, star.z);
        mesh.rotation.y = texture * 2.4 + i * 0.4;
      });
    }
    this.ringMeshes.forEach((ring, i) => {
      ring.rotation.z = texture * 0.8 * (i % 2 ? 1 : -1);
    });
  }
  dispose() {
    this.root.traverse((object) => {
      if (object.isInstancedMesh) object.dispose();
    });
    this.scene.remove(this.root);
  }
}
