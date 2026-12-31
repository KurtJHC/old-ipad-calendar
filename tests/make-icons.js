/*
 * Renders tests/icon-source.html at 1024×1024 with system Chrome (via
 * Playwright) and resizes it with macOS `sips` into the icons the app needs.
 *
 * Usage:
 *   NODE_PATH=/path/to/playwright/node_modules node tests/make-icons.js
 */
'use strict';

var path = require('path');
var fs = require('fs');
var cp = require('child_process');
var playwright = require('playwright');

var root = path.resolve(__dirname, '..');
var iconsDir = path.join(root, 'icons');
var source = 'file://' + path.join(__dirname, 'icon-source.html');
var master = path.join(__dirname, 'icon-master.png');

var sizes = [
  ['icon-512.png', 512],
  ['icon-192.png', 192],
  ['icon-180.png', 180],
  ['icon-152.png', 152],
  ['icon-120.png', 120],
  ['icon-76.png', 76],
  ['icon-60.png', 60],
  ['favicon-32.png', 32],
  ['favicon-16.png', 16]
];

function run() {
  return playwright.chromium.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true
  }).then(function (browser) {
    return browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 })
      .then(function (page) {
        return page.goto(source).then(function () {
          return page.screenshot({ path: master, clip: { x: 0, y: 0, width: 1024, height: 1024 } });
        }).then(function () {
          return browser.close();
        });
      });
  }).then(function () {
    for (var i = 1; i < sizes.length; i++) {
      var file = path.join(iconsDir, sizes[i][0]);
      cp.execFileSync('sips', ['-z', String(sizes[i][1]), String(sizes[i][1]), master, '--out', file], { stdio: 'ignore' });
    }
    console.log('Wrote ' + sizes.length + ' icons to ' + iconsDir);
  });
}

if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir);
}

run().catch(function (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
