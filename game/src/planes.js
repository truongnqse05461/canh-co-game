// Ghép máy bay + phi công + cánh quạt; chạy animation xương nếu model có
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ASSET_REPORT, getModel, manifest, models, proc } from './assets.js';
export function makePilot(def, clip = 'Idle') {
  const m = models['pilot_' + def.id];
  if (!m) {
    if (!ASSET_REPORT.temp.includes('pilot_' + def.id)) ASSET_REPORT.temp.push('pilot_' + def.id);
    const g = new THREE.Group();
    const p = proc.pilot(def.color);
    p.scale.setScalar(0.78);
    g.add(p);
    return { obj: g };
  }
  const o = SkeletonUtils.clone(m.scene);
  const g = new THREE.Group();
  g.add(o);
  const mx = new THREE.AnimationMixer(o);
  const acts = {};
  for (const c of m.clips) acts[c.name] = mx.clipAction(c);
  acts[clip]?.play();
  return {
    obj: g,
    mixer: mx,
    acts,
    play(n, once) {
      const a = acts[n];
      if (!a) return;
      Object.values(acts).forEach((x) => x !== a && x.fadeOut(0.2));
      a.reset().fadeIn(0.2);
      if (once) a.setLoop(THREE.LoopOnce).clampWhenFinished = true;
      a.play();
    },
  };
}
const bladeG = new THREE.CircleGeometry(1, 28);
const bladeM = new THREE.ShaderMaterial({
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
  const n = 'plane_' + def.id;
  const meta = manifest.models[n] || {};
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const L = 4.0;
  const o = getModel(n, () => proc.plane(def.color), 'center');
  o.scale.multiplyScalar(L);
  body.add(o);
  const nose = meta.nose || [0, 0, 0.5];
  const seat = meta.seat || [0, 0.12, -0.02];
  const pr = new THREE.Mesh(bladeG, bladeM);
  pr.position.set(nose[0] * L, nose[1] * L, nose[2] * L + 0.06);
  pr.scale.setScalar((meta.prop || 0.2) * L);
  body.add(pr);
  let pilot = null;
  if (withPilot) {
    pilot = makePilot(def, 'Fly');
    pilot.obj.position.set(seat[0] * L, seat[1] * L, seat[2] * L);
    pilot.obj.scale.setScalar((meta.pilotScale || 0.36) * L * (pilot.mixer ? 1 : 0.7));
    body.add(pilot.obj);
  }
  const bub = new THREE.Mesh(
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
  bub.visible = false;
  g.add(bub);
  return { obj: g, body, prop: pr, pilot, bub };
}
