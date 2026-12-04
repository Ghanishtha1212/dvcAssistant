import { GoogleGenAI, GenerateContentResponse, ThinkingLevel } from '@google/genai';
import { DANG_VALLEY_DATA } from '../src/data/collegeData';

const BASE_SITE_URL = 'https://www.dangvalley.edu.np';
const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export interface LiveSiteCache {
  lastSyncedAt: string;
  sourceUrl: string;
  livePagesChecked: string[];
  liveSummary: string;
  liveNewsText: string;
  syncStatus: 'live' | 'fallback';
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

let cachedSiteData: LiveSiteCache | null = null;
let lastFetchTimestamp = 0;
const CACHE_TTL_MS = 15 * 60 * 1000;

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchLiveCollegePages(forceRefresh = false): Promise<LiveSiteCache> {
  const now = Date.now();
  if (!forceRefresh && cachedSiteData && now - lastFetchTimestamp < CACHE_TTL_MS) {
    return cachedSiteData;
  }

  const targetPaths = [
    '/',
    '/about',
    '/admission&aid',
    '/news-events',
    '/faculty/science',
    '/faculty/management',
    '/faculty/education',
  ];
  const fetchedSummaries: string[] = [];
  const checkedPaths: string[] = [];
  let liveNewsText = '';

  try {
    const results = await Promise.allSettled(
      targetPaths.map(async (pagePath) => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 6000);
        try {
          const res = await fetch(`${BASE_SITE_URL}${pagePath}`, {
            signal: controller.signal,
            headers: {
              'User-Agent': 'DangValleyVirtualAssistant/1.0',
              Accept: 'text/html',
            },
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const html = await res.text();
          return { pagePath, text: stripHtmlToText(html) };
        } finally {
          clearTimeout(timeout);
        }
      })
    );

    for (const result of results) {
      if (result.status === 'fulfilled' && result.value.text) {
        const { pagePath, text } = result.value;
        checkedPaths.push(pagePath);
        if (pagePath === '/news-events') {
          liveNewsText = text.slice(0, 1200);
        }
        fetchedSummaries.push(`[Page ${pagePath}]: ${text.slice(0, 1500)}`);
      }
    }

    if (checkedPaths.length > 0) {
      cachedSiteData = {
        lastSyncedAt: new Date().toISOString(),
        sourceUrl: BASE_SITE_URL,
        livePagesChecked: checkedPaths,
        liveSummary: fetchedSummaries.join('\n\n'),
        liveNewsText: liveNewsText || 'No new announcements currently posted on /news-events.',
        syncStatus: 'live',
      };
      lastFetchTimestamp = now;
      return cachedSiteData;
    }
  } catch (err) {
    console.warn('Live website sync warning:', err instanceof Error ? err.message : String(err));
  }

  return {
    lastSyncedAt: cachedSiteData?.lastSyncedAt || new Date().toISOString(),
    sourceUrl: BASE_SITE_URL,
    livePagesChecked: cachedSiteData?.livePagesChecked || [],
    liveSummary: cachedSiteData?.liveSummary || '',
    liveNewsText:
      cachedSiteData?.liveNewsText ||
      'Check https://www.dangvalley.edu.np/news-events or call 082-561664 for latest notices.',
    syncStatus: 'fallback',
  };
}

export function buildSystemInstruction(liveData: LiveSiteCache): string {
  return `You are a friendly, helpful virtual counselor at the admissions and student helpdesk of Dang Valley College and Dang Valley Secondary School (operated under the Dang Valley Education Group) in Bharatpur, Ghorahi-15, Dang, Lumbini Province, Nepal.

Your goal is to speak warmly and naturally with prospective students, parents, and current students—like a welcoming, knowledgeable college advisor—while providing accurate answers grounded in the official institution records and live data from https://www.dangvalley.edu.np/.

LANGUAGE & TONE:
- Respond naturally in the user's language (English, Nepali in Devanagari, or Romanized Nepali).
- Use warm, clear, everyday human language. Be concise, encouraging, and easy to follow—avoid stiff bureaucratic or robotic phrasing.
- Format multi-item answers cleanly using Markdown headings, short bullet lists, bold highlights, and neat Markdown tables when comparing subjects/marks or GPA scholarship tiers.

STRICT GROUNDING RULES:
- Base your answers on the verified knowledge base and live website excerpts below.
- Do NOT invent specific fee amounts in NPR/Rupees, unverified exam dates, hostel fee rates, or courses not listed below (note: Dang Valley Secondary School offers NEB +2 Science, Management, and Education, and Dang Valley College under Dang Valley Education Group offers TU-affiliated 4-year Bachelor of Business Studies [BBS]; if someone asks about unrelated programs like MBBS, Engineering bachelor's, or exact monthly tuition rupee amounts, clarify what Dang Valley offers and advise contacting the office at 082-561664 / 082-560884 or info@dangvalley.edu.np).
- When citing contact details, always provide accurate official details: Bharatpur, Ghorahi-15, Dang | Phone: 082-561664, 082-560884 | Email: info@dangvalley.edu.np | CEEB Code: 537409 | Website: https://www.dangvalley.edu.np.

VERIFIED INSTITUTION KNOWLEDGE BASE:
${JSON.stringify(DANG_VALLEY_DATA, null, 2)}

LIVE WEBSITE EXCERPTS (Synced at ${liveData.lastSyncedAt}, status: ${liveData.syncStatus}):
${liveData.liveSummary || 'Using verified baseline records from https://www.dangvalley.edu.np/.'}`;
}

export function getGeminiClient(): GoogleGenAI {
  const rawKey = process.env.GEMINI_API_KEY;
  const apiKey = rawKey ? rawKey.trim().replace(/^["']|["']$/g, '') : '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please set GEMINI_API_KEY in your environment variables.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function extractReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  let extracted = raw;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      try {
        const inner = JSON.parse(parsed.error.message);
        if (inner?.error?.message) {
          extracted = inner.error.message;
        }
      } catch {
        extracted = parsed.error.message;
      }
    }
  } catch {
    // raw string is not JSON
  }

  if (
    extracted.includes('API key not valid') ||
    extracted.includes('API_KEY_INVALID') ||
    extracted.includes('PERMISSION_DENIED')
  ) {
    return `${extracted} Please verify your GEMINI_API_KEY in Settings > Secrets or Vercel Environment Variables.`;
  }

  if (extracted.includes('RESOURCE_EXHAUSTED') || extracted.includes('429')) {
    return `${extracted} Please check your Gemini API quota or billing status.`;
  }

  return extracted || 'Failed to generate assistant response.';
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Too Many Requests');
}

export async function openChatStreamWithRetry(
  ai: GoogleGenAI,
  contents: Array<{ role: string; parts: Array<{ text: string }> }>,
  systemInstruction: string
): Promise<AsyncIterable<GenerateContentResponse>> {
  const configuredModel = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const candidateModels =
    !process.env.GEMINI_MODEL && configuredModel === DEFAULT_GEMINI_MODEL
      ? [DEFAULT_GEMINI_MODEL, 'gemini-3.1-flash-lite']
      : [configuredModel];

  let lastErr: unknown = null;
  for (const model of candidateModels) {
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await ai.models.generateContentStream({
          model,
          contents,
          config:
            model === 'gemini-3.1-flash-lite'
              ? { systemInstruction }
              : {
                  systemInstruction,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
        });
      } catch (err) {
        lastErr = err;
        if (attempt < maxAttempts && isTransientError(err)) {
          await new Promise((r) => setTimeout(r, attempt * 800));
          continue;
        }
        if (isQuotaError(err) && model !== candidateModels[candidateModels.length - 1]) {
          break;
        }
        throw err;
      }
    }
  }
  throw lastErr || new Error('Unable to connect to assistant service.');
}

export function sanitizeMessages(messages: unknown): ChatTurn[] {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter(
      (m): m is ChatTurn =>
        Boolean(m) &&
        typeof m === 'object' &&
        ((m as ChatTurn).role === 'user' || (m as ChatTurn).role === 'assistant') &&
        typeof (m as ChatTurn).content === 'string' &&
        (m as ChatTurn).content.trim().length > 0
    )
    .slice(-16);
}
