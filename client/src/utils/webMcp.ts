interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
  annotations?: {
    readOnlyHint?: boolean;
  };
  execute: (input?: Record<string, unknown>) => Promise<unknown> | unknown;
}

interface ModelContextContainer {
  registerTool?: (tool: WebMcpToolDefinition) => void;
}

type NavigatorWithModelContext = Navigator & {
  modelContext?: ModelContextContainer;
};

interface KnowledgeResponse {
  identity?: Record<string, unknown>;
  projects?: Array<{
    slug?: string;
    title?: string;
    [key: string]: unknown;
  }>;
  links?: Record<string, string>;
  updatedAt?: string;
}

const getKnowledgeEndpoint = (): string => {
  const apiBase =
    import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');
  return `${apiBase.replace(/\/$/, '')}/knowledge`;
};

let cachedKnowledgePromise: Promise<KnowledgeResponse> | null = null;
let cachedAt = 0;
const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;

const fetchPortfolioKnowledge = async (): Promise<KnowledgeResponse> => {
  const now = Date.now();
  if (cachedKnowledgePromise && now - cachedAt < CLIENT_CACHE_TTL_MS) {
    return cachedKnowledgePromise;
  }

  cachedAt = now;
  cachedKnowledgePromise = fetch(getKnowledgeEndpoint(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Knowledge request failed with status ${response.status}`);
      }
      return (await response.json()) as KnowledgeResponse;
    })
    .catch((error) => {
      cachedKnowledgePromise = null;
      throw error;
    });

  return cachedKnowledgePromise;
};

let webMcpRegistered = false;

/**
 * Registers client-side WebMCP tools when navigator.modelContext is available.
 * Silently no-ops on unsupported browsers.
 */
export const initWebMcp = (): void => {
  if (webMcpRegistered || typeof window === 'undefined' || typeof navigator === 'undefined') {
    return;
  }

  const nav = navigator as NavigatorWithModelContext;
  const registerTool = nav.modelContext?.registerTool;
  if (typeof registerTool !== 'function') {
    return;
  }

  webMcpRegistered = true;

  const tools: WebMcpToolDefinition[] = [
    {
      name: 'get_portfolio_summary',
      description:
        'Returns identity, location, availability, core links, and overview summary for Yousef Ayoubi (AUBI).',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async () => {
        const data = await fetchPortfolioKnowledge();
        return {
          identity: data.identity ?? null,
          links: data.links ?? null,
          updatedAt: data.updatedAt ?? null,
        };
      },
    },
    {
      name: 'get_project_details',
      description:
        'Returns engineering details for a published project by slug, or lists all published projects when slug is omitted.',
      inputSchema: {
        type: 'object',
        properties: {
          slug: {
            type: 'string',
            description:
              'Optional project slug (e.g. restaurant-qr-menu, developer-portfolio-cms, e4tiq-academy, animeplus).',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async (input) => {
        const data = await fetchPortfolioKnowledge();
        const projects = Array.isArray(data.projects) ? data.projects : [];
        const rawSlug = typeof input?.slug === 'string' ? input.slug.trim() : '';

        if (!rawSlug) {
          return { projects, updatedAt: data.updatedAt ?? null };
        }

        const matched = projects.find(
          (project) => typeof project.slug === 'string' && project.slug.toLowerCase() === rawSlug.toLowerCase()
        );

        if (!matched) {
          return {
            found: false,
            availableSlugs: projects.map((project) => project.slug).filter(Boolean),
          };
        }

        return {
          found: true,
          project: matched,
          updatedAt: data.updatedAt ?? null,
        };
      },
    },
    {
      name: 'open_contact_page',
      description:
        'Navigates the browser to the direct contact and project inquiry form page (/contact).',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: () => {
        if (window.location.pathname !== '/contact') {
          window.history.pushState({}, '', '/contact');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return {
          navigated: true,
          url: `${window.location.origin}/contact`,
          path: '/contact',
        };
      },
    },
  ];

  for (const tool of tools) {
    try {
      registerTool.call(nav.modelContext, tool);
    } catch {
      // Ignore individual tool registration failures in experimental browser APIs
    }
  }
};
