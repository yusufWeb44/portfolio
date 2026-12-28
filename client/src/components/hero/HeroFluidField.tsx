import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';

export interface HeroFluidFieldHandle {
  pointerMove: (nx: number, ny: number) => void;
  pointerLeave: () => void;
  reset: () => void;
}

interface HeroFluidFieldProps {
  enabled: boolean;
  isInView: boolean;
  gridSize?: number;
}

const SIM_W = 288;
const SIM_H = 162;

const QUAD_VERTEX_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Ping-Pong Fluid Trail & Velocity Advection Pass (tiny 288x162 FBO -> < 0.1ms/frame)
// R,G = 2D velocity encoded around exact 128/255 zero-point (zero 8-bit drift)
// B   = silky core ribbon trail density
// A   = wide aerodynamic wake field (drives architectural grid refraction + ambient flow)
const SIM_FRAGMENT_SRC = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uPrevState;
uniform vec2 uTexel;
uniform float uAspect;
uniform float uDt;
uniform vec2 uPrevMouse;
uniform vec2 uCurrMouse;
uniform vec2 uVelocity;
uniform float uInject;
uniform float uSpeed;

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

  // Semi-Lagrangian velocity advection so the trail flows & curls along cursor momentum
  vec2 advectOffset = prevVel * (uDt * 0.24) * vec2(1.0 / uAspect, 1.0);
  vec2 sampleUv = clamp(vUv - advectOffset, 0.0, 1.0);

  // Smooth 5-tap diffusion keeps the fluid wake silky and continuous with zero banding
  vec4 c0 = texture2D(uPrevState, sampleUv);
  vec4 cL = texture2D(uPrevState, sampleUv - vec2(uTexel.x, 0.0));
  vec4 cR = texture2D(uPrevState, sampleUv + vec2(uTexel.x, 0.0));
  vec4 cD = texture2D(uPrevState, sampleUv - vec2(0.0, uTexel.y));
  vec4 cU = texture2D(uPrevState, sampleUv + vec2(0.0, uTexel.y));

  vec4 diffused = c0 * 0.56 + (cL + cR + cD + cU) * 0.11;
  vec2 vel = decodeVel(diffused.rg);
  float core = diffused.b;
  float wake = diffused.a;

  // Guaranteed-zero smooth decay (no 8-bit ghost residue)
  float dt60 = uDt * 60.0;
  vel *= pow(0.915, dt60);
  if (length(vel) < 0.008) {
    vel = vec2(0.0);
  }

  float minSub = max(uDt * 0.18, 1.15 / 255.0);
  core = max(0.0, core * pow(0.942, dt60) - minSub * 1.15);
  wake = max(0.0, wake * pow(0.958, dt60) - minSub * 0.78);

  // Continuous capsule brush stroke between previous & current pointer positions
  if (uInject > 0.5) {
    vec2 pA = vec2(vUv.x * uAspect, vUv.y);
    vec2 m0 = vec2(uPrevMouse.x * uAspect, uPrevMouse.y);
    vec2 m1 = vec2(uCurrMouse.x * uAspect, uCurrMouse.y);
    float dist = sdSegment(pA, m0, m1);

    float coreRadius = mix(0.068, 0.105, uSpeed);
    float wakeRadius = mix(0.165, 0.255, uSpeed);

    float coreStroke = smoothstep(coreRadius, 0.0, dist);
    coreStroke = coreStroke * coreStroke * (0.72 + 0.28 * uSpeed);

    float wakeStroke = smoothstep(wakeRadius, 0.0, dist);
    wakeStroke = wakeStroke * wakeStroke * (0.65 + 0.35 * uSpeed);

    core = clamp(max(core, coreStroke * 0.96) + coreStroke * 0.18, 0.0, 1.0);
    wake = clamp(max(wake, wakeStroke * 0.92) + wakeStroke * 0.14, 0.0, 1.0);

    vec2 pushVel = clamp(uVelocity, vec2(-1.0), vec2(1.0));
    vel = clamp(mix(vel, pushVel, clamp(wakeStroke * 0.82, 0.0, 0.88)), vec2(-1.0), vec2(1.0));
  }

  vec2 encVel = clamp(vel * 0.5 + ZERO_VEL, 0.0, 1.0);
  gl_FragColor = vec4(encVel, core, wake);
}
`;

// Full-Hero Architectural Fluid Wake Display Pass
// Renders fluid-refracted architectural grid lines + precision intersections + silky liquid-air wake
const DISPLAY_FRAGMENT_SRC = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uField;
uniform vec2 uCssSize;
uniform vec2 uFieldTexel;
uniform float uGridSize;
uniform float uIsDark;
uniform vec3 uAccent;
uniform vec3 uSecondary;

const float ZERO_VEL = 128.0 / 255.0;

void main() {
  // Flip Y so vUv matches top-left DOM space consistently
  vec2 simUv = vec2(vUv.x, 1.0 - vUv.y);

  vec4 fC = texture2D(uField, simUv);
  float core = fC.b;
  float wake = fC.a;

  if (wake < 0.008 && core < 0.008) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec2 vel = (fC.rg - ZERO_VEL) * 2.0;

  // Fluid heightfield surface gradient for subtle optical silk specular & refraction
  float fL = texture2D(uField, simUv - vec2(uFieldTexel.x, 0.0)).a;
  float fR = texture2D(uField, simUv + vec2(uFieldTexel.x, 0.0)).a;
  float fD = texture2D(uField, simUv - vec2(0.0, uFieldTexel.y)).a;
  float fU = texture2D(uField, simUv + vec2(0.0, uFieldTexel.y)).a;
  vec2 grad = vec2(fR - fL, fU - fD);

  float cL = texture2D(uField, simUv - vec2(uFieldTexel.x, 0.0)).b;
  float cR = texture2D(uField, simUv + vec2(uFieldTexel.x, 0.0)).b;
  float cD = texture2D(uField, simUv - vec2(0.0, uFieldTexel.y)).b;
  float cU = texture2D(uField, simUv + vec2(0.0, uFieldTexel.y)).b;
  vec2 coreGrad = vec2(cR - cL, cU - cD);

  // Master vertical + horizontal soft envelope (guarantees zero hard edges at top/bottom)
  float domY = 1.0 - vUv.y;
  float edgeMask =
    smoothstep(0.0, 0.14, domY) *
    smoothstep(1.0, 0.78, domY) *
    smoothstep(0.0, 0.06, vUv.x) *
    smoothstep(1.0, 0.94, vUv.x);

  // 1. Fluid-Displaced Architectural Grid (44px fine grid + 176px major structural subgrid)
  vec2 px = vec2(vUv.x * uCssSize.x, domY * uCssSize.y);
  vec2 dispPx = (vel * 22.0 * wake) + (grad * 64.0 * (0.4 + 0.6 * core));
  vec2 warpedPx = px - dispPx;

  vec2 cellDist = abs(mod(warpedPx + uGridSize * 0.5, uGridSize) - uGridSize * 0.5);
  float fineLine = 1.0 - smoothstep(0.55, 1.45, min(cellDist.x, cellDist.y));

  float majorSize = uGridSize * 4.0;
  vec2 majorDist = abs(mod(warpedPx + majorSize * 0.5, majorSize) - majorSize * 0.5);
  float majorLine = 1.0 - smoothstep(0.6, 1.65, min(majorDist.x, majorDist.y));

  // Crisp precision + crosshair glow at warped grid intersections inside the fluid wake
  float crossNode =
    (1.0 - smoothstep(0.7, 1.8, cellDist.x)) * (1.0 - smoothstep(4.2, 6.2, cellDist.y)) +
    (1.0 - smoothstep(0.7, 1.8, cellDist.y)) * (1.0 - smoothstep(4.2, 6.2, cellDist.x));
  crossNode = clamp(crossNode, 0.0, 1.0);

  // 2. Silky Aerodynamic Ribbon & Fluid Specular Crest
  float wakeSoft = smoothstep(0.03, 0.85, wake);
  float coreSilk = smoothstep(0.08, 0.78, core);
  float crest = pow(clamp(length(coreGrad) * 5.2 + length(grad) * 2.2, 0.0, 1.0), 1.35);

  // Directional silk color blend (cyan-sky on leading edge -> theme emerald in wake)
  float flowMix = clamp(0.45 + dot(normalize(vel + vec2(1e-4)), normalize(grad + vec2(1e-4))) * 0.35 + core * 0.25, 0.0, 1.0);
  vec3 flowCol = mix(uAccent, uSecondary, flowMix * 0.55);

  vec3 gridCol = uIsDark > 0.5
    ? mix(vec3(0.88, 0.96, 0.95), flowCol, 0.65)
    : mix(vec3(0.06, 0.24, 0.22), flowCol, 0.58);

  vec3 silkCol = uIsDark > 0.5
    ? mix(uAccent, uSecondary, 0.38 + crest * 0.32)
    : mix(uAccent * 0.82, uSecondary * 0.78, 0.32 + crest * 0.25);

  vec3 highlightCol = uIsDark > 0.5 ? vec3(0.92, 1.0, 0.98) : uAccent * 0.65;

  // Combine architectural grid refraction + silky fluid motion wake
  float gridAlpha =
    (fineLine * (uIsDark > 0.5 ? 0.26 : 0.20) +
     majorLine * (uIsDark > 0.5 ? 0.24 : 0.18) +
     crossNode * (uIsDark > 0.5 ? 0.32 : 0.22)) *
    smoothstep(0.04, 0.45, wake);

  float wakeWashAlpha = wakeSoft * (uIsDark > 0.5 ? 0.105 : 0.085);
  float coreRibbonAlpha = coreSilk * (uIsDark > 0.5 ? 0.135 : 0.105);
  float crestAlpha = crest * (0.35 * wakeSoft + 0.65 * coreSilk) * (uIsDark > 0.5 ? 0.24 : 0.17);

  vec3 premulColor =
    silkCol * (wakeWashAlpha + coreRibbonAlpha) +
    highlightCol * crestAlpha +
    gridCol * gridAlpha;

  float totalAlpha = clamp(wakeWashAlpha + coreRibbonAlpha + crestAlpha + gridAlpha, 0.0, 0.72) * edgeMask;
  premulColor *= edgeMask;

  gl_FragColor = vec4(premulColor, totalAlpha);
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

  // Initialize with exact 128/255 zero-velocity in R,G and 0 in B,A
  const initData = new Uint8Array(SIM_W * SIM_H * 4);
  for (let i = 0; i < initData.length; i += 4) {
    initData[i] = 128;
    initData[i + 1] = 128;
    initData[i + 2] = 0;
    initData[i + 3] = 0;
  }

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIM_W, SIM_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, initData);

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

interface GlState {
  gl: WebGLRenderingContext;
  buffer: WebGLBuffer;
  simProg: WebGLProgram;
  displayProg: WebGLProgram;
  simPosLoc: number;
  displayPosLoc: number;
  fbos: [FboPair, FboPair];
  readIdx: 0 | 1;
  simU: {
    uPrevState: WebGLUniformLocation | null;
    uTexel: WebGLUniformLocation | null;
    uAspect: WebGLUniformLocation | null;
    uDt: WebGLUniformLocation | null;
    uPrevMouse: WebGLUniformLocation | null;
    uCurrMouse: WebGLUniformLocation | null;
    uVelocity: WebGLUniformLocation | null;
    uInject: WebGLUniformLocation | null;
    uSpeed: WebGLUniformLocation | null;
  };
  dispU: {
    uField: WebGLUniformLocation | null;
    uCssSize: WebGLUniformLocation | null;
    uFieldTexel: WebGLUniformLocation | null;
    uGridSize: WebGLUniformLocation | null;
    uIsDark: WebGLUniformLocation | null;
    uAccent: WebGLUniformLocation | null;
    uSecondary: WebGLUniformLocation | null;
  };
}

export const HeroFluidField = forwardRef<HeroFluidFieldHandle, HeroFluidFieldProps>(
  ({ enabled, isInView, gridSize = 44 }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const glStateRef = useRef<GlState | null>(null);
    const isInViewRef = useRef(isInView);
    isInViewRef.current = isInView;
    const gridSizeRef = useRef(gridSize);
    gridSizeRef.current = gridSize;

    const cssSizeRef = useRef({ w: 1280, h: 720 });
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
      active: false,
      hasPrev: false,
      dirtyPointer: false,
      currX: 0.5,
      currY: 0.5,
      prevX: 0.5,
      prevY: 0.5,
      smoothX: 0.5,
      smoothY: 0.5,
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

    const syncCanvasSize = () => {
      const canvas = canvasRef.current;
      const st = glStateRef.current;
      if (!canvas || !st) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w < 10 || h < 10) return;
      cssSizeRef.current = { w, h };

      // Cap display canvas resolution cleanly for silky 60-120fps on every GPU
      const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
      const targetW = Math.min(Math.max(1, Math.round(w * dpr)), 1600);
      const targetH = Math.min(Math.max(1, Math.round(h * dpr)), 1080);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    const sleepCanvas = () => {
      const sim = simRef.current;
      if (sim.rafId) {
        cancelAnimationFrame(sim.rafId);
        sim.rafId = 0;
      }
      sim.active = false;
      sim.hasPrev = false;
      sim.dirtyPointer = false;
      sim.velX = 0;
      sim.velY = 0;
      sim.speedSmooth = 0;
      sim.energy = 0;

      const st = glStateRef.current;
      if (st) {
        const { gl } = st;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvasRef.current?.width || 1, canvasRef.current?.height || 1);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    };

    const renderFrame = (now: number) => {
      const sim = simRef.current;
      const st = glStateRef.current;
      const canvas = canvasRef.current;

      if (!st || !canvas || !isInViewRef.current) {
        sim.rafId = 0;
        return;
      }

      const dt = sim.lastTime ? Math.min((now - sim.lastTime) / 1000, 0.04) : 0.0166;
      sim.lastTime = now;

      const prevSmoothX = sim.smoothX;
      const prevSmoothY = sim.smoothY;
      const follow = 1 - Math.exp(-26 * dt);
      sim.smoothX += (sim.currX - sim.smoothX) * follow;
      sim.smoothY += (sim.currY - sim.smoothY) * follow;

      const aspect = cssSizeRef.current.w / Math.max(cssSizeRef.current.h, 1);
      const dx = sim.smoothX - prevSmoothX;
      const dy = sim.smoothY - prevSmoothY;
      const moveDist = Math.hypot(dx * aspect, dy);

      const instVx = (dx * aspect) / Math.max(dt, 0.008);
      const instVy = dy / Math.max(dt, 0.008);
      const velLerp = 1 - Math.exp(-16 * dt);
      sim.velX += (Math.max(-1, Math.min(1, instVx * 0.42)) - sim.velX) * velLerp;
      sim.velY += (Math.max(-1, Math.min(1, instVy * 0.42)) - sim.velY) * velLerp;

      const instSpeed = Math.min(moveDist / Math.max(dt, 0.008) / 1.45, 1);
      sim.speedSmooth += (instSpeed - sim.speedSmooth) * (1 - Math.exp(-12 * dt));

      const shouldInject = sim.active && (sim.dirtyPointer || moveDist > 0.0005);
      sim.dirtyPointer = false;

      if (shouldInject) {
        sim.energy = 1.0;
      } else {
        sim.energy = Math.max(0, sim.energy - dt * 0.72);
      }

      if (sim.energy <= 0.001 && !sim.active) {
        sleepCanvas();
        return;
      }

      // If pointer stopped moving inside Hero and wake has completely faded, sleep at 0% GPU
      if (sim.energy <= 0.001 && moveDist < 0.0002) {
        sim.rafId = 0;
        const { gl } = st;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        return;
      }

      const { gl, buffer, simProg, displayProg, fbos, simU, dispU } = st;
      const readFbo = fbos[st.readIdx];
      const writeIdx: 0 | 1 = st.readIdx === 0 ? 1 : 0;
      const writeFbo = fbos[writeIdx];

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);

      // ── Pass 1: Fluid Velocity Advection + Continuous Capsule Stroke (288x162 FBO) ──
      gl.bindFramebuffer(gl.FRAMEBUFFER, writeFbo.fbo);
      gl.viewport(0, 0, SIM_W, SIM_H);
      gl.useProgram(simProg);
      gl.enableVertexAttribArray(st.simPosLoc);
      gl.vertexAttribPointer(st.simPosLoc, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, readFbo.tex);
      gl.uniform1i(simU.uPrevState, 0);
      gl.uniform2f(simU.uTexel, 1 / SIM_W, 1 / SIM_H);
      gl.uniform1f(simU.uAspect, aspect);
      gl.uniform1f(simU.uDt, dt);
      gl.uniform2f(simU.uPrevMouse, prevSmoothX, prevSmoothY);
      gl.uniform2f(simU.uCurrMouse, sim.smoothX, sim.smoothY);
      gl.uniform2f(simU.uVelocity, sim.velX, sim.velY);
      gl.uniform1f(simU.uInject, shouldInject ? 1 : 0);
      gl.uniform1f(simU.uSpeed, sim.speedSmooth);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      st.readIdx = writeIdx;

      // ── Pass 2: Full-Hero Fluid-Refracted Grid & Silky Motion Wake ──
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(displayProg);
      gl.enableVertexAttribArray(st.displayPosLoc);
      gl.vertexAttribPointer(st.displayPosLoc, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, writeFbo.tex);
      gl.uniform1i(dispU.uField, 0);
      gl.uniform2f(dispU.uCssSize, cssSizeRef.current.w, cssSizeRef.current.h);
      gl.uniform2f(dispU.uFieldTexel, 1 / SIM_W, 1 / SIM_H);
      gl.uniform1f(dispU.uGridSize, gridSizeRef.current);
      gl.uniform1f(dispU.uIsDark, themeRef.current.isDark ? 1 : 0);
      gl.uniform3fv(dispU.uAccent, themeRef.current.accent);
      gl.uniform3fv(dispU.uSecondary, themeRef.current.secondary);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      sim.rafId = requestAnimationFrame(renderFrame);
    };

    const ensureRunning = () => {
      const sim = simRef.current;
      if (!sim.rafId && glStateRef.current && isInViewRef.current) {
        sim.lastTime = 0;
        sim.rafId = requestAnimationFrame(renderFrame);
      }
    };

    useImperativeHandle(
      ref,
      () => ({
        pointerMove(nx: number, ny: number) {
          if (!glStateRef.current) return;
          const sim = simRef.current;
          const cx = Math.max(0, Math.min(1, nx));
          const cy = Math.max(0, Math.min(1, ny));

          if (!sim.hasPrev || Math.hypot(cx - sim.currX, cy - sim.currY) > 0.35) {
            sim.prevX = cx;
            sim.prevY = cy;
            sim.smoothX = cx;
            sim.smoothY = cy;
            sim.hasPrev = true;
          } else {
            sim.prevX = sim.currX;
            sim.prevY = sim.currY;
          }

          sim.currX = cx;
          sim.currY = cy;
          sim.active = true;
          sim.dirtyPointer = true;
          sim.energy = 1.0;
          ensureRunning();
        },

        pointerLeave() {
          const sim = simRef.current;
          sim.active = false;
          sim.hasPrev = false;
          if (sim.energy > 0.01) {
            ensureRunning();
          }
        },

        reset() {
          sleepCanvas();
        },
      }),
      []
    );

    // Sync theme tokens live whenever dark/light mode or CMS primary hex changes
    useEffect(() => {
      if (!enabled || typeof document === 'undefined') return;
      readThemeTokens();

      const observer = new MutationObserver(() => {
        readThemeTokens();
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'style'],
      });
      return () => observer.disconnect();
    }, [enabled]);

    // Pause immediately when scrolled offscreen
    useEffect(() => {
      if (!isInView && simRef.current.rafId) {
        cancelAnimationFrame(simRef.current.rafId);
        simRef.current.rafId = 0;
      }
    }, [isInView]);

    // Initialize WebGL Ping-Pong FBO pipeline + pre-warm GPU shaders once on mount
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!enabled || !canvas) return;
      if (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }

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
      if (!buffer || !fboA || !fboB) {
        if (buffer) gl.deleteBuffer(buffer);
        if (fboA) {
          gl.deleteTexture(fboA.tex);
          gl.deleteFramebuffer(fboA.fbo);
        }
        if (fboB) {
          gl.deleteTexture(fboB.tex);
          gl.deleteFramebuffer(fboB.fbo);
        }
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

      glStateRef.current = {
        gl,
        buffer,
        simProg,
        displayProg,
        simPosLoc: gl.getAttribLocation(simProg, 'aPos'),
        displayPosLoc: gl.getAttribLocation(displayProg, 'aPos'),
        fbos: [fboA, fboB],
        readIdx: 0,
        simU: {
          uPrevState: gl.getUniformLocation(simProg, 'uPrevState'),
          uTexel: gl.getUniformLocation(simProg, 'uTexel'),
          uAspect: gl.getUniformLocation(simProg, 'uAspect'),
          uDt: gl.getUniformLocation(simProg, 'uDt'),
          uPrevMouse: gl.getUniformLocation(simProg, 'uPrevMouse'),
          uCurrMouse: gl.getUniformLocation(simProg, 'uCurrMouse'),
          uVelocity: gl.getUniformLocation(simProg, 'uVelocity'),
          uInject: gl.getUniformLocation(simProg, 'uInject'),
          uSpeed: gl.getUniformLocation(simProg, 'uSpeed'),
        },
        dispU: {
          uField: gl.getUniformLocation(displayProg, 'uField'),
          uCssSize: gl.getUniformLocation(displayProg, 'uCssSize'),
          uFieldTexel: gl.getUniformLocation(displayProg, 'uFieldTexel'),
          uGridSize: gl.getUniformLocation(displayProg, 'uGridSize'),
          uIsDark: gl.getUniformLocation(displayProg, 'uIsDark'),
          uAccent: gl.getUniformLocation(displayProg, 'uAccent'),
          uSecondary: gl.getUniformLocation(displayProg, 'uSecondary'),
        },
      };

      readThemeTokens();
      syncCanvasSize();

      // Pre-warm both GPU programs once so the very first pointer swipe has 0ms compile hitch
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboB.fbo);
      gl.viewport(0, 0, SIM_W, SIM_H);
      gl.useProgram(simProg);
      gl.enableVertexAttribArray(glStateRef.current.simPosLoc);
      gl.vertexAttribPointer(glStateRef.current.simPosLoc, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fboA.tex);
      gl.uniform1i(glStateRef.current.simU.uPrevState, 0);
      gl.uniform2f(glStateRef.current.simU.uTexel, 1 / SIM_W, 1 / SIM_H);
      gl.uniform1f(glStateRef.current.simU.uAspect, cssSizeRef.current.w / Math.max(cssSizeRef.current.h, 1));
      gl.uniform1f(glStateRef.current.simU.uDt, 0.016);
      gl.uniform1f(glStateRef.current.simU.uInject, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(displayProg);
      gl.enableVertexAttribArray(glStateRef.current.displayPosLoc);
      gl.vertexAttribPointer(glStateRef.current.displayPosLoc, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fboB.tex);
      gl.uniform1i(glStateRef.current.dispU.uField, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        sleepCanvas();
        glStateRef.current = null;
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);

      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncCanvasSize) : null;
      ro?.observe(canvas);

      return () => {
        ro?.disconnect();
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        sleepCanvas();
        const st = glStateRef.current;
        if (st) {
          st.gl.deleteTexture(st.fbos[0].tex);
          st.gl.deleteFramebuffer(st.fbos[0].fbo);
          st.gl.deleteTexture(st.fbos[1].tex);
          st.gl.deleteFramebuffer(st.fbos[1].fbo);
          st.gl.deleteBuffer(st.buffer);
          st.gl.deleteProgram(st.simProg);
          st.gl.deleteProgram(st.displayProg);
          glStateRef.current = null;
        }
      };
    }, [enabled]);

    if (!enabled) return null;

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none select-none"
      />
    );
  }
);

HeroFluidField.displayName = 'HeroFluidField';
