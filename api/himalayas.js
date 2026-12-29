const BASE_URL = 'https://himalayas.app/jobs/api/search';

function json(res, status, body) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return json(res, 405, { error: 'Method not allowed' });
  }

  const query = typeof req.query?.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const headers = { Accept: 'application/json' };
  if (process.env.HIMALAYAS_API_KEY) {
    headers.Authorization = `Bearer ${process.env.HIMALAYAS_API_KEY}`;
  }

  const searches = [
    { country: 'Kenya', ...(query ? { q: query } : {}), sort: 'recent', page: '1' },
    { worldwide: 'true', ...(query ? { q: query } : {}), sort: 'recent', page: '1' },
  ];

  try {
    const results = await Promise.allSettled(searches.map(async params => {
      const url = new URL(BASE_URL);
      for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(9000) });
      if (!response.ok) throw new Error(`Himalayas returned ${response.status}`);
      const payload = await response.json();
      return Array.isArray(payload.jobs) ? payload.jobs : [];
    }));
    const successful = results.filter(item => item.status === 'fulfilled');
    if (!successful.length) throw new Error('Job provider is temporarily unavailable');
    const unique = new Map();
    for (const result of successful) {
      for (const job of result.value) {
        if (job && typeof job.guid === 'string' && job.guid) unique.set(job.guid, job);
      }
    }
    return json(res, 200, {
      source: 'Himalayas',
      jobs: [...unique.values()],
      partial: successful.length !== results.length,
      fetchedAt: new Date().toISOString(),
    });
  } catch {
    return json(res, 502, { error: 'Himalayas job feed is temporarily unavailable' });
  }
}
