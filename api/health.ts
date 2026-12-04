import type { IncomingMessage, ServerResponse } from 'node:http';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  const rawKey = process.env.GEMINI_API_KEY;
  const apiKey = rawKey ? rawKey.trim().replace(/^["']|["']$/g, '') : '';

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(
    JSON.stringify({
      ok: true,
      service: 'dang-valley-assistant',
      runtime: process.env.VERCEL ? 'vercel' : 'node',
      nodeVersion: process.version,
      model: (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim(),
      hasApiKey: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
      apiKeyLength: apiKey ? apiKey.length : 0,
      startsWithAIza: apiKey.startsWith('AIza'),
      timestamp: new Date().toISOString(),
    })
  );
}
