import { renderDashboard } from './dashboard.ts';
import { FIELDS, HEADER, parseLine, readLatest, readLines, type Reading } from './readingLog.ts';

const STALE_AFTER_SECONDS = 60;
const CORS = { 'access-control-allow-origin': '*' };

const ENDPOINTS = {
  '/': 'Dashboard (HTML). Query: hours=1, 6, 24 or 168.',
  '/current': 'Latest reading.',
  '/history': 'Readings as JSON. Query: hours=24 (default), or from= and to= as ISO timestamps.',
  '/history.csv': 'Same as /history, as CSV.',
  '/stats': 'Min, max and average per value. Same query as /history.',
  '/health': 'Status 200 when the latest reading is under 60 seconds old, else 503.',
};

function json(status: number, body: unknown) {
  return Response.json(body, { status, headers: CORS });
}

export function parseRange(params: URLSearchParams, now: Date) {
  const to = new Date(params.get('to') ?? now);
  const hours = Number(params.get('hours') ?? 24);
  const fromParam = params.get('from');
  const from = fromParam === null ? new Date(to.getTime() - hours * 3_600_000) : new Date(fromParam);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return new Error('from, to and hours must be valid: ISO timestamps for from and to, a number for hours.');
  }
  return { from: from.toISOString(), to: to.toISOString() };
}

function fieldStats(readings: Reading[], field: (typeof FIELDS)[number]) {
  const values = readings.map((reading) => reading[field]).filter((value) => value !== null);
  if (values.length === 0) {
    return null;
  }
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    avg: Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)),
  };
}

export function stats(lines: string[]) {
  const readings = lines.map(parseLine);
  return Object.fromEntries(FIELDS.map((field) => [field, fieldStats(readings, field)]));
}

async function latestResponse(dataDir: string, pathname: string) {
  const latest = await readLatest(dataDir);
  if (latest === null) {
    return json(503, { error: 'No readings yet.' });
  }
  if (pathname === '/current') {
    return json(200, latest);
  }
  const ageSeconds = Math.round((Date.now() - new Date(latest.timestamp).getTime()) / 1000);
  const ok = ageSeconds < STALE_AFTER_SECONDS;
  return json(ok ? 200 : 503, { ok, lastReading: latest.timestamp, ageSeconds });
}

async function rangeResponse(dataDir: string, url: URL) {
  const range = parseRange(url.searchParams, new Date());
  if (range instanceof Error) {
    return json(400, { error: range.message });
  }
  const lines = await readLines(dataDir, range.from, range.to);
  if (url.pathname === '/history.csv') {
    return new Response(`${[HEADER, ...lines].join('\n')}\n`, { headers: { ...CORS, 'content-type': 'text/csv' } });
  }
  if (url.pathname === '/stats') {
    return json(200, { ...range, count: lines.length, ...stats(lines) });
  }
  return json(200, lines.map(parseLine));
}

export async function handleRequest(dataDir: string, request: Request) {
  try {
    const url = new URL(request.url);
    if (url.pathname === '/') {
      return new Response(await renderDashboard(dataDir, url.searchParams), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    if (url.pathname === '/api') {
      return json(200, ENDPOINTS);
    }
    if (url.pathname === '/current' || url.pathname === '/health') {
      return await latestResponse(dataDir, url.pathname);
    }
    if (['/history', '/history.csv', '/stats'].includes(url.pathname)) {
      return await rangeResponse(dataDir, url);
    }
    return json(404, { error: 'Not found.', endpoints: ENDPOINTS });
  } catch (error) {
    console.error('Request failed:', error);
    return json(500, { error: 'Internal error.' });
  }
}
