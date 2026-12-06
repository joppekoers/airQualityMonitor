import { createServer, type Server, type ServerResponse } from 'node:http';
import { FIELDS, HEADER, parseLine, readLatest, readLines } from './readingLog.ts';

const STALE_AFTER_SECONDS = 60;

const ENDPOINTS = {
  '/current': 'Latest reading.',
  '/history': 'Readings as JSON. Query: hours=24 (default), or from= and to= as ISO timestamps.',
  '/history.csv': 'Same as /history, as CSV.',
  '/stats': 'Min, max and average per value. Same query as /history.',
  '/health': 'Status 200 when the latest reading is under 60 seconds old, else 503.',
};

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(`${JSON.stringify(body)}\n`);
}

export function parseRange(params: URLSearchParams, now: Date): { from: string; to: string } | Error {
  const to = new Date(params.get('to') ?? now);
  const hours = Number(params.get('hours') ?? 24);
  const fromParam = params.get('from');
  const from = fromParam === null ? new Date(to.getTime() - hours * 3_600_000) : new Date(fromParam);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return new Error('from, to and hours must be valid: ISO timestamps for from and to, a number for hours.');
  }
  return { from: from.toISOString(), to: to.toISOString() };
}

export function stats(lines: string[]) {
  const readings = lines.map(parseLine);
  return Object.fromEntries(
    FIELDS.map((field) => {
      const values = readings.map((reading) => reading[field]).filter((value) => value !== null);
      if (values.length === 0) {
        return [field, null];
      }
      return [
        field,
        {
          min: Math.min(...values),
          max: Math.max(...values),
          avg: Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)),
        },
      ];
    }),
  );
}

export function startServer(dataDir: string, port: number): Server {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname === '/') {
        return sendJson(res, 200, ENDPOINTS);
      }
      if (url.pathname === '/current' || url.pathname === '/health') {
        const latest = await readLatest(dataDir);
        if (latest === null) {
          return sendJson(res, 503, { error: 'No readings yet.' });
        }
        if (url.pathname === '/current') {
          return sendJson(res, 200, latest);
        }
        const ageSeconds = Math.round((Date.now() - new Date(latest.timestamp).getTime()) / 1000);
        const ok = ageSeconds < STALE_AFTER_SECONDS;
        return sendJson(res, ok ? 200 : 503, { ok, lastReading: latest.timestamp, ageSeconds });
      }
      if (['/history', '/history.csv', '/stats'].includes(url.pathname)) {
        const range = parseRange(url.searchParams, new Date());
        if (range instanceof Error) {
          return sendJson(res, 400, { error: range.message });
        }
        const lines = await readLines(dataDir, range.from, range.to);
        if (url.pathname === '/history.csv') {
          res.writeHead(200, { 'content-type': 'text/csv', 'access-control-allow-origin': '*' });
          return res.end(`${[HEADER, ...lines].join('\n')}\n`);
        }
        if (url.pathname === '/stats') {
          return sendJson(res, 200, { ...range, count: lines.length, ...stats(lines) });
        }
        return sendJson(res, 200, lines.map(parseLine));
      }
      sendJson(res, 404, { error: 'Not found.', endpoints: ENDPOINTS });
    } catch (error) {
      console.error('Request failed:', error);
      sendJson(res, 500, { error: 'Internal error.' });
    }
  }).listen(port);
}
