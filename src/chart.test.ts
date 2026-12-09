import { expect, test } from 'bun:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bucketReadings, buildChart, niceScale } from './chart.ts';
import { classify, MEASURES } from './measures.ts';
import { appendReading } from './readingLog.ts';
import { handleRequest } from './server.ts';

const reading = (timestamp: string, co2: number | null) => ({
  timestamp,
  pm1: 1,
  pm25: 2,
  pm4: 3,
  pm10: 4,
  temperature: 21,
  humidity: 45,
  vocIndex: 100,
  noxIndex: 1,
  co2,
});

test('niceScale widens a flat series to the minimum span on round ticks', () => {
  expect(niceScale(940, 950, 200)).toMatchObject({ min: 800, max: 1050, ticks: [800, 850, 900, 950, 1000, 1050] });
  expect(niceScale(0, 1, 5).min).toBe(0);
  expect(niceScale(21.2, 21.4, 2).ticks).toEqual([20, 20.5, 21, 21.5, 22, 22.5]);
});

test('bucketReadings averages per bucket and leaves empty buckets null', () => {
  const from = Date.parse('2026-12-06T10:00:00.000Z');
  const buckets = bucketReadings(
    [
      reading('2026-12-06T10:00:01.000Z', 600),
      reading('2026-12-06T10:00:06.000Z', 800),
      reading('2026-12-06T10:00:25.000Z', null),
    ],
    from,
    from + 30_000,
    3,
  );

  expect(buckets.map((bucket) => bucket.values.co2)).toEqual([700, null, null]);
  expect(buckets[2].values.pm25).toBe(2);
});

test('a gap in the data breaks the line instead of bridging it', () => {
  const from = Date.parse('2026-12-06T10:00:00.000Z');
  const buckets = bucketReadings(
    [reading('2026-12-06T10:00:01.000Z', 600), reading('2026-12-06T10:00:25.000Z', 700)],
    from,
    from + 30_000,
    3,
  );

  const chart = buildChart(buckets, [MEASURES.co2], from, from + 30_000);

  expect(chart?.lines[0].path.match(/M/g)).toHaveLength(2);
  expect(chart?.hover.points).toHaveLength(2);
});

test('classify picks the band a value falls in, including two-sided ranges', () => {
  expect(classify(MEASURES.co2, 799).label).toBe('Good');
  expect(classify(MEASURES.co2, 800).label).toBe('Stuffy');
  expect(classify(MEASURES.co2, 5000).label).toBe('Bad');
  expect(classify(MEASURES.temperature, 16).label).toBe('Cold');
  expect(classify(MEASURES.temperature, 30).label).toBe('Hot');
  expect(classify(MEASURES.vocIndex, 0).label).toBe('Starting up');
});

test('the dashboard renders current values, with and without data', async () => {
  const empty = await mkdtemp(join(tmpdir(), 'aqm-'));
  const filled = await mkdtemp(join(tmpdir(), 'aqm-'));
  await appendReading(filled, reading(new Date().toISOString(), 1234));

  const emptyPage = await (await handleRequest(empty, new Request('http://pi/'))).text();
  const filledPage = await (await handleRequest(filled, new Request('http://pi/?hours=1'))).text();

  expect(emptyPage).toContain('No readings yet.');
  expect(filledPage).toContain('1234');
  expect(filledPage).toContain('Poor');
  expect(filledPage).toContain('<svg');
});
