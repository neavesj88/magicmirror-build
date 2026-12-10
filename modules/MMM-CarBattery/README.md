# MMM-CarBattery

The car's battery as a battery icon, read from Home Assistant. Built for a BYD
through [hass-byd-vehicle](https://github.com/jkaberg/hass-byd-vehicle) and a Zeekr through
[zeekr_ev](https://github.com/Fryyyyy/zeekr_homeassistant); any integration with a
battery-percentage sensor works. One block per car in `config.js`; each polls on its own.

| State | Shows |
|---|---|
| Parked | fill + %, `ATTO 3 · 318 KM` |
| Charging | bolt, moving light, `ATTO 3 · FULL BY 14:30` (or `CHARGING` until the car reports a time) |
| HA hasn't heard from the car's service for `staleHours` | dimmed, `ATTO 3 · 9 H AGO` |
| Home Assistant unreachable | last reading, dimmed, `ATTO 3 · OFFLINE` |
| Nothing read yet | one dim line saying why |

Hidden together with MMM-BTCAud while MMM-WallyMap shows a trip.

## Setup

1. In Home Assistant: profile → Security → **Long-lived access tokens** → Create.
2. On the mirror, as `mirror`:
   ```sh
   nano ~/.config/mm-ha.token        # paste the token, one line
   chmod 600 ~/.config/mm-ha.token
   ```
   Read on every poll, so no restart is needed. Never put it in `config.js`:
   this repo is public.
3. Check the entity ids:
   ```sh
   node ~/MagicMirror/modules/MMM-CarBattery/find-entities.js http://<ha-address>:8123
   ```
   Put what it lists into the module's `entities` in `config/config-guest.js`.

## Options

| Option | Default | |
|---|---|---|
| `label` | `"Atto 3"` | first word of the line under the battery |
| `haUrl` | `"http://homeassistant.local:8123"` | |
| `tokenFile` | `"~/.config/mm-ha.token"` | |
| `entities.battery` | `"sensor.atto_3_battery_level"` | required, percent |
| `entities.range` | `"sensor.atto_3_range"` | optional, km |
| `entities.charging` | `"binary_sensor.atto_3_charging"` | optional, `on` while charging |
| `entities.remaining` | `"sensor.atto_3_charge_remaining_time"` | optional, time left to full: `HH:MM` (BYD) or `2h 53m` / `45m` (Zeekr) |
| `entities.updated` | `"sensor.atto_3_telemetry_last_updated"` | optional, any entity the integration writes on every poll (Zeekr: `sensor.vehicles_zeekr_7x_vehicle_status`). The battery sensor is only written when the % changes, so without this a parked car dims overnight |
| `updateInterval` | `60` | seconds between reads from Home Assistant |
| `staleHours` | `6` | dim once the car hasn't reported for this long |
| `lowPercent` | `20` | at or below, the outline dims and the % goes bold |

`entities` is replaced as a whole, not merged: give all five, or `null` for
any you don't want.

`_mockups/carbattery-harness.html` renders every state above from this code.
