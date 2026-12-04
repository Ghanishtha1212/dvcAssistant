import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI, GenerateContentResponse, ThinkingLevel } from '@google/genai';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const BASE_SITE_URL = 'https://www.dangvalley.edu.np';
const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

const DANG_VALLEY_BASELINE = {
  institutionName: 'Dang Valley Secondary School',
  groupName: 'Dang Valley Education Group',
  collegeWingName: 'Dang Valley College',
  established: '2057 B.S. (2000 A.D.)',
  ceebCode: '537409',
  address: 'Bharatpur, Ghorahi-15, Dang, Lumbini Province, Nepal',
  phones: ['082-561664', '082-560884'],
  email: 'info@dangvalley.edu.np',
  website: 'https://www.dangvalley.edu.np',
  mapUrl: 'https://maps.app.goo.gl/WQ1kjTAez2b6tg1U6',
  affiliations: [
    'National Examination Board (NEB) — Class 11 & 12 (+2) in Science, Management, and Education',
    'Tribhuvan University (TU) — Bachelor of Business Studies (BBS) under Dang Valley College',
  ],
  vision:
    'To make the institution a prestigious hub of learning in the western region of Nepal, providing quality education at an affordable fee structure while empowering aspiring students to thrive in the face of modernization and globalization.',
  mission:
    'To foster a dynamic learning environment that empowers students to grow academically, socially, and professionally—nurturing innovation, critical thinking, ethical responsibility, and readiness for a rapidly evolving world.',
  leadership: {
    principal: {
      name: 'Bishnu Bahadur Banjade',
      title: 'Principal',
      qualification: 'MA in Mathematics',
    },
    chairman: {
      name: 'Prof. Dr. Bin Bahadur Singh Oli',
      title: 'Chairman',
    },
  },
  hallmarks: [
    'Experienced Faculty across Science, Management, and Education',
    'NEB +2 streams (Science, Management, Education) and TU BBS (4-year undergraduate)',
    'Flexible Morning and Day shifts',
    'Central location at Bharatpur, Ghorahi-15 with bus transportation reaching outer valley areas',
    'Computer, Physics, and Biology laboratories plus well-stocked library',
    'Hygienic food & catering facilities inside campus premises',
  ],
  programs: {
    sciencePlus2: {
      affiliation: 'NEB (Grades 11 & 12)',
      compulsory: ['Physics (5 cr, 75 Th + 25 Pr)', 'Chemistry (5 cr, 75 Th + 25 Pr)', 'English (4 cr, 75 Th + 25 Pr)', 'Nepali (3 cr, 75 Th + 25 Pr)'],
      electives: ['Computer Science (5 cr, 50 Th + 50 Pr) or Biology (5 cr, 75 Th + 25 Pr)', 'Mathematics (5 cr, 75 Th + 25 Pr) or Social Studies & Life Skill (5 cr, 75 Th + 25 Pr)'],
      scholarships2082_083: [
        'Entrance Topper: Full Scholarship',
        'Above 3.91 GPA: Full Scholarship',
        '3.61 to 3.90 GPA: Monthly Fee Free',
        '3.21 to 3.60 GPA: 50% Free in Admission Fee & 25% Monthly Fee',
        '2.81 to 3.20 GPA: 25% Monthly Fee & 25% Admission Fee (Community School)',
      ],
    },
    managementPlus2: {
      affiliation: 'NEB (Grades 11 & 12)',
      compulsory: ['Accountancy (5 cr, 75 Th + 25 Pr)', 'Economics (5 cr, 75 Th + 25 Pr)', 'English (4 cr, 75 Th + 25 Pr)', 'Nepali (3 cr, 75 Th + 25 Pr)'],
      electives: ['Finance or Business Studies (4 cr) or Computer Science (5 cr)', 'Mathematics (5 cr) or Social Studies & Life Skill (5 cr)'],
      scholarships2082_083: [
        'Entrance Topper: Full Scholarship',
        'Above 3.60 GPA: Full Scholarship',
        '3.40 to 3.60 GPA: 50% Admission & 50% Monthly Fee',
        '3.21 to 3.39 GPA: 50% Admission & 25% Monthly Fee',
        '2.81 to 3.20 GPA: 25% Monthly Fee (Community School)',
      ],
    },
    educationPlus2: {
      affiliation: 'NEB (Grades 11 & 12)',
      compulsory: ['Instructional Pedagogy & Evaluation (5 cr)', 'Health & Physical Education (5 cr)', 'English (4 cr)', 'Nepali (3 cr)'],
      electives: ['Optional English or Optional Nepali (5 cr)', 'Mathematics or Social Studies & Life Skill (5 cr)'],
      scholarships2082_083: [
        'Entrance Topper: Full Scholarship',
        'Above 3.60 GPA: Admission Fee 100%, Monthly 50%',
        '3.21 to 3.60 GPA: Admission Fee 50%',
        '2.80 to 3.20 GPA: Admission Fee 25%',
      ],
    },
    bbs: {
      name: 'Bachelor of Business Studies (BBS)',
      affiliation: 'Tribhuvan University (TU) — Dang Valley College',
      duration: '4-Year Full-Time Undergraduate (English and Nepali mediums)',
      focus: 'Accounting, Finance, Marketing, Economics, Business Law, and General Management',
    },
  },
  admissions: {
    entranceExam: 'Held each August (late Shrawan) after Grade 10 SEE results; tests English, Mathematics, and Science.',
    results: 'Published within 3 days along with merit scholarship eligibility.',
    classesStart: 'September (late Shrawan / early Bhadra) after welcome orientation.',
    requiredDocuments: ['SEE / +2 Marksheet', 'Character Certificate', 'Citizenship or Birth Certificate', 'Passport-size photos'],
    needBasedAid: 'Available for students facing financial constraints; visit the School Office or call 082-561664 for assessment.',
  },
  faculty: {
    scienceBlock: [
      'Bishnu Bahadur Banjade (Principal / Mathematics, MA in Mathematics)',
      'Tej Bahadur Kunwar (Chemistry Coordinator, MSc in Chemistry)',
      'Chudamani Rajaure (Physics Coordinator, MSc in Physics)',
      'Tilak Pandey (Physics, MSc in Physics)',
      'Subham Singh (Computer Science, MSc in CSIT)',
      'Prof. Dr. Dharani Kumar Sharma (English, PhD in English)',
      'Dinesh Bahadur Bhattarai (English, MA in English)',
      'Dibakar Sharma (Nepali, MA in Nepali)',
      'Lalmani Regmi (Zoology, MSc in Biology)',
      'Ganesh Bhatta (Botany, MSc in Biology)',
      'Krishna Prasad Poudel (Social Studies, MA)',
    ],
    managementAndEducationBlock: [
      'Shyam Kumar Acharya (Business Studies, MBA)',
      'Sapana Subedi (Business Studies, MBS)',
      'Deepak Adhikari (Business Studies, MBS)',
      'Priyabrat Acharya (Economics, MA)',
      'Sulochana Banjade (Economics, MA)',
      'Keshab Raj Phokrel (Economics, MA)',
      'Tilak D.C. (Accountancy, MBS)',
      'Nim Bahadur Chaudhary (Accountancy, MBS)',
      'Sughosh Chhetry (Finance, MBS)',
      'Ishwari Prasad Ghimire (Finance, MBS)',
      'Arun Kumar Aryal (English, MA)',
      'Bimal Subedi (English, MA)',
      'Thamman Basnet (English, MA)',
      'Roshani Sharma (English, MA)',
    ],
  },
};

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

async function fetchLiveSummary(): Promise<{ status: string; summary: string; syncedAt: string }> {
  const syncedAt = new Date().toISOString();
  const paths = ['/', '/about', '/admission&aid', '/news-events'];
  try {
    const results = await Promise.allSettled(
      paths.map(async (p) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        try {
          const r = await fetch(`${BASE_SITE_URL}${p}`, {
            signal: controller.signal,
            headers: { 'User-Agent': 'DangValleyVirtualAssistant/1.0', Accept: 'text/html' },
          });
          if (!r.ok) return '';
          return `[Page ${p}]: ${stripHtmlToText(await r.text()).slice(0, 1100)}`;
        } finally {
          clearTimeout(timer);
        }
      })
    );
    const parts = results
      .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled' && Boolean(r.value))
      .map((r) => r.value);
    if (parts.length > 0) {
      return { status: 'live', summary: parts.join('\n\n'), syncedAt };
    }
  } catch {
    // fallback cleanly to verified baseline
  }
  return { status: 'baseline', summary: '', syncedAt };
}

async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function sanitizeMessages(messages: unknown): ChatTurn[] {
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

function extractReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  let extracted = raw;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      try {
        const inner = JSON.parse(parsed.error.message);
        if (inner?.error?.message) extracted = inner.error.message;
      } catch {
        extracted = parsed.error.message;
      }
    }
  } catch {
    // non-json error message
  }
  if (
    extracted.includes('API key not valid') ||
    extracted.includes('API_KEY_INVALID') ||
    extracted.includes('PERMISSION_DENIED')
  ) {
    return `${extracted} Please verify GEMINI_API_KEY in Vercel Environment Variables (or Settings > Secrets).`;
  }
  if (extracted.includes('RESOURCE_EXHAUSTED') || extracted.includes('429')) {
    return `${extracted} Please check your Gemini API quota or billing status.`;
  }
  return extracted || 'Failed to generate assistant response.';
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Too Many Requests');
}

export default async function handler(req: VercelRequest, res: ServerResponse) {
  let stage = 'init';
  const configuredModel = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const attemptedModels: string[] = [];
  const rawKey = process.env.GEMINI_API_KEY;
  const apiKey = rawKey ? rawKey.trim().replace(/^["']|["']$/g, '') : '';

  try {
    if (req.method !== 'POST') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    stage = 'parse_body';
    const body = await readJsonBody(req);
    const cleanMessages = sanitizeMessages(body.messages);
    if (cleanMessages.length === 0) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'At least one non-empty message is required.' }));
      return;
    }

    stage = 'check_api_key';
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      throw new Error('GEMINI_API_KEY is not configured in environment variables.');
    }

    stage = 'fetch_college_context';
    const live = await fetchLiveSummary();

    const systemInstruction = `You are a friendly, helpful virtual counselor at the admissions and student helpdesk of Dang Valley College and Dang Valley Secondary School (operated under the Dang Valley Education Group) in Bharatpur, Ghorahi-15, Dang, Lumbini Province, Nepal.

LANGUAGE & TONE:
- Respond naturally in the user's language (English, Nepali in Devanagari, or Romanized Nepali).
- Use warm, clear, everyday human language. Be concise, encouraging, and easy to follow.
- Format multi-item answers cleanly using Markdown headings, short bullet lists, bold highlights, and Markdown tables when comparing subjects/marks or GPA scholarship tiers.

STRICT GROUNDING RULES:
- Base your answers on the verified institution data and live website excerpts below.
- Do NOT invent specific fee amounts in NPR/Rupees, unverified exam dates, hostel fee rates, or courses not listed below; advise contacting the office at 082-561664 / 082-560884 or info@dangvalley.edu.np for exact current fees or unpublished notices.

VERIFIED INSTITUTION DATA:
${JSON.stringify(DANG_VALLEY_BASELINE, null, 2)}

LIVE WEBSITE EXCERPTS (${live.status} at ${live.syncedAt}):
${live.summary || 'Using verified baseline records from https://www.dangvalley.edu.np/.'}`;

    stage = 'gemini_stream';
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const contents = cleanMessages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content.trim() }],
    }));

    const candidateModels =
      !process.env.GEMINI_MODEL && configuredModel === DEFAULT_GEMINI_MODEL
        ? [DEFAULT_GEMINI_MODEL, 'gemini-3.1-flash-lite']
        : [configuredModel];

    let streamResponse: AsyncIterable<GenerateContentResponse> | null = null;
    let lastErr: unknown = null;

    for (const candidate of candidateModels) {
      attemptedModels.push(candidate);
      try {
        streamResponse = await ai.models.generateContentStream({
          model: candidate,
          contents,
          config:
            candidate === 'gemini-3.1-flash-lite'
              ? { systemInstruction }
              : {
                  systemInstruction,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
        });
        break;
      } catch (err) {
        lastErr = err;
        if (isQuotaError(err) && candidate !== candidateModels[candidateModels.length - 1]) {
          continue;
        }
        throw err;
      }
    }

    if (!streamResponse) {
      throw lastErr || new Error('Failed to open model stream.');
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    for await (const chunk of streamResponse) {
      const c = chunk as GenerateContentResponse;
      if (c.text) {
        res.write(`data: ${JSON.stringify({ text: c.text })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    const message = extractReadableError(err);
    const statusCode = isQuotaError(err) ? 429 : 500;
    const debug = {
      runtime: process.env.VERCEL ? 'vercel' : 'node',
      stage,
      model: configuredModel,
      attemptedModels,
      nodeVersion: process.version,
      hasApiKey: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
      apiKeyLength: apiKey ? apiKey.length : 0,
      startsWithAIza: apiKey.startsWith('AIza'),
      rawError: err instanceof Error ? err.message : String(err),
      timestamp: new Date().toISOString(),
    };

    if (!res.headersSent) {
      res.statusCode = statusCode;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: message, debug }));
    } else {
      res.write(`data: ${JSON.stringify({ error: message, debug })}\n\n`);
      res.end();
    }
  }
}
