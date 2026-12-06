import type { FIELDS } from './readingLog.ts';

export type Field = (typeof FIELDS)[number];
export type Level = 'good' | 'moderate' | 'poor' | 'bad' | 'none';

export type Band = { upTo: number; level: Level; label: string; meaning: string };

export type Measure = {
  key: Field;
  name: string;
  unit: string;
  decimals: number;
  minSpan: number;
  bands: Band[];
};

export const LEVELS = {
  good: { color: '#0aac23', symbol: '✓' },
  moderate: { color: '#fbb315', symbol: '!' },
  poor: { color: '#f18a59', symbol: '!!' },
  bad: { color: '#dc3c3d', symbol: '✕' },
  none: { color: '#9c9c9c', symbol: '…' },
};

export const MEASURES = {
  co2: {
    key: 'co2',
    name: 'CO2',
    unit: 'ppm',
    decimals: 0,
    minSpan: 200,
    bands: [
      { upTo: 800, level: 'good', label: 'Good', meaning: 'Well ventilated.' },
      { upTo: 1200, level: 'moderate', label: 'Stuffy', meaning: 'Getting stuffy. Open a window soon.' },
      { upTo: 2000, level: 'poor', label: 'Poor', meaning: 'Poorly ventilated. Expect drowsiness and trouble concentrating.' },
      { upTo: Infinity, level: 'bad', label: 'Bad', meaning: 'Very poor ventilation. Air the room now.' },
    ],
  },
  pm25: {
    key: 'pm25',
    name: 'PM2.5',
    unit: 'µg/m³',
    decimals: 1,
    minSpan: 10,
    bands: [
      { upTo: 15, level: 'good', label: 'Good', meaning: 'Within the WHO guideline for a 24-hour average.' },
      { upTo: 35, level: 'moderate', label: 'Elevated', meaning: 'Above the WHO guideline. Fine for a short while; look for the source.' },
      { upTo: 55, level: 'poor', label: 'Poor', meaning: 'Unhealthy for sensitive people. Ventilate or run an air filter.' },
      { upTo: Infinity, level: 'bad', label: 'Bad', meaning: 'Unhealthy for everyone. Remove the source and clear the air.' },
    ],
  },
  pm10: {
    key: 'pm10',
    name: 'PM10',
    unit: 'µg/m³',
    decimals: 1,
    minSpan: 10,
    bands: [
      { upTo: 45, level: 'good', label: 'Good', meaning: 'Within the WHO guideline for a 24-hour average.' },
      { upTo: 100, level: 'moderate', label: 'Elevated', meaning: 'Above the WHO guideline.' },
      { upTo: 150, level: 'poor', label: 'Poor', meaning: 'Unhealthy for sensitive people.' },
      { upTo: Infinity, level: 'bad', label: 'Bad', meaning: 'Unhealthy for everyone.' },
    ],
  },
  temperature: {
    key: 'temperature',
    name: 'Temperature',
    unit: '°C',
    decimals: 1,
    minSpan: 2,
    bands: [
      { upTo: 17, level: 'poor', label: 'Cold', meaning: 'Too cold for a living space.' },
      { upTo: 19, level: 'moderate', label: 'Cool', meaning: 'On the cool side.' },
      { upTo: 25, level: 'good', label: 'Comfortable', meaning: 'Fine for most people.' },
      { upTo: 28, level: 'moderate', label: 'Warm', meaning: 'On the warm side.' },
      { upTo: Infinity, level: 'poor', label: 'Hot', meaning: 'Sleep and concentration suffer.' },
    ],
  },
  humidity: {
    key: 'humidity',
    name: 'Humidity',
    unit: '%',
    decimals: 0,
    minSpan: 10,
    bands: [
      { upTo: 30, level: 'poor', label: 'Too dry', meaning: 'Dry air irritates eyes, skin and airways.' },
      { upTo: 40, level: 'moderate', label: 'Dry', meaning: 'A little dry.' },
      { upTo: 60, level: 'good', label: 'Comfortable', meaning: 'The ideal range.' },
      { upTo: 70, level: 'moderate', label: 'Humid', meaning: 'A little humid.' },
      { upTo: Infinity, level: 'poor', label: 'Too humid', meaning: 'Lasting high humidity encourages mould and dust mites.' },
    ],
  },
  vocIndex: {
    key: 'vocIndex',
    name: 'VOC index',
    unit: '',
    decimals: 0,
    minSpan: 50,
    bands: [
      { upTo: 1, level: 'none', label: 'Starting up', meaning: 'The sensor reports 0 while it starts up.' },
      { upTo: 150, level: 'good', label: 'Normal', meaning: 'Typical for this room. 100 is the average of the last 24 hours.' },
      { upTo: 250, level: 'moderate', label: 'Elevated', meaning: 'More VOCs than usual, for example from cooking or cleaning.' },
      { upTo: 400, level: 'poor', label: 'High', meaning: 'A strong VOC event. Ventilate.' },
      { upTo: Infinity, level: 'bad', label: 'Very high', meaning: 'Near the top of the scale (500). Ventilate and find the source.' },
    ],
  },
  noxIndex: {
    key: 'noxIndex',
    name: 'NOx index',
    unit: '',
    decimals: 0,
    minSpan: 5,
    bands: [
      { upTo: 1, level: 'none', label: 'Starting up', meaning: 'The sensor reports 0 while it starts up.' },
      { upTo: 20, level: 'good', label: 'Normal', meaning: 'Little or no NOx. 1 is the baseline.' },
      { upTo: 150, level: 'moderate', label: 'Elevated', meaning: 'A combustion source is active, for example a gas stove.' },
      { upTo: Infinity, level: 'poor', label: 'High', meaning: 'A strong NOx event. Ventilate.' },
    ],
  },
} satisfies Record<string, Measure>;

export const TILES: Measure[] = [
  MEASURES.co2,
  MEASURES.pm25,
  MEASURES.pm10,
  MEASURES.temperature,
  MEASURES.humidity,
  MEASURES.vocIndex,
  MEASURES.noxIndex,
];

export const SERIES_COLORS = ['#338ced', '#e76624'];

export const CHARTS = [
  {
    title: 'CO2',
    series: [MEASURES.co2],
    explanation: [
      'Carbon dioxide from breathing builds up in a closed room, so it shows how well the room is ventilated. Outdoor air is about 420 ppm.',
      'The sensor recalibrates itself on the assumption that it sees fresh air (about 400 ppm) at least once a week. Air the room regularly to keep the reading accurate.',
    ],
  },
  {
    title: 'Particulate matter',
    series: [MEASURES.pm25, MEASURES.pm10],
    explanation: [
      'Fine dust: tiny particles from cooking, candles, wood smoke, traffic and outdoor pollution. PM2.5 is the mass of particles smaller than 2.5 micrometres, which reach deep into the lungs. PM10 also includes coarser dust such as pollen.',
      'The WHO guideline is a 24-hour average of at most 15 µg/m³ for PM2.5 and 45 µg/m³ for PM10. The bands above the guideline are a rough guide. Short peaks while cooking are normal; the average matters most. The bands below are for PM2.5.',
    ],
  },
  {
    title: 'Temperature',
    series: [MEASURES.temperature],
    explanation: ['Air temperature at the sensor. The bands are comfort ranges, not health limits.'],
  },
  {
    title: 'Relative humidity',
    series: [MEASURES.humidity],
    explanation: [
      'How much water vapour the air holds, as a percentage of the most it can hold at this temperature. 40 to 60 % is the comfortable range.',
    ],
  },
  {
    title: 'VOC index',
    series: [MEASURES.vocIndex],
    explanation: [
      'Volatile organic compounds: gases from cooking, cleaning products, paint, furniture and people. This is not a concentration. It is a score from 1 to 500 that compares the air now with the average of the last 24 hours in this room, which is always 100.',
      'Above 100 means more VOCs than usual, below 100 means fewer. Sensirion suggests acting above 150; the higher bands are a rough guide. The score needs about a day of running to settle.',
    ],
  },
  {
    title: 'NOx index',
    series: [MEASURES.noxIndex],
    explanation: [
      'Nitrogen oxides come from burning: gas stoves, candles, fireplaces and traffic exhaust. Like the VOC index, this is a score from 1 to 500 relative to the last 24 hours, not a concentration.',
      '1 means there is (nearly) no NOx, which is the case most of the time. Sensirion suggests acting above 20; the higher bands are a rough guide.',
    ],
  },
];

export function classify(measure: Measure, value: number) {
  return measure.bands.find((band) => value < band.upTo) ?? measure.bands[measure.bands.length - 1];
}
