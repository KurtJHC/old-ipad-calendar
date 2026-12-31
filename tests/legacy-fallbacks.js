/*
 * Simulates the two old-Safari (iOS 9) branches that modern Chrome cannot
 * exercise directly:
 *   1. No service workers -> AppCache status, update banner and swapCache.
 *   2. No native <input type="date"> -> text input with YYYY-MM-DD hint that
 *      still saves events.
 *
 * These checks alter the served files in-flight with Playwright routing; the
 * real files on disk are not touched. A real old iPad is still the final
 * check for AppCache itself.
 *
 * Usage:
 *   python3 tests/serve.py 8765 &
 *   NODE_PATH=/path/to/playwright/node_modules node tests/legacy-fallbacks.js
 */
'use strict';

var assert = require('assert');
var playwright = require('playwright');

var BASE = process.env.APP_URL || 'http://127.0.0.1:8765/';
var CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
var passed = 0;

function ok(condition, message) {
  assert.ok(condition, message);
  passed++;
  console.log('  ok - ' + message);
}

function eq(actual, expected, message) {
  assert.strictEqual(actual, expected, message + ' (got ' + JSON.stringify(actual) + ')');
  passed++;
  console.log('  ok - ' + message);
}

var FAKE_APPCACHE = [
  '(function () {',
  '  var listeners = {};',
  '  window.applicationCache = {',
  '    status: 1,',
  '    IDLE: 1,',
  '    UPDATEREADY: 4,',
  '    swapped: false,',
  '    addEventListener: function (type, fn) {',
  '      (listeners[type] = listeners[type] || []).push(fn);',
  '    },',
  '    _emit: function (type) {',
  '      var list = listeners[type] || [];',
  '      for (var i = 0; i < list.length; i++) { list[i]({ type: type }); }',
  '    },',
  '    swapCache: function () {',
  '      this.swapped = true;',
  '      try { sessionStorage.setItem("appcache-swapped", "1"); } catch (e) {}',
  '    }',
  '  };',
  '})();',
  ''
].join('\n');

async function testAppCacheFallback(browser) {
  console.log('Simulated iOS 9 AppCache branch (no service workers)');
  var context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (err) { errors.push(String(err)); });

  await page.route('**/js/app.js', async function (route) {
    var response = await route.fetch();
    var body = await response.text();
    var needle = "if ('serviceWorker' in navigator) {\n      registerServiceWorker(";
    ok(body.indexOf(needle) !== -1, 'initOffline service-worker branch located');
    body = body.replace(needle, 'if (false) {\n      registerServiceWorker(');
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: FAKE_APPCACHE + body });
  });

  await page.goto(BASE, { waitUntil: 'load' });
  eq(await page.locator('#offlineStatus').textContent(), 'Available offline', 'IDLE appcache shows Available offline');
  ok((await page.locator('#offlineStatus').getAttribute('class')).indexOf('is-ready') !== -1, 'status has is-ready class');
  eq(await page.locator('#updateBanner').isVisible(), false, 'update banner hidden initially');

  await page.evaluate(function () { window.applicationCache.status = 2; window.applicationCache._emit('checking'); });
  eq(await page.locator('#offlineStatus').textContent(), 'Available offline', 'checking does not hide Available offline');

  await page.evaluate(function () { window.applicationCache.status = 3; window.applicationCache._emit('downloading'); });
  eq(await page.locator('#offlineStatus').textContent(), 'Saving for offline use…', 'downloading shows saving status');

  await page.evaluate(function () { window.applicationCache.status = 1; window.applicationCache._emit('cached'); });
  eq(await page.locator('#offlineStatus').textContent(), 'Available offline', 'cached shows Available offline');

  await page.evaluate(function () { window.applicationCache.status = 4; window.applicationCache._emit('updateready'); });
  eq(await page.locator('#updateBanner').isVisible(), true, 'updateready shows Reload banner');
  eq(await page.locator('#offlineStatus').textContent(), 'Available offline', 'updateready keeps Available offline');

  await page.evaluate(function () { window.applicationCache.status = 1; window.applicationCache._emit('noupdate'); });
  eq(await page.locator('#offlineStatus').textContent(), 'Available offline', 'noupdate keeps Available offline');

  // Reload button calls swapCache() then reloads.
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load' }),
    page.click('#updateBtn')
  ]);
  eq(await page.evaluate(function () { return sessionStorage.getItem('appcache-swapped'); }), '1', 'Reload button called swapCache before reload');
  eq(await page.locator('#offlineStatus').textContent(), 'Available offline', 'page works after simulated update reload');

  await page.evaluate(function () { window.applicationCache._emit('error'); });
  eq(await page.locator('#offlineStatus').textContent(), 'Offline copy not ready', 'error event shows not-ready status');
  ok((await page.locator('#offlineStatus').getAttribute('class')).indexOf('is-error') !== -1, 'error status has is-error class');

  eq(errors.length, 0, 'no page errors in simulated AppCache branch (' + JSON.stringify(errors) + ')');
  await context.close();
}

async function testDateInputFallback(browser) {
  console.log('Simulated iOS 9 text date input');
  var context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (err) { errors.push(String(err)); });

  await page.route('**/index.html', async function (route) {
    var response = await route.fetch();
    var body = await response.text();
    var needle = '<input class="field-input" type="date" id="eventDate">';
    ok(body.indexOf(needle) !== -1, 'date input found in HTML');
    body = body.replace(needle, '<input class="field-input" type="text" id="eventDate">');
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: body });
  });
  // Root URL may serve index.html directly without a redirect; route the root too.
  await page.route(BASE, async function (route) {
    var response = await route.fetch();
    var body = await response.text();
    var needle = '<input class="field-input" type="date" id="eventDate">';
    body = body.replace(needle, '<input class="field-input" type="text" id="eventDate">');
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: body });
  });

  await page.route('**/js/app.js', async function (route) {
    var response = await route.fetch();
    var body = await response.text();
    var needle = "var nativeDate = probe.type === 'date';";
    ok(body.indexOf(needle) !== -1, 'date capability probe found in app.js');
    body = body.replace(needle, 'var nativeDate = false; /* simulated old Safari */');
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: body });
  });

  await page.goto(BASE, { waitUntil: 'load' });
  eq(await page.locator('#eventDate').getAttribute('type'), 'text', 'simulated old browser sees text input');
  eq(await page.locator('#eventDate').getAttribute('placeholder'), 'YYYY-MM-DD', 'placeholder set for text input');
  ok((await page.locator('#dateHint').textContent()).indexOf('YYYY-MM-DD') !== -1, 'date hint explains YYYY-MM-DD');

  await page.click('#addEventBtn');
  await page.fill('#eventTitle', 'Typed date event');
  await page.fill('#eventDate', '2027-02-06');
  await page.fill('#eventNote', 'Entered on a text field');
  await page.click('#saveEventBtn');
  eq(await page.locator('#eventModal').getAttribute('aria-hidden'), 'true', 'typed date saves');
  eq(await page.locator('#selNum').textContent(), '6', 'selection jumps to typed date');
  eq(await page.locator('#selMonthYear').textContent(), 'February 2027', 'view jumps to typed month');
  ok((await page.locator('#dayEvents').textContent()).indexOf('Typed date event') !== -1, 'event shown on typed date');

  await page.click('#addForDayBtn');
  await page.fill('#eventTitle', 'Bad typed date');
  await page.fill('#eventDate', '06/02/2027');
  await page.click('#saveEventBtn');
  ok((await page.locator('#formError').textContent()).indexOf('valid date') !== -1, 'non-ISO typed date rejected with message');
  eq(errors.length, 0, 'no page errors in date-input fallback (' + JSON.stringify(errors) + ')');
  await context.close();
}

async function main() {
  var browser = await playwright.chromium.launch({ executablePath: CHROME, headless: true });
  await testAppCacheFallback(browser);
  await testDateInputFallback(browser);
  await browser.close();
  console.log('\nAll ' + passed + ' legacy fallback checks passed.');
}

main().catch(function (err) {
  console.error('\nFAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
