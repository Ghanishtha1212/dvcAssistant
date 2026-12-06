import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

interface ModelProbeResult {
  model: string;
  status: 'available' | 'quota_exceeded' | 'error';
  httpStatus?: number;
  quotaLimit?: string;
  quotaMetric?: string;
  retryDelay?: string;
  retryAt?: string;
  message: string;
}

function parseGoogleErrorDetails(err: unknown): {
  message: string;
  httpStatus?: number;
  quotaLimit?: string;
  quotaMetric?: string;
  retryDelay?: string;
  retryAt?: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  let message = raw;
  let httpStatus: number | undefined;
  let quotaLimit: string | undefined;
  let quotaMetric: string | undefined;
  let retryDelay: string | undefined;
  let retryAt: string | undefined;

  try {
    const outer = JSON.parse(raw) as {
      code?: number;
      error?: { code?: number; message?: string };
    };
    httpStatus = outer?.error?.code ?? outer?.code;
    const innerRaw = outer?.error?.message;
    if (innerRaw) {
      try {
        const inner = JSON.parse(innerRaw) as {
          error?: {
            code?: number;
            message?: string;
            details?: Array<{
              '@type'?: string;
              retryDelay?: string;
              violations?: Array<{
                quotaMetric?: string;
                quotaValue?: string;
              }>;
            }>;
          };
        };
        if (inner?.error?.code) httpStatus = inner.error.code;
        if (inner?.error?.message) message = inner.error.message;

        for (const d of inner?.error?.details ?? []) {
          if (d?.violations?.[0]) {
            quotaMetric = d.violations[0].quotaMetric;
            quotaLimit = d.violations[0].quotaValue;
          }
          if (d?.retryDelay) {
            retryDelay = d.retryDelay;
            const secs = parseInt(d.retryDelay.replace(/s$/i, ''), 10);
            if (!Number.isNaN(secs) && secs > 0) {
              retryAt = new Date(Date.now() + secs * 1000).toISOString();
            }
          }
        }
      } catch {
        message = innerRaw;
      }
    }
  } catch {
    // non-json error string
  }

  return { message, httpStatus, quotaLimit, quotaMetric, retryDelay, retryAt };
}

async function probeModel(ai: GoogleGenAI, model: string): Promise<ModelProbeResult> {
  try {
    await ai.models.generateContent({
      model,
      contents: 'Reply with OK',
      config:
        model === FALLBACK_GEMINI_MODEL
          ? { maxOutputTokens: 4 }
          : {
              maxOutputTokens: 4,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
    });
    return {
      model,
      status: 'available',
      httpStatus: 200,
      message: 'Model responded normally (quota available).',
    };
  } catch (err) {
    const details = parseGoogleErrorDetails(err);
    const isQuota =
      details.httpStatus === 429 ||
      details.message.includes('429') ||
      details.message.includes('RESOURCE_EXHAUSTED');

    return {
      model,
      status: isQuota ? 'quota_exceeded' : 'error',
      httpStatus: details.httpStatus,
      quotaLimit: details.quotaLimit,
      quotaMetric: details.quotaMetric,
      retryDelay: details.retryDelay,
      retryAt: details.retryAt,
      message: details.message,
    };
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const url = new URL(req.url || '/', 'http://localhost');
  const shouldProbe = url.searchParams.get('probe') === 'true';

  const rawKey = process.env.GEMINI_API_KEY;
  const apiKey = rawKey ? rawKey.trim().replace(/^["']|["']$/g, '') : '';
  const hasApiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  const configuredModel = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();

  const modelsToCheck =
    !process.env.GEMINI_MODEL && configuredModel === DEFAULT_GEMINI_MODEL
      ? [DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL]
      : [configuredModel];

  let probes: ModelProbeResult[] | null = null;
  if (shouldProbe) {
    if (!hasApiKey) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: 'GEMINI_API_KEY is not configured in environment variables.',
          hasApiKey: false,
        })
      );
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    probes = await Promise.all(modelsToCheck.map((m) => probeModel(ai, m)));
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(
    JSON.stringify({
      ok: true,
      runtime: process.env.VERCEL ? 'vercel' : 'node',
      hasApiKey,
      apiKeyLength: apiKey ? apiKey.length : 0,
      startsWithAIza: apiKey.startsWith('AIza'),
      configuredModel,
      fallbackModel:
        !process.env.GEMINI_MODEL && configuredModel === DEFAULT_GEMINI_MODEL
          ? FALLBACK_GEMINI_MODEL
          : null,
      exactRemainingNote:
        'Google Gemini API does not expose a remaining-count endpoint; view exact live remaining RPD/RPM bars at https://ai.dev/rate-limit or run a live probe to test current model availability.',
      officialDashboardUrl: 'https://ai.dev/rate-limit',
      usageConsoleUrl: 'https://aistudio.google.com/usage',
      probed: shouldProbe,
      probes,
      checkedAt: new Date().toISOString(),
    })
  );
}
