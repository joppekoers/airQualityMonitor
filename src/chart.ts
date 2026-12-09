import { FIELDS, type Reading } from './readingLog.ts';
import { type Measure, SERIES_COLORS } from './measures.ts';

export const WIDTH = 480;
export const HEIGHT = 200;
const PLOT = { left: 40, right: WIDTH - 46, top: 12, bottom: HEIGHT - 24 };
const TIME_STEPS_MINUTES = [5, 10, 15, 30, 60, 120, 180, 360, 720, 1440];
const MAX_TIME_TICKS = 6;

const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const DAY_FORMAT = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric' });
export const FULL_FORMAT = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export type Bucket = { time: number; values: Record<(typeof FIELDS)[number], number | null> };

function average(values: number[]) {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function bucketReadings(readings: Reading[], from: number, to: number, count: number) {
  const size = (to - from) / count;
  const groups: Reading[][] = Array.from({ length: count }, () => []);
  for (const reading of readings) {
    const index = Math.floor((new Date(reading.timestamp).getTime() - from) / size);
    groups[Math.min(Math.max(index, 0), count - 1)].push(reading);
  }
  return groups.map((group, index) => ({
    time: from + (index + 0.5) * size,
    values: Object.fromEntries(
      FIELDS.map((field) => [field, average(group.map((reading) => reading[field]).filter((value) => value !== null))]),
    ) as Bucket['values'],
  }));
}

export function niceScale(dataMin: number, dataMax: number, minSpan: number) {
  const padding = Math.max(minSpan - (dataMax - dataMin), 0) / 2;
  const low = dataMin - padding < 0 && dataMin >= 0 ? 0 : dataMin - padding;
  const high = Math.max(dataMax + padding, low + minSpan);
  const rough = (high - low) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rough) ?? rough;
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(high / step) * step;
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) =>
    Number((min + index * step).toFixed(6)),
  );
  return { min, max, step, ticks };
}

export function timeTicks(from: number, to: number) {
  const stepMinutes =
    TIME_STEPS_MINUTES.find((minutes) => (to - from) / (minutes * 60_000) <= MAX_TIME_TICKS) ?? 1440;
  const step = stepMinutes * 60_000;
  const offset = -new Date(from).getTimezoneOffset() * 60_000;
  const first = Math.ceil((from + offset) / step) * step - offset;
  const format = stepMinutes >= 1440 ? DAY_FORMAT : TIME_FORMAT;
  return Array.from({ length: Math.floor((to - first) / step) + 1 }, (_, index) => first + index * step).map(
    (time) => ({ time, label: format.format(time) }),
  );
}

function scale(value: number, domainMin: number, domainMax: number, rangeMin: number, rangeMax: number) {
  return rangeMin + ((value - domainMin) / (domainMax - domainMin)) * (rangeMax - rangeMin);
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}

function linePath(points: ({ x: number; y: number } | null)[]) {
  return points
    .map((point, index) => (point === null ? '' : `${points[index - 1] ? 'L' : 'M'}${point.x} ${point.y}`))
    .join('');
}

function formatValue(value: number, measure: Measure) {
  return `${value.toFixed(measure.decimals)}${measure.unit === '' ? '' : ` ${measure.unit}`}`;
}

function thresholdLines(measure: Measure, yMin: number, yMax: number) {
  return measure.bands.flatMap((band, index) => {
    const next = measure.bands[index + 1];
    if (band.level === 'none' || next === undefined || band.upTo <= yMin || band.upTo >= yMax) {
      return [];
    }
    return [{ y: round(scale(band.upTo, yMin, yMax, PLOT.bottom, PLOT.top)), label: `${next.label} from ${band.upTo}` }];
  });
}

export function buildChart(buckets: Bucket[], series: Measure[], from: number, to: number) {
  const values = buckets.flatMap((bucket) => series.map((measure) => bucket.values[measure.key])).filter((v) => v !== null);
  if (values.length === 0) {
    return null;
  }
  const y = niceScale(Math.min(...values), Math.max(...values), series[0].minSpan);
  const lines = series.map((measure, index) => {
    const points = buckets.map((bucket) => {
      const value = bucket.values[measure.key];
      if (value === null) {
        return null;
      }
      return {
        x: round(scale(bucket.time, from, to, PLOT.left, PLOT.right)),
        y: round(scale(value, y.min, y.max, PLOT.bottom, PLOT.top)),
        text: formatValue(value, measure),
      };
    });
    return { name: measure.name, color: SERIES_COLORS[index], points, path: linePath(points), end: points.findLast((p) => p !== null) };
  });
  return {
    plot: PLOT,
    lines,
    yTicks: y.ticks.map((tick) => ({
      y: round(scale(tick, y.min, y.max, PLOT.bottom, PLOT.top)),
      label: tick.toFixed(y.step < 1 ? 1 : 0),
    })),
    xTicks: timeTicks(from, to).map((tick) => ({ x: round(scale(tick.time, from, to, PLOT.left, PLOT.right)), label: tick.label })),
    thresholds: thresholdLines(series[0], y.min, y.max),
    hover: {
      series: lines.map((line) => ({ name: line.name, color: line.color })),
      points: buckets.flatMap((bucket, index) => {
        const rows = lines.map((line) => line.points[index]);
        const first = rows.find((row) => row !== null);
        if (first === undefined) {
          return [];
        }
        return [{ x: first.x, label: FULL_FORMAT.format(bucket.time), rows: rows.map((row) => row && { y: row.y, text: row.text }) }];
      }),
    },
  };
}
