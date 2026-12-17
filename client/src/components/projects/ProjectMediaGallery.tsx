import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { getMediaUrl } from '../../utils/mediaUrl';
import type { ProjectImage } from '../../types/portfolio';

interface ProjectMediaGalleryProps {
  title: string;
  images?: ProjectImage[];
  priority?: boolean;
}

const FALLBACK_PREVIEW =
  'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1200&q=80';

/**
 * Interactive project media viewer with thumbnail strip, touch swipe, and fullscreen lightbox.
 */
export const ProjectMediaGallery = ({
  title,
  images,
  priority = false,
}: ProjectMediaGalleryProps) => {
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const displayImages = useMemo(() => {
    if (!images || images.length === 0) return [FALLBACK_PREVIEW];
    const sorted = [...images].sort((a, b) => Number(Boolean(b.isCover)) - Number(Boolean(a.isCover)));
    const resolved = sorted.map((img) => getMediaUrl(img.url)).filter(Boolean);
    return resolved.length > 0 ? resolved : [FALLBACK_PREVIEW];
  }, [images]);

  const safeIndex = activeImageIndex < displayImages.length ? activeImageIndex : 0;
  const currentImage = displayImages[safeIndex] || displayImages[0];

  const handlePrevImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveImageIndex((prev) => (prev <= 0 ? displayImages.length - 1 : prev - 1));
  };

  const handleNextImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveImageIndex((prev) => (prev >= displayImages.length - 1 ? 0 : prev + 1));
  };

  useEffect(() => {
    if (!isLightboxOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLightboxOpen(false);
      } else if (e.key === 'ArrowLeft') {
        setActiveImageIndex((prev) => (prev <= 0 ? displayImages.length - 1 : prev - 1));
      } else if (e.key === 'ArrowRight') {
        setActiveImageIndex((prev) => (prev >= displayImages.length - 1 ? 0 : prev + 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLightboxOpen, displayImages.length]);

  return (
    <div className="flex flex-col gap-3">
      {/* Main Featured Image Container */}
      <div
        onClick={() => setIsLightboxOpen(true)}
        onTouchStart={(e) => {
          if (e.touches.length === 1) {
            touchStartXRef.current = e.touches[0].clientX;
          }
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current === null || displayImages.length <= 1) return;
          const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
          touchStartXRef.current = null;
          if (Math.abs(deltaX) > 40) {
            if (deltaX < 0) {
              handleNextImage();
            } else {
              handlePrevImage();
            }
          }
        }}
        className="relative w-full aspect-[16/10] rounded-xl sm:rounded-2xl overflow-hidden border border-zinc-200/90 dark:border-white/[0.08] bg-zinc-100/90 dark:bg-zinc-950/90 shadow-sm group flex items-center justify-center p-1.5 sm:p-2.5 cursor-zoom-in touch-pan-y"
      >
        <img
          key={currentImage}
          src={currentImage}
          alt={`${title} preview ${safeIndex + 1}`}
          width={960}
          height={600}
          className="w-full h-full object-contain select-none relative z-10 rounded-lg"
          loading={priority && safeIndex === 0 ? 'eager' : 'lazy'}
          fetchPriority={priority && safeIndex === 0 ? 'high' : 'auto'}
          decoding="async"
        />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsLightboxOpen(true);
          }}
          aria-label="View Fullscreen"
          className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-20 w-8 h-8 rounded-lg bg-black/75 hover:bg-black/90 border border-white/15 text-white/90 hover:text-white flex items-center justify-center transition-colors duration-200 active:scale-95 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 cursor-pointer"
        >
          <Maximize2 size={14} strokeWidth={1.5} />
        </button>

        {displayImages.length > 1 && (
          <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-20 px-2.5 py-1 rounded-lg bg-black/80 border border-white/15 text-white font-mono text-[0.625rem] sm:text-[0.65625rem] font-bold tracking-widest select-none pointer-events-none">
            {String(safeIndex + 1).padStart(2, '0')} / {String(displayImages.length).padStart(2, '0')}
          </div>
        )}

        {displayImages.length > 1 && (
          <button
            type="button"
            onClick={handlePrevImage}
            aria-label="Previous Image"
            className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/80 hover:bg-black/95 border border-white/20 text-white hover:text-emerald-400 hover:border-emerald-500/50 flex items-center justify-center transition-colors duration-200 active:scale-90 cursor-pointer"
          >
            <ChevronLeft size={16} strokeWidth={1.5} className="rtl:rotate-180" />
          </button>
        )}

        {displayImages.length > 1 && (
          <button
            type="button"
            onClick={handleNextImage}
            aria-label="Next Image"
            className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/80 hover:bg-black/95 border border-white/20 text-white hover:text-emerald-400 hover:border-emerald-500/50 flex items-center justify-center transition-colors duration-200 active:scale-90 cursor-pointer"
          >
            <ChevronRight size={16} strokeWidth={1.5} className="rtl:rotate-180" />
          </button>
        )}
      </div>

      {/* Mini Thumbnails Row */}
      {displayImages.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 pt-0.5">
          {displayImages.map((imgUrl, idx) => {
            const isActive = safeIndex === idx;
            return (
              <button
                type="button"
                key={`${imgUrl}-${idx}`}
                onClick={() => setActiveImageIndex(idx)}
                aria-label={`View image ${idx + 1}`}
                className={`relative flex-1 min-w-[3.4375rem] max-w-[7.5rem] aspect-[16/10] rounded-lg overflow-hidden border transition-colors duration-150 cursor-pointer bg-zinc-100/80 dark:bg-black/50 p-0.5 ${
                  isActive
                    ? 'border-emerald-500 ring-1 ring-emerald-500/40'
                    : 'border-border/60 hover:border-foreground/40 opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={imgUrl}
                  alt={`${title} thumbnail ${idx + 1}`}
                  width={120}
                  height={75}
                  className="w-full h-full object-contain"
                  loading="lazy"
                  decoding="async"
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Modal */}
      {isLightboxOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsLightboxOpen(false)}
              className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 md:p-8 select-none"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsLightboxOpen(false);
                }}
                className="fixed top-5 right-5 sm:top-6 sm:right-6 z-50 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 border border-white/20 text-white flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95"
                aria-label="Close Preview"
              >
                <X size={20} strokeWidth={1.5} />
              </button>

              {displayImages.length > 1 && (
                <button
                  type="button"
                  onClick={handlePrevImage}
                  className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-50 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/10 hover:bg-white/25 border border-white/20 text-white flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95"
                  aria-label="Previous Image"
                >
                  <ChevronLeft size={22} strokeWidth={1.5} className="rtl:rotate-180" />
                </button>
              )}

              {displayImages.length > 1 && (
                <button
                  type="button"
                  onClick={handleNextImage}
                  className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-50 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/10 hover:bg-white/25 border border-white/20 text-white flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95"
                  aria-label="Next Image"
                >
                  <ChevronRight size={22} strokeWidth={1.5} className="rtl:rotate-180" />
                </button>
              )}

              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.94, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-[95vw] max-h-[88vh] flex items-center justify-center"
              >
                <img
                  src={currentImage}
                  alt={`${title} fullscreen preview`}
                  width={1440}
                  height={900}
                  decoding="async"
                  className="max-w-[95vw] max-h-[86vh] object-contain rounded-lg border border-white/15"
                />
                {displayImages.length > 1 && (
                  <div className="absolute -bottom-7 left-1/2 -translate-x-1/2 text-white/70 font-mono text-xs tracking-widest uppercase">
                    {safeIndex + 1} / {displayImages.length}
                  </div>
                )}
              </motion.div>
            </motion.div>
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
