import type { PromisifiedBus } from 'i2c-bus';

const ADDRESS = 0x6b;

export type Measurement = {
  pm1: number | null;
  pm25: number | null;
  pm4: number | null;
  pm10: number | null;
  humidity: number | null;
  temperature: number | null;
  vocIndex: number | null;
  noxIndex: number | null;
  co2: number | null;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function crc8(data: Uint8Array): number {
  let crc = 0xff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x80 ? ((crc << 1) ^ 0x31) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc;
}

export function stripCrc(response: Buffer): Buffer {
  const data = Buffer.alloc((response.length / 3) * 2);
  for (let i = 0; i < response.length; i += 3) {
    if (crc8(response.subarray(i, i + 2)) !== response[i + 2]) {
      throw new Error(`CRC mismatch in word ${i / 3}`);
    }
    response.copy(data, (i / 3) * 2, i, i + 2);
  }
  return data;
}

export function parseMeasurement(data: Buffer): Measurement {
  const uint16 = (offset: number, divisor: number) => {
    const raw = data.readUInt16BE(offset);
    return raw === 0xffff ? null : raw / divisor;
  };
  const int16 = (offset: number, divisor: number) => {
    const raw = data.readInt16BE(offset);
    return raw === 0x7fff ? null : raw / divisor;
  };
  return {
    pm1: uint16(0, 10),
    pm25: uint16(2, 10),
    pm4: uint16(4, 10),
    pm10: uint16(6, 10),
    humidity: int16(8, 100),
    temperature: int16(10, 200),
    vocIndex: int16(12, 10),
    noxIndex: int16(14, 10),
    co2: uint16(16, 1),
  };
}

export class Sen66 {
  constructor(private readonly bus: PromisifiedBus) {}

  private async command(id: number, delayMs: number, responseWords = 0): Promise<Buffer> {
    await this.bus.i2cWrite(ADDRESS, 2, Buffer.from([id >> 8, id & 0xff]));
    await sleep(delayMs);
    if (responseWords === 0) {
      return Buffer.alloc(0);
    }
    const response = Buffer.alloc(responseWords * 3);
    await this.bus.i2cRead(ADDRESS, response.length, response);
    return stripCrc(response);
  }

  async reset(): Promise<void> {
    await this.command(0xd304, 1200);
  }

  async serialNumber(): Promise<string> {
    return (await this.command(0xd033, 20, 16)).toString('ascii').replace(/\0+$/, '');
  }

  async startMeasurement(): Promise<void> {
    await this.command(0x0021, 50);
  }

  async stopMeasurement(): Promise<void> {
    await this.command(0x0104, 1400);
  }

  async readMeasurement(): Promise<Measurement> {
    return parseMeasurement(await this.command(0x0300, 20, 9));
  }
}
