import { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { useLanguage } from '../../contexts/LanguageContext';
import { SplitText, BlurText } from '../react-bits';
import type { PortfolioSettings, WorkflowStepApiData } from '../../types/portfolio';
import {
  buildBoardLayout,
  evaluateCameraTimeline,
  CARD_WORLD_W,
  PIN_LOCAL_Y,
  type WorkflowStepItem,
} from '../workflow/workflowGeometry';
import { WorkflowPaperCard } from '../workflow/WorkflowPaperCard';

/* Precomputed dashed-ink prefixes (10px dash, 9px gap = 19px period) so curved routes draw
   pixel-by-pixel with 100% locked dashes and ZERO offscreen SVG <mask> or pre-drawn ghost trail */
const DASH_LEN = 10;
const GAP_LEN = 9;
const DASH_PERIOD = DASH_LEN + GAP_LEN;
const MAX_PRECOMPUTED_DASHES = 200;
const DASH_PREFIXES: string[] = (() => {
  const arr = new Array<string>(MAX_PRECOMPUTED_DASHES + 1);
  let acc = '';
  for (let i = 0; i <= MAX_PRECOMPUTED_DASHES; i++) {
    arr[i] = acc;
    acc += `${DASH_LEN} ${GAP_LEN} `;
  }
  return arr;
})();

const buildProgressiveDashArray = (revealedLen: number): string => {
  if (revealedLen <= 0.4) return '0 99999';
  const fullCount = Math.min(MAX_PRECOMPUTED_DASHES, Math.floor(revealedLen / DASH_PERIOD));
  const remainder = revealedLen - fullCount * DASH_PERIOD;
  const tipDash = Math.min(DASH_LEN, Math.max(0, remainder));
  return `${DASH_PREFIXES[fullCount]}${tipDash.toFixed(1)} 99999`;
};

const posMod = (val: number, period: number): number => ((val % period) + period) % period;

/* Exact line arrival / retraction thresholds: paper reveals ONLY when the dashed tip physically reaches the pushpin */
const REVEAL_LINE_THRESHOLD = 0.985;
const HIDE_LINE_THRESHOLD = 0.92;

/* ═══════════════════════════════════════════════════════════════════
   Cinematic Desktop Pinboard Journey (Sticky 100vh Camera Stage)
   - Balanced opening & closing compositions (centered substantial hero papers)
   - Individual native-resolution card layers (scale <= 1.000 -> 100% razor-sharp text)
   - Exact original Framer Motion sticky-note reveal & hide animations triggered ONLY when
     the live dashed line actually arrives at / retracts from each pushpin
   - Zero pre-drawn ghost lines, zero pin circle rings, zero HUD chrome, zero corner marks
   - Single demand-driven GPU RAF loop (0% idle CPU/GPU)
   ═══════════════════════════════════════════════════════════════════ */
interface DesktopCinemaWorkflowProps {
  steps: WorkflowStepItem[];
  title: string;
  subtitle: string;
  isRtl: boolean;
}

const DesktopCinemaWorkflow = ({
  steps,
  title,
  subtitle,
  isRtl,
}: DesktopCinemaWorkflowProps) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const svgWorldRef = useRef<HTMLDivElement>(null);
  const dotBackdropRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);
  const nibRef = useRef<HTMLDivElement>(null);
  const nibStrokeRef = useRef<SVGSVGElement>(null);

  const cardLayerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const routePathRefs = useRef<(SVGPathElement | null)[]>([]);

  // Drives ONLY the discrete original reveal/hide Framer Motion state per card (updates only on arrival/retract)
  const [revealedCards, setRevealedCards] = useState<Record<number, boolean>>({});

  const layout = useMemo(() => buildBoardLayout(steps, isRtl), [steps, isRtl]);

  // SVG viewBox bounds covering the entire world pinboard cleanly
  const svgBounds = useMemo(() => {
    const lastCard = layout.cards[layout.cards.length - 1];
    const maxY = (lastCard?.y ?? 700) + 560;
    return {
      minX: -1250,
      minY: -260,
      width: 2500,
      height: Math.max(1100, maxY + 260),
    };
  }, [layout]);

  // Balanced cinematic scroll track length proportional to CMS step count
  const trackHeightVh = useMemo(() => {
    const count = Math.max(1, steps.length);
    return Math.max(290, count * 105 + 65);
  }, [steps.length]);

  const engineRef = useRef({
    rafId: 0,
    lastTime: 0,
    inView: false,
    targetProgress: 0,
    smoothProgress: 0,
    trackTop: 0,
    scrollableH: 1,
    vpW: typeof window !== 'undefined' ? window.innerWidth : 1440,
    vpH: typeof window !== 'undefined' ? window.innerHeight : 900,
    remScale: 1,
    revealedState: [] as boolean[],
    lastDashCache: [] as string[],
  });

  // Reset cached dash & reveal state cleanly if step count changes
  useEffect(() => {
    const eng = engineRef.current;
    eng.revealedState = new Array<boolean>(steps.length).fill(false);
    eng.lastDashCache = [];
    setRevealedCards({});
  }, [steps.length]);

  const applyCameraFrame = useCallback(
    (progress: number) => {
      const eng = engineRef.current;
      const vpW = eng.vpW;
      const vpH = eng.vpH;
      const remScale = eng.remScale;
      const designVpW = vpW / remScale;
      const designVpH = vpH / remScale;

      // Optical vertical center accounts cleanly for fixed top navbar (~64px)
      const vpCenterX = vpW * 0.5;
      const vpCenterY = vpH * 0.5 + 16 * remScale;

      const state = evaluateCameraTimeline(progress, layout, designVpW, designVpH);
      const screenScale = state.camScale * remScale;

      // 1. SVG Vector Route World Transform (contains paths + directional nib only; ZERO card text!)
      if (svgWorldRef.current) {
        svgWorldRef.current.style.transform = `translate3d(${vpCenterX.toFixed(1)}px, ${vpCenterY.toFixed(1)}px, 0) scale(${screenScale.toFixed(4)}) rotate(${state.camRot.toFixed(3)}deg) translate3d(${(-state.camX).toFixed(1)}px, ${(-state.camY).toFixed(1)}px, 0)`;
      }

      // 2. Infinite Camera-Locked Dot-Grid & Subtle Blueprint Backdrop (Single GPU transform layer)
      if (dotBackdropRef.current) {
        const modX = posMod(-state.camX, 130) - 65;
        const modY = posMod(-state.camY, 130) - 65;
        dotBackdropRef.current.style.transform = `scale(${screenScale.toFixed(4)}) translate3d(${modX.toFixed(2)}px, ${modY.toFixed(2)}px, 0)`;
      }

      // 3. Opening Section Title Overlay (glides cleanly upward as cinema zoom-in begins)
      if (headerRef.current) {
        headerRef.current.style.opacity = state.headerOpacity.toFixed(3);
        headerRef.current.style.transform = `translate3d(0, ${state.headerY.toFixed(1)}px, 0)`;
        headerRef.current.style.visibility = state.headerOpacity < 0.01 ? 'hidden' : 'visible';
      }

      // 4. Subtle Overhead Studio Desk-Lamp Vignette
      if (vignetteRef.current) {
        vignetteRef.current.style.opacity = state.vignetteOpacity.toFixed(3);
      }

      // 5. Screen-Space 1:1 Crisp Camera Projection for Each Card + Exact Arrival Reveal Triggers
      const rad = (state.camRot * Math.PI) / 180;
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);
      const halfW = CARD_WORLD_W * 0.5 * remScale;
      const pinLocalY = PIN_LOCAL_Y * remScale;
      const scrollY = typeof window !== 'undefined' ? window.scrollY || window.pageYOffset || 0 : 0;
      const isSettled = Math.abs(eng.targetProgress - eng.smoothProgress) < 0.0004;

      let revealChanged = false;
      while (eng.revealedState.length < layout.cards.length) {
        eng.revealedState.push(false);
      }

      for (let i = 0; i < layout.cards.length; i++) {
        const card = layout.cards[i];
        const cardEl = cardLayerRefs.current[i];

        // Exact reveal/hide trigger logic:
        // - Card 01 reveals when #workflow rises into the viewport (hides cleanly when scrolling back above)
        // - Cards 02..N reveal ONLY when the live dashed line actually reaches the pushpin (s >= 0.95)
        //   and hide as soon as the line retracts away from the pushpin (s < 0.85)
        const wasRevealed = Boolean(eng.revealedState[i]);
        let nextRevealed = wasRevealed;

        if (i === 0) {
          const distFromTop = eng.trackTop - scrollY;
          if (!wasRevealed && (distFromTop <= eng.vpH * 0.72 || progress > 0.001)) {
            nextRevealed = true;
          } else if (wasRevealed && distFromTop > eng.vpH * 0.84 && progress <= 0.001) {
            nextRevealed = false;
          }
        } else {
          const prevSegP = state.segmentProgress[i - 1] ?? 0;
          if (!wasRevealed && prevSegP >= REVEAL_LINE_THRESHOLD) {
            nextRevealed = true;
          } else if (wasRevealed && prevSegP < HIDE_LINE_THRESHOLD) {
            nextRevealed = false;
          }
        }

        if (nextRevealed !== wasRevealed) {
          eng.revealedState[i] = nextRevealed;
          revealChanged = true;
        }

        if (cardEl) {
          const dx = card.pinX - state.camX;
          const dy = card.pinY - state.camY;
          const pinScreenX = vpCenterX + (dx * cosR - dy * sinR) * screenScale;
          const pinScreenY = vpCenterY + (dx * sinR + dy * cosR) * screenScale;

          const rawTx = pinScreenX - halfW;
          const rawTy = pinScreenY - pinLocalY;
          const tx = isSettled ? Math.round(rawTx) : rawTx;
          const ty = isSettled ? Math.round(rawTy) : rawTy;

          const focus = state.cardFocus[i] ?? 0.44;
          cardEl.style.opacity = focus.toFixed(3);
          cardEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${state.camScale.toFixed(4)}) rotate(${state.camRot.toFixed(3)}deg)`;
        }
      }

      if (revealChanged) {
        const snapshot: Record<number, boolean> = {};
        for (let i = 0; i < eng.revealedState.length; i++) {
          snapshot[i] = eng.revealedState[i];
        }
        setRevealedCards(snapshot);
      }

      // 6. Zero-Ghost Progressive Dashed Ink Route (ONLY visible where drawn; hide 0-length round linecap dot)
      for (let s = 0; s < layout.curves.length; s++) {
        const routeEl = routePathRefs.current[s];
        if (routeEl) {
          const segP = state.segmentProgress[s] ?? 0;
          if (segP <= 0.001) {
            if (routeEl.style.opacity !== '0') {
              routeEl.style.opacity = '0';
            }
          } else {
            if (routeEl.style.opacity !== '1') {
              routeEl.style.opacity = '1';
            }
            const dashStr =
              segP >= 0.999
                ? `${DASH_LEN} ${GAP_LEN}`
                : buildProgressiveDashArray(segP * layout.curves[s].totalLength);
            if (eng.lastDashCache[s] !== dashStr) {
              eng.lastDashCache[s] = dashStr;
              routeEl.setAttribute('stroke-dasharray', dashStr);
            }
          }
        }
      }

      // 7. Subtle Directional Ink-Tip Indicator (fades cleanly before reaching the pushpin)
      if (nibRef.current) {
        if (state.nib.visible) {
          nibRef.current.style.opacity = state.nib.opacity.toFixed(3);
          nibRef.current.style.transform = `translate3d(${state.nib.x.toFixed(1)}px, ${state.nib.y.toFixed(1)}px, 0) rotate(${state.nib.angleDeg.toFixed(1)}deg)`;
          if (nibStrokeRef.current) {
            nibStrokeRef.current.style.color = state.nib.color;
          }
        } else if (nibRef.current.style.opacity !== '0') {
          nibRef.current.style.opacity = '0';
        }
      }
    },
    [layout]
  );

  // Measure cached track coordinates & run demand-driven damped camera RAF loop
  useEffect(() => {
    const trackEl = trackRef.current;
    if (!trackEl || typeof window === 'undefined') return;

    const eng = engineRef.current;

    const tick = (now: number) => {
      const dt = eng.lastTime ? Math.min((now - eng.lastTime) / 1000, 0.05) : 0.0166;
      eng.lastTime = now;

      const alpha = 1 - Math.exp(-13.5 * dt);
      const diff = eng.targetProgress - eng.smoothProgress;

      if (Math.abs(diff) < 0.00012) {
        eng.smoothProgress = eng.targetProgress;
        applyCameraFrame(eng.smoothProgress);
        eng.rafId = 0;
        eng.lastTime = 0;
        return;
      }

      eng.smoothProgress += diff * alpha;
      applyCameraFrame(eng.smoothProgress);
      eng.rafId = requestAnimationFrame(tick);
    };

    const wakeLoop = () => {
      if (!eng.rafId) {
        eng.lastTime = 0;
        eng.rafId = requestAnimationFrame(tick);
      }
    };

    const measureMetrics = () => {
      const rect = trackEl.getBoundingClientRect();
      const scrollY = window.scrollY || window.pageYOffset || 0;
      eng.trackTop = rect.top + scrollY;
      eng.vpW = window.innerWidth;
      eng.vpH = window.innerHeight;
      const rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      eng.remScale = rootFs / 16;
      eng.scrollableH = Math.max(1, rect.height - eng.vpH);

      const raw = Math.max(0, Math.min(1, (scrollY - eng.trackTop) / eng.scrollableH));
      eng.targetProgress = raw;
      eng.smoothProgress = raw;
      eng.inView = rect.bottom > -260 && rect.top < eng.vpH + 260;

      applyCameraFrame(raw);
    };

    const handleScroll = () => {
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const raw = Math.max(0, Math.min(1, (scrollY - eng.trackTop) / eng.scrollableH));

      // Check Card 01 entry/exit while scrolling toward/away from #workflow even at progress === 0
      const distFromTop = eng.trackTop - scrollY;
      const shouldCard0Change =
        (!eng.revealedState[0] && distFromTop <= eng.vpH * 0.72) ||
        (eng.revealedState[0] && distFromTop > eng.vpH * 0.84 && raw <= 0.001);

      if (shouldCard0Change) {
        applyCameraFrame(eng.smoothProgress);
      }

      if (Math.abs(raw - eng.targetProgress) > 0.00005) {
        eng.targetProgress = raw;
        if (eng.inView) {
          wakeLoop();
        }
      }
    };

    measureMetrics();

    const t1 = window.setTimeout(measureMetrics, 220);
    const t2 = window.setTimeout(measureMetrics, 850);
    const t3 = window.setTimeout(measureMetrics, 1800);

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            ([entry]) => {
              const wasInView = eng.inView;
              eng.inView = entry.isIntersecting;
              if (eng.inView && !wasInView) {
                const rect = trackEl.getBoundingClientRect();
                const scrollY = window.scrollY || window.pageYOffset || 0;
                eng.trackTop = rect.top + scrollY;
                eng.scrollableH = Math.max(1, rect.height - window.innerHeight);
                const rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
                eng.remScale = rootFs / 16;
                const raw = Math.max(0, Math.min(1, (scrollY - eng.trackTop) / eng.scrollableH));
                eng.targetProgress = raw;
                eng.smoothProgress = raw;
                applyCameraFrame(raw);
              } else if (!eng.inView && eng.rafId) {
                cancelAnimationFrame(eng.rafId);
                eng.rafId = 0;
              }
            },
            { rootMargin: '260px 0px 260px 0px' }
          )
        : null;
    io?.observe(trackEl);

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            measureMetrics();
          })
        : null;
    ro?.observe(trackEl);
    if (document.body) ro?.observe(document.body);

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', measureMetrics, { passive: true });

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      io?.disconnect();
      ro?.disconnect();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', measureMetrics);
      if (eng.rafId) {
        cancelAnimationFrame(eng.rafId);
        eng.rafId = 0;
      }
    };
  }, [applyCameraFrame]);

  return (
    <div
      ref={trackRef}
      className="relative w-full"
      style={{ height: `${trackHeightVh}vh` }}
    >
      {/* ── Sticky 100vh Cinema Camera Viewport ── */}
      <div
        className="sticky top-0 h-screen w-full overflow-hidden bg-transparent select-none"
        style={{ contain: 'layout style paint' }}
      >
        {/* 1. Infinite Camera-Locked Architectural Dot-Grid Backdrop (1 GPU layer, 0ms paint) */}
        <div
          ref={dotBackdropRef}
          aria-hidden="true"
          className="absolute -inset-[60%] pointer-events-none z-0 bg-[radial-gradient(circle_at_center,rgba(15,23,42,0.22)_1.25px,transparent_1.25px),linear-gradient(to_right,rgba(148,163,184,0.055)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.055)_1px,transparent_1px)] dark:bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.20)_1.25px,transparent_1.25px),linear-gradient(to_right,rgba(148,163,184,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.06)_1px,transparent_1px)]"
          style={{
            backgroundSize: '26px 26px, 130px 130px, 130px 130px',
            willChange: 'transform',
            backfaceVisibility: 'hidden',
            transformOrigin: '50% 50%',
          }}
        />

        {/* 2. Seamless Top & Bottom Section Blend into Page Background */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-0 h-24 bg-gradient-to-b from-background via-background/60 to-transparent z-30"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 inset-x-0 h-24 bg-gradient-to-t from-background via-background/65 to-transparent z-30"
        />

        {/* 3. Subtle Overhead Studio Desk-Lamp Vignette */}
        <div
          ref={vignetteRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30"
          style={{ opacity: 0, willChange: 'opacity' }}
        >
          <div
            className="hidden dark:block absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 68% 66% at 50% 52%, rgba(255,255,255,0.02) 0%, transparent 58%, rgba(0,0,0,0.58) 100%)',
            }}
          />
          <div
            className="block dark:hidden absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 70% 68% at 50% 52%, rgba(255,255,255,0.20) 0%, transparent 64%, rgba(15,23,42,0.08) 100%)',
            }}
          />
        </div>

        {/* 4. Opening Section Title Overlay (Framed Cleanly Above Centered Card 01 -> Lifts Away on Zoom) */}
        <div
          ref={headerRef}
          className="pointer-events-none absolute top-[5.5rem] inset-x-0 z-30 px-6 text-center"
          style={{ willChange: 'transform, opacity' }}
        >
          <div className="max-w-3xl mx-auto">
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-extrabold text-foreground tracking-tight leading-[1.15] mb-3">
              <SplitText text={title} delay={25} duration={0.45} />
            </h2>
            {subtitle && (
              <div className="max-w-2xl mx-auto">
                <BlurText
                  text={subtitle}
                  delay={18}
                  className="text-base md:text-lg text-muted-foreground leading-relaxed"
                />
              </div>
            )}
          </div>
        </div>

        {/* 5. SVG Live Dashed Ink Route World (Pure Vector Paths + Nib, ZERO Ghost Pre-Trail) */}
        <div
          ref={svgWorldRef}
          className="absolute top-0 left-0 z-10 origin-top-left pointer-events-none"
          style={{
            willChange: 'transform',
            backfaceVisibility: 'hidden',
          }}
        >
          <svg
            width={svgBounds.width}
            height={svgBounds.height}
            viewBox={`${svgBounds.minX} ${svgBounds.minY} ${svgBounds.width} ${svgBounds.height}`}
            className="pointer-events-none overflow-visible"
            style={{
              position: 'absolute',
              left: `${svgBounds.minX}px`,
              top: `${svgBounds.minY}px`,
            }}
            fill="none"
            aria-hidden="true"
          >
            {layout.curves.map((curve, idx) => (
              <path
                key={`curve_${idx}`}
                ref={(el) => {
                  routePathRefs.current[idx] = el;
                }}
                d={curve.d}
                className="stroke-zinc-900 dark:stroke-white"
                strokeWidth="3"
                strokeDasharray="0 99999"
                strokeLinecap="round"
                fill="none"
                style={{ opacity: 0 }}
              />
            ))}
          </svg>

          {/* Subtle Directional Ink-Tip Chevron Riding the Live Route */}
          <div
            ref={nibRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 z-20"
            style={{
              opacity: 0,
              willChange: 'transform, opacity',
              marginLeft: '-13px',
              marginTop: '-13px',
            }}
          >
            <svg
              ref={nibStrokeRef}
              width="26"
              height="26"
              viewBox="0 0 26 26"
              fill="none"
              style={{ color: '#10B981' }}
            >
              <path
                d="M 10.5 8.5 L 17.5 13 L 10.5 17.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        {/* 6. Standalone Native-Resolution Physical Sticky Note Layers
            Outer div: camera-projected 1:1 position & zoom (scale <= 1.000 -> razor-sharp text)
            Inner motion.div: EXACT original StickyNoteCard reveal & hide spring animation */}
        <div className="pointer-events-none absolute inset-0 z-20">
          {steps.map((step, i) => {
            const card = layout.cards[i];
            const tilt = card?.tilt ?? 0;
            const isVisualLeft = card?.isVisualLeft ?? (i % 2 === 0);
            const unpinnedSwing = tilt + (isVisualLeft ? -5.5 : 5.5);
            const isRevealed = Boolean(revealedCards[i]);

            return (
              <div
                key={step.num + i}
                ref={(el) => {
                  cardLayerRefs.current[i] = el;
                }}
                className="absolute top-0 left-0"
                style={{
                  width: '41.25rem',
                  transformOrigin: '50% 1.625rem',
                  willChange: 'transform, opacity',
                  backfaceVisibility: 'hidden',
                }}
              >
                <motion.div
                  className="relative"
                  initial={{
                    opacity: 0.002,
                    y: -14,
                    scale: 1.035,
                    rotate: unpinnedSwing,
                  }}
                  animate={
                    isRevealed
                      ? {
                          opacity: 1,
                          y: 0,
                          scale: 1,
                          rotate: tilt,
                        }
                      : {
                          opacity: 0.002,
                          y: -10,
                          scale: 0.96,
                          rotate: tilt + (isVisualLeft ? 4.5 : -4.5),
                        }
                  }
                  transition={
                    isRevealed
                      ? {
                          type: 'spring',
                          stiffness: 190,
                          damping: 21,
                          mass: 0.72,
                          opacity: { duration: 0.24, ease: [0.16, 1, 0.3, 1] },
                        }
                      : {
                          duration: 0.2,
                          ease: 'easeIn',
                        }
                  }
                  style={{
                    transformOrigin: '50% 1.625rem',
                    willChange: 'transform, opacity',
                    backfaceVisibility: 'hidden',
                  }}
                >
                  <WorkflowPaperCard step={step} isMobile={false} isRtl={isRtl} />
                </motion.div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════
   Main HowItWorks Section (Cinema Desktop + Native-Fast Mobile Flow)
   ═══════════════════════════════════════════════════════════════════ */
const HowItWorks = () => {
  const { t, currentLang, currentDirection } = useLanguage();
  const isRtl = currentDirection === 'rtl' || currentLang === 'ar';
  const isAr = currentLang === 'ar';

  const [stepsData, setStepsData] = useState<WorkflowStepItem[]>(() => {
    try {
      const cached = localStorage.getItem('portfolio_workflow');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [settings, setSettings] = useState<PortfolioSettings | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => stepsData.length === 0);

  // Desktop cinema mode runs strictly on >= 1024px fine-pointer devices without reduced-motion preference
  const [useCinemaMode, setUseCinemaMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.innerWidth >= 1024 &&
      !window.matchMedia('(pointer: coarse)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const coarseMq = window.matchMedia('(pointer: coarse)');
    const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const evaluate = () => {
      setUseCinemaMode(window.innerWidth >= 1024 && !coarseMq.matches && !reducedMq.matches);
    };
    evaluate();
    window.addEventListener('resize', evaluate, { passive: true });
    coarseMq.addEventListener?.('change', evaluate);
    reducedMq.addEventListener?.('change', evaluate);
    return () => {
      window.removeEventListener('resize', evaluate);
      coarseMq.removeEventListener?.('change', evaluate);
      reducedMq.removeEventListener?.('change', evaluate);
    };
  }, []);

  useEffect(() => {
    const fetchWorkflowAndSettings = () => {
      Promise.allSettled([api.get('/workflow'), api.get('/settings')])
        .then(([wfRes, settRes]) => {
          if (settRes.status === 'fulfilled' && settRes.value.data?.data) {
            setSettings(settRes.value.data.data);
          }
          if (wfRes.status === 'fulfilled') {
            const data = wfRes.value.data?.data;
            if (Array.isArray(data) && data.length > 0) {
              const enabledSteps = data.filter((s: WorkflowStepApiData) => s.isEnabled !== false);
              if (enabledSteps.length > 0) {
                const mapped: WorkflowStepItem[] = enabledSteps.map((s: WorkflowStepApiData, idx: number) => {
                  const fallbackSide: 'left' | 'right' = idx % 2 === 0 ? 'left' : 'right';
                  return {
                    num: s.num || String(idx + 1).padStart(2, '0'),
                    title: s.title,
                    titleAr: s.titleAr ?? undefined,
                    description: s.description,
                    descriptionAr: s.descriptionAr ?? undefined,
                    pinColor: s.pinColor || (idx % 2 === 0 ? '#E8732A' : '#3B7DD8'),
                    tilt: typeof s.tilt === 'number' ? s.tilt : idx % 2 === 0 ? -2.5 : 2.5,
                    side: s.side === 'left' || s.side === 'right' ? s.side : fallbackSide,
                    paperBg: s.paperBg || '#FFF8DC',
                    paperEdge: s.paperEdge || '#F5E6B8',
                  };
                });
                const mappedJson = JSON.stringify(mapped);
                setStepsData((prev) => (JSON.stringify(prev) === mappedJson ? prev : mapped));
                try {
                  localStorage.setItem('portfolio_workflow', mappedJson);
                } catch {}
              }
            }
          }
        })
        .finally(() => setIsLoading(false));
    };

    fetchWorkflowAndSettings();

    const handleUpdate = () => fetchWorkflowAndSettings();
    window.addEventListener('portfolio_settings_updated', handleUpdate);
    return () => window.removeEventListener('portfolio_settings_updated', handleUpdate);
  }, []);

  const resolveField = (key: string, arVal?: string, enVal?: string, fallback?: string) => {
    if (isAr) return t(key, arVal || fallback);
    return t(key, enVal || fallback);
  };

  const displayTitle = resolveField(
    'workflow.title',
    settings?.workflowTitleAr,
    settings?.workflowTitle,
    'How I Engineer Digital Products'
  );
  const displaySubtitle = resolveField(
    'workflow.subtitle',
    settings?.workflowSubtitleAr,
    settings?.workflowSubtitle,
    'A structured, end-to-end development process ensuring total reliability and business alignment.'
  );

  const displaySteps = useMemo(
    () =>
      stepsData.map((step) =>
        isAr
          ? {
              ...step,
              title: step.titleAr || step.title,
              description: step.descriptionAr || step.description,
            }
          : step
      ),
    [stepsData, isAr]
  );

  if (displaySteps.length === 0) {
    return (
      <section
        id="workflow"
        className="relative scroll-mt-24 py-10 sm:py-14 md:py-18 px-4 sm:px-6 lg:px-8 bg-transparent"
        aria-label="Engineering process and workflow"
      >
        {isLoading && (
          <div className="max-w-5xl mx-auto space-y-6 animate-pulse" aria-busy="true">
            <div className="h-10 w-64 mx-auto rounded-lg bg-muted/50 dark:bg-white/[0.05]" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto">
              <div className="h-44 rounded-xl bg-card/40 dark:bg-white/[0.03] border border-border/50" />
              <div className="h-44 rounded-xl bg-card/40 dark:bg-white/[0.03] border border-border/50" />
            </div>
          </div>
        )}
      </section>
    );
  }

  /* ─── Desktop Cinematic Camera-Guided Pinboard Journey ─── */
  if (useCinemaMode) {
    return (
      <section
        id="workflow"
        className="relative isolate scroll-mt-0 bg-transparent"
        aria-label="Engineering process and workflow"
      >
        <DesktopCinemaWorkflow
          steps={displaySteps}
          title={displayTitle}
          subtitle={displaySubtitle}
          isRtl={isRtl}
        />
      </section>
    );
  }

  /* ─── Mobile, Touch Tablets & Reduced-Motion Clean Vertical Pinboard Flow ─── */
  return (
    <section
      id="workflow"
      className="relative isolate scroll-mt-24 py-12 sm:py-14 md:py-16 px-4 sm:px-6 bg-transparent overflow-x-clip"
      style={{ contain: 'layout style' }}
      aria-label="Engineering process and workflow"
    >
      {/* Seamless Dot Grid Background */}
      <div
        className="absolute inset-0 pointer-events-none z-0 overflow-hidden select-none"
        style={{ contain: 'strict' }}
        aria-hidden="true"
      >
        <div className="absolute inset-0 [background-size:1.5rem_1.5rem] bg-[radial-gradient(circle_at_center,rgba(15,23,42,0.22)_1.25px,transparent_1.25px)] dark:bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.2)_1.25px,transparent_1.25px)]" />
        <div className="absolute top-0 inset-x-0 h-20 sm:h-28 bg-gradient-to-b from-background to-transparent pointer-events-none" />
        <div className="absolute bottom-0 inset-x-0 h-20 sm:h-28 bg-gradient-to-t from-background to-transparent pointer-events-none" />
      </div>

      <div className="max-w-3xl mx-auto relative z-10">
        <div className="text-center mb-8 sm:mb-10 px-2">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-foreground tracking-tight leading-[1.15] mb-3">
            {displayTitle}
          </h2>
          {displaySubtitle && (
            <p className="text-base md:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
              {displaySubtitle}
            </p>
          )}
        </div>

        <div className="flex flex-col items-center">
          {displaySteps.map((step, i) => {
            const baseTilt = isRtl ? -step.tilt : step.tilt;
            const subtleTilt = baseTilt * 0.42;
            return (
              <div key={step.num + i} className="w-full flex flex-col items-center">
                <div
                  className="w-[88%] max-w-[20.5rem] sm:max-w-[24rem]"
                  style={{ transform: `rotate(${subtleTilt.toFixed(2)}deg)` }}
                >
                  <WorkflowPaperCard step={step} isMobile isRtl={isRtl} />
                </div>

                {i < displaySteps.length - 1 && (
                  <svg
                    width="32"
                    height="42"
                    viewBox="0 0 32 42"
                    fill="none"
                    className="my-1 pointer-events-none select-none"
                    aria-hidden="true"
                  >
                    <path
                      d="M 16 2 C 12 14, 20 28, 16 40"
                      className="stroke-zinc-700/75 dark:stroke-white/75"
                      strokeWidth="2"
                      strokeDasharray="5 5"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default HowItWorks;
