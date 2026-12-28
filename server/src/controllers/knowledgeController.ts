import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { sanitizeUrl, sendSafeError } from '../utils/sanitize';

const CANONICAL_BASE_URL = 'https://aubi.dev';
const DEFAULT_GITHUB_URL = 'https://github.com/yusufWeb44';
const DEFAULT_LINKEDIN_URL = 'https://www.linkedin.com/in/yousef-ayoubi-2a29a93b6/';

const PLACEHOLDER_HOST_PATHS = [
  'github.com',
  'github.com/yusuf',
  'linkedin.com',
  'linkedin.com/in/yusuf',
];

export interface KnowledgeProject {
  title: string;
  slug: string;
  category: string | null;
  year: string | null;
  isFeatured: boolean;
  role: string | null;
  liveUrl: string | null;
  repoUrl: string | null;
  url: string;
  techStack: string[];
  summary: string;
  challenge: string | null;
  solution: string | null;
  features: string[];
  results: string[];
}

export interface KnowledgePayload {
  identity: {
    brand: string;
    alias: string[];
    name: string;
    role: string;
    specialties: string[];
    headline: string;
    summary: string;
    location: string;
    website: string;
    github: string;
    linkedin: string;
    languages: string[];
    availability: {
      status: string;
      openTo: string[];
    };
  };
  projects: KnowledgeProject[];
  skills: {
    coreStack: string[];
    byCategory: Record<string, string[]>;
    items: Array<{
      name: string;
      category: string;
      description?: string;
    }>;
  };
  experience: Array<{
    company: string;
    position: string;
    type: string;
    period: string;
    startDate: string;
    endDate: string | null;
    location: string | null;
    summary: string | null;
    responsibilities?: string;
    techStack?: string[];
  }>;
  services: Array<{
    title: string;
    description: string;
  }>;
  links: {
    'llms.txt': string;
    'llms-full.txt': string;
    'sitemap.xml': string;
    'mcp.json': string;
    mcp: string;
    contact: string;
    projects: string;
    services: string;
    about: string;
    experience: string;
    skills: string;
  };
  updatedAt: string;
}

const parseJsonStringArray = (raw: string | null | undefined): string[] => {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean);
    }
  } catch {
    return raw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

const parseHighlightList = (raw: string | null | undefined): string[] => {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean);
      }
    } catch {
      // Fall through to line-based parsing
    }
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s+/, '').trim())
    .filter(Boolean);
};

const normalizeLocation = (location: string | null | undefined): string | null => {
  if (!location || !location.trim()) return null;
  return location.trim().replace(/\bTurkey\b/g, 'Türkiye');
};

const cleanPublicUrl = (raw: string | null | undefined): string | null => {
  const safe = sanitizeUrl(raw);
  if (!safe) return null;

  const lower = safe.toLowerCase();
  if (lower.includes('project-not-ready') || lower === '#' || lower.startsWith('/')) {
    return null;
  }

  return safe;
};

const isPlaceholderSocialUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    const normalized = `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/+$/, '')}`.toLowerCase();
    return PLACEHOLDER_HOST_PATHS.includes(normalized);
  } catch {
    return true;
  }
};

const resolveProfileUrl = (
  socialLinks: Array<{ platform: string; url: string }>,
  platformKeyword: string,
  fallbackUrl: string
): string => {
  const match = socialLinks.find((item) =>
    item.platform.toLowerCase().includes(platformKeyword)
  );
  const cleaned = cleanPublicUrl(match?.url);
  if (!cleaned || isPlaceholderSocialUrl(cleaned)) {
    return fallbackUrl;
  }
  return cleaned;
};

const computeLatestTimestamp = (dates: Array<Date | null | undefined>): string => {
  let latestMs = 0;
  for (const date of dates) {
    if (date instanceof Date) {
      const ms = date.getTime();
      if (Number.isFinite(ms) && ms > latestMs) {
        latestMs = ms;
      }
    }
  }
  return latestMs > 0 ? new Date(latestMs).toISOString() : new Date().toISOString();
};

/**
 * Queries, sanitizes, and aggregates public portfolio knowledge from the database.
 */
export const getKnowledgePayload = async (): Promise<KnowledgePayload> => {
  const [settings, about, projects, skills, experiences, services, socialLinks] =
    await Promise.all([
      prisma.portfolioSettings.findUnique({
        where: { id: 'singleton' },
        select: {
          name: true,
          bio: true,
          heroText: true,
          location: true,
          availability: true,
          typewriterWords: true,
          updatedAt: true,
        },
      }),
      prisma.aboutSettings.findUnique({
        where: { id: 'singleton' },
        select: {
          headline: true,
          bioParagraph1: true,
          bioParagraph2: true,
          coreStack: true,
          updatedAt: true,
        },
      }),
      prisma.project.findMany({
        where: { isPublished: true },
        orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
        select: {
          title: true,
          slug: true,
          category: true,
          year: true,
          role: true,
          description: true,
          challenge: true,
          solution: true,
          features: true,
          results: true,
          liveDemo: true,
          github: true,
          isFeatured: true,
          updatedAt: true,
          technologies: {
            select: { name: true },
            orderBy: { name: 'asc' },
          },
        },
      }),
      prisma.skill.findMany({
        where: { isEnabled: true },
        orderBy: [{ order: 'asc' }, { name: 'asc' }],
        select: {
          name: true,
          category: true,
          description: true,
          updatedAt: true,
        },
      }),
      prisma.experience.findMany({
        orderBy: [{ order: 'asc' }, { startDate: 'desc' }],
        select: {
          company: true,
          position: true,
          startDate: true,
          endDate: true,
          location: true,
          type: true,
          description: true,
          responsibilities: true,
          updatedAt: true,
          technologies: {
            select: { name: true },
            orderBy: { name: 'asc' },
          },
        },
      }),
      prisma.service.findMany({
        where: { isEnabled: true },
        orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
        select: {
          title: true,
          description: true,
          updatedAt: true,
        },
      }),
      prisma.socialLink.findMany({
        orderBy: { order: 'asc' },
        select: {
          platform: true,
          url: true,
          updatedAt: true,
        },
      }),
    ]);

  const specialties = parseJsonStringArray(settings?.typewriterWords);
  const coreStack = parseJsonStringArray(about?.coreStack);

  const skillsByCategory: Record<string, string[]> = {};
  for (const skill of skills) {
    const category = skill.category.trim() || 'Other';
    if (!skillsByCategory[category]) {
      skillsByCategory[category] = [];
    }
    skillsByCategory[category].push(skill.name);
  }

  const updatedAt = computeLatestTimestamp([
    settings?.updatedAt,
    about?.updatedAt,
    ...projects.map((p) => p.updatedAt),
    ...skills.map((s) => s.updatedAt),
    ...experiences.map((e) => e.updatedAt),
    ...services.map((s) => s.updatedAt),
    ...socialLinks.map((l) => l.updatedAt),
  ]);

  return {
    identity: {
      brand: 'AUBI',
      alias: ['AUBI', 'yusufWeb44'],
      name: settings?.name?.trim() || 'Yousef Ayoubi',
      role: 'Computer Engineer & Full-Stack Developer',
      specialties:
        specialties.length > 0
          ? specialties
          : ['Computer Engineer', 'Full-Stack Developer', 'Mobile App Developer', 'UI/UX Designer'],
      headline: settings?.heroText?.trim() || 'End-to-End Web Development & Software Engineering',
      summary:
        settings?.bio?.trim() ||
        about?.bioParagraph1?.trim() ||
        'Computer Engineer and Full-Stack Developer building production web applications, SaaS platforms, and custom backend systems.',
      location: normalizeLocation(settings?.location) || 'Istanbul, Türkiye',
      website: CANONICAL_BASE_URL,
      github: resolveProfileUrl(socialLinks, 'github', DEFAULT_GITHUB_URL),
      linkedin: resolveProfileUrl(socialLinks, 'linkedin', DEFAULT_LINKEDIN_URL),
      languages: ['English', 'Arabic', 'Turkish'],
      availability: {
        status: settings?.availability?.trim() || 'Available for Freelance & Consulting',
        openTo: ['freelance/contract', 'software engineering roles'],
      },
    },
    projects: projects.map((project) => {
      const liveUrl =
        cleanPublicUrl(project.liveDemo) ??
        (project.slug === 'developer-portfolio-cms' ? `${CANONICAL_BASE_URL}/` : null);
      const repoUrl = cleanPublicUrl(project.github);

      return {
        title: project.title,
        slug: project.slug,
        category: project.category || null,
        year: project.year || null,
        isFeatured: project.isFeatured,
        role: project.role?.trim() || null,
        liveUrl,
        repoUrl,
        url: `${CANONICAL_BASE_URL}/projects/${project.slug}`,
        techStack: project.technologies.map((tech) => tech.name),
        summary: project.description.trim(),
        challenge: project.challenge?.trim() || null,
        solution: project.solution?.trim() || null,
        features: parseHighlightList(project.features),
        results: parseHighlightList(project.results),
      };
    }),
    skills: {
      coreStack,
      byCategory: skillsByCategory,
      items: skills.map((skill) => ({
        name: skill.name,
        category: skill.category,
        ...(skill.description?.trim() ? { description: skill.description.trim() } : {}),
      })),
    },
    experience: experiences.map((item) => ({
      company: item.company,
      position: item.position,
      type: item.type,
      period: item.endDate?.trim()
        ? `${item.startDate} – ${item.endDate.trim()}`
        : item.startDate,
      startDate: item.startDate,
      endDate: item.endDate?.trim() || null,
      location: normalizeLocation(item.location),
      summary: item.description?.trim() || null,
      ...(item.responsibilities?.trim()
        ? { responsibilities: item.responsibilities.trim() }
        : {}),
      ...(item.technologies.length > 0
        ? { techStack: item.technologies.map((tech) => tech.name) }
        : {}),
    })),
    services: services.map((service) => ({
      title: service.title,
      description: service.description.trim(),
    })),
    links: {
      'llms.txt': `${CANONICAL_BASE_URL}/llms.txt`,
      'llms-full.txt': `${CANONICAL_BASE_URL}/llms-full.txt`,
      'sitemap.xml': `${CANONICAL_BASE_URL}/sitemap.xml`,
      'mcp.json': `${CANONICAL_BASE_URL}/.well-known/mcp.json`,
      mcp: `${CANONICAL_BASE_URL}/api/mcp`,
      contact: `${CANONICAL_BASE_URL}/contact`,
      projects: `${CANONICAL_BASE_URL}/projects`,
      services: `${CANONICAL_BASE_URL}/services`,
      about: `${CANONICAL_BASE_URL}/about`,
      experience: `${CANONICAL_BASE_URL}/experience`,
      skills: `${CANONICAL_BASE_URL}/skills`,
    },
    updatedAt,
  };
};

export const getKnowledge = async (_req: Request, res: Response): Promise<void> => {
  try {
    const payload = await getKnowledgePayload();
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=600');
    res.setHeader('X-Robots-Tag', 'index, follow');
    res.status(200).json(payload);
  } catch (error) {
    sendSafeError(res, 500, 'Failed to generate knowledge profile', error);
  }
};
