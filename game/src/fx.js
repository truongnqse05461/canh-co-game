// Hạt, vệt khói, bong bóng, bom phấn: tất cả dùng hồ (pool) để không cấp phát trong lúc chơi
import * as THREE from 'three';
const N = 2600;
const C = new THREE.Color();
export class FX {
  constructor(scene) {
    this.scene = scene;
    const g = new THREE.BufferGeometry();
    this.p = new Float32Array(N * 3);
    this.c = new Float32Array(N * 4);
    this.s = new Float32Array(N * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('col', new THREE.BufferAttribute(this.c, 4));
    g.setAttribute('sz', new THREE.BufferAttribute(this.s, 2));
    const m = new THREE.ShaderMaterial({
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
    this.pts = new THREE.Points(g, m);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 5;
    scene.add(this.pts);
    this.mat = m;
    this.L = Array.from({ length: N }, () => ({ t: 0 }));
    this.i = 0;
    this.trails = [];
  }
  add(x, y, z, o) {
    const l = this.L[this.i];
    Object.assign(
      l,
      {
        x,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        g: 0,
        drag: 1,
        t: 1,
        life: 1,
        s0: 1,
        s1: 1,
        k: 0,
        a: 1,
        color: '#fff',
      },
      o,
    );
    l.t = l.life;
    C.set(l.color);
    l.r = C.r;
    l.gg = C.g;
    l.b = C.b;
    this.i = (this.i + 1) % N;
  }
  burst(x, y, z, n, sp, o) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const u = Math.random() * 2 - 1;
      const r = Math.sqrt(1 - u * u);
      const v = sp * (0.4 + Math.random() * 0.8);
      const col = Array.isArray(o.color) ? o.color[i % o.color.length] : o.color;
      this.add(x, y, z, {
        ...o,
        color: col,
        vx: Math.cos(a) * r * v + (o.vx || 0),
        vy: u * v + (o.vy || 0),
        vz: Math.sin(a) * r * v + (o.vz || 0),
        life: (o.life || 1) * (0.6 + Math.random() * 0.6),
      });
    }
  }
  trail(color, width = 0.16, n = 34) {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(n * 6);
    const a = new Float32Array(n * 2);
    const ix = [];
    for (let i = 0; i < n - 1; i++)
      ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('al', new THREE.BufferAttribute(a, 1));
    g.setIndex(ix);
    for (let i = 0; i < n; i++) a[i * 2] = a[i * 2 + 1] = (1 - i / n) ** 1.5;
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: 2,
      uniforms: { c: { value: new THREE.Color(color) }, o: { value: 0.5 } },
      vertexShader:
        'attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader:
        'uniform vec3 c;uniform float o;varying float a;void main(){gl_FragColor=vec4(c,a*o);\n#include <colorspace_fragment>\n}',
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    this.scene.add(mesh);
    const t = { mesh, n, w: width, pts: [] };
    this.trails.push(t);
    return t;
  }
  pushTrail(t, x, y, z, o, w = 1) {
    const P = t.pts;
    P.unshift([x, y, z]);
    if (P.length > t.n) P.pop();
    const A = t.mesh.geometry.attributes.position;
    const a = A.array;
    for (let i = 0; i < t.n; i++) {
      const q = P[Math.min(i, P.length - 1)];
      const ww = t.w * w * (1 - (i / t.n) * 0.5);
      a[i * 6] = q[0];
      a[i * 6 + 1] = q[1] + ww;
      a[i * 6 + 2] = q[2];
      a[i * 6 + 3] = q[0];
      a[i * 6 + 4] = q[1] - ww;
      a[i * 6 + 5] = q[2];
    }
    A.needsUpdate = true;
    t.mesh.material.uniforms.o.value = o;
  }
  update(dt, H) {
    this.mat.uniforms.h.value = H;
    const { p, c, s } = this;
    for (let i = 0; i < N; i++) {
      const l = this.L[i];
      if (l.t <= 0) {
        c[i * 4 + 3] = 0;
        continue;
      }
      l.t -= dt;
      const d = Math.exp(-l.drag * dt);
      l.vx *= d;
      l.vy = l.vy * d - l.g * dt;
      l.vz *= d;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.z += l.vz * dt;
      const u = Math.max(0, l.t / l.life);
      p[i * 3] = l.x;
      p[i * 3 + 1] = l.y;
      p[i * 3 + 2] = l.z;
      c[i * 4] = l.r;
      c[i * 4 + 1] = l.gg;
      c[i * 4 + 2] = l.b;
      c[i * 4 + 3] = l.a * Math.min(1, u * 2.2);
      s[i * 2] = l.s0 + (l.s1 - l.s0) * (1 - u);
      s[i * 2 + 1] = l.k;
    }
    const A = this.pts.geometry.attributes;
    A.position.needsUpdate = A.col.needsUpdate = A.sz.needsUpdate = true;
  }
  dispose() {
    this.scene.remove(this.pts);
    this.trails.forEach((t) => {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
      t.mesh.material.dispose();
    });
  }
}
