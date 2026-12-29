import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
export class Post {
  constructor(r, scene, cam) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.c = new EffectComposer(r, rt);
    this.rp = new RenderPass(scene, cam);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.28, 0.5, 0.92);
    this.fx = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        b: { value: 0 },
        t: { value: 0 },
        asp: { value: 1 },
        hurt: { value: 0 },
      },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position,1.);}',
      fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float b,t,asp,hurt;float h(float x){return fract(sin(x*127.1)*43758.5);}
    void main(){vec2 d=u-vec2(.5,.48);float r=length(d*vec2(asp,1.));vec3 c=vec3(0.);if(b>.01){for(int i=0;i<8;i++)c+=texture2D(tDiffuse,u-d*float(i)/8.*b*.13*smoothstep(.16,.8,r)).rgb;c/=8.;float a=atan(d.y,d.x)*26.;float k=h(floor(a)+floor(t*16.));c+=smoothstep(.86,1.,k)*smoothstep(.42,.85,r)*b*.4*(1.-abs(fract(a)-.5)*2.);}else c=texture2D(tDiffuse,u).rgb;
    float g=dot(c,vec3(.3,.59,.11));c=mix(vec3(g),c,1.12-hurt*.9);c*=1.-smoothstep(.62,1.25,r)*.32;gl_FragColor=vec4(c,1.);}`,
    });
    this.c.addPass(this.rp);
    this.c.addPass(this.bloom);
    this.c.addPass(this.fx);
    this.c.addPass(new OutputPass());
    this.fxaa = new FXAAPass();
    this.fxaa.enabled = false;
    this.c.addPass(this.fxaa);
  }
  quality(L) {
    this.bloom.enabled = L.bloom;
    this.fxaa.enabled = L.fxaa;
    for (const t of [this.c.renderTarget1, this.c.renderTarget2])
      if (t.samples !== L.msaa) {
        t.samples = L.msaa;
        t.dispose();
      }
  }
  size(w, h, p) {
    this.c.setPixelRatio(p);
    this.c.setSize(w, h);
    this.fx.uniforms.asp.value = w / h;
  }
}
