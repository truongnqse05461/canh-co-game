import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
export class Post {
  constructor(renderer, scene, camera) {
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.renderPass = new RenderPass(scene, camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.28, 0.5, 0.92);
    this.screenPass = new ShaderPass({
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
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.screenPass);
    this.composer.addPass(new OutputPass());
    this.fxaa = new FXAAPass();
    this.fxaa.enabled = false;
    this.composer.addPass(this.fxaa);
  }
  quality(level) {
    this.bloom.enabled = level.bloom;
    this.fxaa.enabled = level.fxaa;
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2])
      if (target.samples !== level.msaa) {
        target.samples = level.msaa;
        target.dispose();
      }
  }
  size(width, height, pixelRatio) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.screenPass.uniforms.asp.value = width / height;
  }
}
