// shaders.js — the melting/dripping painting shader and the full screen
// "canvas & film grain" post-process pass.

import * as THREE from 'three';

// ------------------------------------------------------- melting paintings

const MELT_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MELT_FRAG = /* glsl */`
  uniform sampler2D uMap;
  uniform float uMelt;    // 0 = pristine, 1 = fully melted
  uniform float uTime;
  uniform float uLight;   // candle flicker factor from JS
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 uv = vUv;

    // Broad sagging of the whole image plus thin fast drips.
    float sag  = noise(vec2(uv.x * 6.0, 2.3)) * 0.35;
    float drip = pow(noise(vec2(uv.x * 42.0, 7.7)), 3.0) * 1.1;
    float crawl = noise(vec2(uv.x * 18.0, uTime * 0.12)) * 0.08;

    // Displacement grows toward the bottom of the canvas so paint pools down.
    float pull = (sag + drip + crawl) * uMelt * (1.15 - uv.y);
    uv.y = clamp(uv.y + pull, 0.0, 1.0);

    // slight horizontal wobble while melting
    uv.x += sin(uv.y * 30.0 + uTime * 0.6) * 0.006 * uMelt;

    vec4 col = texture2D(uMap, uv);

    // dark streaks where the paint runs
    float streak = pow(noise(vec2(vUv.x * 36.0, 1.3)), 2.0) * uMelt * (1.0 - vUv.y);
    col.rgb = mix(col.rgb, vec3(0.05, 0.01, 0.015), clamp(streak * 1.6, 0.0, 0.75));

    // glossy wet sheen on the drips
    col.rgb += vec3(0.10, 0.02, 0.02) * drip * uMelt;

    // candle-lit: paintings are unlit geometry, so fake the room light here
    col.rgb *= (0.42 + 0.55 * uLight);

    gl_FragColor = vec4(col.rgb, 1.0);
  }
`;

export function createMeltMaterial(texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uMelt: { value: 0.0 },
      uTime: { value: 0.0 },
      uLight: { value: 1.0 },
    },
    vertexShader: MELT_VERT,
    fragmentShader: MELT_FRAG,
  });
}

// --------------------------------------------------------------- post pass

const POST_FRAG = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform float uTime;
  uniform vec2 uRes;
  uniform float uFade;     // 0 = clear, 1 = black
  uniform float uSanity;   // 0 = calm, 1 = full distortion (used near shifts)
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec2 uv = vUv;

    // breathing warp when sanity spikes
    float warp = uSanity * 0.008;
    uv += vec2(
      sin(uv.y * 14.0 + uTime * 2.2),
      cos(uv.x * 12.0 + uTime * 1.7)
    ) * warp;

    // slight chromatic aberration, stronger at the edges
    float edge = distance(uv, vec2(0.5));
    float ca = 0.0005 + edge * 0.0014 + uSanity * 0.004;
    vec3 col;
    col.r = texture2D(tDiffuse, uv + vec2(ca, 0.0)).r;
    col.g = texture2D(tDiffuse, uv).g;
    col.b = texture2D(tDiffuse, uv - vec2(ca, 0.0)).b;

    // canvas weave overlay
    float weaveX = sin(uv.x * uRes.x * 1.6);
    float weaveY = sin(uv.y * uRes.y * 1.6);
    float weave = (weaveX * weaveY) * 0.5 + 0.5;
    col *= 0.955 + weave * 0.075;

    // animated film grain
    float grain = hash(uv * uRes + mod(uTime * 61.7, 97.0));
    col += (grain - 0.5) * (0.055 + uSanity * 0.05);

    // lift the shadows slightly — candlelight should glow, not vanish
    col = pow(max(col, 0.0), vec3(0.85));

    // chiaroscuro vignette
    float vig = smoothstep(1.05, 0.28, edge);
    col *= vig * 0.82 + 0.18;

    // sepia-ish varnish tint
    col = mix(col, col * vec3(1.06, 0.97, 0.86), 0.5);

    col = mix(col, vec3(0.0), clamp(uFade, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    this.target = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, {
      samples: 2,
    });

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uTime: { value: 0 },
        uRes: { value: new THREE.Vector2(size.x, size.y) },
        uFade: { value: 0.0 },
        uSanity: { value: 0.0 },
      },
      vertexShader: MELT_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.scene.add(quad);
  }

  setSize(w, h) {
    const pr = this.renderer.getPixelRatio();
    this.target.setSize(w * pr, h * pr);
    this.material.uniforms.uRes.value.set(w, h);
  }

  render(scene, camera, time) {
    this.material.uniforms.uTime.value = time;
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }
}
