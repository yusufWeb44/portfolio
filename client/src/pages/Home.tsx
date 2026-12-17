import { motion } from 'framer-motion';
import {
  Mail,
  Globe,
  MapPin,
  ArrowUpRight,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  GithubIcon,
  LinkedinIcon,
  InstagramIcon,
  FacebookIcon,
  TwitterXIcon,
  WhatsappIcon,
  TelegramIcon,
} from '../components/ui/BrandIcons';
import { useEffect, useState, useMemo, startTransition } from 'react';
import api from '../services/api';
import { resolveImageUrl } from '../utils/mediaUrl';
import MinimalistHero from '../components/sections/MinimalistHero';
import AboutSection from '../components/sections/AboutSection';
import HowItWorks from '../components/sections/HowItWorks';
import ProjectsSection from '../components/sections/ProjectsSection';
import SkillsSection from '../components/sections/SkillsSection';
import ExperienceTimeline, { type ExperienceItem } from '../components/sections/ExperienceTimeline';
import CertificatesCarousel, { type CertificateItem } from '../components/sections/CertificatesCarousel';
import { ServiceCarousel } from '../components/sections/ServicesSection';
import { FAQ } from '../components/sections/FaqSection';
import ReviewsSection, { type ReviewItem } from '../components/sections/ReviewsSection';
import SEO from '../components/common/SEO';
import { useLanguage } from '../contexts/LanguageContext';
import { useIsMobile } from '../hooks/useIsMobile';

import { buttonVariants, cn } from '../components/ui/Button';
import { SocialButton } from '../components/ui/SocialButton';
import { SplitText, BlurText, FadeContent, SpotlightCard } from '../components/react-bits';
import type { PortfolioSettings, ServiceData, SocialLinkData, FaqRawItem } from '../types/portfolio';

const FadeIn = ({
  children,
  delay = 0,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) => (
  <FadeContent
    delay={delay}
    blur={false}
    distance={18}
    className={className}
  >
    {children}
  </FadeContent>
);

const Home = () => {
  const { t, currentLang } = useLanguage();
  const isMobile = useIsMobile();
  /* ─── State ──────────────────────────────────────────────────────── */
  const [settings, setSettings] = useState<PortfolioSettings | null>(() => {
    try {
      const cached = localStorage.getItem('portfolio_settings');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [experiences, setExperiences] = useState<ExperienceItem[]>(() => {
    try {
      const cached = localStorage.getItem('portfolio_experiences');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [certificates, setCertificates] = useState<CertificateItem[]>(() => {
    try {
      const cached = localStorage.getItem('portfolio_certificates');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [services, setServices] = useState<ServiceData[]>(() => {
    try {
      const cached = localStorage.getItem('portfolio_services');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [socialLinks, setSocialLinks] = useState<SocialLinkData[]>(() => {
    try {
      const cached = localStorage.getItem('portfolio_social_links');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [rawFaqs, setRawFaqs] = useState<FaqRawItem[]>(() => {
    try {
      const cached = localStorage.getItem('portfolio_faqs');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [reviews, setReviews] = useState<ReviewItem[]>(() => {
    try {
      const cached = localStorage.getItem('portfolio_reviews');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [isLoadingData, setIsLoadingData] = useState<boolean>(
    () => experiences.length === 0 || services.length === 0
  );
  const [expLoadError, setExpLoadError] = useState(false);
  const [servLoadError, setServLoadError] = useState(false);

  /* ─── Data Fetching ─────────────────────────────────────────────── */
  const fetchAll = async () => {
    try {
      setExpLoadError(false);
      setServLoadError(false);
      const [settRes, expRes, certRes, servRes, socialRes, faqRes, revRes] = await Promise.allSettled([
        api.get('/settings'),
        api.get('/experience'),
        api.get('/certificates'),
        api.get('/services'),
        api.get('/social-links'),
        api.get('/faqs'),
        api.get('/reviews'),
      ]);

      if (settRes.status === 'fulfilled' && settRes.value.data?.data) {
        const settData = settRes.value.data.data;
        setSettings(settData);
        try {
          localStorage.setItem('portfolio_settings', JSON.stringify(settData));
        } catch { }
      }

      // Below-the-fold data — defer with startTransition to avoid blocking paint.
      // Preserve cached localStorage data if a request fails during Render cold start.
      startTransition(() => {
        if (expRes.status === 'fulfilled') {
          const expData = expRes.value.data.data || [];
          setExperiences(expData);
          try { localStorage.setItem('portfolio_experiences', JSON.stringify(expData)); } catch { }
        } else {
          setExpLoadError(true);
        }

        if (certRes.status === 'fulfilled') {
          const certData = certRes.value.data.data || [];
          setCertificates(certData);
          try { localStorage.setItem('portfolio_certificates', JSON.stringify(certData)); } catch { }
        }

        if (servRes.status === 'fulfilled') {
          const servData = (servRes.value.data.data || []).filter((s: ServiceData) => s.isEnabled);
          setServices(servData);
          try { localStorage.setItem('portfolio_services', JSON.stringify(servData)); } catch { }
        } else {
          setServLoadError(true);
        }

        if (socialRes.status === 'fulfilled') {
          const socialData = socialRes.value.data.data || [];
          setSocialLinks(socialData);
          try {
            localStorage.setItem('portfolio_social_links', JSON.stringify(socialData));
          } catch { }
        }

        if (faqRes.status === 'fulfilled') {
          const fetchedFaqs = faqRes.value.data.data;
          if (Array.isArray(fetchedFaqs)) {
            const valid = (fetchedFaqs as FaqRawItem[]).filter((f) => f.isEnabled !== false);
            setRawFaqs(valid);
            try { localStorage.setItem('portfolio_faqs', JSON.stringify(valid)); } catch { }
          }
        }

        if (revRes.status === 'fulfilled') {
          const revData = revRes.value.data.data || [];
          setReviews(revData);
          try { localStorage.setItem('portfolio_reviews', JSON.stringify(revData)); } catch { }
        }
      });
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    fetchAll();

    const handleSettingsUpdated = () => {
      api.get('/settings').then(res => {
        if (res.data?.data) {
          setSettings(res.data.data);
          try {
            localStorage.setItem('portfolio_settings', JSON.stringify(res.data.data));
          } catch { }
        }
      }).catch(() => { });
    };

    window.addEventListener('portfolio_settings_updated', handleSettingsUpdated);
    return () => window.removeEventListener('portfolio_settings_updated', handleSettingsUpdated);
  }, []);

  const isAr = currentLang === 'ar';

  /* ─── Dynamic Bilingual FAQs ─────────────────────────────────────── */
  const { faqCategories, faqDataMap } = useMemo(() => {
    const categoryNamesEn: Record<string, string> = {
      services: 'Services & Scope',
      process: 'Process & Timeline',
      tech: 'Tech Stack',
      collab: 'Working Together',
    };
    const categoryNamesAr: Record<string, string> = {
      services: 'الخدمات ونطاق العمل',
      process: 'منهجية وسير العمل',
      tech: 'التقنيات المستخدمة',
      collab: 'التعاون والبدء',
    };

    const cats: Record<string, string> = {
      services: isAr ? categoryNamesAr.services : categoryNamesEn.services,
      process: isAr ? categoryNamesAr.process : categoryNamesEn.process,
      tech: isAr ? categoryNamesAr.tech : categoryNamesEn.tech,
      collab: isAr ? categoryNamesAr.collab : categoryNamesEn.collab,
    };
    const map: Record<string, Array<{ question: string; answer: string }>> = {
      services: [],
      process: [],
      tech: [],
      collab: [],
    };

    const itemsToProcess = rawFaqs || [];

    itemsToProcess.forEach((item: FaqRawItem) => {
      const catKey = item.category || 'services';
      if (!cats[catKey]) {
        cats[catKey] = isAr
          ? (item.categoryAr || categoryNamesAr[catKey] || catKey)
          : (categoryNamesEn[catKey] || (catKey.charAt(0).toUpperCase() + catKey.slice(1)));
      }
      if (!map[catKey]) map[catKey] = [];
      map[catKey].push({
        question: isAr ? (item.questionAr || item.question) : item.question,
        answer: isAr ? (item.answerAr || item.answer) : item.answer,
      });
    });

    return { faqCategories: cats, faqDataMap: map };
  }, [rawFaqs, isAr]);

  /* ─── Social Icon Map ────────────────────────────────────────────── */
  const getSocialIcon = (platform: string) => {
    const p = platform.toLowerCase();
    if (p === 'github') return <GithubIcon size={18} />;
    if (p === 'linkedin') return <LinkedinIcon size={18} />;
    if (p === 'instagram') return <InstagramIcon size={18} />;
    if (p === 'facebook') return <FacebookIcon size={18} />;
    if (p === 'twitter' || p === 'x') return <TwitterXIcon size={18} />;
    if (p === 'whatsapp') return <WhatsappIcon size={18} />;
    if (p === 'telegram') return <TelegramIcon size={18} />;
    if (p === 'email') return <Mail size={18} />;
    return <Globe size={18} />;
  };

  const resolveField = (key: string, arSetting?: string, enSetting?: string, fallback?: string) => {
    if (isAr) {
      if (arSetting && arSetting.trim() !== '') return arSetting;
      const trans = t(key, '');
      if (trans && trans !== key && trans !== '') return trans;
      return fallback || '';
    }
    if (enSetting && enSetting.trim() !== '') return enSetting;
    const trans = t(key, '');
    if (trans && trans !== key && trans !== '') return trans;
    return fallback || '';
  };

  const name = isAr ? (settings?.nameAr || 'يوسف الأيوبي') : (settings?.name || 'Yusuf Ayoubi');

  const bio = resolveField(
    'hero.bio',
    settings?.bioAr,
    settings?.bio,
    ""
  );

  const heroText = resolveField(
    'hero.headline',
    settings?.heroTextAr,
    settings?.heroText,
    'End-to-End Web Development & Software Engineering'
  );

  const email = settings?.email || '';
  const location = isAr
    ? (settings?.locationAr || settings?.location || '')
    : (settings?.location || '');

  const ctaText = resolveField(
    'hero.cta',
    settings?.ctaTextAr,
    settings?.ctaText,
    'See My Work'
  );

  const githubUrl = socialLinks.find(s => s.platform.toLowerCase() === 'github')?.url;
  const linkedinUrl = socialLinks.find(s => s.platform.toLowerCase() === 'linkedin')?.url;
  const instagramUrl = socialLinks.find(s => s.platform.toLowerCase() === 'instagram')?.url;
  const facebookUrl = socialLinks.find(s => s.platform.toLowerCase() === 'facebook')?.url;

  const typewriterWords = useMemo(() => {
    const source = isAr ? settings?.typewriterWordsAr : settings?.typewriterWords;
    if (Array.isArray(source) && source.length > 0) return source;
    if (typeof source === 'string' && source.trim()) {
      try {
        const parsed = JSON.parse(source);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {
        const split = source.split(',').map(s => s.trim()).filter(Boolean);
        if (split.length > 0) return split;
      }
    }
    return isAr
      ? ['مطور تطبيقات ويب', 'مهندس برمجيات', 'تصميم وتطوير واجهات', 'حلول رقمية متكاملة']
      : ['Full Stack Developer', 'Software Engineer', 'Frontend Specialist', 'Creative Technologist'];
  }, [isAr, settings?.typewriterWordsAr, settings?.typewriterWords]);

  const heroStats = useMemo(() => {
    const source = isAr ? settings?.heroStatsAr : settings?.heroStats;
    if (source) {
      try {
        const parsed = typeof source === 'string' ? JSON.parse(source) : source;
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch { }
    }
    return isAr
      ? [
          { value: '+4', label: 'سنوات خبرة' },
          { value: '+25', label: 'مشروع منجز' },
          { value: '+15', label: 'عميل سعيد' },
          { value: '100%', label: 'التزام بالمواعيد' },
        ]
      : [
          { value: '+4', label: 'Years Experience' },
          { value: '+25', label: 'Projects Completed' },
          { value: '+15', label: 'Satisfied Clients' },
          { value: '100%', label: 'Commitment' },
        ];
  }, [isAr, settings?.heroStatsAr, settings?.heroStats]);

  // Memoized Hero image to match initial HTML <link rel="preload"> exactly
  const heroImageSrc = useMemo(() => {
    const resolved = resolveImageUrl(settings?.profilePhoto);
    if (!resolved || resolved.includes('image-1789681613514')) return '/portfolio_photo.webp';
    return resolved;
  }, [settings?.profilePhoto]);

  const heroHoverImageSrc = useMemo(() => {
    const resolved = resolveImageUrl(settings?.profilePhotoHover);
    return resolved || undefined;
  }, [settings?.profilePhotoHover]);

  return (
    <div className="w-full bg-transparent">
      <SEO
        pageKey="home"
        title={`${name} | Software Developer & Engineer`}
        description={bio}
      />

      {/* ═══════════════════════════════════════════════════════════════
          SECTION 0: HERO (MinimalistHero)
      ═══════════════════════════════════════════════════════════════ */}
      <section id="hero" className="scroll-mt-24">
        <MinimalistHero
          headline={heroText}
          bioText={bio}
          ctaText={ctaText}
          ctaHref="#projects"
          imageSrc={heroImageSrc}
          hoverImageSrc={heroHoverImageSrc}
          githubUrl={githubUrl}
          linkedinUrl={linkedinUrl}
          instagramUrl={instagramUrl}
          facebookUrl={facebookUrl}
          typewriterWords={typewriterWords}
          stats={heroStats}
        />
      </section>

      {/* ═══════════════════════════════════════════════════════════════
          SECTION 1: ABOUT
      ═══════════════════════════════════════════════════════════════ */}
      <AboutSection />

      {/* ═══════════════════════════════════════════════════════════════
          SECTION 1.5: HOW I WORK
      ═══════════════════════════════════════════════════════════════ */}
      <HowItWorks />

      {/* ═══════════════════════════════════════════════════════════════
          SECTION 2: PROJECTS (Horizontal Scroll Carousel)
      ═══════════════════════════════════════════════════════════════ */}
      <ProjectsSection />

      {/* ═══════════════════════════════════════════════════════════════
          SECTION 3: SKILLS (Horizontal Marquee Pills)
      ═══════════════════════════════════════════════════════════════ */}
      <SkillsSection />

      {/* ═══════════════════════════════════════════════════════════════
          SECTION 4: EXPERIENCE (Vertical Animated Timeline & Certificates)
      ═══════════════════════════════════════════════════════════════ */}
      <section id="experience" className="scroll-mt-24 py-12 sm:py-14 md:py-16 lg:py-20 relative z-10 overflow-x-clip" style={{ contain: 'layout style' }}>
        <div className="max-w-7xl mx-auto space-y-8 sm:space-y-10 px-4 sm:px-6 lg:px-8 mb-6 sm:mb-8">
          {isMobile ? (
            <div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground leading-[1.15] mb-3 sm:mb-4">
                {resolveField('experience.title', settings?.experienceTitleAr, settings?.experienceTitle, 'Experience.')}
              </h2>
              <div className="max-w-2xl">
                <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                  {resolveField('experience.subtitle', settings?.experienceSubtitleAr, settings?.experienceSubtitle, 'An interactive roadmap of academic foundations, professional roles, and specialized technical credentials.')}
                </p>
              </div>
            </div>
          ) : (
            <FadeIn>
              <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground leading-[1.15] mb-3 sm:mb-4">
                <SplitText
                  text={resolveField('experience.title', settings?.experienceTitleAr, settings?.experienceTitle, 'Experience.')}
                  delay={35}
                  duration={0.45}
                />
              </h2>
              <div className="max-w-2xl">
                <BlurText
                  text={resolveField('experience.subtitle', settings?.experienceSubtitleAr, settings?.experienceSubtitle, 'An interactive roadmap of academic foundations, professional roles, and specialized technical credentials.')}
                  delay={20}
                  className="text-base md:text-lg text-muted-foreground leading-relaxed"
                />
              </div>
            </FadeIn>
          )}

          {/* Vertical Timeline with Scroll Effects */}
          {experiences.length > 0 ? (
            <ExperienceTimeline experiences={experiences} />
          ) : isLoadingData ? (
            <div className="space-y-4 animate-pulse" aria-busy="true">
              {[0, 1].map((idx) => (
                <div key={idx} className="h-36 rounded-xl bg-card/40 dark:bg-white/[0.03] border border-border/50" />
              ))}
            </div>
          ) : expLoadError ? (
            <div className="py-14 px-4 text-center border border-dashed border-border/70 rounded-xl bg-card/30 backdrop-blur-md space-y-3">
              <p className="text-muted-foreground">
                {isAr ? 'تعذر تحميل مسار الخبرات حالياً. قد يكون الخادم قيد التشغيل.' : 'Unable to load experience timeline right now. The server may be waking up.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsLoadingData(true);
                  fetchAll();
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold border border-border bg-card hover:bg-muted transition-colors cursor-pointer"
              >
                {isAr ? 'إعادة المحاولة' : 'Retry'}
              </button>
            </div>
          ) : (
            <div className="py-14 text-center border border-dashed border-border/70 rounded-xl bg-card/30 backdrop-blur-md">
              <p className="text-muted-foreground">{isAr ? 'يتم تحديث مسار الخبرات حالياً.' : 'Experience timeline is being updated.'}</p>
            </div>
          )}
        </div>

        {/* Full-width seamless Certificates Carousel */}
        {certificates.length > 0 && (
          <CertificatesCarousel
            certificates={certificates}
            title={resolveField(
              'certificates.title',
              settings?.certificatesTitleAr,
              settings?.certificatesTitle,
              isAr ? 'الشهادات والمؤهلات' : 'CERTIFICATES'
            )}
            subtitle={resolveField(
              'certificates.subtitle',
              settings?.certificatesSubtitleAr,
              settings?.certificatesSubtitle,
              isAr
                ? 'مؤهلات وشهادات معتمدة توثق الكفاءة التقنية والإنجازات الأكاديمية.'
                : 'Recognized industry credentials, academic achievements, and verified technical licenses.'
            )}
          />
        )}
      </section>

      {/* ═══════════════════════════════════════════════════════════════
          SECTION 5: SERVICES (Scroll-Driven Mandatory Horizontal Scroll)
      ═══════════════════════════════════════════════════════════════ */}
      <section id="services" className="scroll-mt-20 relative w-full">
        {services.length === 0 && isLoadingData ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-6 animate-pulse" aria-busy="true">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-[21.25rem] rounded-2xl bg-card/40 dark:bg-white/[0.03] border border-border/50" />
            ))}
          </div>
        ) : services.length === 0 && servLoadError ? (
          <div className="max-w-7xl mx-auto py-14 px-4 sm:px-6 lg:px-8 text-center border border-dashed border-border/70 rounded-xl bg-card/30 backdrop-blur-md space-y-3">
            <p className="text-muted-foreground">
              {isAr ? 'تعذر تحميل الخدمات حالياً. قد يكون الخادم قيد التشغيل.' : 'Unable to load services right now. The server may be waking up.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setIsLoadingData(true);
                fetchAll();
              }}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold border border-border bg-card hover:bg-muted transition-colors cursor-pointer"
            >
              {isAr ? 'إعادة المحاولة' : 'Retry'}
            </button>
          </div>
        ) : services.length === 0 ? (
          <div className="max-w-7xl mx-auto py-14 px-4 sm:px-6 lg:px-8 text-center border border-dashed border-border/70 rounded-xl bg-card/30 backdrop-blur-md">
            <p className="text-muted-foreground">{isAr ? 'يتم تحديث الخدمات حالياً.' : 'Services are being updated.'}</p>
          </div>
        ) : (
          <ServiceCarousel
            header={
              isMobile ? (
                <div>
                  <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-foreground leading-tight mb-1 sm:mb-1.5">
                    {resolveField(
                      'services.title',
                      settings?.servicesTitleAr,
                      settings?.servicesTitle,
                      isAr ? 'ما الذي أقدمه لك.' : 'What I Deliver.'
                    )}
                  </h2>
                  <div className="max-w-2xl">
                    <p className="text-base md:text-lg text-muted-foreground leading-relaxed line-clamp-2">
                      {resolveField(
                        'services.subtitle',
                        settings?.servicesSubtitleAr,
                        settings?.servicesSubtitle,
                        isAr
                          ? 'خدمات تطوير برمجيات متكاملة تساعدك على الإطلاق بسرعة، وتفادي الديون التقنية، والتوسع بثقة.'
                          : 'End-to-end software development services tailored to help you launch faster, eliminate technical debt, and scale reliably.'
                      )}
                    </p>
                  </div>
                </div>
              ) : (
                <FadeIn>
                  <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-foreground leading-tight mb-1 sm:mb-1.5">
                    <SplitText
                      key={`services-title-${isAr ? 'ar' : 'en'}`}
                      text={resolveField(
                        'services.title',
                        settings?.servicesTitleAr,
                        settings?.servicesTitle,
                        isAr ? 'ما الذي أقدمه لك.' : 'What I Deliver.'
                      )}
                      delay={35}
                      duration={0.45}
                    />
                  </h2>
                  <div className="max-w-2xl">
                    <BlurText
                      key={`services-subtitle-${isAr ? 'ar' : 'en'}`}
                      text={resolveField(
                        'services.subtitle',
                        settings?.servicesSubtitleAr,
                        settings?.servicesSubtitle,
                        isAr
                          ? 'خدمات تطوير برمجيات متكاملة تساعدك على الإطلاق بسرعة، وتفادي الديون التقنية، والتوسع بثقة.'
                          : 'End-to-end software development services tailored to help you launch faster, eliminate technical debt, and scale reliably.'
                      )}
                      animateBy="block"
                      delay={20}
                      className="text-base md:text-lg text-muted-foreground leading-relaxed line-clamp-2"
                    />
                  </div>
                </FadeIn>
              )
            }
            services={services.map((service, i) => ({
              id: service.id,
              number: String(i + 1).padStart(2, '0'),
              title: isAr ? (service.titleAr || service.title) : service.title,
              description: isAr ? (service.descriptionAr || service.description) : service.description,
            }))}
            whatsappBaseUrl={
              settings?.whatsappNumber
                ? `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}`
                : socialLinks.find(s => s.platform.toLowerCase() === 'whatsapp')?.url
            }
          />
        )}
      </section>

      {/* ═══════════════════════════════════════════════════════════════
          SECTION 6: FAQ
      ═══════════════════════════════════════════════════════════════ */}
      {rawFaqs.length > 0 && (
        <FAQ
          id="faq"
          title={resolveField('faq.title', settings?.faqTitleAr, settings?.faqTitle, 'Common Questions.')}
          subtitle={resolveField(
            'faq.subtitle',
            settings?.faqSubtitleAr,
            settings?.faqSubtitle,
            isAr
              ? 'إجابات واضحة ومباشرة عن أكثر الأسئلة شيوعاً حول آليات العمل، والتعاقد، والتنفيذ.'
              : 'Clear and direct answers to the most common questions about workflow, collaboration, and execution.'
          )}
          categories={faqCategories}
          faqData={faqDataMap}
        />
      )}

      {/* ═══════════════════════════════════════════════════════════════
          SECTION 6.5: REVIEWS / TESTIMONIALS
      ═══════════════════════════════════════════════════════════════ */}
      {reviews.length > 0 && (
        <ReviewsSection
          reviews={reviews}
          badge={resolveField(
            'reviews.badge',
            settings?.reviewsBadgeAr,
            settings?.reviewsBadge,
            isAr ? 'آراء العملاء والشركاء' : 'CLIENT ENDORSEMENTS'
          )}
          title={resolveField(
            'reviews.title',
            settings?.reviewsTitleAr,
            settings?.reviewsTitle,
            isAr ? 'ماذا يقول العملاء والشركاء.' : 'What Clients & Partners Say.'
          )}
          subtitle={resolveField(
            'reviews.subtitle',
            settings?.reviewsSubtitleAr,
            settings?.reviewsSubtitle,
            isAr
              ? 'شهادات وتجارب حقيقية من مؤسسين وقادة تقنيين تشرفت بالتعاون معهم في بناء وإطلاق مشاريعهم الرقمية.'
              : 'Authentic feedback and endorsements from founders, engineering leads, and product teams I have collaborated with.'
          )}
        />
      )}

      {/* ═══════════════════════════════════════════════════════════════
          SECTION 7: CONTACT
      ═══════════════════════════════════════════════════════════════ */}
      {(() => {
        const contactCard = (
          <SpotlightCard
            spotlightColor="rgba(0, 0, 0, 0.02)"
            darkSpotlightColor="rgba(255, 255, 255, 0.007)"
            size={420}
            darkSize={580}
            className={cn(
              "group relative overflow-hidden rounded-2xl sm:rounded-3xl p-6 sm:p-10",
              isMobile
                ? "bg-white dark:bg-zinc-900 md:bg-white/95 md:dark:bg-zinc-900/60 md:backdrop-blur-xl"
                : "bg-white/98 dark:bg-zinc-900/95 md:bg-white/95 md:dark:bg-zinc-900/60 md:backdrop-blur-xl",
              "border border-zinc-200/90 dark:border-white/[0.08]",
              "shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_20px_-4px_rgba(0,0,0,0.06)] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.05)_inset,0_16px_32px_-12px_rgba(0,0,0,0.4)]",
              "hover:border-zinc-300 dark:hover:border-white/[0.18] transition-colors duration-200"
            )}
          >
            <div className="relative z-10 flex flex-col items-center text-center">
              {/* 1. Headline */}
              <h2 className="text-2xl sm:text-4xl md:text-[2.25rem] font-extrabold tracking-tight leading-[1.18] text-foreground">
                {resolveField(
                  'contact.headline',
                  settings?.contactTitleAr,
                  settings?.contactTitle,
                  isAr ? 'لديك فكرة أو مشروع؟' : 'Have an idea?'
                )}
              </h2>

              {/* 2. Subtitle */}
              <p className="mt-3.5 text-xs sm:text-sm md:text-[0.90625rem] text-slate-600 dark:text-zinc-300 leading-relaxed max-w-md mx-auto">
                {resolveField(
                  'contact.subtitle',
                  settings?.contactSubtitleAr,
                  settings?.contactSubtitle,
                  isAr
                    ? 'سواء كنت بحاجة إلى تطبيق ويب متكامل، أو واجهة برمجية مخصصة، أو لوحة تحكم حديثة، أو تطبيق هاتف — أنا جاهز لتحويل رؤيتك إلى واقع.'
                    : "Whether you need a full-stack application, a custom API, a modern dashboard, or a mobile app — I'm ready to bring your vision to life."
                )}
              </p>

              {/* 3. Action Buttons */}
              <div className="mt-7 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 w-full sm:w-auto">
                <a
                  href={
                    (() => {
                      const msg = encodeURIComponent(
                        isAr
                          ? 'السلام عليكم ورحمة الله وبركاته، أود التواصل معك لمناقشة متطلبات مشروع برمجي جديد وبحث إمكانية التعاون الفني والمهني.'
                          : 'Hello Yousef, I would like to get in touch to discuss the technical requirements and architecture for an upcoming software project and explore collaboration opportunities.'
                      );
                      const baseWa = settings?.whatsappNumber
                        ? `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}`
                        : (socialLinks.find(s => s.platform.toLowerCase() === 'whatsapp')?.url || '');
                      return baseWa ? `${baseWa}${baseWa.includes('?') ? '&' : '?'}text=${msg}` : `mailto:${email}`;
                    })()
                  }
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    buttonVariants({ variant: 'primary', size: 'default' }),
                    "w-full max-w-[13.75rem] sm:max-w-none sm:w-auto shadow-sm hover:shadow-[0_8px_20px_rgba(16,185,129,0.22)]"
                  )}
                >
                  <WhatsappIcon size={16} />
                  <span>{t('contact.chatWhatsapp', isAr ? 'تواصل عبر واتساب' : 'Chat on WhatsApp')}</span>
                </a>

                <a
                  href={
                    (() => {
                      const subject = encodeURIComponent(
                        isAr
                          ? 'استفسار بخصوص مشروع برمجي جديد'
                          : 'Inquiry Regarding New Software Engineering Project'
                      );
                      const body = encodeURIComponent(
                        isAr
                          ? 'السلام عليكم ورحمة الله وبركاته،\n\nأود التواصل معك لمناقشة متطلبات مشروع برمجي جديد وبحث إمكانية التعاون الفني والجدول الزمني لتنفيذه.\n\nمع فائق التقدير والاحترام،'
                          : 'Hello Yousef,\n\nI would like to get in touch to discuss the technical requirements, architecture, and timeline for an upcoming software project.\n\nBest regards,'
                      );
                      return `mailto:${email}?subject=${subject}&body=${body}`;
                    })()
                  }
                  className={cn(
                    buttonVariants({ variant: 'secondary', size: 'default' }),
                    "w-full max-w-[13.75rem] sm:max-w-none sm:w-auto bg-slate-50 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.09]",
                    "border-slate-200/90 dark:border-white/15 hover:border-slate-300 dark:hover:border-white/25",
                    "!text-foreground hover:!text-foreground dark:hover:!text-foreground",
                    "[&_svg]:!text-foreground [&_span]:!text-foreground",
                    "hover:shadow-xs transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
                  )}
                >
                  <Mail size={16} strokeWidth={1.5} className="!text-foreground" />
                  <span className="!text-foreground">{t('contact.sendEmail', isAr ? 'إرسال بريد إلكتروني' : 'Send an Email')}</span>
                </a>

                <Link
                  to="/contact"
                  className={cn(
                    buttonVariants({ variant: 'secondary', size: 'default' }),
                    "w-full max-w-[13.75rem] sm:max-w-none sm:w-auto bg-slate-50 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.09]",
                    "border-slate-200/90 dark:border-white/15 hover:border-slate-300 dark:hover:border-white/25",
                    "!text-foreground hover:!text-foreground dark:hover:!text-foreground",
                    "[&_svg]:!text-foreground [&_span]:!text-foreground",
                    "hover:shadow-xs transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
                  )}
                >
                  <span className="!text-foreground">{isAr ? 'أرسل طلب مشروع' : 'Send a Project Inquiry'}</span>
                  <ArrowUpRight size={15} strokeWidth={1.5} className="!text-foreground rtl:-rotate-90" />
                </Link>
              </div>

              {/* 4. Location Row */}
              {location && (
                <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground select-none font-medium">
                  <MapPin size={13} className="text-emerald-500 shrink-0" strokeWidth={1.5} />
                  <span>{location}</span>
                </div>
              )}

              {/* 5. Hairline Gradient Divider */}
              {socialLinks.length > 0 && (
                <div className="w-full my-6 flex items-center justify-center" aria-hidden="true">
                  <div className="h-px w-full max-w-[15rem] bg-gradient-to-r from-transparent via-slate-200 dark:via-white/10 to-transparent" />
                </div>
              )}

              {/* 6. Social Links */}
              {socialLinks.length > 0 && (
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <span className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted-foreground select-none">
                    {t('contact.findMe', isAr ? 'أو تابعنا على:' : 'Find me on:')}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap justify-center">
                    {socialLinks.map(link => (
                      <SocialButton
                        key={link.platform}
                        href={link.url}
                        label={link.platform}
                        icon={getSocialIcon(link.platform)}
                        size="sm"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </SpotlightCard>
        );

        return (
          <section
            id="contact"
            className="scroll-mt-24 relative overflow-hidden bg-transparent text-foreground py-12 sm:py-14 md:py-16 lg:py-20 px-4 sm:px-6 lg:px-8 transform-gpu"
            style={{ contain: 'paint layout', transform: 'translateZ(0)' }}
          >
            <div className="relative z-10 max-w-[38.75rem] mx-auto w-full">
              {isMobile ? (
                <div className="w-full">{contactCard}</div>
              ) : (
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
                >
                  {contactCard}
                </motion.div>
              )}
            </div>
          </section>
        );
      })()}

    </div>
  );
};

export default Home;
