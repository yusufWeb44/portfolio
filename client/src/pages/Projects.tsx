import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet-async';
import { useLocation, Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Code2, ExternalLink } from 'lucide-react';
import api from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';
import { buttonVariants, cn } from '../components/ui/Button';
import { useIsMobile } from '../hooks/useIsMobile';
import { ProjectMediaGallery } from '../components/projects/ProjectMediaGallery';
import { CaseStudyHighlights } from '../components/projects/CaseStudyHighlights';
import { getLocalizedProjectFields } from '../utils/projectCaseStudy';
import type { PortfolioSettings, ProjectData } from '../types/portfolio';

/* ─── Single Project Case Study Card (Stacked Vertically) ────── */
const ProjectShowcaseItem = ({
  project,
  index,
}: {
  project: ProjectData;
  index: number;
}) => {
  const { t, currentLang } = useLanguage();
  const isAr = currentLang === 'ar';

  const fields = getLocalizedProjectFields(project, isAr);
  const formattedNumber = String(index + 1).padStart(2, '0');

  return (
    <article
      id={project.slug}
      style={{ contain: 'layout style' }}
      className="scroll-mt-28 relative rounded-2xl sm:rounded-3xl border border-zinc-200/90 dark:border-white/[0.08] bg-white/98 dark:bg-zinc-900/95 md:bg-white/95 md:dark:bg-zinc-900/60 md:backdrop-blur-xl p-5 sm:p-7 md:p-8 shadow-md md:shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_20px_-4px_rgba(0,0,0,0.06)] dark:shadow-lg md:dark:shadow-[0_1px_0_0_rgba(255,255,255,0.05)_inset,0_16px_32px_-12px_rgba(0,0,0,0.4)] transition-colors duration-200 hover:border-zinc-300 dark:hover:border-white/[0.18]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* ════ LEFT COLUMN: ENGINEERING CASE STUDY DETAILS ════ */}
        <div className="lg:col-span-6 flex flex-col justify-between order-2 lg:order-1 space-y-4 sm:space-y-5">
          <div>
            {/* 1. Number + Category & Year Strip */}
            <div className="flex items-baseline gap-2.5 sm:gap-3 mb-1 sm:mb-1.5">
              <span className="text-xl sm:text-2xl lg:text-[2rem] font-black font-sans tracking-tight text-foreground dark:text-white leading-none select-none">
                {formattedNumber}
              </span>
              {(fields.category || project.year) && (
                <span className="text-[0.625rem] sm:text-[0.6875rem] font-mono font-bold uppercase tracking-wider text-muted-foreground/80 dark:text-zinc-400">
                  {fields.category ? fields.category : ''}
                  {project.year ? ` • ${project.year}` : ''}
                </span>
              )}
            </div>

            {/* 2. Project Title */}
            <h2 className="text-xl sm:text-2xl lg:text-[1.65rem] font-bold tracking-tight text-foreground dark:text-white mb-3 leading-snug">
              <Link
                to={`/projects/${project.slug}`}
                className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
              >
                {fields.title}
              </Link>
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

            {/* 5. Key Engineering Highlights / Challenges (Only rendered when fields exist) */}
            <CaseStudyHighlights fields={fields} isAr={isAr} compact />
          </div>

          {/* 6. Links */}
          <div className="pt-2 sm:pt-3">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
              <Link
                to={`/projects/${project.slug}`}
                className={cn(
                  buttonVariants({ variant: fields.liveUrl ? 'secondary' : 'primary', size: 'default' }),
                  'flex-1 sm:flex-initial h-10 px-4 sm:px-5 rounded-xl text-xs sm:text-[0.8125rem] tracking-wide'
                )}
              >
                <span>{isAr ? 'دراسة الحالة' : 'Case Study'}</span>
                <ArrowUpRight size={15} strokeWidth={1.5} className="rtl:-rotate-90" />
              </Link>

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
        </div>

        {/* ════ RIGHT COLUMN: INTERACTIVE MEDIA SHOWCASE WITH SLIDER ════ */}
        <div className="lg:col-span-6 order-1 lg:order-2">
          <ProjectMediaGallery
            title={fields.title}
            images={project.images}
            priority={index === 0}
          />
        </div>
      </div>
    </article>
  );
};

/* ─── Skeleton Loader ────────────────────────────────────────────── */
const SkeletonProjects = () => (
  <div className="space-y-8 sm:space-y-12 animate-pulse">
    {[1, 2].map((i) => (
      <div
        key={i}
        className="h-[27.5rem] rounded-2xl sm:rounded-3xl bg-card/40 dark:bg-white/[0.02] border border-border/50"
      />
    ))}
  </div>
);

/* ═══════════════════════════════════════════════════════════════════
   MAIN PROJECTS PAGE (ALL PROJECTS STACKED VERTICALLY)
   ═══════════════════════════════════════════════════════════════════ */
const Projects = () => {
  const { t, currentLang } = useLanguage();
  const isAr = currentLang === 'ar';
  const isMobile = useIsMobile();
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [settings, setSettings] = useState<PortfolioSettings | null>(() => {
    try {
      const cached = localStorage.getItem('portfolio_settings');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const location = useLocation();

  const loadProjects = () => {
    setLoading(true);
    setFetchError(false);
    api
      .get('/projects?public=true')
      .then((res) => {
        setProjects(res.data.data || []);
      })
      .catch(() => {
        setFetchError(true);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadProjects();

    api
      .get('/settings')
      .then((res) => {
        if (res.data?.data) {
          setSettings(res.data.data);
          try {
            localStorage.setItem('portfolio_settings', JSON.stringify(res.data.data));
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  // Handle hash scrolling if url contains #slug
  useEffect(() => {
    if (!loading && location.hash) {
      const targetId = location.hash.replace('#', '');
      setTimeout(() => {
        const element = document.getElementById(targetId);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 150);
    }
  }, [loading, location.hash]);

  const pageTitle = isAr
    ? (settings?.projectsTitleAr || t('projects.title', 'المشاريع المنفذة'))
    : (settings?.projectsTitle || t('projects.title', 'Featured Projects'));

  const pageSubtitle = isAr
    ? (settings?.projectsSubtitleAr || t('projects.subtitle', 'مجموعة مختارة من التطبيقات ومنصات SaaS والأنظمة الرقمية المطورة وفق أعلى معايير الجودة والأداء.'))
    : (settings?.projectsSubtitle || t('projects.subtitle', 'A curated selection of production web applications, custom CRM platforms, and full-stack software architectures built for performance and measurable business impact.'));

  return (
    <div className="w-full bg-transparent min-h-screen">
      <Helmet>
        <title>{pageTitle} | {settings?.name || 'Portfolio'}</title>
        <meta name="description" content={pageSubtitle} />
      </Helmet>

      {/* Hero Header */}
      <section className="pt-24 sm:pt-28 md:pt-32 pb-8 sm:pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          {isMobile ? (
            <div>
              <div className="mb-5 sm:mb-6">
                <Link
                  to="/"
                  className={cn(
                    buttonVariants({ variant: 'secondary', size: 'sm' }),
                    "font-mono uppercase tracking-wider gap-2 px-3.5 py-2 text-xs sm:text-[0.8125rem] rounded-xl"
                  )}
                >
                  <ArrowLeft size={14} strokeWidth={1.5} className="transition-transform duration-200 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5 rtl:rotate-180 text-muted-foreground group-hover:text-foreground" />
                  <span>{isAr ? 'العودة للرئيسية' : 'Back to Portfolio'}</span>
                </Link>
              </div>

              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 sm:gap-6 border-b border-border/40 pb-6 sm:pb-8">
                <div>
                  <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.15] text-foreground mb-2">
                    {pageTitle}
                  </h1>
                  <p className="text-base md:text-lg text-muted-foreground max-w-2xl leading-relaxed">
                    {pageSubtitle}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Back to Portfolio Button */}
              <div className="mb-5 sm:mb-6">
                <Link
                  to="/"
                  className={cn(
                    buttonVariants({ variant: 'secondary', size: 'sm' }),
                    "font-mono uppercase tracking-wider gap-2 px-3.5 py-2 text-xs sm:text-[0.8125rem] rounded-xl"
                  )}
                >
                  <ArrowLeft size={14} strokeWidth={1.5} className="transition-transform duration-200 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5 rtl:rotate-180 text-muted-foreground group-hover:text-foreground" />
                  <span>{isAr ? 'العودة للرئيسية' : 'Back to Portfolio'}</span>
                </Link>
              </div>

              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 sm:gap-6 border-b border-border/40 pb-6 sm:pb-8">
                <div>
                  <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.15] text-foreground mb-2">
                    {pageTitle}
                  </h1>
                  <p className="text-base md:text-lg text-muted-foreground max-w-2xl leading-relaxed">
                    {pageSubtitle}
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </section>

      {/* Projects Showcase Stack (Rendered Under Each Other) */}
      <section className="pb-24 sm:pb-32 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          {loading ? (
            <SkeletonProjects />
          ) : projects.length === 0 && fetchError ? (
            <div className="py-20 px-4 text-center border border-dashed border-border/70 rounded-2xl sm:rounded-3xl bg-card/60 md:bg-card/30 md:backdrop-blur-md space-y-4">
              <p className="text-lg font-bold tracking-tight">
                {isAr ? 'تعذر تحميل المشاريع حالياً. قد يكون الخادم قيد الاستيقاظ.' : 'Unable to load projects right now. The server may be waking up.'}
              </p>
              <button
                type="button"
                onClick={loadProjects}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {isAr ? 'إعادة المحاولة' : 'Retry'}
              </button>
            </div>
          ) : projects.length === 0 ? (
            <div className="py-20 text-center border border-dashed border-border/70 rounded-2xl sm:rounded-3xl bg-card/60 md:bg-card/30 md:backdrop-blur-md">
              <p className="text-xl font-bold tracking-tight mb-2">{t('projects.noProjects', 'No projects published yet.')}</p>
            </div>
          ) : (
            <div className="space-y-8 sm:space-y-10 md:space-y-12">
              {projects.map((project, index) => (
                <ProjectShowcaseItem
                  key={project.id}
                  project={project}
                  index={index}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default Projects;