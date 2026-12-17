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

const CaseStudySkeleton = () => (
  <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 sm:pt-32 pb-24 space-y-8 animate-pulse" aria-busy="true">
    <div className="h-9 w-40 rounded-xl bg-card/50 dark:bg-white/[0.04] border border-border/50" />
    <div className="space-y-4">
      <div className="h-4 w-48 rounded bg-card/50 dark:bg-white/[0.04]" />
      <div className="h-12 w-3/4 rounded-lg bg-card/50 dark:bg-white/[0.04]" />
    </div>
    <div className="aspect-[16/9] rounded-2xl bg-card/40 dark:bg-white/[0.03] border border-border/50" />
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 h-48 rounded-2xl bg-card/40 dark:bg-white/[0.03] border border-border/50" />
      <div className="lg:col-span-4 h-48 rounded-2xl bg-card/40 dark:bg-white/[0.03] border border-border/50" />
    </div>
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
    return (
      <div className="w-full min-h-screen bg-transparent">
        <CaseStudySkeleton />
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="w-full min-h-[75vh] flex items-center justify-center px-4 pt-24">
        <div className="max-w-md w-full text-center rounded-2xl border border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-900/60 p-8 space-y-4">
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            {isAr ? 'تعذر تحميل دراسة الحالة' : 'Unable to load case study'}
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {isAr
              ? 'قد يكون الخادم قيد الاستيقاظ حالياً. يرجى المحاولة مرة أخرى.'
              : 'The server may be waking up. Please try again in a moment.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={loadProject}
              className={buttonVariants({ variant: 'primary', size: 'sm' })}
            >
              {isAr ? 'إعادة المحاولة' : 'Retry'}
            </button>
            <Link to="/projects" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              <ArrowLeft size={14} strokeWidth={1.5} className="rtl:rotate-180" />
              <span>{isAr ? 'العودة للمشاريع' : 'Back to Projects'}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !project) {
    return (
      <div className="w-full min-h-[75vh] flex items-center justify-center px-4 pt-24">
        <div className="max-w-md w-full text-center rounded-2xl border border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-900/60 p-8 space-y-4">
          <span className="font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500">
            404 // CASE STUDY
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isAr ? 'المشروع غير موجود' : 'Project Not Found'}
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {isAr
              ? 'لم يتم العثور على دراسة الحالة المطلوبة أو قد تم نقلها.'
              : 'The requested engineering case study could not be found.'}
          </p>
          <div className="pt-2">
            <Link to="/projects" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              <ArrowLeft size={14} strokeWidth={1.5} className="rtl:rotate-180" />
              <span>{isAr ? 'العودة إلى جميع المشاريع' : 'Back to Projects'}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const fields = getLocalizedProjectFields(project, isAr);
  const siteName = settings?.name || 'AUBI';
  const canonicalUrl = `https://aubi.dev/projects/${project.slug}`;

  const headerContent = (
    <header className="space-y-5 border-b border-border/50 dark:border-white/[0.07] pb-8">
      <div>
        <Link
          to="/projects"
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'sm' }),
            'font-mono uppercase tracking-wider gap-2 px-3.5 py-2 text-xs rounded-xl'
          )}
        >
          <ArrowLeft
            size={14}
            strokeWidth={1.5}
            className="rtl:rotate-180 text-muted-foreground group-hover:text-foreground"
          />
          <span>{isAr ? 'العودة للمشاريع' : 'Back to Projects'}</span>
        </Link>
      </div>

      <div className="space-y-3">
        {(fields.category || project.year) && (
          <p className="font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            {fields.category}
            {fields.category && project.year ? ' • ' : ''}
            {project.year ? <span dir="ltr">{project.year}</span> : null}
          </p>
        )}
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.12] text-zinc-950 dark:text-zinc-50">
          {fields.title}
        </h1>
      </div>

      {(fields.liveUrl || fields.githubUrl) && (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {fields.liveUrl && (
            <a
              href={fields.liveUrl}
              target="_blank"
              rel="noreferrer"
              className={cn(
                buttonVariants({ variant: 'primary', size: 'default' }),
                'h-10 px-5 rounded-xl text-xs sm:text-[0.8125rem] tracking-wide'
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
                'h-10 px-5 rounded-xl text-xs sm:text-[0.8125rem] tracking-wide'
              )}
            >
              <Code2 size={15} strokeWidth={1.5} />
              <span>{isAr ? 'الكود المصدري' : t('projects.sourceCode', 'Source Code')}</span>
            </a>
          )}
        </div>
      )}
    </header>
  );

  return (
    <article className="w-full min-h-screen bg-transparent">
      <Helmet>
        <title>{fields.title} | {siteName}</title>
        <meta name="description" content={fields.description} />
        <link rel="canonical" href={canonicalUrl} />
      </Helmet>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 sm:pt-28 md:pt-32 pb-24 sm:pb-32 space-y-10 sm:space-y-12">
        {isMobile ? (
          headerContent
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            {headerContent}
          </motion.div>
        )}

        {/* Media Gallery */}
        <ProjectMediaGallery title={fields.title} images={project.images} priority />

        {/* Section 1: Overview & Role */}
        <section
          aria-label={isAr ? 'نظرة عامة والدور الهندسي' : 'Overview & Role'}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
        >
          <div className="lg:col-span-8 rounded-2xl border border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-900/60 p-6 sm:p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.05)_inset,0_16px_32px_-12px_rgba(0,0,0,0.4)] space-y-3">
            <h2 className="font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              {isAr ? 'نظرة عامة على المشروع' : 'Overview & Role'}
            </h2>
            <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
              {fields.description}
            </p>
          </div>

          <aside className="lg:col-span-4 rounded-2xl border border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-900/60 p-6 sm:p-7 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.05)_inset,0_16px_32px_-12px_rgba(0,0,0,0.4)] space-y-5">
            {fields.role && (
              <div className="space-y-1.5">
                <span className="block font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  {isAr ? 'الدور والمسؤوليات' : t('projects.role', 'Role & Responsibilities')}
                </span>
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 leading-relaxed">
                  {fields.role}
                </p>
              </div>
            )}

            {fields.category && (
              <div className={fields.role ? 'pt-4 border-t border-border/50 dark:border-white/[0.06] space-y-1' : 'space-y-1'}>
                <span className="block font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  {isAr ? 'التصنيف' : 'Domain'}
                </span>
                <p className="text-sm text-zinc-800 dark:text-zinc-200">{fields.category}</p>
              </div>
            )}

            {project.year && (
              <div className="pt-4 border-t border-border/50 dark:border-white/[0.06] space-y-1">
                <span className="block font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  {isAr ? 'السنة' : 'Timeline'}
                </span>
                <p className="text-sm font-mono text-zinc-800 dark:text-zinc-200" dir="ltr">
                  {project.year}
                </p>
              </div>
            )}
          </aside>
        </section>

        {/* Section 2: Architecture & Tech Stack */}
        {project.technologies && project.technologies.length > 0 && (
          <section
            aria-label={isAr ? 'المعمارية والتقنيات المستخدمة' : 'Architecture & Tech Stack'}
            className="rounded-2xl border border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-900/60 p-6 sm:p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.05)_inset,0_16px_32px_-12px_rgba(0,0,0,0.4)] space-y-4"
          >
            <h2 className="font-mono text-[0.6875rem] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              {isAr ? 'المعمارية والتقنيات المستخدمة' : 'Architecture & Tech Stack'}
            </h2>
            <div className="flex flex-wrap gap-2">
              {project.technologies.map((tech) => (
                <span
                  key={tech.id || tech.name}
                  className="px-3 py-1.5 rounded-md text-xs font-mono font-medium border border-zinc-200/90 dark:border-white/[0.08] bg-zinc-50 dark:bg-white/[0.03] text-zinc-800 dark:text-zinc-200"
                >
                  {tech.name}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Section 3: Key Engineering Highlights / Challenges (Conditionally rendered when CMS fields exist) */}
        {fields.hasHighlights && (
          <div className="rounded-2xl border border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-900/60 p-6 sm:p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.05)_inset,0_16px_32px_-12px_rgba(0,0,0,0.4)]">
            <CaseStudyHighlights fields={fields} isAr={isAr} />
          </div>
        )}

        {/* Section 4: Links */}
        <footer className="pt-6 border-t border-border/50 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-4">
          <Link
            to="/projects"
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'default' }),
              'h-10 px-5 rounded-xl text-xs sm:text-[0.8125rem] tracking-wide'
            )}
          >
            <ArrowLeft size={15} strokeWidth={1.5} className="rtl:rotate-180" />
            <span>{isAr ? 'العودة لجميع المشاريع' : 'Back to Projects'}</span>
          </Link>

          {(fields.liveUrl || fields.githubUrl) && (
            <div className="flex flex-wrap items-center gap-3">
              {fields.liveUrl && (
                <a
                  href={fields.liveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    buttonVariants({ variant: 'primary', size: 'default' }),
                    'h-10 px-5 rounded-xl text-xs sm:text-[0.8125rem] tracking-wide'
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
                    'h-10 px-5 rounded-xl text-xs sm:text-[0.8125rem] tracking-wide'
                  )}
                >
                  <Code2 size={15} strokeWidth={1.5} />
                  <span>{isAr ? 'الكود المصدري' : t('projects.sourceCode', 'Source Code')}</span>
                </a>
              )}
            </div>
          )}
        </footer>
      </div>
    </article>
  );
};

export default ProjectDetail;
