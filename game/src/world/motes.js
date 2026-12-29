// Đom đóm ban đêm, phấn hoa bay ban ngày.
import * as THREE from 'three';
import { rng } from '../math.js';
import { toColor, vec3 } from '../three-utils.js';
import { worldTime } from './shader-common.js';

export function addMotes(world) {
  const count = 500;
  const night = world.track.def.night;
  const random = rng(8);
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++)
    positions.set([random() * 120, random() * 30, random() * 120], i * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  world.moteUniforms = {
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
    uniforms: world.moteUniforms,
    vertexShader:
      'uniform float uTime,sz,k;uniform vec3 ct;varying float a;void main(){vec3 p=position+vec3(sin(uTime*.5+position.z),sin(uTime*.7+position.x)*1.5,cos(uTime*.4+position.y))*2.;p.xz=mod(p.xz-ct.xz,120.)-60.+ct.xz;a=.4+.6*sin(uTime*2.+position.x*9.);vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(sz/-v.z,26.)*k;}',
    fragmentShader:
      'uniform vec3 col;uniform float al;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(col,smoothstep(.5,0.,d)*max(a,0.)*al);}',
  });
  const points = world.add(new THREE.Points(geometry, material));
  points.frustumCulled = false;
}
