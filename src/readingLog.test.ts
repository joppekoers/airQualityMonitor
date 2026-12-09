import { expect, test } from 'bun:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appendReading, formatLine, parseLine, readLatest, readLines } from './readingLog.ts';
import { crc8, parseMeasurement, stripCrc } from './sen66.ts';
import { handleRequest, parseRange, stats } from './server.ts';

const reading = (timestamp: string, co2: number | null) => ({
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
  expect(parseLine(formatLine(original))).toEqual(original);
});

test('readLines returns only readings inside the range, across day files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aqm-'));
  await appendReading(dir, reading('2026-12-05T23:59:55.000Z', 500));
  await appendReading(dir, reading('2026-12-06T00:00:00.000Z', 600));
  await appendReading(dir, reading('2026-12-06T00:00:05.000Z', 700));

  const lines = await readLines(dir, '2026-12-05T23:59:55.000Z', '2026-12-06T00:00:00.000Z');

  expect(lines.map((line) => parseLine(line).co2)).toEqual([500, 600]);
  expect((await readLatest(dir))?.co2).toBe(700);
  expect(stats(lines).co2).toEqual({ min: 500, max: 600, avg: 550 });
  expect(stats(lines).noxIndex).toBeNull();
});

test('parseRange defaults to the last 24 hours and rejects bad input', () => {
  const now = new Date('2026-12-06T12:00:00.000Z');
  expect(parseRange(new URLSearchParams(), now)).toEqual({
    from: '2026-12-05T12:00:00.000Z',
    to: '2026-12-06T12:00:00.000Z',
  });
  expect(parseRange(new URLSearchParams('hours=1'), now)).toEqual({
    from: '2026-12-06T11:00:00.000Z',
    to: '2026-12-06T12:00:00.000Z',
  });
  expect(parseRange(new URLSearchParams('from=yesterday'), now)).toBeInstanceOf(Error);
  expect(parseRange(new URLSearchParams('hours=abc'), now)).toBeInstanceOf(Error);
});

test('the API serves the latest reading and rejects a bad range', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aqm-'));
  await appendReading(dir, reading(new Date().toISOString(), 650));

  const current = await handleRequest(dir, new Request('http://pi/current'));
  const badRange = await handleRequest(dir, new Request('http://pi/history?from=bad'));

  expect(await current.json()).toMatchObject({ co2: 650 });
  expect(badRange.status).toBe(400);
});

test('a sensor response is CRC checked and scaled, with unknown values as null', () => {
  const words = [123, 156, 170, 181, 4512, 4460, 1000, 0x7fff, 0xffff];
  const response = Buffer.concat(
    words.map((word) => {
      const bytes = Buffer.from([word >> 8, word & 0xff]);
      return Buffer.concat([bytes, Buffer.from([crc8(bytes)])]);
    }),
  );

  expect(crc8(Buffer.from([0xbe, 0xef]))).toBe(0x92);
  expect(parseMeasurement(stripCrc(response))).toEqual({
    pm1: 12.3,
    pm25: 15.6,
    pm4: 17,
    pm10: 18.1,
    humidity: 45.12,
    temperature: 22.3,
    vocIndex: 100,
    noxIndex: null,
    co2: null,
  });
  response[2] ^= 1;
  expect(() => stripCrc(response)).toThrow('CRC mismatch');
});
