import type { IncomingMessage, ServerResponse } from 'node:http';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const r = await fetch('https://www.dangvalley.edu.np/', {
      headers: { 'User-Agent': 'DangValleyVirtualAssistant/1.0' },
    });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: true,
        source: 'https://www.dangvalley.edu.np/',
        upstreamStatus: r.status,
        checkedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Failed to reach dangvalley.edu.np',
      })
    );
  }
}
