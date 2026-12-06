import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { openPromisified } from 'i2c-bus';
import { Sen66 } from './sen66.ts';

const { values } = parseArgs({
  options: {
    bus: { type: 'string', short: 'b', default: '1' },
    interval: { type: 'string', short: 'i', default: '2' },
  },
});

function fmt(value: number | null, unit: string, decimals = 1): string {
  if (value === null) {
    return 'n/a';
  }
  return `${value.toFixed(decimals)}${unit}`;
}

const bus = await openPromisified(Number(values.bus));
const sensor = new Sen66(bus);

let running = true;
process.on('SIGINT', () => {
  running = false;
});
process.on('SIGTERM', () => {
  running = false;
});

await sensor.reset();
console.log(`SEN66 serial: ${await sensor.serialNumber()}`);
await sensor.startMeasurement();
await sleep(1100);

try {
  while (running) {
    const m = await sensor.readMeasurement();
    console.log(
      [
        new Date().toISOString(),
        `PM1.0 ${fmt(m.pm1, '')}`,
        `PM2.5 ${fmt(m.pm25, '')}`,
        `PM4.0 ${fmt(m.pm4, '')}`,
        `PM10 ${fmt(m.pm10, ' ug/m3')}`,
        `T ${fmt(m.temperature, ' C', 2)}`,
        `RH ${fmt(m.humidity, ' %')}`,
        `VOC ${fmt(m.vocIndex, '', 0)}`,
        `NOx ${fmt(m.noxIndex, '', 0)}`,
        `CO2 ${fmt(m.co2, ' ppm', 0)}`,
      ].join('  '),
    );
    await sleep(Number(values.interval) * 1000);
  }
} finally {
  await sensor.stopMeasurement();
  await bus.close();
}
