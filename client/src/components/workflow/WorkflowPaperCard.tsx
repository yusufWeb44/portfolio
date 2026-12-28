import { memo, useId } from 'react';
import type { WorkflowStepItem } from './workflowGeometry';

/* ═══════════════════════════════════════════════════════════════════
   Pushpin SVG — 3D pinned head with punctured paper effect
   Unique per-instance SVG IDs + centered radial gradients (0 shader hitch)
   ═══════════════════════════════════════════════════════════════════ */
export const Pushpin = memo(({ color, isMobile }: { color: string; isMobile?: boolean }) => {
  const reactUid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const safeId = `${color.replace(/[^a-zA-Z0-9]/g, '')}_${reactUid}`;

  return (
    <svg
      width={isMobile ? '30' : '42'}
      height={isMobile ? '26' : '38'}
      viewBox="0 0 38 34"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={isMobile ? 'w-[1.875rem] h-[1.625rem] select-none' : 'w-[2.625rem] h-[2.375rem] select-none'}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`shadow_${safeId}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(0,0,0,0.34)" />
          <stop offset="65%" stopColor="rgba(0,0,0,0.14)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>

        <radialGradient id={`pin3d_${safeId}`} cx="34%" cy="30%" r="66%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="18%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="38%" stopColor={color} />
          <stop offset="78%" stopColor={color} stopOpacity="0.85" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.65" />
        </radialGradient>

        <radialGradient id={`dent_${safeId}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.2" />
          <stop offset="50%" stopColor="#000000" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 1. Paper Depression / Dent */}
      <ellipse cx="19" cy="22" rx="14" ry="6.5" fill={`url(#dent_${safeId})`} />

      {/* 2. Punctured Hole in Paper */}
      <ellipse cx="19" cy="22.5" rx="6" ry="2.2" fill="#18181b" opacity="0.85" />
      <path d="M 13.5 22 Q 19 24.5 24.5 22 Q 19 21 13.5 22 Z" fill="#09090b" opacity="0.9" />
      <path d="M 14.2 23 Q 19 24.8 23.8 23" stroke="rgba(255,255,255,0.7)" strokeWidth="0.75" strokeLinecap="round" />
      <line x1="14" y1="22" x2="10.5" y2="23" stroke="rgba(0,0,0,0.22)" strokeWidth="0.7" strokeLinecap="round" />
      <line x1="24" y1="22" x2="27.5" y2="23" stroke="rgba(0,0,0,0.22)" strokeWidth="0.7" strokeLinecap="round" />
      <line x1="19" y1="23.5" x2="19" y2="26" stroke="rgba(0,0,0,0.18)" strokeWidth="0.6" strokeLinecap="round" />

      {/* 3. Cast Shadow onto Paper */}
      <ellipse cx="19" cy="23" rx="10.5" ry="4.5" fill={`url(#shadow_${safeId})`} />

      {/* 4. 3D Pin Head */}
      <circle cx="19" cy="13.5" r="10" fill={`url(#pin3d_${safeId})`} />
      <circle cx="19" cy="13.5" r="10" fill="none" stroke="rgba(0,0,0,0.15)" strokeWidth="0.6" />
      <ellipse cx="16" cy="10" rx="3.6" ry="1.8" transform="rotate(-28 16 10)" fill="#ffffff" opacity="0.65" />
      <circle cx="15" cy="9" r="1.3" fill="#ffffff" opacity="0.9" />
      <path d="M 12 17.5 Q 19 22.5 26 17.5" stroke="rgba(255,255,255,0.3)" strokeWidth="0.8" fill="none" strokeLinecap="round" />
    </svg>
  );
});

Pushpin.displayName = 'Pushpin';

interface WorkflowPaperCardProps {
  step: WorkflowStepItem;
  isMobile?: boolean;
  isRtl?: boolean;
}

/**
 * Physical Tactile Sticky-Note Stack Card
 * Authored at full native close-up resolution on desktop (1:1 screen pixels -> razor-sharp text).
 */
export const WorkflowPaperCard = memo(
  ({ step, isMobile = false, isRtl = false }: WorkflowPaperCardProps) => {
    const stackBottomRotate = isRtl ? -1.8 : 1.8;
    const stackMiddleRotate = isRtl ? 1.1 : -1.1;

    return (
      <div className="relative w-full select-none">
        {/* Backing Sheet 3 (Deepest paper in physical stack) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-[2px] pointer-events-none overflow-hidden"
          style={{
            backgroundColor: step.paperEdge,
            backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.03) 100%)',
            border: '1px solid rgba(0,0,0,0.10)',
            boxShadow: isMobile
              ? '0 3px 8px rgba(0,0,0,0.12)'
              : '0 22px 42px -10px rgba(0,0,0,0.32), 0 5px 12px rgba(0,0,0,0.14)',
            transformOrigin: '50% 1.625rem',
            transform: `translate3d(${isRtl ? -4 : 4}px, ${isMobile ? 3.5 : 7}px, 0) rotate(${stackBottomRotate}deg)`,
          }}
        />

        {/* Backing Sheet 2 (Middle paper in physical stack) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-[2px] pointer-events-none overflow-hidden"
          style={{
            backgroundColor: step.paperBg,
            backgroundImage: `linear-gradient(180deg, ${step.paperEdge}88 0%, rgba(0,0,0,0.03) 100%)`,
            border: '1px solid rgba(0,0,0,0.08)',
            boxShadow: isMobile
              ? '0 2px 5px rgba(0,0,0,0.09)'
              : '0 5px 12px rgba(0,0,0,0.15)',
            transformOrigin: '50% 1.625rem',
            transform: `translate3d(${isRtl ? (isMobile ? 1.5 : 2.5) : (isMobile ? -1.5 : -2.5)}px, ${isMobile ? 2 : 3.5}px, 0) rotate(${stackMiddleRotate}deg)`,
          }}
        />

        {/* Top Main Paper Sheet */}
        <div
          className={`relative rounded-[2px] overflow-hidden ${isMobile ? '' : 'min-h-[21.25rem]'}`}
          style={{
            background: step.paperBg,
            border: '1px solid rgba(0,0,0,0.07)',
            boxShadow: isMobile
              ? '0 4px 12px rgba(0,0,0,0.11)'
              : '0 16px 32px -6px rgba(0,0,0,0.24), inset 0 1px 0 rgba(255,255,255,0.85)',
          }}
        >
          {/* Subtle overhead studio paper lighting gradient */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(155deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0) 46%, rgba(0,0,0,0.035) 100%)',
            }}
          />

          {/* Integer-aligned notebook ruled lines */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 pointer-events-none"
            style={{
              top: isMobile ? '3.375rem' : '5.5rem',
              opacity: 0.055,
              backgroundImage: `repeating-linear-gradient(to bottom, #64748b 0, #64748b 1px, transparent 1px, transparent ${isMobile ? '1.125rem' : '1.65rem'})`,
            }}
          />

          {/* Notebook Red Margin Rule */}
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 pointer-events-none"
            style={{
              [isRtl ? 'right' : 'left']: isMobile ? '1.75rem' : '2.75rem',
              width: '1px',
              background: 'rgba(220,50,50,0.09)',
            }}
          />

          {/* Top adhesive strip tint */}
          <div
            aria-hidden="true"
            className="absolute top-0 left-0 right-0 pointer-events-none"
            style={{
              height: '0.45rem',
              background: `linear-gradient(180deg, ${step.paperEdge}95, transparent)`,
            }}
          />

          {/* 3D Pushpin Head */}
          <div className="flex justify-center pt-1.5 sm:pt-2.5 relative z-10">
            <Pushpin color={step.pinColor} isMobile={isMobile} />
          </div>

          {/* Paper Typography Body — Native Hero Resolution */}
          <div
            className={`px-4 sm:px-10 pb-5 sm:pb-10 pt-0.5 sm:pt-3 relative z-10 ${
              isRtl ? 'text-right' : 'text-left'
            }`}
          >
            {/* Number and Title side-by-side (clean, zero secondary counter badge) */}
            <div className="flex items-baseline gap-2.5 sm:gap-4 mb-1.5 sm:mb-3.5">
              <span
                className="text-lg sm:text-[2.15rem] font-black font-mono tracking-tight leading-none shrink-0"
                style={{ color: '#141423' }}
              >
                {step.num}
              </span>
              <h3
                className="text-[0.95rem] sm:text-[1.68rem] font-extrabold tracking-tight leading-snug"
                style={{ color: '#141423' }}
              >
                {step.title}
              </h3>
            </div>

            {/* Pin-Color Architectural Ink Divider */}
            <div className="flex items-center gap-1.5 mb-2.5 sm:mb-5">
              <div
                className="w-7 sm:w-12 h-[2.5px] sm:h-[3.5px] rounded-full"
                style={{ background: step.pinColor }}
              />
              <div
                className="w-2.5 sm:w-4 h-[2.5px] sm:h-[3.5px] rounded-full"
                style={{ background: `${step.pinColor}45` }}
              />
              <div
                className="w-1.5 sm:w-2 h-[2.5px] sm:h-[3.5px] rounded-full"
                style={{ background: `${step.pinColor}22` }}
              />
            </div>

            {/* Crisp Step Description */}
            <p
              className="text-[0.78rem] sm:text-[1.2rem] leading-[1.58] sm:leading-[1.72] font-medium"
              style={{ color: '#2b2b44' }}
            >
              {step.description}
            </p>
          </div>

          {/* Realistic Folded Bottom Corner */}
          <div
            aria-hidden="true"
            className={`absolute bottom-0 ${isRtl ? 'left-0' : 'right-0'} pointer-events-none overflow-hidden`}
            style={{
              width: isMobile ? '1.125rem' : '1.9rem',
              height: isMobile ? '1.125rem' : '1.9rem',
            }}
          >
            <div
              className={`absolute bottom-0 ${isRtl ? 'left-0' : 'right-0'} ${
                isMobile ? 'w-[1.5625rem] h-[1.5625rem]' : 'w-[2.65rem] h-[2.65rem]'
              }`}
              style={{
                background: isRtl
                  ? `linear-gradient(225deg, ${step.paperBg} 48%, ${step.paperEdge} 50%, rgba(0,0,0,0.08) 52%, rgba(0,0,0,0.02) 100%)`
                  : `linear-gradient(135deg, ${step.paperBg} 48%, ${step.paperEdge} 50%, rgba(0,0,0,0.08) 52%, rgba(0,0,0,0.02) 100%)`,
              }}
            />
          </div>
        </div>
      </div>
    );
  }
);

WorkflowPaperCard.displayName = 'WorkflowPaperCard';
