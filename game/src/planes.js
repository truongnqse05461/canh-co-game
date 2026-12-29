// Ghép máy bay + phi công + cánh quạt; chạy animation xương nếu model có
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ASSET_REPORT, getModel, manifest, models, fallbackModels } from './assets.js';
export function makePilot(def, clip = 'Idle') {
  const model = models['pilot_' + def.id];
  if (!model) {
    if (!ASSET_REPORT.temp.includes('pilot_' + def.id)) ASSET_REPORT.temp.push('pilot_' + def.id);
    const group = new THREE.Group();
    const mesh = fallbackModels.pilot(def.color);
    mesh.scale.setScalar(0.78);
    group.add(mesh);
    return { obj: group };
  }
  const mesh = SkeletonUtils.clone(model.scene);
  const group = new THREE.Group();
  group.add(mesh);
  const mixer = new THREE.AnimationMixer(mesh);
  const actions = {};
  for (const clip of model.clips) actions[clip.name] = mixer.clipAction(clip);
  actions[clip]?.play();
  return {
    obj: group,
    mixer: mixer,
    acts: actions,
    play(name, once) {
      const action = actions[name];
      if (!action) return;
      Object.values(actions).forEach((x) => x !== action && x.fadeOut(0.2));
      action.reset().fadeIn(0.2);
      if (once) action.setLoop(THREE.LoopOnce).clampWhenFinished = true;
      action.play();
    },
  };
}
const bladeGeometry = new THREE.CircleGeometry(1, 28);
const bladeMaterial = new THREE.ShaderMaterial({
  transparent: true,
  side: 2,
  depthWrite: false,
  uniforms: {},
  vertexShader:
    'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:
    'varying vec2 u;void main(){float r=length(u),a=atan(u.y,u.x);gl_FragColor=vec4(vec3(1.,.97,.88),smoothstep(1.,.93,r)*(.13+.2*pow(abs(sin(a*1.5)),6.)));}',
});
export function makePlane(def, withPilot = true) {
  const name = 'plane_' + def.id;
  const meta = manifest.models[name] || {};
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const PLANE_LENGTH = 4.0;
  const mesh = getModel(name, () => fallbackModels.plane(def.color), 'center');
  mesh.scale.multiplyScalar(PLANE_LENGTH);
  body.add(mesh);
  const nose = meta.nose || [0, 0, 0.5];
  const seat = meta.seat || [0, 0.12, -0.02];
  const propeller = new THREE.Mesh(bladeGeometry, bladeMaterial);
  propeller.position.set(
    nose[0] * PLANE_LENGTH,
    nose[1] * PLANE_LENGTH,
    nose[2] * PLANE_LENGTH + 0.06,
  );
  propeller.scale.setScalar((meta.prop || 0.2) * PLANE_LENGTH);
  body.add(propeller);
  let pilot = null;
  if (withPilot) {
    pilot = makePilot(def, 'Fly');
    pilot.obj.position.set(seat[0] * PLANE_LENGTH, seat[1] * PLANE_LENGTH, seat[2] * PLANE_LENGTH);
    pilot.obj.scale.setScalar((meta.pilotScale || 0.36) * PLANE_LENGTH * (pilot.mixer ? 1 : 0.7));
    body.add(pilot.obj);
  }
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(2.9, 28, 18),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t: { value: 0 } },
      vertexShader:
        'varying vec3 n,v;void main(){n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
      fragmentShader:
        'varying vec3 n,v;uniform float t;void main(){float f=pow(1.-abs(dot(n,v)),2.2);vec3 c=.6+.4*cos(6.28*(f*1.4+n.y*.4+t*.25+vec3(0.,.33,.67)));gl_FragColor=vec4(mix(vec3(.6,.9,1.),c,.6),f*.85+.07);}',
    }),
  );
  bubble.visible = false;
  group.add(bubble);
  return { obj: group, body, prop: propeller, pilot, bubble };
}
