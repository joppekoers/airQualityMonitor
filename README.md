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

### Finding pin 1

Look at the side of the sensor with the connector (see `docs/sen6x-pinout.png`). The connector sits next to the round air outlet of the fan. Pin 6 is the pin closest to that round outlet, pin 1 is the pin furthest from it.

The plug is keyed and only fits one way. With the Sensirion cable, the red wire ends up on pin 1, furthest from the fan outlet.

A reversed pin order cannot damage the sensor: pins 1 and 6 are both VDD and pins 2 and 5 are both GND, so only SDA and SCL swap. If `i2cdetect` does not show `6b`, swap the SDA and SCL wires on the Pi.

## Raspberry Pi setup (once)

```sh
sudo raspi-config nonint do_i2c 0
sudo apt install -y i2c-tools nodejs npm build-essential
i2cdetect -y 1
```

`i2cdetect` must show `6b`. Needs Node 18 or newer (`node --version`).

## Deploy

On the laptop:

```sh
RPI_HOST=pi@raspberrypi.local ./sync.sh
```

This copies the code to `~/airQualityMonitor` on the Pi and runs `install.sh` there, which:

1. runs `npm install` (compiles the `i2c-bus` native module the first time),
2. installs `airqualitymonitor.service` into systemd,
3. enables it at boot and restarts it.

`install.sh` uses `sudo`, so the Pi user needs passwordless sudo (the Raspberry Pi OS default).

On the Pi:

```sh
systemctl status airqualitymonitor
journalctl -u airqualitymonitor -f
```

To run it by hand instead: `sudo systemctl stop airqualitymonitor && npm start`. Options: `--interval 5` (seconds between readings), `--port 8080`, `--data-dir data`, `--bus 1` (I2C bus number). To change them for the service, edit `ExecStart` in `airqualitymonitor.service`.

## CSV log

One reading every 5 seconds is appended to `data/YYYY-MM-DD.csv` on the Pi, one file per UTC day (about 1.2 MB per day). Unknown values are empty cells. `sync.sh` never touches `data/`.

```
timestamp,pm1,pm25,pm4,pm10,temperature,humidity,vocIndex,noxIndex,co2
2026-12-06T16:13:42.497Z,1.2,2.5,3,3.1,21.37,45.1,100,1,612
```

## HTTP API

Port 8080, no authentication, so keep it on your home network. All endpoints read from the CSV files.

| Endpoint | Returns |
|----------|---------|
| `/` | List of endpoints. |
| `/current` | Latest reading as JSON. |
| `/history` | Readings as a JSON array. Default: last 24 hours. |
| `/history.csv` | Same as `/history`, as CSV. |
| `/stats` | Min, max and average per value over the range. |
| `/health` | 200 when the latest reading is under 60 seconds old, otherwise 503. |

`/history`, `/history.csv` and `/stats` take `hours=6`, or `from=` and `to=` as ISO timestamps (UTC):

```sh
curl http://raspberrypi.local:8080/current
curl 'http://raspberrypi.local:8080/history?hours=6'
curl 'http://raspberrypi.local:8080/stats?from=2026-12-06T00:00:00Z&to=2026-12-07T00:00:00Z'
```

## Code

- `sen66.ts`: the SEN66 I2C protocol (commands, CRC, value scaling), written from the datasheet.
- `readingLog.ts`: appends readings to the daily CSV files and reads them back.
- `server.ts`: the HTTP endpoints.
- `main.ts`: starts the server, then reads the sensor and logs in a loop.
- `npm test` runs the tests, `npm run typecheck` the type check.

## Reading the values

- CO2 is unknown for the first 5 to 6 seconds.
- NOx is unknown for the first 10 to 11 seconds.
- VOC and NOx are index values (VOC baseline 100, NOx baseline 1), not concentrations. See `docs/Info_Note_VOC_Index.pdf` and `docs/Info_Note_NOx_Index.pdf`.

## Docs

- `docs/PS_DS_SEN6x.pdf`: datasheet (pinout in section 3, I2C commands in section 4)
- `docs/PS_AN_SEN6x_Handling_Instructions_D1.pdf`
- `docs/sensirion_mechanical_design_and_assembly_guidelines_SEN6x_EN.pdf`
- `docs/PS_AN_SEN6x_Temperature_Compensation_and_Acceleration_Application_No.pdf`
- Sensirion's Python driver, the reference for command IDs and timings: https://github.com/Sensirion/python-i2c-sen66
