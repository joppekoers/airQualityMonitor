import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { appendReading, formatLine, parseLine, readLatest, readLines, type Reading } from './readingLog.ts';
import { parseRange, stats } from './server.ts';

const reading = (timestamp: string, co2: number | null): Reading => ({
  timestamp,
  pm1: 1.2,
  pm25: 2.5,
  pm4: 3,
  pm10: 3.1,
  temperature: 21.37,
  humidity: 45.1,
  vocIndex: 100,
  noxIndex: null,
  co2,
});

test('a reading with unknown values survives the CSV round trip', () => {
  const original = reading('2026-12-06T10:00:00.000Z', null);
  assert.deepEqual(parseLine(formatLine(original)), original);
});

test('readLines returns only readings inside the range, across day files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aqm-'));
  for (const [timestamp, co2] of [
    ['2026-12-05T23:59:55.000Z', 500],
    ['2026-12-06T00:00:00.000Z', 600],
    ['2026-12-06T00:00:05.000Z', 700],
  ] as const) {
    await appendReading(dir, reading(timestamp, co2));
  }

  const lines = await readLines(dir, '2026-12-05T23:59:55.000Z', '2026-12-06T00:00:00.000Z');

  assert.deepEqual(lines.map((line) => parseLine(line).co2), [500, 600]);
  assert.equal((await readLatest(dir))?.co2, 700);
  assert.deepEqual(stats(lines).co2, { min: 500, max: 600, avg: 550 });
  assert.equal(stats(lines).noxIndex, null);
});

test('parseRange defaults to the last 24 hours and rejects bad input', () => {
  const now = new Date('2026-12-06T12:00:00.000Z');
  assert.deepEqual(parseRange(new URLSearchParams(), now), {
    from: '2026-12-05T12:00:00.000Z',
    to: '2026-12-06T12:00:00.000Z',
  });
  assert.deepEqual(parseRange(new URLSearchParams('hours=1'), now), {
    from: '2026-12-06T11:00:00.000Z',
    to: '2026-12-06T12:00:00.000Z',
  });
  assert.ok(parseRange(new URLSearchParams('from=yesterday'), now) instanceof Error);
  assert.ok(parseRange(new URLSearchParams('hours=abc'), now) instanceof Error);
});
