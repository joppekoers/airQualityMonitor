import { mkdir } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { I2cDevice } from './i2c.ts';
import { createForwarder, createSender } from './metricForwarder.ts';
import { appendReading } from './readingLog.ts';
import { SEN66_ADDRESS, Sen66 } from './sen66.ts';
import { handleRequest } from './server.ts';

const { values } = parseArgs({
  options: {
    bus: { type: 'string', short: 'b', default: '1' },
    interval: { type: 'string', short: 'i', default: '10' },
    port: { type: 'string', short: 'p', default: '8080' },
    'data-dir': { type: 'string', short: 'd', default: 'data' },
  },
});

const shutdown = new AbortController();
process.on('SIGINT', () => shutdown.abort());
process.on('SIGTERM', () => shutdown.abort());

await mkdir(values['data-dir'], { recursive: true });
const server = Bun.serve({
  port: Number(values.port),
  fetch: (request) => handleRequest(values['data-dir'], request),
});
console.log(`HTTP server on port ${server.port}, logging to ${values['data-dir']}/`);

const metricToken = process.env.METRIC_TOKEN;
if (metricToken === undefined) {
  console.log('METRIC_TOKEN is not set, not forwarding readings to the metric service');
}
const forwardReadings =
  metricToken === undefined
    ? undefined
    : createForwarder(
        values['data-dir'],
        createSender(process.env.METRIC_URL ?? 'https://metric.joppekoers.nl', metricToken, shutdown.signal),
      );

const device = new I2cDevice(Number(values.bus), SEN66_ADDRESS);
const sensor = new Sen66(device);
await sensor.reset();
console.log(`SEN66 serial: ${await sensor.serialNumber()}`);
await sensor.startMeasurement();
await sleep(1100);

try {
  while (!shutdown.signal.aborted) {
    try {
      const measurement = await sensor.readMeasurement();
      await appendReading(values['data-dir'], { timestamp: new Date().toISOString(), ...measurement });
      void forwardReadings?.();
    } catch (error) {
      console.error('Reading failed:', error);
    }
    await sleep(Number(values.interval) * 1000, undefined, { signal: shutdown.signal }).catch(() => undefined);
  }
} finally {
  await server.stop();
  await sensor.stopMeasurement();
  device.close();
}
