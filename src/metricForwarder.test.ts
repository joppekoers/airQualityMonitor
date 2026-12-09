import { expect, test } from 'bun:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { forwardPending, type Metric } from './metricForwarder.ts';
import { appendReading } from './readingLog.ts';

const reading = (timestamp: string, co2: number | null) => ({
  timestamp,
  pm1: null,
  pm25: 2.5,
  pm4: null,
  pm10: null,
  temperature: null,
  humidity: null,
  vocIndex: null,
  noxIndex: null,
  co2,
});

test('forwarding sends every known value once and resumes after a failure', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aqm-'));
  await appendReading(dir, reading('2026-12-05T23:59:55.000Z', 500));
  await appendReading(dir, reading('2026-12-06T00:00:00.000Z', null));
  const sent: Metric[] = [];
  const send = async (metrics: Metric[]) => {
    sent.push(...metrics);
  };

  // act
  const backfilled = await forwardPending(dir, send);
  await appendReading(dir, reading('2026-12-06T00:00:05.000Z', 700));
  const failed = await forwardPending(dir, () => Promise.reject(new Error('offline'))).catch(() => 'failed');
  const afterFailure = await forwardPending(dir, send);
  const nothingNew = await forwardPending(dir, send);

  // assert
  expect([backfilled, failed, afterFailure, nothingNew]).toEqual([2, 'failed', 1, 0]);
  expect(sent.map((metric) => `${metric.idempotencyKey}=${metric.value}`)).toEqual([
    '2026-12-05T23:59:55.000Z.pm25=2.5',
    '2026-12-05T23:59:55.000Z.co2=500',
    '2026-12-06T00:00:00.000Z.pm25=2.5',
    '2026-12-06T00:00:05.000Z.pm25=2.5',
    '2026-12-06T00:00:05.000Z.co2=700',
  ]);
  expect(sent[0]).toEqual({
    namespace: 'airQualityMonitor',
    path: 'pm25',
    idempotencyKey: '2026-12-05T23:59:55.000Z.pm25',
    timestamp: '2026-12-05T23:59:55.000Z',
    value: 2.5,
  });
});
