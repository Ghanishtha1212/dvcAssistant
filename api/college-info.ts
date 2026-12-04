import type { IncomingMessage, ServerResponse } from 'node:http';
import { DANG_VALLEY_DATA } from '../src/data/collegeData';
import { fetchLiveCollegePages } from '../lib/collegeAssistant';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const forceRefresh = url.searchParams.get('refresh') === 'true';
    const live = await fetchLiveCollegePages(forceRefresh);

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        college: DANG_VALLEY_DATA,
        liveSync: {
          lastSyncedAt: live.lastSyncedAt,
          sourceUrl: live.sourceUrl,
          livePagesChecked: live.livePagesChecked,
          liveNewsText: live.liveNewsText,
          syncStatus: live.syncStatus,
        },
      })
    );
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Failed to load college information',
      })
    );
  }
}
