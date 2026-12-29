// Hạt, vệt khói, bong bóng, bom phấn: tất cả dùng hồ (pool) để không cấp phát trong lúc chơi
import * as THREE from 'three';
const MAX_PARTICLES = 2600;
const scratchColor = new THREE.Color();
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    const geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.colors = new Float32Array(MAX_PARTICLES * 4);
    this.sizes = new Float32Array(MAX_PARTICLES * 2);
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('col', new THREE.BufferAttribute(this.colors, 4));
    geometry.setAttribute('sz', new THREE.BufferAttribute(this.sizes, 2));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { h: { value: 900 } },
      vertexShader:
        'attribute vec4 col;attribute vec2 sz;varying vec4 c;varying float k;uniform float h;void main(){c=col;k=sz.y;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;c.a*=smoothstep(1.5,7.,-v.z);gl_PointSize=col.a<=0.?0.:min(sz.x*h/-v.z,200.);}',
      // k: 0 khói mềm, 1 sao, 2 cánh hoa, 3 vòng
      fragmentShader: `varying vec4 c;varying float k;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p),a;vec3 q=c.rgb;
        if(k<.5){vec3 n=vec3(p.x,-p.y,sqrt(max(0.,1.-r*r)));a=smoothstep(1.,.72,r);q*=.72+.42*max(dot(n,normalize(vec3(-.5,.8,.5))),0.);}
        else if(k<1.5){float d=abs(p.x*p.y);a=smoothstep(.09,.0,d)*smoothstep(1.,.2,r);q=mix(q,vec3(1.),smoothstep(.5,.0,r)*.8);q*=1.6;}
        else if(k<2.5){a=smoothstep(1.,.85,length(p*vec2(1.7,1.)));}
        else{a=smoothstep(.14,.04,abs(r-.82));q*=1.4;}
        if(a*c.a<.01)discard;gl_FragColor=vec4(q,a*c.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    });
    this.mesh = new THREE.Points(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    this.material = material;
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({ t: 0 }));
    this.next = 0;
    this.trails = [];
  }
  add(x, y, z, options) {
    const particle = this.particles[this.next];
    Object.assign(
      particle,
      {
        x,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        drag: 1,
        t: 1,
        life: 1,
        startSize: 1,
        endSize: 1,
        shape: 0,
        alpha: 1,
        color: '#fff',
      },
      options,
    );
    particle.t = particle.life;
    scratchColor.set(particle.color);
    particle.red = scratchColor.r;
    particle.green = scratchColor.g;
    particle.blue = scratchColor.b;
    this.next = (this.next + 1) % MAX_PARTICLES;
  }
  burst(x, y, z, count, speed, options) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * 6.283;
      const up = Math.random() * 2 - 1;
      const radius = Math.sqrt(1 - up * up);
      const velocity = speed * (0.4 + Math.random() * 0.8);
      const color = Array.isArray(options.color)
        ? options.color[i % options.color.length]
        : options.color;
      this.add(x, y, z, {
        ...options,
        color: color,
        vx: Math.cos(angle) * radius * velocity + (options.vx || 0),
        vy: up * velocity + (options.vy || 0),
        vz: Math.sin(angle) * radius * velocity + (options.vz || 0),
        life: (options.life || 1) * (0.6 + Math.random() * 0.6),
      });
    }
  }
  trail(color, width = 0.16, length = 34) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(length * 6);
    const alphas = new Float32Array(length * 2);
    const indices = [];
    for (let i = 0; i < length - 1; i++)
      indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('al', new THREE.BufferAttribute(alphas, 1));
    geometry.setIndex(indices);
    for (let i = 0; i < length; i++) alphas[i * 2] = alphas[i * 2 + 1] = (1 - i / length) ** 1.5;
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: 2,
      uniforms: { c: { value: new THREE.Color(color) }, o: { value: 0.5 } },
      vertexShader:
        'attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader:
        'uniform vec3 c;uniform float o;varying float a;void main(){gl_FragColor=vec4(c,a*o);\n#include <colorspace_fragment>\n}',
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    this.scene.add(mesh);
    const trail = { mesh, length, width, points: [] };
    this.trails.push(trail);
    return trail;
  }
  pushTrail(trail, x, y, z, opacity, widthScale = 1) {
    const points = trail.points;
    points.unshift([x, y, z]);
    if (points.length > trail.length) points.pop();
    const attribute = trail.mesh.geometry.attributes.position;
    const positions = attribute.array;
    for (let i = 0; i < trail.length; i++) {
      const point = points[Math.min(i, points.length - 1)];
      const halfWidth = trail.width * widthScale * (1 - (i / trail.length) * 0.5);
      positions[i * 6] = point[0];
      positions[i * 6 + 1] = point[1] + halfWidth;
      positions[i * 6 + 2] = point[2];
      positions[i * 6 + 3] = point[0];
      positions[i * 6 + 4] = point[1] - halfWidth;
      positions[i * 6 + 5] = point[2];
    }
    attribute.needsUpdate = true;
    trail.mesh.material.uniforms.o.value = opacity;
  }
  update(delta, pointScale) {
    this.material.uniforms.h.value = pointScale;
    const { positions, colors, sizes } = this;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const particle = this.particles[i];
      if (particle.t <= 0) {
        colors[i * 4 + 3] = 0;
        continue;
      }
      particle.t -= delta;
      const damping = Math.exp(-particle.drag * delta);
      particle.vx *= damping;
      particle.vy = particle.vy * damping - particle.gravity * delta;
      particle.vz *= damping;
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.z += particle.vz * delta;
      const remaining = Math.max(0, particle.t / particle.life);
      positions[i * 3] = particle.x;
      positions[i * 3 + 1] = particle.y;
      positions[i * 3 + 2] = particle.z;
      colors[i * 4] = particle.red;
      colors[i * 4 + 1] = particle.green;
      colors[i * 4 + 2] = particle.blue;
      colors[i * 4 + 3] = particle.alpha * Math.min(1, remaining * 2.2);
      sizes[i * 2] = particle.startSize + (particle.endSize - particle.startSize) * (1 - remaining);
      sizes[i * 2 + 1] = particle.shape;
    }
    const attributes = this.mesh.geometry.attributes;
    attributes.position.needsUpdate = attributes.col.needsUpdate = attributes.sz.needsUpdate = true;
  }
  dispose() {
    this.scene.remove(this.mesh);
    this.trails.forEach((t) => {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
      t.mesh.material.dispose();
    });
  }
}
