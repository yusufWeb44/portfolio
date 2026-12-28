import { Request, Response } from 'express';
import { z } from 'zod';
import { getKnowledgePayload } from './knowledgeController';
import { sendSafeError } from '../utils/sanitize';

const SERVER_INFO = {
  name: 'aubi-portfolio-mcp',
  version: '1.0.0',
} as const;

const PROTOCOL_VERSION = '2025-03-26';

export const MCP_TOOLS = [
  {
    name: 'get_profile',
    description:
      'Returns public identity, role specialties, location, availability, and profile links for Yousef Ayoubi (AUBI).',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
    },
  },
  {
    name: 'list_projects',
    description:
      'Lists all published portfolio projects with slug, title, category, year, role, techStack, summary, and canonical Case Study URL.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
    },
  },
  {
    name: 'get_project_case_study',
    description:
      'Returns the full engineering case study for a single published project by slug, including challenge, architectural solution, features, results, and links.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description:
            'Published project slug (e.g. restaurant-qr-menu, developer-portfolio-cms, e4tiq-academy, animeplus).',
        },
      },
      required: ['slug'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
    },
  },
  {
    name: 'list_skills_and_services',
    description:
      'Returns structured technical skills (grouped by category plus core stack) and software engineering services offered.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
    },
  },
  {
    name: 'get_experience',
    description:
      'Returns work experience, co-founder roles, and education timeline entries.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
    },
  },
] as const;

const jsonRpcRequestSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1),
  params: z.record(z.string(), z.unknown()).optional(),
});

const toolCallParamsSchema = z.object({
  name: z.string().min(1),
  arguments: z.record(z.string(), z.unknown()).optional().default({}),
});

const caseStudyArgsSchema = z.object({
  slug: z.string().trim().min(1, 'Project slug is required'),
});

type JsonRpcId = string | number | null | undefined;

const sendJsonRpcResult = (res: Response, id: JsonRpcId, result: unknown): void => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    jsonrpc: '2.0',
    id: id ?? null,
    result,
  });
};

const sendJsonRpcError = (
  res: Response,
  httpStatus: number,
  id: JsonRpcId,
  code: number,
  message: string
): void => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(httpStatus).json({
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message },
  });
};

const buildToolSuccess = (data: unknown) => ({
  content: [
    {
      type: 'text',
      text: JSON.stringify(data, null, 2),
    },
  ],
  structuredContent: data,
});

const buildToolError = (message: string) => ({
  content: [
    {
      type: 'text',
      text: message,
    },
  ],
  isError: true,
});

export const getMcpMetadata = (_req: Request, res: Response): void => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).json({
    ...SERVER_INFO,
    protocol: 'mcp',
    protocolVersion: PROTOCOL_VERSION,
    transport: 'streamable-http',
    stateless: true,
    endpoint: 'https://aubi.dev/api/mcp',
    knowledgeApi: 'https://aubi.dev/api/knowledge',
    tools: MCP_TOOLS.map((tool) => ({
      name: tool.name,
      description: tool.description,
    })),
  });
};

export const handleMcpRequest = async (req: Request, res: Response): Promise<void> => {
  const parsedRequest = jsonRpcRequestSchema.safeParse(req.body);
  if (!parsedRequest.success) {
    sendJsonRpcError(res, 400, null, -32600, 'Invalid JSON-RPC 2.0 request');
    return;
  }

  const { id, method, params } = parsedRequest.data;

  // Notifications carry no id and require 202 Accepted with empty body per Streamable HTTP
  if (id === undefined || method === 'notifications/initialized' || method.startsWith('notifications/')) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(202).end();
    return;
  }

  if (method === 'initialize') {
    const requestedVersion =
      typeof params?.protocolVersion === 'string' && params.protocolVersion.trim()
        ? params.protocolVersion.trim()
        : PROTOCOL_VERSION;

    sendJsonRpcResult(res, id, {
      protocolVersion:
        requestedVersion === '2024-11-05' || requestedVersion === '2025-03-26'
          ? requestedVersion
          : PROTOCOL_VERSION,
      capabilities: {
        tools: {
          listChanged: false,
        },
      },
      serverInfo: SERVER_INFO,
      instructions:
        'Read-only stateless MCP server exposing verified portfolio profile, engineering case studies, technical skills, services, and career experience for Yousef Ayoubi (AUBI).',
    });
    return;
  }

  if (method === 'ping') {
    sendJsonRpcResult(res, id, {});
    return;
  }

  if (method === 'tools/list') {
    sendJsonRpcResult(res, id, {
      tools: MCP_TOOLS,
    });
    return;
  }

  if (method === 'tools/call') {
    const parsedCall = toolCallParamsSchema.safeParse(params || {});
    if (!parsedCall.success) {
      sendJsonRpcError(res, 200, id, -32602, 'Invalid tools/call parameters');
      return;
    }

    const { name, arguments: rawArgs } = parsedCall.data;

    try {
      const knowledge = await getKnowledgePayload();

      switch (name) {
        case 'get_profile': {
          sendJsonRpcResult(
            res,
            id,
            buildToolSuccess({
              identity: knowledge.identity,
              links: knowledge.links,
              updatedAt: knowledge.updatedAt,
            })
          );
          return;
        }

        case 'list_projects': {
          sendJsonRpcResult(
            res,
            id,
            buildToolSuccess({
              projects: knowledge.projects.map((p) => ({
                title: p.title,
                slug: p.slug,
                category: p.category,
                year: p.year,
                isFeatured: p.isFeatured,
                role: p.role,
                techStack: p.techStack,
                summary: p.summary,
                url: p.url,
                liveUrl: p.liveUrl,
                repoUrl: p.repoUrl,
              })),
              updatedAt: knowledge.updatedAt,
            })
          );
          return;
        }

        case 'get_project_case_study': {
          const parsedArgs = caseStudyArgsSchema.safeParse(rawArgs);
          if (!parsedArgs.success) {
            sendJsonRpcError(res, 200, id, -32602, 'Missing or invalid required argument: slug');
            return;
          }

          const targetSlug = parsedArgs.data.slug.toLowerCase();
          const project = knowledge.projects.find(
            (item) => item.slug.toLowerCase() === targetSlug
          );

          if (!project) {
            const availableSlugs = knowledge.projects.map((p) => p.slug).join(', ');
            sendJsonRpcResult(
              res,
              id,
              buildToolError(
                `Project "${parsedArgs.data.slug}" not found. Available slugs: ${availableSlugs}`
              )
            );
            return;
          }

          sendJsonRpcResult(
            res,
            id,
            buildToolSuccess({
              project,
              updatedAt: knowledge.updatedAt,
            })
          );
          return;
        }

        case 'list_skills_and_services': {
          sendJsonRpcResult(
            res,
            id,
            buildToolSuccess({
              skills: knowledge.skills,
              services: knowledge.services,
              updatedAt: knowledge.updatedAt,
            })
          );
          return;
        }

        case 'get_experience': {
          sendJsonRpcResult(
            res,
            id,
            buildToolSuccess({
              experience: knowledge.experience,
              updatedAt: knowledge.updatedAt,
            })
          );
          return;
        }

        default: {
          sendJsonRpcError(res, 200, id, -32601, `Unknown tool: ${name}`);
          return;
        }
      }
    } catch (error) {
      sendSafeError(res, 500, 'Failed to execute MCP tool call', error);
      return;
    }
  }

  sendJsonRpcError(res, 200, id, -32601, `Method not found: ${method}`);
};
