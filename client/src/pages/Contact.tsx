import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Helmet } from 'react-helmet-async';
import { Mail, MapPin, Loader2, Send, CheckCircle, ArrowUpRight, Copy, Check } from 'lucide-react';
import { z } from 'zod';
import api from '../services/api';
import { Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { Button } from '../components/ui/Button';
import { useLanguage } from '../contexts/LanguageContext';
import { useCopyText } from '../hooks/useCopyText';

const INQUIRY_OPTIONS = [
  { tag: 'Freelance / SaaS Project', labelEn: 'Freelance / SaaS Project', labelAr: 'مشروع حر / SaaS' },
  { tag: 'Full-Time Role', labelEn: 'Full-Time Role', labelAr: 'وظيفة بدوام كامل' },
  { tag: 'Technical Consultation', labelEn: 'Technical Consultation', labelAr: 'استشارة تقنية' },
  { tag: 'General', labelEn: 'General', labelAr: 'استفسار عام' },
] as const;

interface Settings {
  name?: string;
  nameAr?: string;
  email?: string;
  location?: string;
  locationAr?: string;
  availability?: string;
  availabilityAr?: string;
}

// Client-side XSS mitigation helper (strips markup tags & script protocols)
const sanitizeClientText = (val: string): string => {
  return val
    .replace(/[<>]/g, '')
    .replace(/javascript:/gi, '')
    .replace(/vbscript:/gi, '')
    .trim();
};

const Contact = () => {
  const { t, currentLang } = useLanguage();
  const isAr = currentLang === 'ar';
  const { copied: emailCopied, copyText: copyEmail } = useCopyText();

  const [inquiryType, setInquiryType] = useState<string>('');

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    content: '',
    hp_company: '', // Honeypot: must stay empty
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [mountedAt] = useState(() => Date.now());

  // Zod Client-Side Hardened Schema
  const contactFormSchema = z.object({
    name: z
      .string()
      .trim()
      .min(2, isAr ? 'الاسم يجب أن يكون حرفين على الأقل' : 'Name must be at least 2 characters')
      .max(80, isAr ? 'الاسم لا يمكن أن يتجاوز 80 حرفاً' : 'Name cannot exceed 80 characters'),
    email: z
      .string()
      .trim()
      .email(isAr ? 'يرجى إدخال بريد إلكتروني صحيح' : 'Please enter a valid email address')
      .max(255, isAr ? 'البريد الإلكتروني طويل جداً' : 'Email is too long'),
    subject: z
      .string()
      .trim()
      .min(3, isAr ? 'الموضوع يجب أن يكون 3 أحرف على الأقل' : 'Subject must be at least 3 characters')
      .max(150, isAr ? 'الموضوع لا يمكن أن يتجاوز 150 حرفاً' : 'Subject cannot exceed 150 characters'),
    content: z
      .string()
      .trim()
      .min(10, isAr ? 'الرسالة يجب أن تكون 10 أحرف على الأقل' : 'Message must be at least 10 characters')
      .max(3000, isAr ? 'الرسالة لا يمكن أن تتجاوز 3000 حرف' : 'Message cannot exceed 3000 characters'),
    hp_company: z.string().max(0).optional(),
  });

  useEffect(() => {
    api.get('/settings').then(res => setSettings(res.data.data)).catch(() => {});
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    // 1. Silent Honeypot Detection (Traps automated scrapers without alerting spam bot)
    if (formData.hp_company) {
      setSuccess(true);
      setFormData({ name: '', email: '', subject: '', content: '', hp_company: '' });
      return;
    }

    // 2. Strict Zod Client-Side Validation
    const validation = contactFormSchema.safeParse(formData);
    if (!validation.success) {
      const errors: Record<string, string> = {};
      validation.error.issues.forEach(err => {
        const key = err.path[0]?.toString();
        if (key) {
          errors[key] = err.message;
        }
      });
      setFieldErrors(errors);
      return;
    }

    // 3. Sanitized & Secure Payload Dispatch
    setLoading(true);
    try {
      const cleanSubject = sanitizeClientText(formData.subject);
      const prefixedSubject = inquiryType
        ? `[${inquiryType}] ${cleanSubject}`.slice(0, 150)
        : cleanSubject;

      const sanitizedPayload = {
        name: sanitizeClientText(formData.name),
        email: formData.email.trim().toLowerCase(),
        subject: prefixedSubject,
        content: sanitizeClientText(formData.content),
        hp_company: formData.hp_company,
        clientTimestamp: mountedAt,
      };

      await api.post('/messages', sanitizedPayload);
      setSuccess(true);
      setInquiryType('');
      setFormData({ name: '', email: '', subject: '', content: '', hp_company: '' });
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(apiErr.response?.data?.message || t('contact.errorDefault', 'Something went wrong. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const email = settings?.email || 'hello@example.com';
  const location = isAr && settings?.locationAr ? settings.locationAr : (settings?.location || t('common.remote', 'Remote'));
  const availability = isAr && settings?.availabilityAr ? settings.availabilityAr : (settings?.availability || t('hero.availability', 'Available for work'));
  const displayName = isAr && settings?.nameAr ? settings.nameAr : (settings?.name ? settings.name.split(' ')[0] : 'Yusuf');

  return (
    <div className="w-full overflow-x-hidden bg-transparent min-h-screen">
      <Helmet>
        <title>{t('nav.contact', 'Contact')} | {displayName}</title>
        <meta name="description" content="Get in touch for new projects and opportunities." />
      </Helmet>

      {/* ── SPLIT LAYOUT ─────────────────────────────────── */}
      <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2">

        {/* Left — bold statement */}
        <motion.div
          className="bg-transparent text-foreground flex flex-col justify-between px-5 sm:px-8 md:px-12 lg:px-16 pt-20 sm:pt-24 lg:pt-28 pb-10 lg:pb-16 min-w-0 w-full lg:min-h-screen lg:border-e lg:border-border/50 dark:lg:border-white/[0.06]"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="min-w-0 w-full">
            <h1
              className={`text-[2.25rem] sm:text-5xl md:text-6xl lg:text-7xl font-bold text-foreground mb-5 sm:mb-8 ${
                isAr
                  ? 'leading-[1.4] tracking-normal'
                  : 'leading-[1.05] tracking-tighter text-balance'
              }`}
            >
              {t('contact.directStatement', "Let's build something great together.")}
            </h1>
            <p className="text-muted-foreground text-base sm:text-lg leading-relaxed max-w-md">
              {t('contact.statementDesc', "Whether it's a new project, a full-time opportunity, or just a conversation — I'm open to it.")}
            </p>
          </div>

          {/* Contact info */}
          <div className="space-y-5 sm:space-y-6 mt-8 sm:mt-12 min-w-0 w-full">
            <div className="flex items-center gap-2.5 sm:gap-3 w-full min-w-0">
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
                        ? 'السلام عليكم ورحمة الله وبركاته،\n\nأود التواصل معك لمناقشة متطلبات مشروع برمجي جديد وبحث إمكانية التعاون الفني والجدول الزمني المقترح لتنفيذه.\n\nمع فائق التقدير والاحترام،'
                        : 'Hello Yousef,\n\nI would like to get in touch to discuss the technical requirements, architecture, and timeline for an upcoming software project.\n\nBest regards,'
                    );
                    return `mailto:${email}?subject=${subject}&body=${body}`;
                  })()
                }
                className="group flex flex-1 min-w-0 items-center gap-3 sm:gap-4 text-foreground hover:text-foreground/75 transition-colors"
              >
                <div className="w-10 h-10 shrink-0 rounded-full border border-border/80 dark:border-white/15 bg-card/50 dark:bg-white/[0.03] flex items-center justify-center group-hover:border-foreground/30 dark:group-hover:border-white/30 transition-colors">
                  <Mail size={16} strokeWidth={1.5} />
                </div>
                <div className="flex-1 min-w-0 overflow-hidden">
                  <p className="text-xs text-muted-foreground font-medium mb-0.5">{t('contact.sendEmail', 'Email')}</p>
                  <p className="font-semibold text-sm truncate" dir="ltr">{email}</p>
                </div>
                <ArrowUpRight size={14} strokeWidth={1.5} className="shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100 group-hover:text-foreground transition-opacity rtl:-rotate-90" />
              </a>
              <button
                type="button"
                onClick={() => copyEmail(email)}
                aria-label={isAr ? 'نسخ البريد الإلكتروني' : 'Copy email address'}
                className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border/80 dark:border-white/15 bg-card/60 dark:bg-white/[0.04] hover:border-foreground/30 dark:hover:border-white/30 text-xs font-mono text-foreground/80 hover:text-foreground transition-all duration-200 active:scale-[0.98] cursor-pointer"
              >
                {emailCopied ? (
                  <>
                    <Check size={13} strokeWidth={1.5} className="text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-400">{isAr ? 'تم النسخ!' : 'Copied!'}</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} strokeWidth={1.5} />
                    <span>{isAr ? 'نسخ' : 'Copy'}</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="w-10 h-10 shrink-0 rounded-full border border-border/80 dark:border-white/15 bg-card/50 dark:bg-white/[0.03] flex items-center justify-center text-foreground">
                <MapPin size={16} strokeWidth={1.5} />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground font-medium mb-0.5">{t('common.remote', 'Location')}</p>
                <p className="font-semibold text-sm text-foreground break-words">{location}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="w-10 h-10 shrink-0 rounded-full border border-border/80 dark:border-white/15 bg-card/50 dark:bg-white/[0.03] flex items-center justify-center">
                <CheckCircle size={16} strokeWidth={1.5} className="text-emerald-500" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground font-medium mb-0.5">{isAr ? 'حالة التفرغ' : t('hero.greeting', 'Status')}</p>
                <p className="font-semibold text-sm text-foreground break-words">{availability}</p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Right — form */}
        <motion.div
          className="flex flex-col justify-center px-5 sm:px-8 md:px-12 lg:px-16 pt-6 pb-16 sm:pt-10 lg:pt-28 lg:pb-16 min-w-0 w-full"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        >
          <AnimatePresence mode="wait">
            {success ? (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5 }}
                className="text-center py-16 sm:py-20"
              >
                <div className="w-16 h-16 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center mx-auto mb-6">
                  <CheckCircle className="text-green-500" size={28} />
                </div>
                <h2 className={`text-2xl sm:text-3xl font-bold mb-4 ${isAr ? 'leading-[1.35] tracking-normal' : 'tracking-tighter'}`}>{t('contact.successTitle', 'Message Sent Successfully!')}</h2>
                <p className="text-muted-foreground mb-8">{t('contact.successMessage', "Thank you for reaching out. I'll get back to you within 24 hours.")}</p>
                <Button onClick={() => setSuccess(false)} variant="brand-outline" className="h-9 px-5 rounded-full">
                  {t('contact.sendAnother', 'Send another message')}
                </Button>
              </motion.div>
            ) : (
              <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="min-w-0 w-full">
                <h2 className={`text-2xl sm:text-3xl font-bold mb-2 ${isAr ? 'leading-[1.35] tracking-normal' : 'tracking-tighter'}`}>{t('contact.formTitle', 'Send a Direct Message')}</h2>
                <p className="text-muted-foreground mb-8 sm:mb-10">{t('contact.subtitle', "Whether you need a full-stack application, a custom API, or a mobile app — I'm ready to bring your vision to life.")}</p>

                <form onSubmit={handleSubmit} className="relative space-y-5" noValidate>
                  {/* Honeypot field: strictly hidden from human view, traps automated spam scrapers */}
                  <div
                    className="absolute -left-[9999px] opacity-0 pointer-events-none h-0 w-0 overflow-hidden"
                    aria-hidden="true"
                    tabIndex={-1}
                  >
                    <label htmlFor="hp_company">Company</label>
                    <input
                      id="hp_company"
                      type="text"
                      name="hp_company"
                      value={formData.hp_company}
                      onChange={handleChange}
                      tabIndex={-1}
                      autoComplete="off"
                    />
                  </div>

                  <div className="space-y-2">
                    <span className="block text-sm font-medium">
                      {isAr ? 'نوع الاستفسار' : 'Inquiry Type'}{' '}
                      <span className="text-xs font-normal text-muted-foreground">
                        ({isAr ? 'اختياري' : 'optional'})
                      </span>
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {INQUIRY_OPTIONS.map((option) => {
                        const isSelected = inquiryType === option.tag;
                        return (
                          <button
                            key={option.tag}
                            type="button"
                            onClick={() => setInquiryType(isSelected ? '' : option.tag)}
                            aria-pressed={isSelected}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                              isSelected
                                ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'border-border/80 bg-card/50 dark:bg-white/[0.03] text-muted-foreground hover:text-foreground hover:border-border'
                            }`}
                          >
                            {isAr ? option.labelAr : option.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="contact-name" className="text-sm font-medium">{t('contact.nameLabel', 'Your Name')} <span className="text-destructive">*</span></label>
                      <Input
                        id="contact-name"
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        maxLength={80}
                        required
                        placeholder={t('contact.namePlaceholder', 'e.g. John Doe')}
                        className={fieldErrors.name ? 'border-destructive focus-visible:ring-destructive' : ''}
                      />
                      {fieldErrors.name && (
                        <p className="text-xs text-destructive font-medium">{fieldErrors.name}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="contact-email" className="text-sm font-medium">{t('contact.emailLabel', 'Your Email Address')} <span className="text-destructive">*</span></label>
                      <Input
                        id="contact-email"
                        name="email"
                        type="email"
                        value={formData.email}
                        onChange={handleChange}
                        maxLength={255}
                        required
                        placeholder={t('contact.emailPlaceholder', 'e.g. john@example.com')}
                        className={fieldErrors.email ? 'border-destructive focus-visible:ring-destructive' : ''}
                      />
                      {fieldErrors.email && (
                        <p className="text-xs text-destructive font-medium">{fieldErrors.email}</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="contact-subject" className="text-sm font-medium">{t('contact.subjectLabel', 'Subject / Project Scope')} <span className="text-destructive">*</span></label>
                    <Input
                      id="contact-subject"
                      name="subject"
                      value={formData.subject}
                      onChange={handleChange}
                      maxLength={150}
                      required
                      placeholder={t('contact.subjectPlaceholder', 'e.g. New Web Application Project')}
                      className={fieldErrors.subject ? 'border-destructive focus-visible:ring-destructive' : ''}
                    />
                    {fieldErrors.subject && (
                      <p className="text-xs text-destructive font-medium">{fieldErrors.subject}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="contact-content" className="text-sm font-medium">{t('contact.messageLabel', 'Your Message')} <span className="text-destructive">*</span></label>
                    <Textarea
                      id="contact-content"
                      name="content"
                      value={formData.content}
                      onChange={handleChange}
                      maxLength={3000}
                      required
                      rows={6}
                      placeholder={t('contact.messagePlaceholder', 'Describe your project, timeline, and key requirements...')}
                      className={fieldErrors.content ? 'border-destructive focus-visible:ring-destructive' : ''}
                    />
                    {fieldErrors.content && (
                      <p className="text-xs text-destructive font-medium">{fieldErrors.content}</p>
                    )}
                  </div>

                  {error && (
                    <p className="text-sm text-destructive bg-destructive/10 rounded-lg px-4 py-3">{error}</p>
                  )}

                  <Button
                    type="submit"
                    disabled={loading}
                    variant="brand"
                    size="default"
                    className="w-full"
                  >
                    {loading ? (
                      <><Loader2 className="animate-spin h-4 w-4" /> {t('contact.sending', 'Sending message...')}</>
                    ) : (
                      <><Send size={14} /> {t('contact.submitButton', 'Send Message')}</>
                    )}
                  </Button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
};

export default Contact;
