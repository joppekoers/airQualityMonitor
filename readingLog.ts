import { existsSync } from 'node:fs';
import { appendFile, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Measurement } from './sen66.ts';

export type Reading = Measurement & { timestamp: string };

export const FIELDS = [
  'pm1',
  'pm25',
  'pm4',
  'pm10',
  'temperature',
  'humidity',
  'vocIndex',
  'noxIndex',
  'co2',
] as const satisfies readonly (keyof Measurement)[];

export const HEADER = ['timestamp', ...FIELDS].join(',');

export function formatLine(reading: Reading): string {
  return [reading.timestamp, ...FIELDS.map((field) => reading[field] ?? '')].join(',');
}

export function parseLine(line: string): Reading {
  const [timestamp, ...cells] = line.split(',');
  return {
    timestamp,
    ...(Object.fromEntries(
      FIELDS.map((field, i) => [field, cells[i] === '' || cells[i] === undefined ? null : Number(cells[i])]),
    ) as Measurement),
  };
}

export async function appendReading(dir: string, reading: Reading): Promise<void> {
  const file = join(dir, `${reading.timestamp.slice(0, 10)}.csv`);
  await appendFile(file, `${existsSync(file) ? '' : `${HEADER}\n`}${formatLine(reading)}\n`);
}

async function dayFiles(dir: string): Promise<string[]> {
  return (await readdir(dir)).filter((name) => /^\d{4}-\d{2}-\d{2}\.csv$/.test(name)).sort();
}

export async function readLines(dir: string, from: string, to: string): Promise<string[]> {
  const lines: string[] = [];
  for (const file of await dayFiles(dir)) {
    const day = file.slice(0, 10);
    if (day < from.slice(0, 10) || day > to.slice(0, 10)) {
      continue;
    }
    for (const line of (await readFile(join(dir, file), 'utf8')).split('\n')) {
      const timestamp = line.slice(0, Math.max(line.indexOf(','), 0));
      if (line !== HEADER && timestamp >= from && timestamp <= to) {
        lines.push(line);
      }
    }
  }
  return lines;
}

export async function readLatest(dir: string): Promise<Reading | null> {
  for (const file of (await dayFiles(dir)).reverse()) {
    const line = (await readFile(join(dir, file), 'utf8'))
      .split('\n')
      .findLast((candidate) => candidate !== '' && candidate !== HEADER);
    if (line !== undefined) {
      return parseLine(line);
    }
  }
  return null;
}
