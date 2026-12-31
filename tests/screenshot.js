'use strict';

var playwright = require('playwright');

var url = process.env.APP_URL || 'http://127.0.0.1:8765/';

async function main() {
  var browser = await playwright.chromium.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true
  });

  var views = [
    { name: 'landscape', width: 1024, height: 768 },
    { name: 'portrait', width: 768, height: 1024 },
    { name: 'phone', width: 375, height: 667 }
  ];

  for (var i = 0; i < views.length; i++) {
    var v = views[i];
    var context = await browser.newContext({
      viewport: { width: v.width, height: v.height },
      deviceScaleFactor: 1
    });
    var page = await context.newPage();
    var errors = [];
    page.on('pageerror', function (err) { errors.push(String(err)); });
    page.on('console', function (msg) {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'tests/' + v.name + '.png', fullPage: true });
    console.log(v.name, 'title=', await page.title(), 'errors=', JSON.stringify(errors));
    await context.close();
  }

  await browser.close();
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
