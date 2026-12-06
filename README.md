# Fresh Air

BUSY Bar app (`io.github.femaphore.window`) that answers one question: should you
air the room out now? The front display says OPEN, 5-15 MIN, or WAIT next to a
pixel window that opens with the verdict. The back shows the weather behind it
and a 12-hour outlook.

Catalog copy: [CATALOG.md](CATALOG.md).

## Controls

- **Wheel**: Now / Next 12 hours on the back display
- **OK**: refresh weather and settings
- **Back**: exit

## Development

Needs Node 24. The ventilation rules, screens, and art are pure, so
the tests run the `.ts` files directly:

```sh
npm ci
npm run typecheck
npm test
npm run build
```

`npm run app:install` and `npm run app:run` install and start it on a bar or the
emulator. The app talks to the bar with plain `fetch` in `src/bar.ts`; busy-lib's
generated client alone wanted a fifth of the 128 KiB heap.

## License

[MIT](LICENSE). Weather data by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).
