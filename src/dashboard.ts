import { join } from 'node:path';
import ejs from 'ejs';
import { type Bucket, bucketReadings, buildChart, FULL_FORMAT, HEIGHT, WIDTH } from './chart.ts';
import { CHARTS, classify, LEVELS, type Measure, TILES } from './measures.ts';
import { parseLine, readLatest, readLines, type Reading } from './readingLog.ts';

const RANGES = [
  { hours: 1, label: 'Last hour' },
  { hours: 6, label: 'Last 6 hours' },
  { hours: 24, label: 'Last 24 hours' },
  { hours: 168, label: 'Last 7 days' },
];
const DEFAULT_HOURS = 24;
const BUCKET_COUNT = 240;
const STALE_AFTER_SECONDS = 60;

function tile(measure: Measure, latest: Reading | null) {
  const value = latest?.[measure.key] ?? null;
  if (value === null) {
    return { name: measure.name, unit: measure.unit, value: 'n/a', label: 'No data', level: LEVELS.none };
  }
  const band = classify(measure, value);
  return {
    name: measure.name,
    unit: measure.unit,
    value: value.toFixed(measure.decimals),
    label: band.label,
    level: LEVELS[band.level],
  };
}

function tableRow(bucket: Bucket) {
  return {
    time: FULL_FORMAT.format(bucket.time),
    cells: TILES.map((measure) => bucket.values[measure.key]?.toFixed(measure.decimals) ?? ''),
  };
}

export async function renderDashboard(dataDir: string, params: URLSearchParams) {
  const hours = RANGES.find((range) => range.hours === Number(params.get('hours')))?.hours ?? DEFAULT_HOURS;
  const to = Date.now();
  const from = to - hours * 3_600_000;
  const readings = (await readLines(dataDir, new Date(from).toISOString(), new Date(to).toISOString())).map(parseLine);
  const buckets = bucketReadings(readings, from, to, BUCKET_COUNT);
  const latest = await readLatest(dataDir);
  const ageSeconds = latest === null ? null : Math.round((to - new Date(latest.timestamp).getTime()) / 1000);
  return ejs.renderFile(join(import.meta.dir, 'views/dashboard.ejs'), {
    ranges: RANGES,
    hours,
    rangeLabel: RANGES.find((range) => range.hours === hours)?.label.toLowerCase(),
    updated: latest === null ? null : FULL_FORMAT.format(new Date(latest.timestamp)),
    stale: ageSeconds === null || ageSeconds > STALE_AFTER_SECONDS,
    tiles: TILES.map((measure) => tile(measure, latest)),
    charts: CHARTS.map((chart) => ({
      ...chart,
      unit: chart.series[0].unit,
      bands: chart.series[0].bands.map((band, index) => ({
        ...band,
        from: chart.series[0].bands[index - 1]?.upTo,
        style: LEVELS[band.level],
      })),
      model: buildChart(buckets, chart.series, from, to),
    })),
    tableColumns: TILES.map((measure) => (measure.unit === '' ? measure.name : `${measure.name} (${measure.unit})`)),
    tableRows: buckets.filter((bucket) => Object.values(bucket.values).some((value) => value !== null)).map(tableRow).reverse(),
    width: WIDTH,
    height: HEIGHT,
  });
}
