# airQualityMonitor

Reads a Sensirion SEN66 (PM, temperature, humidity, VOC, NOx, CO2) from a Raspberry Pi over I2C, logs the readings to CSV and serves a dashboard.

![Dashboard](docs/dashboard.png)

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

The Raspberry Pi header pins used are 1, 3, 5 and 6: the first three pins of the left row and the third pin of the right row.

![Raspberry Pi GPIO pinout](docs/rpi-gpio-pinout.png)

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
sudo apt install -y i2c-tools unzip
curl -fsSL https://bun.sh/install | bash
i2cdetect -y 1
```

`i2cdetect` must show `6b`.

Bun needs a 64-bit Raspberry Pi OS: `uname -m` must print `aarch64`. That works on a Pi 3, 4, 5 or Zero 2 W. Bun does not run on a 32-bit OS or on a Pi 1 or the original Pi Zero.

## Deploy

On the laptop:

```sh
RPI_HOST=pi@raspberrypi.local ./sync.sh
```

This copies the code to `~/airQualityMonitor` on the Pi and runs `install.sh` there, which:

1. runs `bun install --production` (the only dependency is `ejs`, nothing is compiled),
2. installs `airqualitymonitor.service` into systemd,
3. enables it at boot and restarts it.

`install.sh` uses `sudo`, so the Pi user needs passwordless sudo (the Raspberry Pi OS default).

On the Pi:

```sh
systemctl status airqualitymonitor
journalctl -u airqualitymonitor -f
```

To run it by hand instead: `sudo systemctl stop airqualitymonitor && bun src/main.ts`. Options: `--interval 10` (seconds between readings), `--port 8080`, `--data-dir data`, `--bus 1` (I2C bus number). To change them for the service, edit `ExecStart` in `airqualitymonitor.service`.

## CSV log

One reading every 10 seconds is appended to `data/YYYY-MM-DD.csv` on the Pi, one file per UTC day (about 0.6 MB per day). Unknown values are empty cells. `sync.sh` never touches `data/`.

```
timestamp,pm1,pm25,pm4,pm10,temperature,humidity,vocIndex,noxIndex,co2
2026-12-06T16:13:42.497Z,1.2,2.5,3,3.1,21.37,45.1,100,1,612
```

## Metric forwarding

With `METRIC_TOKEN` set, every known value of every reading is also posted to the metric service (`https://metric.joppekoers.nl`, override with `METRIC_URL`), namespace `airQualityMonitor`, one path per CSV column (`pm25`, `co2`, ...). The token lives only on the Pi, in `~/airQualityMonitor/.env`, which Bun loads at start and `sync.sh` never touches:

```
METRIC_TOKEN=...
```

After every reading the service sends all readings newer than the timestamp in `data/metricForwardedUntil.txt`, 1000 readings per request. On the first run that file does not exist, so the whole CSV history is sent (the backfill). After an outage it continues where it stopped. Delete the file to send everything again; the metric service ignores readings it already has.

## Dashboard

Open `http://<pi-address>:8080/` in a browser. It is a dark, server-rendered page (EJS template in `src/views/dashboard.ejs`) with:

- the current value of each measurement with a status (good, moderate, poor, bad),
- a graph per measurement for the last hour, 6 hours, 24 hours or 7 days, with hover and arrow-key readout,
- an explanation of what each number means and which ranges are fine,
- a table with the same data as the graphs.

The page refreshes itself every minute. Graph values are averages over 240 intervals of the chosen range.

## HTTP API

Port 8080, no authentication, so keep it on your home network. All endpoints read from the CSV files.

| Endpoint | Returns |
|----------|---------|
| `/` | The dashboard (HTML). Query: `hours=1`, `6`, `24` or `168`. |
| `/api` | List of endpoints. |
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

All code is in `src/`:

- `i2c.ts`: talks to `/dev/i2c-1` directly, using `bun:ffi` for the one `ioctl` call that selects the sensor address.
- `sen66.ts`: the SEN66 I2C protocol (commands, CRC, value scaling), written from the datasheet.
- `readingLog.ts`: appends readings to the daily CSV files and reads them back.
- `server.ts`: the HTTP endpoints.
- `metricForwarder.ts`: posts readings to the metric service and remembers how far it got.
- `measures.ts`: per measurement the unit, the status ranges and the explanation text shown on the dashboard.
- `chart.ts`: averages readings into intervals and computes the graph geometry (scales, ticks, line paths).
- `dashboard.ts` and `views/dashboard.ejs`: render the dashboard page.
- `main.ts`: starts the server, then reads the sensor and logs in a loop.
- On the laptop: `bun install` once, then `bun test` runs the tests and `bun run typecheck` the type check.

## Reading the values

- CO2 is unknown for the first 5 to 6 seconds.
- NOx is unknown for the first 10 to 11 seconds.
- VOC and NOx are index values (VOC baseline 100, NOx baseline 1), not concentrations. See `docs/Info_Note_VOC_Index.pdf` and `docs/Info_Note_NOx_Index.pdf`.

## Docs

- `docs/PS_DS_SEN6x.pdf`: datasheet (pinout in section 3, I2C commands in section 4)
- `docs/rpi-gpio-pinout.png`: Raspberry Pi 40-pin header pinout, from the official Raspberry Pi documentation
- `docs/sen6x-pinout.png`: SEN66 connector pin layout
- `docs/PS_AN_SEN6x_Handling_Instructions_D1.pdf`
- `docs/sensirion_mechanical_design_and_assembly_guidelines_SEN6x_EN.pdf`
- `docs/PS_AN_SEN6x_Temperature_Compensation_and_Acceleration_Application_No.pdf`
- Sensirion's Python driver, the reference for command IDs and timings: https://github.com/Sensirion/python-i2c-sen66
