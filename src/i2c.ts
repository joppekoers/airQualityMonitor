import { dlopen, FFIType } from 'bun:ffi';
import { closeSync, openSync, readSync, writeSync } from 'node:fs';

const I2C_SLAVE = 0x0703;

const libc = dlopen('libc.so.6', {
  ioctl: { args: [FFIType.i32, FFIType.u64, FFIType.u64], returns: FFIType.i32 },
});

export class I2cDevice {
  private readonly fd: number;

  constructor(busNumber: number, address: number) {
    this.fd = openSync(`/dev/i2c-${busNumber}`, 'r+');
    if (libc.symbols.ioctl(this.fd, I2C_SLAVE, address) < 0) {
      throw new Error(`Cannot select I2C address 0x${address.toString(16)} on bus ${busNumber}`);
    }
  }

  write(data: Uint8Array) {
    writeSync(this.fd, data);
  }

  read(length: number) {
    const buffer = Buffer.alloc(length);
    const bytesRead = readSync(this.fd, buffer, 0, length, null);
    if (bytesRead !== length) {
      throw new Error(`I2C read returned ${bytesRead} of ${length} bytes`);
    }
    return buffer;
  }

  close() {
    closeSync(this.fd);
  }
}
