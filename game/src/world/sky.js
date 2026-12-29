// Vòm trời và mây.
import * as THREE from 'three';
import { textures } from '../assets.js';
import { rng } from '../math.js';
import { toColor } from '../three-utils.js';
import { NOISE, worldTime } from './shader-common.js';

function addSkyDome(world) {
  const palette = world.palette;
  const night = world.track.def.night;
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      a: { value: toColor(palette.top) },
      b: { value: toColor(palette.mid) },
      c: { value: toColor(palette.horizon) },
      sd: { value: world.sunDir },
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
  const mesh = (world.skyMesh = world.add(
    new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), material),
  ));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
}

function makeCloudSprite(texture, size, color, opacity) {
  const image = texture.image;
  const cloud = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      color,
      fog: false,
      transparent: true,
      opacity,
      depthWrite: false,
    }),
  );
  cloud.center.set(0.5, 0.2);
  cloud.scale.set(size, (size * image.height) / image.width, 1);
  return cloud;
}

function makeCloudPuffs(size, color, random) {
  const cloud = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color, fog: false });
  for (let puffIndex = 0; puffIndex < 6; puffIndex++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), material);
    puff.position.set((puffIndex - 2.5) * size * 0.12, random() * size * 0.1, 0);
    puff.scale.setScalar(size * (0.1 + random() * 0.08));
    cloud.add(puff);
  }
  return cloud;
}

// Mây: ảnh RGBA nền trong suốt nếu có, không thì cụm cầu
function addClouds(world) {
  const { palette } = world;
  const night = world.track.def.night;
  const random = rng(11);
  const box = world.track.box;
  const centerX = (box.x0 + box.x1) / 2;
  const centerZ = (box.z0 + box.z1) / 2;
  world.clouds = new THREE.Group();
  world.add(world.clouds);
  const names = ['cloud1', 'cloud2', 'cloud3'].filter((name) => textures[name]);
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * 6.28 + random() * 0.3;
    const radius = 430 + random() * 120;
    const size = 110 + random() * 130;
    const y = 45 + random() * 110;
    const cloud = names.length
      ? makeCloudSprite(textures[names[i % names.length]], size, palette.cloud, night ? 0.55 : 0.96)
      : makeCloudPuffs(size, palette.cloud, random);
    cloud.position.set(centerX + Math.cos(angle) * radius, y, centerZ + Math.sin(angle) * radius);
    cloud.renderOrder = -5;
    world.clouds.add(cloud);
  }
}

export function addSky(world) {
  addSkyDome(world);
  addClouds(world);
}
