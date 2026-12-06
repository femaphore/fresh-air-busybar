# Fresh Air

Shows whether to open the windows based on outdoor weather, air quality, and dew point compared with your room.

## Front display

- **OPEN**: mild, dry air outside (about 20 minutes).
- **5 / 10 / 15 MIN**: short burst, scaled to outdoor cold, wind, or poor air.
- **WAIT**: rain, snow, storm, very poor air, higher dew point outside, or warmer air outside.

The pixel window shows the state (closed, one sash open, or wide open) with the current sky behind it.

## Back display

- **Now**: verdict, reason, outdoor vs. indoor temperature, humidity, dew point, wind, AQI, and when conditions next change.
- **Next 12 hours**: hourly bar chart of upcoming ventilation windows.

Turn the wheel to switch views. Press OK to refresh.

## Settings

- **Location**: Auto uses your bar's time zone city, or pick a location.
- **Room sensor URL**: optional local JSON endpoint with temperature and humidity (e.g. Shelly, Tasmota, or a custom sensor).
- **Room temperature** and **Room humidity**: indoor baseline when no sensor is set (defaults: 21 C, 50 %).
- **Units**: C and km/h, or F and mph.
- **Refresh interval**: 5 to 60 minutes (default: 15).
- **Chime**: plays when the verdict changes from WAIT to open.

## Data and privacy

Uses the public [Open-Meteo](https://open-meteo.com/) forecast and air quality APIs (CC BY 4.0) with no account or API key. Only your rounded coordinates (0.01 degree) are sent to Open-Meteo. See the [Open-Meteo terms](https://open-meteo.com/en/terms). MIT licensed.
