import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';

export interface FluidPortraitRevealHandle {
  /** Feed Hero-level normalized coordinates relative to the portrait stage (may be outside [0,1]). */
  pointerTrack: (u: number, v: number) => void;
  pointerLeave: () => void;
  reset: () => void;
}

interface FluidPortraitRevealProps {
  primarySrc: string;
  hoverSrc: string;
  stageSize: { w: number; h: number };
  primaryImgRef: React.RefObject<HTMLImageElement | null>;
}

const SIM_SIZE = 192; // 192x192 Ping-Pong FBO = 36,864 px (< 0.08ms/frame -> locked 60-120fps)

const QUAD_VERTEX_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Pass 1: 192x192 Ping-Pong Fluid Advection + Swirling Curl + Anisotropic Capsule Brush
// R,G = 2D flow velocity encoded around exact 128/255 zero-point (zero 8-bit drift)
// B   = sculptural organic fluid reveal density
// A   = kinetic surface wake field (drives liquid wave distortion + optical edge sheen)
const SIM_FRAGMENT_SRC = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uPrevState;
uniform vec2 uTexel;
uniform float uAspect;
uniform float uDt;
uniform vec2 uPrevPos;
uniform vec2 uCurrPos;
uniform vec2 uVelocity;
uniform float uInject;
uniform float uSpeed;
uniform float uHold;
uniform float uTime;

const float ZERO_VEL = 128.0 / 255.0;

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

vec2 decodeVel(vec2 rg) {
  return (rg - ZERO_VEL) * 2.0;
}

void main() {
  vec4 curr = texture2D(uPrevState, vUv);
  vec2 prevVel = decodeVel(curr.rg);

  // Swirling fluid curl + stronger semi-Lagrangian advection so strokes stretch & curl organically
  float swirlA = sin(vUv.x * 11.5 + uTime * 1.9) * cos(vUv.y * 10.5 - uTime * 1.5);
  float swirlB = sin((vUv.x * 17.0 - vUv.y * 15.0) + uTime * 2.3) * 0.45;
  vec2 curlDir = vec2(-prevVel.y, prevVel.x) * (swirlA * 0.34 + swirlB * 0.16);
  vec2 advect = (prevVel + curlDir) * (uDt * 0.42) * vec2(1.0 / max(uAspect, 0.25), 1.0);
  vec2 sampleUv = clamp(vUv - advect, 0.0, 1.0);

  // Tighter diffusion keeps liquid tongues & filaments sculpted instead of puffing into a round ball
  vec4 c0 = texture2D(uPrevState, sampleUv);
  vec4 cL = texture2D(uPrevState, sampleUv - vec2(uTexel.x, 0.0));
  vec4 cR = texture2D(uPrevState, sampleUv + vec2(uTexel.x, 0.0));
  vec4 cD = texture2D(uPrevState, sampleUv - vec2(0.0, uTexel.y));
  vec4 cU = texture2D(uPrevState, sampleUv + vec2(0.0, uTexel.y));

  vec4 diffused = c0 * 0.64 + (cL + cR + cD + cU) * 0.09;
  vec2 vel = decodeVel(diffused.rg);
  float density = diffused.b;
  float wake = diffused.a;

  // Spatially varied organic erosion so receding trails split naturally into crisp fluid islands
  float dt60 = uDt * 60.0;
  float erodePattern = 0.84 + 0.32 * (0.5 + 0.5 * sin(vUv.x * 19.0 - uTime * 1.8) * cos(vUv.y * 18.0 + uTime * 1.4));

  vel *= pow(0.925, dt60);
  if (length(vel) < 0.008) {
    vel = vec2(0.0);
  }

  float minSub = max(uDt * 0.165, 1.15 / 255.0);
  density = max(0.0, density * pow(0.954, dt60) - minSub * erodePattern);
  wake = max(0.0, wake * pow(0.964, dt60) - minSub * 0.78);

  // Anisotropic velocity-sculpted continuous capsule stroke (never a plain circular dot)
  if (uInject > 0.5) {
    vec2 pA = vec2(vUv.x * uAspect, vUv.y);
    vec2 aA = vec2(uPrevPos.x * uAspect, uPrevPos.y);
    vec2 bA = vec2(uCurrPos.x * uAspect, uCurrPos.y);

    // Subtle organic displacement on the brush stamp itself so even slow hovers aren't round
    vec2 rel = pA - bA;
    float ang = atan(rel.y, rel.x);
    float lobeWarp =
      0.86 +
      0.16 * sin(ang * 3.0 + uTime * 2.2) +
      0.10 * cos(ang * 5.0 - uTime * 1.7) +
      0.06 * sin(ang * 2.0 + (uVelocity.x - uVelocity.y) * 4.0);

    float dist = sdSegment(pA, aA, bA) / max(lobeWarp, 0.55);

    float brushRadius = mix(0.145, 0.215, uSpeed);
    float wakeRadius = mix(0.24, 0.34, uSpeed);

    float brushIntensity = mix(0.68, 1.0, max(uSpeed, 1.0 - uHold));
    float stroke = smoothstep(brushRadius, 0.0, dist);
    stroke = stroke * stroke * (3.0 - 2.0 * stroke) * brushIntensity;

    float wakeStroke = smoothstep(wakeRadius, 0.0, dist);
    wakeStroke = wakeStroke * wakeStroke * (0.68 + 0.32 * uSpeed);

    density = clamp(max(density, stroke * 0.96) + stroke * 0.16, 0.0, 1.0);
    wake = clamp(max(wake, wakeStroke * 0.95) + wakeStroke * 0.14, 0.0, 1.0);

    vec2 pushVel = clamp(uVelocity, vec2(-1.0), vec2(1.0));
    vel = clamp(mix(vel, pushVel, clamp(wakeStroke * 0.88, 0.0, 0.92)), vec2(-1.0), vec2(1.0));
  }

  vec2 encVel = clamp(vel * 0.5 + ZERO_VEL, 0.0, 1.0);
  gl_FragColor = vec4(encVel, density, wake);
}
`;

// Pass 2: Sculpted Organic Liquid-Glass Portrait Composite (Locked 60-120fps)
// Features:
// - Domain-warped 2-octave organic fluid contour (zero plain circle look)
// - Physical liquid surface wave distortion + razor-thin chromatic prism edge strictly on the wave crest
// - Tactile 3D liquid meniscus (inner depth crease + directional optical silver/theme specular rim)
// - Cohesive kinetic wake sheen harmonized with the background architectural fluid trail
const DISPLAY_FRAGMENT_SRC = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uPrimaryTex;
uniform sampler2D uHoverTex;
uniform sampler2D uField;
uniform vec2 uStageSize;
uniform vec2 uPrimarySize;
uniform vec2 uHoverSize;
uniform vec2 uFieldTexel;
uniform float uTime;
uniform float uReducedMotion;
uniform float uIsDark;
uniform vec3 uAccent;
uniform vec3 uSecondary;

const float ZERO_VEL = 128.0 / 255.0;

// Ultra-fast 2D hash + bilinear value noise (~14 ALU ops, 0 loops)
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  return vnoise(p) * 0.65 + vnoise(p * 2.15 + vec2(3.7, 1.9)) * 0.35;
}

vec4 sampleContain(sampler2D tex, vec2 uv, vec2 stageRes, vec2 imgSize) {
  float stageAspect = stageRes.x / max(stageRes.y, 1.0);
  float imgAspect = imgSize.x / max(imgSize.y, 1.0);
  vec2 scale = vec2(1.0);
  if (imgAspect > stageAspect) {
    scale.y = stageAspect / imgAspect;
  } else {
    scale.x = imgAspect / stageAspect;
  }
  vec2 mapped = (uv - 0.5) / scale + 0.5;
  if (mapped.x < 0.0 || mapped.x > 1.0 || mapped.y < 0.0 || mapped.y > 1.0) {
    return vec4(0.0);
  }
  return texture2D(tex, mapped);
}

// Sample texture with subtle optical chromatic prism split strictly along the moving liquid wave crest
vec4 sampleContainPrism(sampler2D tex, vec2 uv, vec2 prismOffset, vec2 stageRes, vec2 imgSize) {
  vec4 cG = sampleContain(tex, uv, stageRes, imgSize);
  if (cG.a < 0.01 || dot(prismOffset, prismOffset) < 1e-8) {
    return cG;
  }
  vec4 cR = sampleContain(tex, uv + prismOffset, stageRes, imgSize);
  vec4 cB = sampleContain(tex, uv - prismOffset, stageRes, imgSize);
  // Blend R/B strictly inside solid alpha and clamp to premultiplied ceiling (zero cutout edge fringe)
  float r = mix(cG.r, cR.r, cR.a);
  float b = mix(cG.b, cB.b, cB.a);
  return vec4(min(r, cG.a), cG.g, min(b, cG.a), cG.a);
}

// Evaluate domain-warped organic liquid height at a given portrait UV
float evalShapedFluid(vec2 uv, vec2 vel, float aspect, float motion, out float rawWake) {
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = uTime * 0.72;

  float nX = fbm2(p * 4.4 + vec2(t * 0.62, -t * 0.44) - vel * 0.55) - 0.5;
  float nY = fbm2(p * 4.4 + vec2(-t * 0.48 + 5.3, t * 0.58 + 2.1) - vel * 0.55) - 0.5;

  // Domain-warp the FBO lookup itself so every contour bends into sculpted liquid lobes
  vec2 warpUv = clamp(uv + vec2(nX, nY) * (0.068 * motion), 0.0, 1.0);
  vec4 f = texture2D(uField, warpUv);
  rawWake = f.a;

  // Secondary contour sculpting for organic liquid fingers & breaking trailing droplets
  float nDetail = fbm2(p * 8.6 + vec2(-t * 0.85, t * 0.65)) - 0.5;
  float contourSculpt = (nX * 0.62 + nDetail * 0.38) * 0.32 * motion;

  return f.b + contourSculpt * smoothstep(0.02, 0.50, f.b);
}

void main() {
  // Align WebGL bottom-left vUv to top-left DOM UV space (matches uploaded textures & FBO 1:1)
  vec2 domUv = vec2(vUv.x, 1.0 - vUv.y);
  float motion = 1.0 - uReducedMotion;

  vec4 fieldRaw = texture2D(uField, domUv);
  if (fieldRaw.b < 0.004 && fieldRaw.a < 0.004) {
    gl_FragColor = sampleContain(uPrimaryTex, domUv, uStageSize, uPrimarySize);
    return;
  }

  vec2 vel = (fieldRaw.rg - ZERO_VEL) * 2.0;
  float speedMag = clamp(length(vel), 0.0, 1.0);
  float aspect = uStageSize.x / max(uStageSize.y, 1.0);

  // Evaluate warped organic fluid height & its exact 2D surface normal
  float wake = 0.0;
  float shaped = evalShapedFluid(domUv, vel, aspect, motion, wake);

  float eps = 0.0065;
  float dummyW = 0.0;
  float shapedR = evalShapedFluid(domUv + vec2(eps, 0.0), vel, aspect, motion, dummyW);
  float shapedD = evalShapedFluid(domUv + vec2(0.0, eps), vel, aspect, motion, dummyW);
  vec2 contourGrad = vec2(shapedR - shaped, shapedD - shaped) / eps;
  float gradMag = length(contourGrad);
  vec2 normal2D = gradMag > 1e-4 ? (contourGrad / gradMag) : vec2(0.0, -1.0);

  // Broad wake gradient for smooth liquid wave propagation outside the reveal cut
  float wL = texture2D(uField, domUv - vec2(uFieldTexel.x, 0.0)).a;
  float wR = texture2D(uField, domUv + vec2(uFieldTexel.x, 0.0)).a;
  float wD = texture2D(uField, domUv - vec2(0.0, uFieldTexel.y)).a;
  float wU = texture2D(uField, domUv + vec2(0.0, uFieldTexel.y)).a;
  vec2 wakeGrad = vec2(wR - wL, wU - wD);

  // Crisp sculpted liquid reveal cut
  float threshold = 0.295;
  float feather = mix(0.022, 0.06, uReducedMotion);
  float mask = smoothstep(threshold - feather, threshold + feather, shaped);

  // Edge bands for physical 3D liquid meniscus (razor-crisp, zero heavy blur or muddy halo)
  float edgeBand = 4.0 * mask * (1.0 - mask);
  float rimSharp = smoothstep(0.036, 0.0, abs(shaped - threshold));
  float innerCrease = smoothstep(0.0, 0.048, shaped - threshold) * (1.0 - smoothstep(0.048, 0.105, shaped - threshold));
  float outerRipple = smoothstep(0.0, 0.065, threshold - shaped) * (1.0 - smoothstep(0.065, 0.145, threshold - shaped));

  // Physical liquid wave displacement affecting BOTH base and revealed portraits cleanly
  vec2 waveDisp = (
    vel * (0.036 * wake) +
    wakeGrad * (0.042 * (0.4 + 0.6 * wake)) +
    normal2D * (0.011 * (edgeBand + outerRipple * 0.55))
  ) * motion;

  vec2 primaryUv = domUv - waveDisp * (0.68 + 0.55 * edgeBand + 0.35 * outerRipple);
  vec2 hoverUv = domUv + waveDisp * (0.48 + 0.72 * edgeBand);

  // Subtle optical glass chromatic dispersion strictly along the moving liquid frontier
  float prismStrength = (rimSharp * 0.0046 + outerRipple * 0.0028 * speedMag) * motion;
  vec2 prismDir = normalize(normal2D * 0.7 + vel * 0.3 + vec2(1e-4));
  vec2 prismOffset = prismDir * prismStrength;

  vec4 primaryCol = sampleContainPrism(uPrimaryTex, primaryUv, prismOffset * 0.85, uStageSize, uPrimarySize);
  vec4 hoverCol = sampleContainPrism(uHoverTex, hoverUv, -prismOffset, uStageSize, uHoverSize);

  vec4 mixed = mix(primaryCol, hoverCol, mask);

  // Strictly confine all tactile edge & kinetic light cues to the actual portrait silhouette alpha
  float silAlpha = mixed.a;
  if (silAlpha > 0.01 && motion > 0.01) {
    // 1. Subtle 3D inner liquid depth crease (gives physical thickness right along the reveal edge)
    vec2 keyLight = normalize(vec2(-0.62, -0.78));
    float ndl = dot(normal2D, keyLight);
    float shadowSide = clamp(-ndl * 0.5 + 0.5, 0.0, 1.0);
    float depthDarken = (innerCrease * 0.22 * (0.55 + 0.45 * shadowSide)) + (outerRipple * 0.09);
    mixed.rgb *= (1.0 - depthDarken);

    // 2. Razor-sharp directional liquid-glass optical rim (harmonizes with background fluid trail)
    float specPeak = pow(clamp(ndl * 0.5 + 0.5, 0.0, 1.0), 2.2);
    float rimIntensity = (rimSharp * (0.34 + 0.52 * specPeak) + edgeBand * 0.14) * (0.72 + 0.28 * speedMag);

    vec3 glassAccent = mix(uAccent, uSecondary, clamp(0.35 + specPeak * 0.45, 0.0, 1.0));
    vec3 rimColor = uIsDark > 0.5
      ? mix(glassAccent, vec3(0.94, 1.0, 0.99), 0.52 + specPeak * 0.34)
      : mix(glassAccent * 0.9, vec3(1.0, 1.0, 1.0), 0.48 + specPeak * 0.38);

    // 3. Flowing kinetic motion sheen across the portrait surface along the moving cursor wake
    float wakeFlowCrest = pow(clamp(length(wakeGrad) * 4.4, 0.0, 1.0), 1.3) * smoothstep(0.08, 0.65, wake);
    float kineticSheen = (wakeFlowCrest * (0.14 + 0.16 * speedMag) + outerRipple * 0.12 * (0.4 + 0.6 * speedMag));
    vec3 sheenColor = mix(uAccent, uSecondary, 0.48);

    // Premultiplied additive optical light strictly inside portrait alpha (clamped to valid premul bounds)
    mixed.rgb += (rimColor * rimIntensity * (uIsDark > 0.5 ? 0.58 : 0.46) + sheenColor * kineticSheen * (uIsDark > 0.5 ? 0.45 : 0.34)) * silAlpha;
    mixed.rgb = min(mixed.rgb, vec3(silAlpha));
  }

  gl_FragColor = mixed;
}
`;

const parseHexRgb = (hex: string, fallback: [number, number, number]): [number, number, number] => {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  } else if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  return fallback;
};

const loadCorsImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error('Image loaded with zero dimensions'));
      }
    };
    img.onerror = () => reject(new Error('Failed to load CORS image'));
    img.src = src;
  });

const compileShader = (
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

const createProgram = (
  gl: WebGLRenderingContext,
  vsSrc: string,
  fsSrc: string
): WebGLProgram | null => {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
};

const uploadPortraitTexture = (
  gl: WebGLRenderingContext,
  image: HTMLImageElement
): WebGLTexture | null => {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  return tex;
};

interface FboPair {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
}

const createSimFbo = (gl: WebGLRenderingContext): FboPair | null => {
  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!tex || !fbo) {
    if (tex) gl.deleteTexture(tex);
    if (fbo) gl.deleteFramebuffer(fbo);
    return null;
  }

  const initData = new Uint8Array(SIM_SIZE * SIM_SIZE * 4);
  for (let i = 0; i < initData.length; i += 4) {
    initData[i] = 128;
    initData[i + 1] = 128;
    initData[i + 2] = 0;
    initData[i + 3] = 0;
  }

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIM_SIZE, SIM_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, initData);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteTexture(tex);
    gl.deleteFramebuffer(fbo);
    return null;
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fbo };
};

interface GlResources {
  gl: WebGLRenderingContext;
  buffer: WebGLBuffer;
  simProg: WebGLProgram;
  displayProg: WebGLProgram;
  simPosLoc: number;
  displayPosLoc: number;
  fbos: [FboPair, FboPair];
  readIdx: 0 | 1;
  primaryTex: WebGLTexture;
  hoverTex: WebGLTexture;
  primarySize: [number, number];
  hoverSize: [number, number];
  simU: {
    uPrevState: WebGLUniformLocation | null;
    uTexel: WebGLUniformLocation | null;
    uAspect: WebGLUniformLocation | null;
    uDt: WebGLUniformLocation | null;
    uPrevPos: WebGLUniformLocation | null;
    uCurrPos: WebGLUniformLocation | null;
    uVelocity: WebGLUniformLocation | null;
    uInject: WebGLUniformLocation | null;
    uSpeed: WebGLUniformLocation | null;
    uHold: WebGLUniformLocation | null;
    uTime: WebGLUniformLocation | null;
  };
  dispU: {
    uPrimaryTex: WebGLUniformLocation | null;
    uHoverTex: WebGLUniformLocation | null;
    uField: WebGLUniformLocation | null;
    uStageSize: WebGLUniformLocation | null;
    uPrimarySize: WebGLUniformLocation | null;
    uHoverSize: WebGLUniformLocation | null;
    uFieldTexel: WebGLUniformLocation | null;
    uTime: WebGLUniformLocation | null;
    uReducedMotion: WebGLUniformLocation | null;
    uIsDark: WebGLUniformLocation | null;
    uAccent: WebGLUniformLocation | null;
    uSecondary: WebGLUniformLocation | null;
  };
}

// Elliptical portrait hit check in stage-local UV space (avoids waking WebGL far outside silhouette)
const isInsidePortraitSilhouette = (u: number, v: number): boolean => {
  const dx = (u - 0.5) / 0.42;
  const dy = (v - 0.52) / 0.48;
  return dx * dx + dy * dy <= 1.0;
};

export const FluidPortraitReveal = forwardRef<FluidPortraitRevealHandle, FluidPortraitRevealProps>(
  ({ primarySrc, hoverSrc, stageSize, primaryImgRef }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const glRef = useRef<GlResources | null>(null);
    const stageSizeRef = useRef(stageSize);
    stageSizeRef.current = stageSize;

    const themeRef = useRef<{
      isDark: boolean;
      accent: [number, number, number];
      secondary: [number, number, number];
    }>({
      isDark: true,
      accent: [16 / 255, 185 / 255, 129 / 255],
      secondary: [14 / 255, 165 / 255, 233 / 255],
    });

    const simRef = useRef({
      rafId: 0,
      lastTime: 0,
      elapsed: 0,
      reducedMotion: false,
      inside: false,
      hasPrev: false,
      dirtyPointer: false,
      currU: 0.5,
      currV: 0.5,
      smoothU: 0.5,
      smoothV: 0.5,
      velX: 0,
      velY: 0,
      speedSmooth: 0,
      energy: 0,
    });

    const readThemeTokens = () => {
      if (typeof document === 'undefined') return;
      const root = document.documentElement;
      const isDark = root.classList.contains('dark');
      const primaryHex =
        getComputedStyle(root).getPropertyValue('--theme-primary-hex').trim() || '#10B981';
      themeRef.current = {
        isDark,
        accent: parseHexRgb(primaryHex, [16 / 255, 185 / 255, 129 / 255]),
        secondary: isDark ? [14 / 255, 165 / 255, 233 / 255] : [6 / 255, 95 / 255, 70 / 255],
      };
    };

    // Sync canvas backing dimensions ONLY on resize / init (NEVER inside requestAnimationFrame!)
    const syncCanvasDimensions = () => {
      const canvas = canvasRef.current;
      const res = glRef.current;
      if (!canvas || !res) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const scaleFactor = 1.6 * dpr;
      const maxDim = 900;
      const rawW = Math.max(1, Math.round(stageSizeRef.current.w * scaleFactor));
      const rawH = Math.max(1, Math.round(stageSizeRef.current.h * scaleFactor));
      const clampScale = Math.min(1, maxDim / Math.max(rawW, rawH));
      const targetW = Math.max(1, Math.round(rawW * clampScale));
      const targetH = Math.max(1, Math.round(rawH * clampScale));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    const hideCanvasToRest = () => {
      const sim = simRef.current;
      if (sim.rafId) {
        cancelAnimationFrame(sim.rafId);
        sim.rafId = 0;
      }
      sim.inside = false;
      sim.hasPrev = false;
      sim.dirtyPointer = false;
      sim.velX = 0;
      sim.velY = 0;
      sim.speedSmooth = 0;
      sim.energy = 0;

      if (primaryImgRef.current) {
        primaryImgRef.current.style.opacity = '1';
      }
      if (canvasRef.current) {
        canvasRef.current.style.opacity = '0';
        canvasRef.current.style.visibility = 'hidden';
      }
    };

    const renderFrame = (now: number) => {
      const sim = simRef.current;
      const res = glRef.current;
      const canvas = canvasRef.current;
      const primaryImg = primaryImgRef.current;

      if (!res || !canvas || !primaryImg) {
        sim.rafId = 0;
        return;
      }

      const dt = sim.lastTime ? Math.min((now - sim.lastTime) / 1000, 0.04) : 0.0166;
      sim.lastTime = now;
      sim.elapsed += dt;

      const prevSmoothU = sim.smoothU;
      const prevSmoothV = sim.smoothV;
      const follow = 1 - Math.exp(-26 * dt);
      sim.smoothU += (sim.currU - sim.smoothU) * follow;
      sim.smoothV += (sim.currV - sim.smoothV) * follow;

      const aspect = stageSizeRef.current.w / Math.max(stageSizeRef.current.h, 1);
      const du = sim.smoothU - prevSmoothU;
      const dv = sim.smoothV - prevSmoothV;
      const moveDist = Math.hypot(du * aspect, dv);

      const instVx = (du * aspect) / Math.max(dt, 0.008);
      const instVy = dv / Math.max(dt, 0.008);
      const velLerp = 1 - Math.exp(-16 * dt);
      sim.velX += (Math.max(-1, Math.min(1, instVx * 0.48)) - sim.velX) * velLerp;
      sim.velY += (Math.max(-1, Math.min(1, instVy * 0.48)) - sim.velY) * velLerp;

      const instSpeed = Math.min(moveDist / Math.max(dt, 0.008) / 1.35, 1);
      sim.speedSmooth += (instSpeed - sim.speedSmooth) * (1 - Math.exp(-12 * dt));

      const isMoving = sim.dirtyPointer || moveDist > 0.0008;
      sim.dirtyPointer = false;

      const shouldInject = sim.inside;
      const holdFactor = isMoving ? 0 : 1;

      if (shouldInject) {
        sim.energy = 1.0;
      } else {
        sim.energy = Math.max(0, sim.energy - dt * 0.72);
      }

      // Completely dissolved and pointer outside -> sleep at 0% CPU/GPU
      if (!sim.inside && sim.energy <= 0.001) {
        sim.rafId = 0;
        primaryImg.style.opacity = '1';
        canvas.style.opacity = '0';
        canvas.style.visibility = 'hidden';
        return;
      }

      const { gl, buffer, simProg, displayProg, fbos, simU, dispU } = res;
      const readFbo = fbos[res.readIdx];
      const writeIdx: 0 | 1 = res.readIdx === 0 ? 1 : 0;
      const writeFbo = fbos[writeIdx];

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);

      // ── Pass 1: 192x192 Ping-Pong Fluid Advection + Anisotropic Sculpted Capsule Brush ──
      gl.bindFramebuffer(gl.FRAMEBUFFER, writeFbo.fbo);
      gl.viewport(0, 0, SIM_SIZE, SIM_SIZE);
      gl.useProgram(simProg);
      gl.enableVertexAttribArray(res.simPosLoc);
      gl.vertexAttribPointer(res.simPosLoc, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, readFbo.tex);
      gl.uniform1i(simU.uPrevState, 0);
      gl.uniform2f(simU.uTexel, 1 / SIM_SIZE, 1 / SIM_SIZE);
      gl.uniform1f(simU.uAspect, aspect);
      gl.uniform1f(simU.uDt, dt);
      gl.uniform2f(simU.uPrevPos, prevSmoothU, prevSmoothV);
      gl.uniform2f(simU.uCurrPos, sim.smoothU, sim.smoothV);
      gl.uniform2f(simU.uVelocity, sim.velX, sim.velY);
      gl.uniform1f(simU.uInject, shouldInject ? 1 : 0);
      gl.uniform1f(simU.uSpeed, sim.speedSmooth);
      gl.uniform1f(simU.uHold, holdFactor);
      gl.uniform1f(simU.uTime, sim.elapsed);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      res.readIdx = writeIdx;

      // ── Pass 2: Sculpted Organic Liquid-Glass Portrait Composite ──
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(displayProg);
      gl.enableVertexAttribArray(res.displayPosLoc);
      gl.vertexAttribPointer(res.displayPosLoc, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, res.primaryTex);
      gl.uniform1i(dispU.uPrimaryTex, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, res.hoverTex);
      gl.uniform1i(dispU.uHoverTex, 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, writeFbo.tex);
      gl.uniform1i(dispU.uField, 2);

      gl.uniform2f(dispU.uStageSize, stageSizeRef.current.w, stageSizeRef.current.h);
      gl.uniform2f(dispU.uPrimarySize, res.primarySize[0], res.primarySize[1]);
      gl.uniform2f(dispU.uHoverSize, res.hoverSize[0], res.hoverSize[1]);
      gl.uniform2f(dispU.uFieldTexel, 1 / SIM_SIZE, 1 / SIM_SIZE);
      gl.uniform1f(dispU.uTime, sim.elapsed);
      gl.uniform1f(dispU.uReducedMotion, sim.reducedMotion ? 1 : 0);
      gl.uniform1f(dispU.uIsDark, themeRef.current.isDark ? 1 : 0);
      gl.uniform3fv(dispU.uAccent, themeRef.current.accent);
      gl.uniform3fv(dispU.uSecondary, themeRef.current.secondary);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Reveal canvas strictly AFTER the first composite frame draws (zero flicker)
      if (canvas.style.visibility !== 'visible') {
        canvas.style.visibility = 'visible';
        canvas.style.opacity = '1';
        primaryImg.style.opacity = '0';
      }

      sim.rafId = requestAnimationFrame(renderFrame);
    };

    const ensureAnimating = () => {
      const sim = simRef.current;
      if (!sim.rafId && glRef.current) {
        sim.lastTime = 0;
        sim.rafId = requestAnimationFrame(renderFrame);
      }
    };

    useImperativeHandle(
      ref,
      () => ({
        pointerTrack(u: number, v: number) {
          const sim = simRef.current;
          const nowInside = isInsidePortraitSilhouette(u, v);

          if (!nowInside) {
            if (sim.inside) {
              sim.inside = false;
              if (glRef.current && sim.energy > 0.01) {
                ensureAnimating();
              }
            }
            sim.currU = Math.max(-0.12, Math.min(1.12, u));
            sim.currV = Math.max(-0.12, Math.min(1.12, v));
            sim.hasPrev = true;
            return;
          }

          if (!sim.inside) {
            sim.reducedMotion =
              typeof window !== 'undefined' &&
              window.matchMedia('(prefers-reduced-motion: reduce)').matches;

            const jumpDist = sim.hasPrev ? Math.hypot(u - sim.currU, v - sim.currV) : 99;
            if (!sim.hasPrev || jumpDist > 0.25) {
              sim.smoothU = u;
              sim.smoothV = v;
            } else {
              sim.smoothU = sim.currU;
              sim.smoothV = sim.currV;
            }
          }

          sim.currU = u;
          sim.currV = v;
          sim.hasPrev = true;
          sim.inside = true;
          sim.dirtyPointer = true;
          sim.energy = 1.0;

          if (glRef.current) {
            ensureAnimating();
          }
        },

        pointerLeave() {
          const sim = simRef.current;
          sim.inside = false;
          sim.hasPrev = false;
          if (glRef.current && sim.energy > 0.01) {
            ensureAnimating();
          }
        },

        reset() {
          hideCanvasToRest();
        },
      }),
      []
    );

    // Sync theme accent & light/dark mode live so liquid-glass rim harmonizes with background trail
    useEffect(() => {
      if (typeof document === 'undefined') return;
      readThemeTokens();

      const observer = new MutationObserver(() => {
        readThemeTokens();
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'style'],
      });
      return () => observer.disconnect();
    }, []);

    // Initialize WebGL Ping-Pong FBO pipeline, upload CORS portrait textures, and pre-warm shaders
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || !primarySrc || !hoverSrc) return;

      let cancelled = false;

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        hideCanvasToRest();
        glRef.current = null;
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);

      Promise.all([loadCorsImage(primarySrc), loadCorsImage(hoverSrc)])
        .then(([primaryImg, hoverImg]) => {
          if (cancelled) return;

          const gl = canvas.getContext('webgl', {
            alpha: true,
            antialias: false,
            depth: false,
            stencil: false,
            premultipliedAlpha: true,
            preserveDrawingBuffer: false,
            powerPreference: 'high-performance',
          });
          if (!gl) return;

          const simProg = createProgram(gl, QUAD_VERTEX_SRC, SIM_FRAGMENT_SRC);
          const displayProg = createProgram(gl, QUAD_VERTEX_SRC, DISPLAY_FRAGMENT_SRC);
          if (!simProg || !displayProg) {
            if (simProg) gl.deleteProgram(simProg);
            if (displayProg) gl.deleteProgram(displayProg);
            return;
          }

          const buffer = gl.createBuffer();
          const fboA = createSimFbo(gl);
          const fboB = createSimFbo(gl);
          const primaryTex = uploadPortraitTexture(gl, primaryImg);
          const hoverTex = uploadPortraitTexture(gl, hoverImg);

          if (!buffer || !fboA || !fboB || !primaryTex || !hoverTex) {
            if (primaryTex) gl.deleteTexture(primaryTex);
            if (hoverTex) gl.deleteTexture(hoverTex);
            if (fboA) {
              gl.deleteTexture(fboA.tex);
              gl.deleteFramebuffer(fboA.fbo);
            }
            if (fboB) {
              gl.deleteTexture(fboB.tex);
              gl.deleteFramebuffer(fboB.fbo);
            }
            if (buffer) gl.deleteBuffer(buffer);
            gl.deleteProgram(simProg);
            gl.deleteProgram(displayProg);
            return;
          }

          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
            gl.STATIC_DRAW
          );

          const res: GlResources = {
            gl,
            buffer,
            simProg,
            displayProg,
            simPosLoc: gl.getAttribLocation(simProg, 'aPos'),
            displayPosLoc: gl.getAttribLocation(displayProg, 'aPos'),
            fbos: [fboA, fboB],
            readIdx: 0,
            primaryTex,
            hoverTex,
            primarySize: [primaryImg.naturalWidth, primaryImg.naturalHeight],
            hoverSize: [hoverImg.naturalWidth, hoverImg.naturalHeight],
            simU: {
              uPrevState: gl.getUniformLocation(simProg, 'uPrevState'),
              uTexel: gl.getUniformLocation(simProg, 'uTexel'),
              uAspect: gl.getUniformLocation(simProg, 'uAspect'),
              uDt: gl.getUniformLocation(simProg, 'uDt'),
              uPrevPos: gl.getUniformLocation(simProg, 'uPrevPos'),
              uCurrPos: gl.getUniformLocation(simProg, 'uCurrPos'),
              uVelocity: gl.getUniformLocation(simProg, 'uVelocity'),
              uInject: gl.getUniformLocation(simProg, 'uInject'),
              uSpeed: gl.getUniformLocation(simProg, 'uSpeed'),
              uHold: gl.getUniformLocation(simProg, 'uHold'),
              uTime: gl.getUniformLocation(simProg, 'uTime'),
            },
            dispU: {
              uPrimaryTex: gl.getUniformLocation(displayProg, 'uPrimaryTex'),
              uHoverTex: gl.getUniformLocation(displayProg, 'uHoverTex'),
              uField: gl.getUniformLocation(displayProg, 'uField'),
              uStageSize: gl.getUniformLocation(displayProg, 'uStageSize'),
              uPrimarySize: gl.getUniformLocation(displayProg, 'uPrimarySize'),
              uHoverSize: gl.getUniformLocation(displayProg, 'uHoverSize'),
              uFieldTexel: gl.getUniformLocation(displayProg, 'uFieldTexel'),
              uTime: gl.getUniformLocation(displayProg, 'uTime'),
              uReducedMotion: gl.getUniformLocation(displayProg, 'uReducedMotion'),
              uIsDark: gl.getUniformLocation(displayProg, 'uIsDark'),
              uAccent: gl.getUniformLocation(displayProg, 'uAccent'),
              uSecondary: gl.getUniformLocation(displayProg, 'uSecondary'),
            },
          };

          glRef.current = res;
          readThemeTokens();
          syncCanvasDimensions();

          // Pre-warm both GPU programs silently (canvas remains hidden) -> 0ms first-hover hitch
          gl.bindFramebuffer(gl.FRAMEBUFFER, fboB.fbo);
          gl.viewport(0, 0, SIM_SIZE, SIM_SIZE);
          gl.useProgram(simProg);
          gl.enableVertexAttribArray(res.simPosLoc);
          gl.vertexAttribPointer(res.simPosLoc, 2, gl.FLOAT, false, 0, 0);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, fboA.tex);
          gl.uniform1i(res.simU.uPrevState, 0);
          gl.uniform2f(res.simU.uTexel, 1 / SIM_SIZE, 1 / SIM_SIZE);
          gl.uniform1f(res.simU.uAspect, 1);
          gl.uniform1f(res.simU.uDt, 0.016);
          gl.uniform1f(res.simU.uInject, 0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.useProgram(displayProg);
          gl.enableVertexAttribArray(res.displayPosLoc);
          gl.vertexAttribPointer(res.displayPosLoc, 2, gl.FLOAT, false, 0, 0);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, primaryTex);
          gl.uniform1i(res.dispU.uPrimaryTex, 0);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, hoverTex);
          gl.uniform1i(res.dispU.uHoverTex, 1);
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, fboB.tex);
          gl.uniform1i(res.dispU.uField, 2);
          gl.uniform2f(res.dispU.uStageSize, stageSizeRef.current.w, stageSizeRef.current.h);
          gl.uniform2f(res.dispU.uPrimarySize, res.primarySize[0], res.primarySize[1]);
          gl.uniform2f(res.dispU.uHoverSize, res.hoverSize[0], res.hoverSize[1]);
          gl.uniform2f(res.dispU.uFieldTexel, 1 / SIM_SIZE, 1 / SIM_SIZE);
          gl.uniform1f(res.dispU.uIsDark, themeRef.current.isDark ? 1 : 0);
          gl.uniform3fv(res.dispU.uAccent, themeRef.current.accent);
          gl.uniform3fv(res.dispU.uSecondary, themeRef.current.secondary);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          if (simRef.current.inside) {
            ensureAnimating();
          }
        })
        .catch(() => {
          // Silently keep static primary portrait if CORS or WebGL is unavailable
        });

      return () => {
        cancelled = true;
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        hideCanvasToRest();
        const res = glRef.current;
        if (res) {
          res.gl.deleteTexture(res.primaryTex);
          res.gl.deleteTexture(res.hoverTex);
          res.gl.deleteTexture(res.fbos[0].tex);
          res.gl.deleteFramebuffer(res.fbos[0].fbo);
          res.gl.deleteTexture(res.fbos[1].tex);
          res.gl.deleteFramebuffer(res.fbos[1].fbo);
          res.gl.deleteBuffer(res.buffer);
          res.gl.deleteProgram(res.simProg);
          res.gl.deleteProgram(res.displayProg);
          glRef.current = null;
        }
      };
    }, [primarySrc, hoverSrc]);

    // Update canvas resolution ONLY when stage layout changes
    useEffect(() => {
      syncCanvasDimensions();
    }, [stageSize.w, stageSize.h]);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none select-none"
        style={{
          opacity: 0,
          visibility: 'hidden',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          pointerEvents: 'none',
        }}
      />
    );
  }
);

FluidPortraitReveal.displayName = 'FluidPortraitReveal';
