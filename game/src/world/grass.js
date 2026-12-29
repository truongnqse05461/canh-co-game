// Cỏ: mảng cỏ quấn quanh camera, độ cao và mật độ lấy từ ảnh độ cao ngay trong vertex shader.
import * as THREE from 'three';
import { rng } from '../math.js';
import { toColor, vec3 } from '../three-utils.js';
import { NOISE, worldTime } from './shader-common.js';

// Mảng gần dày và chi tiết, mảng xa thưa và lá to hơn
const PATCHES = [
  { count: 34000, span: 84, segments: 4, width: 0.36, height: 3.0, near: true },
  { count: 62000, span: 270, segments: 2, width: 0.75, height: 3.5, near: false },
];

function makeBlades({ count, span, segments }) {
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
  return geometry;
}

function patchVertexShader(shader, { span, width, height, near }) {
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
}

function patchFragmentShader(shader) {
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
}

function addPatch(world, patch) {
  const { palette, bounds } = world;
  const geometry = makeBlades(patch);
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const center = { value: vec3(0, 0, 0) };
  const focus = { value: vec3(0, -99, 0) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: worldTime,
      hm: { value: world.heightTexture },
      hb: { value: new THREE.Vector4(bounds.x0, bounds.z0, bounds.w, bounds.h) },
      ct: center,
      pl: focus,
      g0: { value: toColor(palette.grassDark) },
      g1: { value: toColor(palette.grassLight) },
    });
    patchVertexShader(shader, patch);
    patchFragmentShader(shader);
  };
  const mesh = world.add(new THREE.Mesh(geometry, material));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  world.grassSets.push({ center, focus, geometry, fullCount: patch.count });
}

export function addGrass(world) {
  world.grassSets = [];
  for (const patch of PATCHES) addPatch(world, patch);
}
