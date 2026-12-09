import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { dayFiles, FIELDS, parseLine, readLines, type Reading } from './readingLog.ts';

const NAMESPACE = 'airQualityMonitor';
const CURSOR_FILE = 'metricForwardedUntil.txt';
const READINGS_PER_REQUEST = 1000;
const REQUEST_TIMEOUT_MS = 30_000;

export type Metric = {
  namespace: string;
  path: string;
  idempotencyKey: string;
  timestamp: string;
  value: number;
};

export type SendMetrics = (metrics: Metric[]) => Promise<void>;

export function toMetrics(reading: Reading) {
  return FIELDS.flatMap((field): Metric[] => {
    const value = reading[field];
    if (value === null) {
      return [];
    }
    return [
      {
        namespace: NAMESPACE,
        path: field,
        idempotencyKey: `${reading.timestamp}.${field}`,
        timestamp: reading.timestamp,
        value,
      },
    ];
  });
}

export function createSender(url: string, token: string, shutdown: AbortSignal): SendMetrics {
  return async (metrics) => {
    const response = await fetch(new URL('/metrics', url), {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(metrics),
      signal: AbortSignal.any([shutdown, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    });
    if (!response.ok) {
      throw new Error(`Metric service answered ${response.status}: ${await response.text()}`);
    }
  };
}

export async function forwardPending(dir: string, send: SendMetrics) {
  const cursorFile = join(dir, CURSOR_FILE);
  let cursor = (await readFile(cursorFile, 'utf8').catch(() => '')).trim();
  let forwarded = 0;
  for (const file of await dayFiles(dir)) {
    const day = file.slice(0, 10);
    if (day < cursor.slice(0, 10)) {
      continue;
    }
    const readings = (await readLines(dir, `${day}T00:00:00.000Z`, `${day}T23:59:59.999Z`))
      .map(parseLine)
      .filter((reading) => reading.timestamp > cursor);
    for (let start = 0; start < readings.length; start += READINGS_PER_REQUEST) {
      const batch = readings.slice(start, start + READINGS_PER_REQUEST);
      const metrics = batch.flatMap(toMetrics);
      if (metrics.length > 0) {
        await send(metrics);
      }
      cursor = batch[batch.length - 1].timestamp;
      await writeFile(cursorFile, cursor);
      forwarded += batch.length;
    }
  }
  return forwarded;
}

export function createForwarder(dir: string, send: SendMetrics) {
  let running = false;
  return async () => {
    if (running) {
      return;
    }
    running = true;
    try {
      const forwarded = await forwardPending(dir, send);
      if (forwarded >= 100) {
        console.log(`Forwarded a backlog of ${forwarded} readings to the metric service`);
      }
    } catch (error) {
      console.error('Forwarding metrics failed, retrying on the next reading:', error);
    } finally {
      running = false;
    }
  };
}
