// Mặt nước ao.
import * as THREE from 'three';
import { toColor, vec3 } from '../three-utils.js';
import { worldTime } from './shader-common.js';

export function addWater(world) {
  const pond = world.track.pond;
  const night = world.track.def.night;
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
        sd: { value: world.sunDir.clone() },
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
  const mesh = world.add(new THREE.Mesh(geometry, material));
  mesh.position.set(pond.x, -0.9, pond.z);
  mesh.renderOrder = 1;
}
