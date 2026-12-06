# airQualityMonitor

Reads a Sensirion SEN66 (PM, temperature, humidity, VOC, NOx, CO2) from a Raspberry Pi over I2C.

## Wiring

Connector on the sensor: 6-pin, 1.25 mm pitch (JST GH compatible, cable side `GHR-06V-S`). Pin 1 is marked in `docs/sen6x-pinout.png`. Cable colours are those of the Sensirion SEN6x jumper cable.

| SEN66 pin | Name | Cable colour | Raspberry Pi header pin |
|-----------|------|--------------|-------------------------|
| 1         | VDD  | red          | pin 1 (3V3)             |
| 2         | GND  | black        | pin 6 (GND)             |
| 3         | SDA  | green        | pin 3 (GPIO2 / SDA1)    |
| 4         | SCL  | yellow       | pin 5 (GPIO3 / SCL1)    |
| 5         | GND  | -            | leave unconnected       |
| 6         | VDD  | -            | leave unconnected       |

- VDD is 3.3 V (3.15 to 3.6 V). Do not connect it to a 5V pin.
- No external pull-up resistors are needed: the Pi has 1.8 kOhm pull-ups on GPIO2 and GPIO3.
- Keep the cable at 50 cm or shorter.
- The sensor draws about 90 mA on average and up to 350 mA in 2 ms peaks. Wire it with the Pi powered off.

## Raspberry Pi setup (once)

```sh
sudo raspi-config nonint do_i2c 0
sudo apt install -y i2c-tools nodejs npm build-essential
i2cdetect -y 1
```

`i2cdetect` must show `6b`.

## Deploy and run

On the laptop:

```sh
RPI_HOST=pi@raspberrypi.local ./sync.sh
```

On the Pi:

```sh
cd ~/airQualityMonitor
npm install
npm start
```

Needs Node 18 or newer (`node --version`). `npm install` compiles the `i2c-bus` native module on the Pi.

Options: `npm start -- --interval 5` (seconds between readings), `--bus 1` (I2C bus number).

## Code

- `sen66.ts`: the SEN66 I2C protocol (commands, CRC, value scaling), written from the datasheet.
- `read_sen66.ts`: resets the sensor, starts measuring and prints one line per reading.

## Reading the values

- CO2 shows `n/a` for the first 5 to 6 seconds.
- NOx shows `n/a` for the first 10 to 11 seconds.
- VOC and NOx are index values (VOC baseline 100, NOx baseline 1), not concentrations. See `docs/Info_Note_VOC_Index.pdf` and `docs/Info_Note_NOx_Index.pdf`.

## Docs

- `docs/PS_DS_SEN6x.pdf`: datasheet (pinout in section 3, I2C commands in section 4)
- `docs/PS_AN_SEN6x_Handling_Instructions_D1.pdf`
- `docs/sensirion_mechanical_design_and_assembly_guidelines_SEN6x_EN.pdf`
- `docs/PS_AN_SEN6x_Temperature_Compensation_and_Acceleration_Application_No.pdf`
- Sensirion's Python driver, the reference for command IDs and timings: https://github.com/Sensirion/python-i2c-sen66
