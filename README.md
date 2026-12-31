# Old iPad Calendar

A calm, low-power calendar web app for an old iPad stuck on **iOS 9.3.5 (Safari 9)**. It shows NSW public holidays, NSW school holidays, Chinese lunar dates and festivals, and your own events saved locally on the device. It works offline and can be added to the Home Screen as an app.

**Live site:** <https://kurtjhc.github.io/old-ipad-calendar/>

## Features

- **One simple block** with:
  - a **Today** panel (or selected day) showing the date, Chinese lunar date, zodiac year, and public/school/lunar tags;
  - **Events** for that day, with add, edit and delete;
  - a **month grid** (Monday-first, 6 rows) with public holidays, school holidays, lunar dates/festivals and an event dot;
  - compact **This month** and **Coming up** lists.
- **NSW public holidays** for 2027 and 2028.
- **NSW school holidays**, Eastern division, for the 2027 and 2028 school years (including the summer boundary ranges that fall in December 2026 and January 2029).
- **Chinese lunar calendar** 1900–2100 with lunar dates on each day and festivals marked: Chinese New Year, Lunar New Year's Eve, Lantern Festival, Qingming, Dragon Boat, Qixi, Mid-Autumn, Double Ninth and Laba.
- **Events** saved in `localStorage`; date can be changed when editing, so an event can move to another day.
- **Offline**: AppCache for iOS 9 Safari, a cache-first service worker for modern browsers.
- **Old-Safari-safe**: ES5 JavaScript only, no frameworks, no build step, no timers or polling, no external fonts/scripts/tracking, `-webkit-` flexbox prefixes, table-based month grid, 16px form fields, 44px-ish touch targets.
- **Home Screen app**: iOS web-app meta tags and PNG touch icons at 60/76/120/152/180 px.
- **Keyboard and touch**: arrow keys, Home/End, PageUp/PageDown, Escape to close dialogs, and horizontal swipe on the month grid on touch devices.
- **Accessibility**: labelled buttons/cells, live month title, focus trapping in dialogs, keyboard day navigation, status announcements.

## Layout

The page is a single main block rather than a calendar-plus-sidebar layout:

```
┌──────────────────────────────────────────────────────┐
│  TODAY / selected day details  │  Events  [+ Add]    │
├──────────────────────────────────────────────────────┤
│  ‹  Month Year  ›                                  Today │
│  Month grid (Mon–Sun, 6 rows)                        │
│  This month                    │  Coming up          │
├──────────────────────────────────────────────────────┤
│  Offline status                                  About │
└──────────────────────────────────────────────────────┘
```

On wide screens the day details and events sit side by side, with the month grid below. At 900px and narrower everything stacks vertically.

## Holiday data

Data lives in [`js/data.js`](js/data.js). Checked on **31 December 2026**.

### Public holidays — 2027 and 2028

- **2027** — the official NSW Government list at <https://www.nsw.gov.au/about-nsw/public-holidays> (14 dates, including additional days for Anzac Day and Christmas/Boxing Day).
- **2028** — at the time of checking, the NSW Government page published dates through 2027 only. The 2028 dates are **calculated** from the standard rules in the Public Holidays Act 2010 (NSW):
  - New Year's Day: Saturday 1 January, with additional holiday Monday 3 January
  - Australia Day: Wednesday 26 January
  - Easter: Good Friday 14 April, Easter Saturday 15 April, Easter Sunday 16 April, Easter Monday 17 April
  - Anzac Day: Tuesday 25 April (no substitute day)
  - King's Birthday: Monday 12 June
  - Labour Day: Monday 2 October
  - Christmas Day: Monday 25 December
  - Boxing Day: Tuesday 26 December

  Re-check against the official list when NSW publishes its 2028 calendar. The app's About dialog states this clearly.
- The **August Bank Holiday** is not a declared public holiday and is intentionally not shown. Local/regional public holidays are not included.

### School holidays — Eastern division

The app includes the 2027 and 2028 school years plus the summer boundary ranges:

| Holidays | Start | End |
| --- | --- | --- |
| Summer 2026–27 | 2026-12-18 | 2027-01-27 |
| Autumn 2027 | 2027-04-12 | 2027-04-23 |
| Winter 2027 | 2027-07-05 | 2027-07-16 |
| Spring 2027 | 2027-09-27 | 2027-10-08 |
| Summer 2027–28 | 2027-12-21 | 2028-01-28 |
| Autumn 2028 | 2028-04-10 | 2028-04-21 |
| Winter 2028 | 2028-07-10 | 2028-07-21 |
| Spring 2028 | 2028-10-03 | 2028-10-13 |
| Summer 2028–29 | 2028-12-22 | 2029-01-25 |

Sources: <https://www.nsw.gov.au/about-nsw/school-holidays> and the Department of Education's <https://education.nsw.gov.au/schooling/calendars/future-and-past-nsw-term-and-vacation-dates>. Western division summer dates differ and are not included.

### Lunar calendar and festivals

- [`js/lunar.js`](js/lunar.js) converts Gregorian dates to the Chinese lunar calendar for **1900-01-31 through 2100-12-31**. The compact 1900–2100 table was verified day-by-day for all 73,384 days against npm `lunar-javascript` with zero mismatches.
- Lunar festivals are computed from the lunar date. Qingming is solar and is listed explicitly for 2027-04-05 and 2028-04-04.
- Dates outside 1900–2100 still work as calendar days and can hold events; only the lunar line is omitted.

## Install on an old iPad (iOS 9.3.5)

1. Make sure the iPad is online and open <https://kurtjhc.github.io/old-ipad-calendar/> in **Safari**.
2. Wait until the bottom of the page says **Available offline**. This is AppCache saving the page and its assets on iOS 9.
3. Tap **Share → Add to Home Screen**, then **Add**.
4. Open the new **Calendar** icon once while still online. The Home Screen app has its own AppCache and its own storage, so let it save its offline copy too.
5. From then on, use the **Home Screen icon**. It opens without Safari's address bars and works without a network connection.

**Important on iOS 9:** Safari and the Home Screen web app have **separate `localStorage`**. Events entered in Safari do not appear in the Home Screen app, and vice versa. Pick the Home Screen icon for day-to-day use and enter events there. Removing the app icon or clearing Safari website data deletes that copy's events. There is no sync or export; events live only on this device.

### Updating the app later

When a new version is deployed, the iPad checks its offline cache the next time it is online. With AppCache, a small **Update ready — Reload** banner appears; tap **Reload** to switch to the new version. Modern browsers use the service worker instead and pick up the new cache when it is activated. If you use the app offline for a long time, reconnect occasionally so it can update.

## Offline implementation

- **iOS 9 Safari:** AppCache via `<html manifest="calendar.appcache">`. GitHub Pages must serve `.appcache` as `text/cache-manifest` (it is listed as `text/cache-manifest` in the project's MIME setup; the local test server does the same). The manifest caches every local asset, uses relative URLs so it works under the `/old-ipad-calendar/` project path, and leaves other requests to `NETWORK: *`.
- **Modern browsers:** `sw.js` with a cache-first strategy. It precaches the same set of assets under `CACHE_NAME`. Only same-origin `GET` requests are handled. Offline navigations fall back to the cached `index.html`.
- The service worker is preferred when `navigator.serviceWorker` exists; otherwise the app's status logic uses `window.applicationCache`, and if neither exists it shows **Online only**.
- Asset lists in `calendar.appcache` and `sw.js` must stay in sync. When changing any static file, bump both `# VERSION:` in `calendar.appcache` and `CACHE_NAME` in `sw.js`. `tests/static-checks.js` verifies the two lists match.

## Local development

No build step. Serve the folder over HTTP (not `file://`, because AppCache/service workers and localStorage origin rules need HTTP):

```bash
python3 tests/serve.py 8765
# open http://127.0.0.1:8765/
```

`tests/serve.py` mirrors the required MIME types, including `text/cache-manifest` for `.appcache`.

### Tests

```bash
# Static asset, iOS meta, offline cache, ES5 and data checks
# (optional: make acorn resolvable for a full ES5 parse; regex fallback otherwise)
node tests/static-checks.js

# End-to-end in Chrome via Playwright (171 checks)
NODE_PATH=/path/to/node_modules node tests/e2e.js

# Simulated iOS 9 branches: AppCache status/update UI and text date input
NODE_PATH=/path/to/node_modules node tests/legacy-fallbacks.js
```

The Playwright scripts use `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` on macOS. Set `APP_URL` to test another URL. `tests/make-icons.js` regenerates the PNG icons from `tests/icon-source.html` using Chrome + `sips`.

### File map

```
index.html              App shell, dialogs, iOS meta tags, AppCache manifest attribute
css/style.css           iOS 9-safe styles (flexbox + prefixes, table grid, responsive)
js/data.js              2027–2028 NSW public holidays, Eastern school holidays, Qingming
js/lunar.js             1900–2100 lunar conversion, English labels, festival lookup
js/app.js               Calendar, day panel, events, keyboard/swipe, offline status
manifest.webmanifest    Web app manifest (modern browsers)
sw.js                   Cache-first service worker
calendar.appcache       iOS 9 AppCache manifest
icons/                  PNG touch icons and favicons
tests/                  Static, end-to-end, legacy-fallback checks, local server, icon source
```

## Known limitations

- Holiday data covers 2027–2028 only (plus the boundary school-holiday ranges noted above). Other months still show lunar dates and events.
- School holidays are the **Eastern division** only. 2028 public holidays are calculated, not yet official.
- Events are device-local, single-user, and not synced or exported. Event titles are capped at 80 characters and notes at 160.
- Search, week/day views, recurring events, reminders and notifications are intentionally out of scope.
- No real old iPad was available in the development environment; the iOS 9 code paths are simulated in Chrome tests and the AppCache manifest/MIME setup is verified, so do a final check on the actual iPad.
