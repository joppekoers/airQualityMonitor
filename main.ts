import { mkdir } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { openPromisified } from 'i2c-bus';
import { appendReading } from './readingLog.ts';
import { Sen66 } from './sen66.ts';
import { startServer } from './server.ts';

const { values } = parseArgs({
  options: {
    bus: { type: 'string', short: 'b', default: '1' },
    interval: { type: 'string', short: 'i', default: '5' },
    port: { type: 'string', short: 'p', default: '8080' },
    'data-dir': { type: 'string', short: 'd', default: 'data' },
  },
});

const shutdown = new AbortController();
process.on('SIGINT', () => shutdown.abort());
process.on('SIGTERM', () => shutdown.abort());

await mkdir(values['data-dir'], { recursive: true });
const server = startServer(values['data-dir'], Number(values.port));
console.log(`HTTP server on port ${values.port}, logging to ${values['data-dir']}/`);

const bus = await openPromisified(Number(values.bus));
const sensor = new Sen66(bus);
await sensor.reset();
console.log(`SEN66 serial: ${await sensor.serialNumber()}`);
await sensor.startMeasurement();
await sleep(1100);

try {
  while (!shutdown.signal.aborted) {
    try {
      const measurement = await sensor.readMeasurement();
      await appendReading(values['data-dir'], { timestamp: new Date().toISOString(), ...measurement });
    } catch (error) {
      console.error('Reading failed:', error);
    }
    await sleep(Number(values.interval) * 1000, undefined, { signal: shutdown.signal }).catch(() => undefined);
  }
} finally {
  server.close();
  await sensor.stopMeasurement();
  await bus.close();
}
