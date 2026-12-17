import type { ProjectData } from '../types/portfolio';

/**
 * Validates public external project URLs, filtering out empty values and CMS placeholder tokens.
 */
export const getSafeProjectLink = (url?: string | null): string | null => {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed === '#') return null;

  const lower = trimmed.toLowerCase();
  if (lower.includes('project-not-ready') || lower.startsWith('javascript:') || lower.startsWith('vbscript:')) {
    return null;
  }

  return trimmed;
};

/**
 * Parses CMS text or JSON-encoded string lists into clean non-empty items.
 */
export const parseProjectHighlightList = (raw?: string | null): string[] => {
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
      // Fall through to line-based parsing if not valid JSON
    }
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s+/, '').trim())
    .filter(Boolean);
};

export interface LocalizedProjectFields {
  title: string;
  category: string | null;
  description: string;
  role: string | null;
  challenge: string | null;
  solution: string | null;
  features: string[];
  results: string[];
  liveUrl: string | null;
  githubUrl: string | null;
  hasHighlights: boolean;
}

/**
 * Resolves localized English/Arabic project fields with graceful fallbacks.
 */
export const getLocalizedProjectFields = (
  project: ProjectData,
  isAr: boolean
): LocalizedProjectFields => {
  const title = (isAr ? project.titleAr || project.title : project.title).trim();
  const categoryRaw = isAr ? project.categoryAr || project.category : project.category;
  const description = (isAr ? project.descriptionAr || project.description : project.description).trim();
  const roleRaw = isAr ? project.roleAr || project.role : project.role;
  const challengeRaw = isAr ? project.challengeAr || project.challenge : project.challenge;
  const solutionRaw = isAr ? project.solutionAr || project.solution : project.solution;
  const featuresRaw = isAr ? project.featuresAr || project.features : project.features;
  const resultsRaw = isAr ? project.resultsAr || project.results : project.results;

  const challenge = challengeRaw?.trim() || null;
  const solution = solutionRaw?.trim() || null;
  const features = parseProjectHighlightList(featuresRaw);
  const results = parseProjectHighlightList(resultsRaw);

  return {
    title,
    category: categoryRaw?.trim() || null,
    description,
    role: roleRaw?.trim() || null,
    challenge,
    solution,
    features,
    results,
    liveUrl: getSafeProjectLink(project.liveDemo),
    githubUrl: getSafeProjectLink(project.github),
    hasHighlights: Boolean(challenge || solution || features.length > 0 || results.length > 0),
  };
};
