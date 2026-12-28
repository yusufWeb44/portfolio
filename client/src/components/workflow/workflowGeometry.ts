export interface WorkflowStepItem {
  num: string;
  title: string;
  titleAr?: string;
  description: string;
  descriptionAr?: string;
  pinColor: string;
  tilt: number;
  side: 'left' | 'right';
  paperBg: string;
  paperEdge: string;
}

export interface CardPlacement {
  index: number;
  x: number;
  y: number;
  tilt: number;
  isVisualLeft: boolean;
  /** Exact world coordinate of the 3D pushpin center (matches card transformOrigin) */
  pinX: number;
  pinY: number;
  /** Departure anchor tucked cleanly behind the bottom edge of the paper */
  exitX: number;
  exitY: number;
}

export interface CurveSample {
  x: number;
  y: number;
  angleDeg: number;
  cumLen: number;
}

export interface ConnectorCurve {
  index: number;
  fromIndex: number;
  toIndex: number;
  d: string;
  totalLength: number;
  samples: CurveSample[];
  toColor: string;
}

export interface BoardLayout {
  cardWidth: number;
  cardHeight: number;
  pinLocalY: number;
  cards: CardPlacement[];
  curves: ConnectorCurve[];
}

export interface CameraFrameState {
  camX: number;
  camY: number;
  /** Always <= 1.000 so native hero-resolution cards NEVER upscale or blur */
  camScale: number;
  camRot: number;
  headerOpacity: number;
  headerY: number;
  vignetteOpacity: number;
  /** Per-card spotlight opacity factor [0..1] (for already-pinned cards) */
  cardFocus: number[];
  /** Per-segment drawn fraction [0..1] */
  segmentProgress: number[];
  /** Subtle directional drafting nib riding the live ink tip */
  nib: {
    visible: boolean;
    x: number;
    y: number;
    angleDeg: number;
    opacity: number;
    color: string;
  };
}

/**
 * Authored natively at full Hero Close-Up size (41.25rem x 21.25rem at 16px root)
 * so close-up zoom sits at exact 1.000 scale (1:1 native screen pixels, zero text blur).
 */
export const CARD_WORLD_W = 660;
export const CARD_WORLD_H = 340;
/** Distance from card top edge to the pushpin center (1.625rem at 16px root) */
export const PIN_LOCAL_Y = 26;

const ENTRY_END = 0.085;
const EXIT_START = 0.93;
const DWELL_WEIGHT = 1.0;
const TRAVEL_WEIGHT = 1.24;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export const smootherstep = (t: number): number => {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

export const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function evalCubic(
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
  t: number
): { x: number; y: number; dx: number; dy: number } {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;

  const x = uuu * p0x + 3 * uu * t * p1x + 3 * u * tt * p2x + ttt * p3x;
  const y = uuu * p0y + 3 * uu * t * p1y + 3 * u * tt * p2y + ttt * p3y;

  const dx =
    3 * uu * (p1x - p0x) +
    6 * u * t * (p2x - p1x) +
    3 * tt * (p3x - p2x);
  const dy =
    3 * uu * (p1y - p0y) +
    6 * u * t * (p2y - p1y) +
    3 * tt * (p3y - p2y);

  return { x, y, dx, dy };
}

/**
 * Deterministic pinboard layout & arc-length-parameterized cubic Bézier routes
 * for any dynamic number of CMS steps (mirrored cleanly for RTL).
 */
export function buildBoardLayout(steps: WorkflowStepItem[], isRtl: boolean): BoardLayout {
  const cards: CardPlacement[] = [];
  const rowPitchY = 620;
  const baseSpreadX = 435;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const visualSide: 'left' | 'right' = isRtl
      ? step.side === 'right'
        ? 'left'
        : 'right'
      : step.side;
    const isVisualLeft = visualSide === 'left';

    const organicWave = Math.sin(i * 1.7 + 0.4) * 36;
    const x = (isVisualLeft ? -baseSpreadX : baseSpreadX) + organicWave;
    const y = 340 + i * rowPitchY;
    const tilt = isRtl ? -step.tilt : step.tilt;
    const topY = y - CARD_WORLD_H * 0.5;

    cards.push({
      index: i,
      x,
      y,
      tilt,
      isVisualLeft,
      pinX: x,
      pinY: topY + PIN_LOCAL_Y,
      exitX: x,
      exitY: y + CARD_WORLD_H * 0.5 + 8,
    });
  }

  const curves: ConnectorCurve[] = [];
  const SAMPLES = 56;

  for (let i = 0; i < cards.length - 1; i++) {
    const from = cards[i];
    const to = cards[i + 1];
    const dxTotal = to.pinX - from.exitX;
    const dyTotal = to.pinY - from.exitY;

    const p0x = from.exitX + Math.sign(dxTotal || 1) * 34;
    const p0y = from.exitY;
    const p3x = to.pinX;
    const p3y = to.pinY - 6;

    const p1x = p0x + dxTotal * 0.14;
    const p1y = p0y + Math.max(195, dyTotal * 0.62);
    const p2x = p3x - dxTotal * 0.14;
    const p2y = p3y - Math.max(195, dyTotal * 0.62);

    const samples: CurveSample[] = [];
    let cumLen = 0;
    let prevX = p0x;
    let prevY = p0y;

    for (let k = 0; k <= SAMPLES; k++) {
      const t = k / SAMPLES;
      const pt = evalCubic(p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, t);
      if (k > 0) {
        cumLen += Math.hypot(pt.x - prevX, pt.y - prevY);
      }
      prevX = pt.x;
      prevY = pt.y;
      samples.push({
        x: pt.x,
        y: pt.y,
        angleDeg: (Math.atan2(pt.dy, pt.dx) * 180) / Math.PI,
        cumLen,
      });
    }

    const d = `M ${p0x.toFixed(1)} ${p0y.toFixed(1)} C ${p1x.toFixed(1)} ${p1y.toFixed(1)}, ${p2x.toFixed(1)} ${p2y.toFixed(1)}, ${p3x.toFixed(1)} ${p3y.toFixed(1)}`;

    curves.push({
      index: i,
      fromIndex: i,
      toIndex: i + 1,
      d,
      totalLength: Math.max(cumLen, 1),
      samples,
      toColor: steps[i + 1]?.pinColor || '#10B981',
    });
  }

  return {
    cardWidth: CARD_WORLD_W,
    cardHeight: CARD_WORLD_H,
    pinLocalY: PIN_LOCAL_Y,
    cards,
    curves,
  };
}

export function sampleCurveByArcLength(
  curve: ConnectorCurve,
  s: number
): { x: number; y: number; angleDeg: number } {
  const clamped = clamp01(s);
  const targetLen = clamped * curve.totalLength;
  const samples = curve.samples;

  if (clamped <= 0) {
    return { x: samples[0].x, y: samples[0].y, angleDeg: samples[0].angleDeg };
  }
  const last = samples[samples.length - 1];
  if (clamped >= 1) {
    return { x: last.x, y: last.y, angleDeg: last.angleDeg };
  }

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].cumLen <= targetLen) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const segLen = Math.max(b.cumLen - a.cumLen, 1e-5);
  const f = (targetLen - a.cumLen) / segLen;

  let dAng = b.angleDeg - a.angleDeg;
  if (dAng > 180) dAng -= 360;
  if (dAng < -180) dAng += 360;

  return {
    x: lerp(a.x, b.x, f),
    y: lerp(a.y, b.y, f),
    angleDeg: a.angleDeg + dAng * f,
  };
}

/**
 * Pure camera choreography solver.
 * - `camScale` is capped at <= 1.000 so hero cards render at 1:1 native screen pixels (zero blur).
 * - Opening & closing compositions keep Card 01 and Card N centered and substantial (never shrunken/lonely).
 * - Upcoming cards stay completely unrevealed until the live dashed line arrives at their pushpin.
 */
export function evaluateCameraTimeline(
  rawProgress: number,
  layout: BoardLayout,
  designViewportW: number,
  designViewportH: number
): CameraFrameState {
  const p = clamp01(rawProgress);
  const n = layout.cards.length;
  const segCount = layout.curves.length;

  const cardFocus = new Array<number>(n).fill(0.42);
  const segmentProgress = new Array<number>(segCount).fill(0);

  // Strictly capped at 1.000 so cards NEVER upscale above native 1:1 layout pixels
  const fit = Math.max(0.74, Math.min(1.0, Math.min(designViewportW / 1280, designViewportH / 740)));
  const introScale = fit * 0.85;  // Substantial ~560px centered card beneath header before journey starts
  const closeScale = fit * 1.0;   // Exact 1:1 native 660px cinema hero close-up
  const travelScale = fit * 0.77; // Wide dramatic tracking shot riding the live dashed path
  const exitScale = fit * 0.89;   // Dignified centered ~590px closing frame handing off to Projects

  const firstCard = layout.cards[0];
  const lastCard = layout.cards[n - 1];

  const defaultNib = {
    visible: false,
    x: firstCard?.exitX ?? 0,
    y: firstCard?.exitY ?? 0,
    angleDeg: 90,
    opacity: 0,
    color: '#10B981',
  };

  if (n === 0) {
    return {
      camX: 0,
      camY: 0,
      camScale: 1,
      camRot: 0,
      headerOpacity: 1,
      headerY: 0,
      vignetteOpacity: 0,
      cardFocus,
      segmentProgress,
      nib: defaultNib,
    };
  }

  // ── ACT 0: Balanced Centered Opening (Header + Substantial Card 01) -> Cinema Zoom-In ──
  if (p < ENTRY_END) {
    const u = p / ENTRY_END;
    const e = smootherstep(u);

    // Keep Card 01 dead-center horizontally and framed comfortably beneath the section header
    const startX = firstCard.x;
    const startY = firstCard.y - 96;

    const camX = lerp(startX, firstCard.x, e);
    const camY = lerp(startY, firstCard.y, e);
    const camScale = lerp(introScale, closeScale * 0.975, e);
    const camRot = lerp(0, -firstCard.tilt * 0.22, e);

    const headerOut = smootherstep(clamp01((u - 0.08) / 0.64));
    const headerOpacity = 1 - headerOut;
    const headerY = -headerOut * 54;

    const vignetteOpacity = smootherstep(clamp01((u - 0.12) / 0.78));

    cardFocus[0] = lerp(0.96, 1.0, e);

    return {
      camX,
      camY,
      camScale,
      camRot,
      headerOpacity,
      headerY,
      vignetteOpacity,
      cardFocus,
      segmentProgress,
      nib: defaultNib,
    };
  }

  // ── ACT FINAL: Balanced Centered Release from Final Paper -> Natural Handoff to Projects ──
  if (p > EXIT_START) {
    const u = (p - EXIT_START) / (1 - EXIT_START);
    const e = smootherstep(u);

    for (let s = 0; s < segCount; s++) segmentProgress[s] = 1;

    // Keep final paper centered and dignified (never tiny or drifted off to a corner)
    const camX = lastCard.x;
    const camY = lerp(lastCard.y, lastCard.y + 24, e);
    const camScale = lerp(closeScale, exitScale, e);
    const camRot = lerp(-lastCard.tilt * 0.22, 0, e);

    cardFocus[n - 1] = lerp(1.0, 0.95, e);
    if (n > 1) cardFocus[n - 2] = 0.42;

    return {
      camX,
      camY,
      camScale,
      camRot,
      headerOpacity: 0,
      headerY: -54,
      vignetteOpacity: 1 - e,
      cardFocus,
      segmentProgress,
      nib: defaultNib,
    };
  }

  // ── SINGLE STEP FALLBACK ──
  if (n === 1) {
    const u = (p - ENTRY_END) / (EXIT_START - ENTRY_END);
    cardFocus[0] = 1;
    return {
      camX: firstCard.x,
      camY: firstCard.y,
      camScale: lerp(closeScale * 0.975, closeScale, smootherstep(u)),
      camRot: -firstCard.tilt * 0.22,
      headerOpacity: 0,
      headerY: -54,
      vignetteOpacity: 1,
      cardFocus,
      segmentProgress,
      nib: defaultNib,
    };
  }

  // ── ACT 1..N: Alternating Hero Card Dwell & Live Dashed-Line Camera Tracking ──
  const journeyU = (p - ENTRY_END) / (EXIT_START - ENTRY_END);
  const totalWeight = n * DWELL_WEIGHT + (n - 1) * TRAVEL_WEIGHT;
  const cursorW = journeyU * totalWeight;
  const unitW = DWELL_WEIGHT + TRAVEL_WEIGHT;

  const pairIdx = Math.min(n - 1, Math.floor(cursorW / unitW));
  const localW = cursorW - pairIdx * unitW;

  // All segments strictly before pairIdx are fully drawn
  for (let s = 0; s < pairIdx && s < segCount; s++) {
    segmentProgress[s] = 1;
  }

  // SUB-PHASE A: Hero Close-Up Dwell on Card `pairIdx` (settles cleanly at 1.000 native pixels)
  if (localW <= DWELL_WEIGHT || pairIdx === n - 1) {
    const card = layout.cards[pairIdx];
    const dwellU = clamp01(localW / DWELL_WEIGHT);

    // Subtle Steadicam push-in up to exact 1.000 (never > 1.0 -> zero blur!)
    const camScale = lerp(closeScale * 0.975, closeScale, smootherstep(dwellU));
    const camRot = -card.tilt * 0.22;

    cardFocus[pairIdx] = 1.0;
    if (pairIdx > 0) cardFocus[pairIdx - 1] = 0.44;

    return {
      camX: card.x,
      camY: card.y,
      camScale,
      camRot,
      headerOpacity: 0,
      headerY: -54,
      vignetteOpacity: 1,
      cardFocus,
      segmentProgress,
      nib: defaultNib,
    };
  }

  // SUB-PHASE B: Camera Pulls Back & Rides the Live Drawing Dashed Line to Card `pairIdx + 1`
  const travelU = clamp01((localW - DWELL_WEIGHT) / TRAVEL_WEIGHT);
  const s = easeInOutCubic(travelU);

  const fromCard = layout.cards[pairIdx];
  const toCard = layout.cards[pairIdx + 1];
  const curve = layout.curves[pairIdx];

  segmentProgress[pairIdx] = s;

  const tip = sampleCurveByArcLength(curve, s);

  const departBlend = smootherstep(clamp01(s / 0.20));
  const arriveBlend = smootherstep(clamp01((s - 0.80) / 0.20));

  let camX = lerp(fromCard.x, tip.x, departBlend);
  let camY = lerp(fromCard.y, tip.y, departBlend);
  camX = lerp(camX, toCard.x, arriveBlend);
  camY = lerp(camY, toCard.y, arriveBlend);

  const zoomDip = Math.sin(Math.PI * s);
  const camScale = lerp(closeScale * 0.985, travelScale, zoomDip * 0.95);

  const dirSign = Math.sign(toCard.x - fromCard.x || 1);
  const baseRot = lerp(-fromCard.tilt * 0.22, -toCard.tilt * 0.22, s);
  const camRot = baseRot + dirSign * 1.1 * zoomDip;

  cardFocus[pairIdx] = lerp(1.0, 0.44, smootherstep(clamp01(s / 0.45)));
  cardFocus[pairIdx + 1] = 1.0;

  // Fade directional tip cleanly just as the line touches the pushpin
  const nibFadeIn = clamp01(s / 0.08);
  const nibFadeOut = clamp01((0.97 - s) / 0.07);
  const nibOpacity = Math.min(nibFadeIn, nibFadeOut);

  return {
    camX,
    camY,
    camScale,
    camRot,
    headerOpacity: 0,
    headerY: -54,
    vignetteOpacity: 1,
    cardFocus,
    segmentProgress,
    nib: {
      visible: nibOpacity > 0.01,
      x: tip.x,
      y: tip.y,
      angleDeg: tip.angleDeg,
      opacity: nibOpacity,
      color: curve.toColor,
    },
  };
}
