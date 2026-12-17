import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { ArrowLeft, Code2, ExternalLink } from 'lucide-react';
import api from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { buttonVariants, cn } from '../components/ui/Button';
import { ProjectMediaGallery } from '../components/projects/ProjectMediaGallery';
import { CaseStudyHighlights } from '../components/projects/CaseStudyHighlights';
import { getLocalizedProjectFields } from '../utils/projectCaseStudy';
import type { PortfolioSettings, ProjectData } from '../types/portfolio';

/* ─── Skeleton Matching Projects.tsx Container & Card ────────────── */
const CaseStudySkeleton = () => (
  <div className="w-full bg-transparent min-h-screen animate-pulse" aria-busy="true">
    <section className="pt-24 sm:pt-28 md:pt-32 pb-8 sm:pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-5 sm:mb-6">
          <div className="h-9.5 sm:h-10 w-40 rounded-xl bg-card/50 dark:bg-white/[0.04] border border-border/50" />
        </div>
        <div className="border-b border-border/40 pb-6 sm:pb-8 space-y-3">
          <div className="h-10 sm:h-12 w-2/3 max-w-xl rounded-lg bg-card/50 dark:bg-white/[0.04]" />
          <div className="h-5 w-1/2 max-w-md rounded bg-card/40 dark:bg-white/[0.03]" />
        </div>
      </div>
    </section>
    <section className="pb-24 sm:pb-32 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="h-[27.5rem] rounded-2xl sm:rounded-3xl bg-card/40 dark:bg-white/[0.02] border border-border/50" />
      </div>
    </section>
  </div>
);

export const ProjectDetail = () => {
  const { slug } = useParams<{ slug: string }>();
  const { t, currentLang } = useLanguage();
  const isAr = currentLang === 'ar';
  const isMobile = useIsMobile();

  const [project, setProject] = useState<ProjectData | null>(null);
  const [settings, setSettings] = useState<PortfolioSettings | null>(() => {
    try {
      const cached = localStorage.getItem('portfolio_settings');
      return cached ? (JSON.parse(cached) as PortfolioSettings) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [fetchError, setFetchError] = useState(false);

  const loadProject = useCallback(() => {
    if (!slug) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotFound(false);
    setFetchError(false);

    api
      .get<{ success: boolean; data: ProjectData }>(`/projects/${encodeURIComponent(slug)}`)
      .then((res) => {
        const data = res.data?.data;
        if (!data || data.isPublished === false) {
          setNotFound(true);
          setProject(null);
          return;
        }
        setProject(data);
      })
      .catch((err) => {
        if (err?.response?.status === 404) {
          setNotFound(true);
        } else {
          setFetchError(true);
        }
      })
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    loadProject();

    api
      .get('/settings')
      .then((res) => {
        if (res.data?.data) {
          setSettings(res.data.data);
          try {
            localStorage.setItem('portfolio_settings', JSON.stringify(res.data.data));
          } catch {
            // ignore storage quota errors
          }
        }
      })
      .catch(() => {});
  }, [loadProject]);

  if (loading) {
    return <CaseStudySkeleton />;
  }

  if (fetchError) {
    return (
      <div className="w-full bg-transparent min-h-screen">
        <section className="pt-24 sm:pt-28 md:pt-32 pb-24 sm:pb-32 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto">
            <div className="mb-5 sm:mb-6">
              <Link
                to="/projects"
                className={cn(
                  buttonVariants({ variant: 'secondary', size: 'sm' }),
                  'font-mono uppercase tracking-wider gap-2 px-3.5 py-2 text-xs sm:text-[0.8125rem] rounded-xl'
                )}
              >
                <ArrowLeft
                  size={14}
                  strokeWidth={1.5}
                  className="transition-transform duration-200 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5 rtl:rotate-180 text-muted-foreground group-hover:text-foreground"
                />
                <span>{isAr ? 'العودة للمشاريع' : 'Back to Projects'}</span>
              </Link>
            </div>
            <div className="py-20 px-4 text-center border border-dashed border-border/70 rounded-2xl sm:rounded-3xl bg-card/60 md:bg-card/30 md:backdrop-blur-md space-y-4">
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                {isAr ? 'تعذر تحميل دراسة الحالة' : 'Unable to load case study'}
              </h1>
              <p className="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                {isAr
                  ? 'قد يكون الخادم قيد الاستيقاظ حالياً. يرجى المحاولة مرة أخرى.'
                  : 'The server may be waking up. Please try again in a moment.'}
              </p>
              <button
                type="button"
                onClick={loadProject}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {isAr ? 'إعادة المحاولة' : 'Retry'}
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (notFound || !project) {
    return (
      <div className="w-full bg-transparent min-h-screen">
        <section className="pt-24 sm:pt-28 md:pt-32 pb-24 sm:pb-32 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto">
            <div className="mb-5 sm:mb-6">
              <Link
                to="/projects"
                className={cn(
                  buttonVariants({ variant: 'secondary', size: 'sm' }),
                  'font-mono uppercase tracking-wider gap-2 px-3.5 py-2 text-xs sm:text-[0.8125rem] rounded-xl'
                )}
              >
                <ArrowLeft
                  size={14}
                  strokeWidth={1.5}
                  className="transition-transform duration-200 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5 rtl:rotate-180 text-muted-foreground group-hover:text-foreground"
                />
                <span>{isAr ? 'العودة للمشاريع' : 'Back to Projects'}</span>
              </Link>
            </div>
            <div className="py-20 px-4 text-center border border-dashed border-border/70 rounded-2xl sm:rounded-3xl bg-card/60 md:bg-card/30 md:backdrop-blur-md space-y-3">
              <span className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted-foreground">
                404 // CASE STUDY
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {isAr ? 'المشروع غير موجود' : 'Project Not Found'}
              </h1>
              <p className="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                {isAr
                  ? 'لم يتم العثور على دراسة الحالة المطلوبة أو قد تم نقلها.'
                  : 'The requested engineering case study could not be found.'}
              </p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const fields = getLocalizedProjectFields(project, isAr);
  const siteName = settings?.name || 'AUBI';
  const canonicalUrl = `https://aubi.dev/projects/${project.slug}`;
  const formattedNumber =
    typeof project.order === 'number' && project.order > 0
      ? String(project.order).padStart(2, '0')
      : null;

  const headerSubtitle = [
    fields.category,
    project.year,
    isAr ? 'دراسة حالة هندسية' : 'Engineering Case Study',
  ]
    .filter(Boolean)
    .join(' • ');

  const heroHeaderInner = (
    <div>
      {/* Back to Projects Button */}
      <div className="mb-5 sm:mb-6">
        <Link
          to="/projects"
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'sm' }),
            'font-mono uppercase tracking-wider gap-2 px-3.5 py-2 text-xs sm:text-[0.8125rem] rounded-xl'
          )}
        >
          <ArrowLeft
            size={14}
            strokeWidth={1.5}
            className="transition-transform duration-200 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5 rtl:rotate-180 text-muted-foreground group-hover:text-foreground"
          />
          <span>{isAr ? 'العودة للمشاريع' : 'Back to Projects'}</span>
        </Link>
      </div>

      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 sm:gap-6 border-b border-border/40 pb-6 sm:pb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.15] text-foreground mb-2">
            {fields.title}
          </h1>
          <p className="text-base md:text-lg text-muted-foreground max-w-2xl leading-relaxed">
            {headerSubtitle}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full bg-transparent min-h-screen">
      <Helmet>
        <title>{fields.title} | {siteName}</title>
        <meta name="description" content={fields.description} />
        <link rel="canonical" href={canonicalUrl} />
      </Helmet>

      {/* Hero Header (Exact clone of Projects.tsx spacing & alignment) */}
      <section className="pt-24 sm:pt-28 md:pt-32 pb-8 sm:pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          {isMobile ? (
            heroHeaderInner
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              {heroHeaderInner}
            </motion.div>
          )}
        </div>
      </section>

      {/* Case Study Content (Exact clone of Projects.tsx max-w-7xl container & 2-col card) */}
      <section className="pb-24 sm:pb-32 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-8 sm:space-y-10 md:space-y-12">
          <article
            style={{ contain: 'layout style' }}
            className="relative rounded-2xl sm:rounded-3xl border border-zinc-200/90 dark:border-white/[0.08] bg-white/98 dark:bg-zinc-900/95 md:bg-white/95 md:dark:bg-zinc-900/60 md:backdrop-blur-xl p-5 sm:p-7 md:p-8 shadow-md md:shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_20px_-4px_rgba(0,0,0,0.06)] dark:shadow-lg md:dark:shadow-[0_1px_0_0_rgba(255,255,255,0.05)_inset,0_16px_32px_-12px_rgba(0,0,0,0.4)] transition-colors duration-200 hover:border-zinc-300 dark:hover:border-white/[0.18]"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* ════ LEFT COLUMN: OVERVIEW, ROLE, TECH STACK & LINKS ════ */}
              <div className="lg:col-span-6 flex flex-col justify-between order-2 lg:order-1 space-y-4 sm:space-y-5">
                <div>
                  {/* 1. Number + Category & Year Strip */}
                  {(formattedNumber || fields.category || project.year) && (
                    <div className="flex items-baseline gap-2.5 sm:gap-3 mb-1 sm:mb-1.5">
                      {formattedNumber && (
                        <span className="text-xl sm:text-2xl lg:text-[2rem] font-black font-sans tracking-tight text-foreground dark:text-white leading-none select-none">
                          {formattedNumber}
                        </span>
                      )}
                      {(fields.category || project.year) && (
                        <span className="text-[0.625rem] sm:text-[0.6875rem] font-mono font-bold uppercase tracking-wider text-muted-foreground/80 dark:text-zinc-400">
                          {fields.category ? fields.category : ''}
                          {fields.category && project.year ? ' • ' : ''}
                          {project.year ? <span dir="ltr">{project.year}</span> : null}
                        </span>
                      )}
                    </div>
                  )}

                  {/* 2. Project Title */}
                  <h2 className="text-xl sm:text-2xl lg:text-[1.65rem] font-bold tracking-tight text-foreground dark:text-white mb-3 leading-snug">
                    {fields.title}
                  </h2>

                  {/* 3. Overview & Role */}
                  <div className="space-y-2 mb-4">
                    <h3 className="text-[0.6875rem] sm:text-xs font-mono font-bold uppercase tracking-widest text-foreground dark:text-zinc-100">
                      {isAr ? 'نظرة عامة والدور الهندسي' : 'Overview & Role'}
                    </h3>
                    <p className="text-xs sm:text-[0.84375rem] lg:text-sm text-muted-foreground dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
                      {fields.description}
                    </p>
                    {fields.role && (
                      <p className="text-xs sm:text-[0.8125rem] font-medium text-foreground dark:text-zinc-200 pt-1">
                        <span className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted-foreground">
                          {isAr ? 'الدور: ' : 'Role: '}
                        </span>
                        {fields.role}
                      </p>
                    )}
                  </div>

                  {/* 4. Architecture & Tech Stack */}
                  {project.technologies && project.technologies.length > 0 && (
                    <div className="space-y-2 mb-4 pt-3 border-t border-border/50 dark:border-white/[0.06]">
                      <h3 className="text-[0.6875rem] sm:text-xs font-mono font-bold uppercase tracking-widest text-foreground dark:text-zinc-100">
                        {isAr ? 'المعمارية والتقنيات المستخدمة' : 'Architecture & Tech Stack'}
                      </h3>
                      <div className="flex flex-wrap gap-1.5 sm:gap-2">
                        {project.technologies.map((tech) => (
                          <span
                            key={tech.id || tech.name}
                            className="px-2.5 py-1 rounded-md text-[0.6875rem] sm:text-xs font-mono font-medium border border-border/80 bg-card/60 dark:bg-white/[0.04] text-foreground/90 hover:border-zinc-300 dark:hover:border-white/[0.18] hover:text-foreground dark:hover:text-white transition-colors"
                          >
                            {tech.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 5. Action Links (Live Demo & Source Code) */}
                {(fields.liveUrl || fields.githubUrl) && (
                  <div className="pt-2 sm:pt-3">
                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                      {fields.liveUrl && (
                        <a
                          href={fields.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={cn(
                            buttonVariants({ variant: 'primary', size: 'default' }),
                            'flex-1 sm:flex-initial h-10 px-4 sm:px-5 rounded-xl text-xs sm:text-[0.8125rem] tracking-wide'
                          )}
                        >
                          <span>{isAr ? 'معاينة حية' : t('projects.liveDemo', 'Live Demo')}</span>
                          <ExternalLink size={15} strokeWidth={1.5} />
                        </a>
                      )}

                      {fields.githubUrl && (
                        <a
                          href={fields.githubUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={cn(
                            buttonVariants({ variant: 'secondary', size: 'default' }),
                            'flex-1 sm:flex-initial h-10 px-4 sm:px-5 rounded-xl text-xs sm:text-[0.8125rem] tracking-wide'
                          )}
                        >
                          <Code2 size={15} strokeWidth={1.5} />
                          <span>{isAr ? 'الكود المصدري' : t('projects.sourceCode', 'Source Code')}</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* ════ RIGHT COLUMN: INTERACTIVE MEDIA SHOWCASE WITH SLIDER ════ */}
              <div className="lg:col-span-6 order-1 lg:order-2">
                <ProjectMediaGallery title={fields.title} images={project.images} priority />
              </div>
            </div>
          </article>

          {/* Engineering Case Study Breakdown (Exclusively on /projects/:slug) */}
          {fields.hasHighlights && (
            <div className="rounded-2xl sm:rounded-3xl border border-zinc-200/90 dark:border-white/[0.08] bg-white/98 dark:bg-zinc-900/95 md:bg-white/95 md:dark:bg-zinc-900/60 md:backdrop-blur-xl p-5 sm:p-7 md:p-8 shadow-md md:shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_20px_-4px_rgba(0,0,0,0.06)] dark:shadow-lg md:dark:shadow-[0_1px_0_0_rgba(255,255,255,0.05)_inset,0_16px_32px_-12px_rgba(0,0,0,0.4)]">
              <CaseStudyHighlights fields={fields} isAr={isAr} />
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default ProjectDetail;
