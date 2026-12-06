import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import type { GenerateContentResponse } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { DANG_VALLEY_DATA } from './src/data/collegeData';
import {
  buildSystemInstruction,
  extractReadableError,
  fetchLiveCollegePages,
  getGeminiClient,
  openChatStreamWithRetry,
  sanitizeMessages,
} from './lib/collegeAssistant';
import quotaHandler from './api/quota';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Warm up live cache asynchronously on startup
  fetchLiveCollegePages(false).catch(() => {});

  app.get('/api/health', (_req, res) => {
    const rawKey = process.env.GEMINI_API_KEY;
    const apiKey = rawKey ? rawKey.trim().replace(/^["']|["']$/g, '') : '';
    res.json({
      ok: true,
      service: 'dang-valley-assistant',
      runtime: 'express',
      nodeVersion: process.version,
      model: (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim(),
      hasApiKey: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
      apiKeyLength: apiKey ? apiKey.length : 0,
      startsWithAIza: apiKey.startsWith('AIza'),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/quota', (req, res) => {
    quotaHandler(req, res);
  });

  app.get('/api/college-info', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === 'true';
      const live = await fetchLiveCollegePages(forceRefresh);
      res.json({
        college: DANG_VALLEY_DATA,
        liveSync: {
          lastSyncedAt: live.lastSyncedAt,
          sourceUrl: live.sourceUrl,
          livePagesChecked: live.livePagesChecked,
          liveNewsText: live.liveNewsText,
          syncStatus: live.syncStatus,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load college information',
      });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const cleanMessages = sanitizeMessages(req.body?.messages);

      if (cleanMessages.length === 0) {
        res.status(400).json({ error: 'At least one non-empty message is required.' });
        return;
      }

      const ai = getGeminiClient();
      const liveData = await fetchLiveCollegePages(false);
      const systemInstruction = buildSystemInstruction(liveData);

      const contents = cleanMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content.trim() }],
      }));

      const streamResponse = await openChatStreamWithRetry(ai, contents, systemInstruction);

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
      const rawKey = process.env.GEMINI_API_KEY;
      const apiKey = rawKey ? rawKey.trim().replace(/^["']|["']$/g, '') : '';
      const debug = {
        runtime: 'express',
        model: (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim(),
        nodeVersion: process.version,
        hasApiKey: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
        apiKeyLength: apiKey ? apiKey.length : 0,
        startsWithAIza: apiKey.startsWith('AIza'),
        rawError: err instanceof Error ? err.message : String(err),
        timestamp: new Date().toISOString(),
      };
      if (!res.headersSent) {
        res.status(500).json({ error: message, debug });
      } else {
        res.write(`data: ${JSON.stringify({ error: message, debug })}\n\n`);
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = process.env.DISABLE_HMR || 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    if (process.env.DISABLE_HMR === 'true') {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dang Valley Virtual Assistant running at http://localhost:${PORT}`);
  });
}

startServer();
