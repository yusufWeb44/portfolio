import type { LocalizedProjectFields } from '../../utils/projectCaseStudy';

interface CaseStudyHighlightsProps {
  fields: Pick<
    LocalizedProjectFields,
    'challenge' | 'solution' | 'features' | 'results' | 'hasHighlights'
  >;
  isAr: boolean;
  compact?: boolean;
}

/**
 * Conditionally renders engineering challenge, architectural solution, highlights, and impact blocks.
 */
export const CaseStudyHighlights = ({
  fields,
  isAr,
  compact = false,
}: CaseStudyHighlightsProps) => {
  if (!fields.hasHighlights) return null;

  const { challenge, solution, features, results } = fields;

  return (
    <section
      aria-label={isAr ? 'أبرز التفاصيل والتحديات الهندسية' : 'Key Engineering Highlights & Challenges'}
      className={compact ? 'pt-3.5 border-t border-border/50 dark:border-white/[0.06] space-y-3' : 'space-y-6'}
    >
      <h2
        className={
          compact
            ? 'text-[0.6875rem] sm:text-xs font-mono font-bold uppercase tracking-widest text-foreground dark:text-zinc-100'
            : 'text-xs font-mono font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400'
        }
      >
        {isAr ? 'أبرز التفاصيل والتحديات الهندسية' : 'Key Engineering Highlights / Challenges'}
      </h2>

      <div className={compact ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
        {challenge && (
          <div className="rounded-xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50/70 dark:bg-zinc-900/50 p-4">
            <h3 className="font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500 dark:text-zinc-400 mb-1.5">
              {isAr ? 'التحدي الهندسي' : 'Challenge'}
            </h3>
            <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
              {challenge}
            </p>
          </div>
        )}

        {solution && (
          <div className="rounded-xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50/70 dark:bg-zinc-900/50 p-4">
            <h3 className="font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500 dark:text-zinc-400 mb-1.5">
              {isAr ? 'الحل المعماري' : 'Architectural Solution'}
            </h3>
            <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
              {solution}
            </p>
          </div>
        )}

        {features.length > 0 && (
          <div className="rounded-xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50/70 dark:bg-zinc-900/50 p-4">
            <h3 className="font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500 dark:text-zinc-400 mb-2">
              {isAr ? 'القدرات والمزايا التقنية' : 'Engineering Highlights'}
            </h3>
            <ul className="space-y-1.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed list-disc list-inside">
              {features.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {results.length > 0 && (
          <div className="rounded-xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50/70 dark:bg-zinc-900/50 p-4">
            <h3 className="font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500 dark:text-zinc-400 mb-2">
              {isAr ? 'النتائج والأثر التقني' : 'Impact & Outcomes'}
            </h3>
            <ul className="space-y-1.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed list-disc list-inside">
              {results.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
};
