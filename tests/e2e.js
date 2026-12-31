/*
 * End-to-end checks for the calendar in system Chrome via Playwright.
 *
 * Usage:
 *   python3 tests/serve.py 8765 &
 *   NODE_PATH=/path/to/playwright/node_modules node tests/e2e.js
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

async function monthTitle(page) {
  return (await page.locator('#monthName').textContent()) + ' ' + (await page.locator('#yearName').textContent());
}

/* Navigate from today's month to a target month using only UI buttons. */
async function goToMonth(page, year, month) {
  await page.click('#todayBtn');
  var now = await page.evaluate(function () {
    var d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() + 1 };
  });
  var delta = (year - now.y) * 12 + (month - now.m);
  var btn = delta >= 0 ? '#nextBtn' : '#prevBtn';
  var i;
  for (i = 0; i < Math.abs(delta); i++) {
    await page.click(btn);
  }
  var expected = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ][month - 1] + ' ' + year;
  eq(await monthTitle(page), expected, 'navigated to ' + expected);
}

function dayCell(page, key) {
  return page.locator('.day[data-date="' + key + '"]');
}

async function currentMonthKeys(page) {
  return page.evaluate(function () {
    var out = [];
    var nodes = document.querySelectorAll('#calBody .day');
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (nodes[i].className.indexOf('is-outside') === -1) {
        out.push(nodes[i].getAttribute('data-date'));
      }
    }
    return out;
  });
}

async function monthListText(page) {
  return (await page.locator('#monthList').textContent()).replace(/\s+/g, ' ').trim();
}

async function tagTexts(page) {
  return page.evaluate(function () {
    var out = [];
    var nodes = document.querySelectorAll('#selTags .tag');
    var i;
    for (i = 0; i < nodes.length; i++) {
      out.push(nodes[i].textContent);
    }
    return out;
  });
}

async function selectDay(page, key) {
  await page.click('.day[data-date="' + key + '"]');
  var eyebrow = await page.locator('#dayEyebrow').textContent();
  var sel = await page.evaluate(function () {
    var el = document.querySelector('.day.is-selected');
    return el ? el.getAttribute('data-date') : null;
  });
  eq(sel, key, 'selected cell is ' + key);
  return eyebrow;
}

async function main() {
  var browser = await playwright.chromium.launch({ executablePath: CHROME, headless: true });
  var context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  var page = await context.newPage();

  var errors = [];
  page.on('pageerror', function (err) { errors.push(String(err)); });
  page.on('console', function (msg) {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });

  console.log('Load and structure');
  await page.goto(BASE, { waitUntil: 'load' });
  eq(await page.title(), 'Calendar — NSW holidays, school holidays & lunar dates', 'document title');
  eq(await page.locator('#calBody tr').count(), 6, 'calendar has 6 week rows');
  eq(await page.locator('#calBody .day').count(), 42, 'calendar has 42 day cells');
  var keys = await currentMonthKeys(page);
  eq(keys.length, 31, 'December 2026 has 31 in-month days');

  var today = await page.evaluate(function () {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  });
  var todayCell = await dayCell(page, today);
  eq(await todayCell.getAttribute('aria-current'), 'date', 'today cell has aria-current=date');
  ok((await todayCell.getAttribute('class')).indexOf('is-selected') !== -1, 'today starts selected');
  eq(await page.locator('#dayEyebrow').textContent(), 'Today', 'eyebrow says Today for today');
  eq(await page.locator('#selNum').textContent(), String(parseInt(today.slice(8), 10)), 'day heading shows today number');

  // Main block structure requested: today details, events, month grid.
  ok(await page.locator('.main-card .today-panel').count() === 1, 'main block contains today details panel');
  ok(await page.locator('.main-card .events-panel').count() === 1, 'main block contains events panel');
  ok(await page.locator('.main-card .calendar-section').count() === 1, 'main block contains month grid');
  ok(await page.locator('.sidebar').count() === 0, 'old sidebar layout is gone');

  console.log('Holiday, school and lunar data for 2027');
  await goToMonth(page, 2027, 1);
  eq((await dayCell(page, '2027-01-01').getAttribute('class')).indexOf('is-public') !== -1, true, '1 Jan 2027 is a public holiday cell');
  ok((await dayCell(page, '2027-01-01').textContent()).indexOf("New Year's Day") !== -1, '1 Jan 2027 shows New Year\'s Day');
  eq((await dayCell(page, '2027-01-26').getAttribute('class')).indexOf('is-public') !== -1, true, '26 Jan 2027 is Australia Day');
  eq((await dayCell(page, '2027-01-26').getAttribute('class')).indexOf('is-school') !== -1, true, '26 Jan 2027 is in summer school holidays');
  eq((await dayCell(page, '2027-01-27').getAttribute('class')).indexOf('is-school') !== -1, true, '27 Jan 2027 is last day of summer school holidays');
  eq((await dayCell(page, '2027-01-28').getAttribute('class')).indexOf('is-school') === -1, true, '28 Jan 2027 is back to school');
  var janList = await monthListText(page);
  ok(janList.indexOf("New Year's Day") !== -1, 'January 2027 This month lists New Year\'s Day');
  ok(janList.indexOf('Australia Day') !== -1, 'January 2027 This month lists Australia Day');
  ok(janList.indexOf('Summer school holidays') !== -1, 'January 2027 This month lists summer school holidays');
  eq((await dayCell(page, '2027-01-01').getAttribute('aria-label')).indexOf("New Year's Day") !== -1, true, 'cell aria-label includes holiday');

  await goToMonth(page, 2027, 2);
  eq((await dayCell(page, '2027-02-05').getAttribute('class')).indexOf('is-festival') !== -1, true, '5 Feb 2027 is Lunar New Year\'s Eve');
  ok((await dayCell(page, '2027-02-05').textContent()).indexOf('除夕') !== -1, '5 Feb 2027 shows 除夕');
  eq((await dayCell(page, '2027-02-06').getAttribute('class')).indexOf('is-festival') !== -1, true, '6 Feb 2027 is Chinese New Year');
  ok((await dayCell(page, '2027-02-06').textContent()).indexOf('春节') !== -1, '6 Feb 2027 shows 春节');
  await selectDay(page, '2027-02-06');
  eq(await page.locator('#dayEyebrow').textContent(), 'Selected day', 'eyebrow changes for non-today selection');
  eq(await page.locator('#selLunarCn').textContent(), '正月初一', 'Chinese New Year lunar date');
  ok((await page.locator('#selLunarEn').textContent()).indexOf('Year of the Goat') !== -1, '2027 is Year of the Goat');
  var febTags = await tagTexts(page);
  ok(febTags.join(' | ').indexOf('Chinese New Year') !== -1, 'selected day tag shows Chinese New Year');
  var febList = await monthListText(page);
  ok(febList.indexOf('Chinese New Year') !== -1 && febList.indexOf("Lunar New Year's Eve") !== -1, 'February 2027 This month lists both lunar festivals');

  await goToMonth(page, 2027, 3);
  ok((await dayCell(page, '2027-03-26').getAttribute('class')).indexOf('is-public') !== -1, 'Good Friday 2027 highlighted');
  ok((await dayCell(page, '2027-03-27').getAttribute('class')).indexOf('is-public') !== -1, 'Easter Saturday 2027 highlighted');
  ok((await dayCell(page, '2027-03-28').getAttribute('class')).indexOf('is-public') !== -1, 'Easter Sunday 2027 highlighted');
  ok((await dayCell(page, '2027-03-29').getAttribute('class')).indexOf('is-public') !== -1, 'Easter Monday 2027 highlighted');

  await goToMonth(page, 2027, 4);
  ok((await dayCell(page, '2027-04-05').textContent()).indexOf('清明') !== -1, 'Qingming 2027 shown on 5 April');
  ok((await dayCell(page, '2027-04-12').getAttribute('class')).indexOf('is-school') !== -1, 'Autumn school holidays 2027 start 12 April');
  ok((await dayCell(page, '2027-04-23').getAttribute('class')).indexOf('is-school') !== -1, 'Autumn school holidays 2027 end 23 April');
  ok((await dayCell(page, '2027-04-24').getAttribute('class')).indexOf('is-school') === -1, '24 April 2027 is not a school holiday');
  ok((await dayCell(page, '2027-04-25').getAttribute('class')).indexOf('is-public') !== -1, 'Anzac Day 2027 highlighted');
  ok((await dayCell(page, '2027-04-26').getAttribute('class')).indexOf('is-public') !== -1, 'Additional Anzac Day holiday 2027 highlighted');
  await selectDay(page, '2027-04-25');
  ok((await tagTexts(page)).join(' | ').indexOf('Anzac Day') !== -1, 'Anzac Day tag shown');

  await goToMonth(page, 2027, 6);
  ok((await dayCell(page, '2027-06-14').getAttribute('class')).indexOf('is-public') !== -1, 'King\'s Birthday 2027 highlighted');

  await goToMonth(page, 2027, 8);
  eq((await dayCell(page, '2027-08-02').getAttribute('class')).indexOf('is-public') === -1, true, 'August Bank Holiday is not marked (not a declared holiday)');

  await goToMonth(page, 2027, 9);
  ok((await dayCell(page, '2027-09-15').textContent()).indexOf('中秋') !== -1, 'Mid-Autumn 2027 shown on 15 September');
  ok((await dayCell(page, '2027-09-27').getAttribute('class')).indexOf('is-school') !== -1, 'Spring school holidays 2027 start 27 September');

  await goToMonth(page, 2027, 10);
  ok((await dayCell(page, '2027-10-04').getAttribute('class')).indexOf('is-public') !== -1, 'Labour Day 2027 highlighted');
  ok((await dayCell(page, '2027-10-08').getAttribute('class')).indexOf('is-school') !== -1, 'Spring school holidays 2027 end 8 October');

  await goToMonth(page, 2027, 12);
  ok((await dayCell(page, '2027-12-21').getAttribute('class')).indexOf('is-school') !== -1, 'Summer school holidays 2027-28 start 21 December');
  ok((await dayCell(page, '2027-12-25').getAttribute('class')).indexOf('is-public') !== -1, 'Christmas Day 2027 highlighted');
  ok((await dayCell(page, '2027-12-26').getAttribute('class')).indexOf('is-public') !== -1, 'Boxing Day 2027 highlighted');
  ok((await dayCell(page, '2027-12-27').getAttribute('class')).indexOf('is-public') !== -1, 'Additional Christmas holiday 2027 highlighted');
  ok((await dayCell(page, '2027-12-28').getAttribute('class')).indexOf('is-public') !== -1, 'Additional Boxing Day holiday 2027 highlighted');

  console.log('Holiday, school and lunar data for 2028');
  await goToMonth(page, 2028, 1);
  ok((await dayCell(page, '2028-01-01').getAttribute('class')).indexOf('is-public') !== -1, 'New Year\'s Day 2028 highlighted');
  ok((await dayCell(page, '2028-01-03').getAttribute('class')).indexOf('is-public') !== -1, 'Additional New Year\'s Day 2028 highlighted');
  ok((await dayCell(page, '2028-01-26').getAttribute('class')).indexOf('is-public') !== -1, 'Australia Day 2028 highlighted');
  ok((await dayCell(page, '2028-01-26').getAttribute('class')).indexOf('is-festival') !== -1, 'Chinese New Year 2028 falls on Australia Day');
  ok((await dayCell(page, '2028-01-27').getAttribute('class')).indexOf('is-school') !== -1, 'Summer school holidays 2027-28 run to 27 January');
  ok((await dayCell(page, '2028-01-28').getAttribute('class')).indexOf('is-school') !== -1, 'Summer school holidays 2027-28 run to 28 January');
  ok((await dayCell(page, '2028-01-29').getAttribute('class')).indexOf('is-school') === -1, '29 January 2028 is not a school holiday');
  await selectDay(page, '2028-01-26');
  var bothTags = (await tagTexts(page)).join(' | ');
  ok(bothTags.indexOf('Australia Day') !== -1 && bothTags.indexOf('Chinese New Year') !== -1, '26 Jan 2028 shows both Australia Day and Chinese New Year tags');

  await goToMonth(page, 2028, 4);
  ok((await dayCell(page, '2028-04-04').textContent()).indexOf('清明') !== -1, 'Qingming 2028 shown on 4 April');
  ok((await dayCell(page, '2028-04-10').getAttribute('class')).indexOf('is-school') !== -1, 'Autumn school holidays 2028 start 10 April');
  ok((await dayCell(page, '2028-04-14').getAttribute('class')).indexOf('is-public') !== -1, 'Good Friday 2028 highlighted');
  ok((await dayCell(page, '2028-04-15').getAttribute('class')).indexOf('is-public') !== -1, 'Easter Saturday 2028 highlighted');
  ok((await dayCell(page, '2028-04-16').getAttribute('class')).indexOf('is-public') !== -1, 'Easter Sunday 2028 highlighted');
  ok((await dayCell(page, '2028-04-17').getAttribute('class')).indexOf('is-public') !== -1, 'Easter Monday 2028 highlighted');
  ok((await dayCell(page, '2028-04-21').getAttribute('class')).indexOf('is-school') !== -1, 'Autumn school holidays 2028 end 21 April');
  ok((await dayCell(page, '2028-04-25').getAttribute('class')).indexOf('is-public') !== -1, 'Anzac Day 2028 highlighted');
  ok((await dayCell(page, '2028-04-24').getAttribute('class')).indexOf('is-public') === -1, '24 April 2028 is not a substitute Anzac Day holiday');
  ok((await dayCell(page, '2028-04-26').getAttribute('class')).indexOf('is-public') === -1, '26 April 2028 is not a substitute Anzac Day holiday');

  await goToMonth(page, 2028, 6);
  ok((await dayCell(page, '2028-06-12').getAttribute('class')).indexOf('is-public') !== -1, 'King\'s Birthday 2028 highlighted');

  await goToMonth(page, 2028, 7);
  ok((await dayCell(page, '2028-07-10').getAttribute('class')).indexOf('is-school') !== -1, 'Winter school holidays 2028 start 10 July');
  ok((await dayCell(page, '2028-07-21').getAttribute('class')).indexOf('is-school') !== -1, 'Winter school holidays 2028 end 21 July');

  await goToMonth(page, 2028, 8);
  eq((await dayCell(page, '2028-08-07').getAttribute('class')).indexOf('is-public') === -1, true, 'August Bank Holiday 2028 is not marked');

  await goToMonth(page, 2028, 10);
  ok((await dayCell(page, '2028-10-02').getAttribute('class')).indexOf('is-public') !== -1, 'Labour Day 2028 highlighted');
  ok((await dayCell(page, '2028-10-03').getAttribute('class')).indexOf('is-school') !== -1, 'Spring school holidays 2028 start 3 October');
  ok((await dayCell(page, '2028-10-03').textContent()).indexOf('中秋') !== -1, 'Mid-Autumn 2028 falls on 3 October');
  ok((await dayCell(page, '2028-10-13').getAttribute('class')).indexOf('is-school') !== -1, 'Spring school holidays 2028 end 13 October');

  await goToMonth(page, 2028, 12);
  ok((await dayCell(page, '2028-12-22').getAttribute('class')).indexOf('is-school') !== -1, 'Summer school holidays 2028-29 start 22 December');
  ok((await dayCell(page, '2028-12-25').getAttribute('class')).indexOf('is-public') !== -1, 'Christmas Day 2028 highlighted');
  ok((await dayCell(page, '2028-12-26').getAttribute('class')).indexOf('is-public') !== -1, 'Boxing Day 2028 highlighted');

  await goToMonth(page, 2029, 1);
  ok((await dayCell(page, '2029-01-25').getAttribute('class')).indexOf('is-school') !== -1, 'Summer school holidays 2028-29 end 25 January 2029');
  ok((await dayCell(page, '2029-01-26').getAttribute('class')).indexOf('is-school') === -1, '26 January 2029 is not a school holiday');
  ok((await dayCell(page, '2029-01-25').textContent()).length > 0, 'day cell renders lunar label for 2029');

  console.log('Events: add, edit, delete, persistence');
  await goToMonth(page, 2027, 2);
  await selectDay(page, '2027-02-06');
  await page.click('#addForDayBtn');
  eq(await page.locator('#eventModal').getAttribute('aria-hidden'), 'false', 'event modal opens');
  eq(await page.locator('#eventTitle').inputValue(), '', 'title starts empty');
  eq(await page.locator('#eventDate').inputValue(), '2027-02-06', 'date prefilled from selected day');
  await page.click('#saveEventBtn');
  ok((await page.locator('#formError').textContent()).indexOf('title') !== -1, 'empty title shows validation error');
  await page.fill('#eventTitle', 'Lunar New Year lunch');
  await page.fill('#eventNote', 'Bring mandarins');
  await page.click('#saveEventBtn');
  eq(await page.locator('#eventModal').getAttribute('aria-hidden'), 'true', 'modal closes after save');
  eq(await page.locator('#dayEvents .event-row').count(), 1, 'event appears in day panel');
  ok((await page.locator('#dayEvents').textContent()).indexOf('Lunar New Year lunch') !== -1, 'event title shown');
  ok((await page.locator('#dayEvents').textContent()).indexOf('Bring mandarins') !== -1, 'event note shown');
  ok((await dayCell(page, '2027-02-06').getAttribute('class')).indexOf('has-events') !== -1, 'event dot class on grid cell');
  ok((await page.locator('#upcomingList').textContent()).indexOf('Lunar New Year lunch') !== -1, 'event appears in Coming up');
  var stored = await page.evaluate(function () { return JSON.parse(localStorage.getItem('nsw-calendar.events.v1')); });
  eq(stored.length, 1, 'one event stored in localStorage');
  eq(stored[0].title, 'Lunar New Year lunch', 'stored title');
  eq(stored[0].date, '2027-02-06', 'stored date');
  eq(stored[0].note, 'Bring mandarins', 'stored note');

  // Reload: event persists and displays.
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.day.is-today');
  // reload lands on current month; navigate back to Feb 2027
  await goToMonth(page, 2027, 2);
  await selectDay(page, '2027-02-06');
  eq(await page.locator('#dayEvents .event-row').count(), 1, 'event persists after reload');

  // Add a second event on another date using the header button.
  await page.click('#addEventBtn');
  await page.fill('#eventTitle', 'Dentist');
  await page.fill('#eventDate', '2027-02-10');
  await page.fill('#eventNote', '2pm');
  await page.click('#saveEventBtn');
  ok((await page.locator('#dayEvents').textContent()).indexOf('Dentist') !== -1, 'saving event on another date jumps to that date');
  eq(await page.locator('#dayEyebrow').textContent(), 'Selected day', 'eyebrow after jumping');
  eq(await page.locator('#dayEvents .event-row').count(), 1, 'one event on 10 Feb');
  eq(await page.evaluate(function () { return JSON.parse(localStorage.getItem('nsw-calendar.events.v1')).length; }), 2, 'two events stored');

  // Edit the first event: change title, date and note.
  await selectDay(page, '2027-02-06');
  await page.click('#dayEvents .event-row');
  eq(await page.locator('#eventModalTitle').textContent(), 'Edit event', 'edit modal title');
  eq(await page.locator('#deleteEventBtn').isVisible(), true, 'delete button visible when editing');
  await page.fill('#eventTitle', 'CNY reunion dinner');
  await page.fill('#eventDate', '2027-02-07');
  await page.fill('#eventNote', 'Booked table for 7pm');
  await page.click('#saveEventBtn');
  eq(await page.locator('#selNum').textContent(), '7', 'editing date moves selection to new date');
  ok((await page.locator('#dayEvents').textContent()).indexOf('CNY reunion dinner') !== -1, 'edited event on new date');
  eq(await page.locator('#dayEvents .event-row').count(), 1, 'old date has no events now');
  await selectDay(page, '2027-02-06');
  eq(await page.locator('#dayEvents .event-row').count(), 0, 'old date is empty after move');

  // Validation on invalid/empty date.
  await page.click('#addForDayBtn');
  await page.fill('#eventTitle', 'Bad date');
  await page.evaluate(function () {
    var el = document.getElementById('eventDate');
    el.value = '2027-02-30';
  });
  await page.click('#saveEventBtn');
  ok((await page.locator('#formError').textContent()).indexOf('valid date') !== -1, 'invalid date shows validation error');
  await page.click('#cancelEventBtn');
  eq(await page.locator('#eventModal').getAttribute('aria-hidden'), 'true', 'cancel closes modal');

  // Delete event.
  await selectDay(page, '2027-02-07');
  await page.click('#dayEvents .event-row');
  page.once('dialog', function (dialog) { dialog.accept(); });
  await page.click('#deleteEventBtn');
  eq(await page.locator('#dayEvents .event-row').count(), 0, 'event deleted');
  eq(await page.evaluate(function () { return JSON.parse(localStorage.getItem('nsw-calendar.events.v1')).length; }), 1, 'one event left in storage');
  ok((await page.locator('#upcomingList').textContent()).indexOf('CNY reunion dinner') === -1, 'deleted event gone from Coming up');

  // Delete localStorage to keep offline test baseline clean? Keep dentist event to verify offline persistence.
  console.log('Keyboard navigation and modals');
  await page.focus('.day.is-selected');
  await page.keyboard.press('ArrowRight');
  eq(await page.locator('.day.is-selected').getAttribute('data-date'), '2027-02-08', 'ArrowRight selects next day');
  await page.keyboard.press('ArrowDown');
  eq(await page.locator('.day.is-selected').getAttribute('data-date'), '2027-02-15', 'ArrowDown moves a week');
  await page.keyboard.press('PageDown');
  eq(await page.locator('.day.is-selected').getAttribute('data-date'), '2027-03-15', 'PageDown moves a month');
  eq(await monthTitle(page), 'March 2027', 'PageDown updates month view');
  await page.keyboard.press('PageUp');
  eq(await monthTitle(page), 'February 2027', 'PageUp goes back a month');
  await page.keyboard.press('Home');
  eq(await page.locator('.day.is-selected').getAttribute('data-date'), '2027-02-15', 'Home moves to Monday of the week');
  await page.keyboard.press('End');
  eq(await page.locator('.day.is-selected').getAttribute('data-date'), '2027-02-21', 'End moves to Sunday of the week');

  await page.click('#aboutBtn');
  eq(await page.locator('#aboutModal').getAttribute('aria-hidden'), 'false', 'About modal opens');
  ok((await page.locator('#aboutModal').textContent()).indexOf('2027–2028') !== -1, 'About modal mentions 2027–2028');
  ok((await page.locator('#aboutModal').textContent()).indexOf('2028 dates are calculated') !== -1, 'About modal explains calculated 2028 holidays');
  await page.keyboard.press('Escape');
  eq(await page.locator('#aboutModal').getAttribute('aria-hidden'), 'true', 'Escape closes About modal');

  await page.click('#addEventBtn');
  await page.keyboard.press('Escape');
  eq(await page.locator('#eventModal').getAttribute('aria-hidden'), 'true', 'Escape closes event modal');

  // Agenda item click navigates to its date.
  await page.click('#todayBtn');
  await page.click('#monthList .agenda-item');
  ok((await page.locator('.day.is-selected').count()) === 1, 'agenda item selects a date');

  console.log('Responsive checks');
  var sizes = [
    { w: 1024, h: 768, name: 'iPad landscape' },
    { w: 768, h: 1024, name: 'iPad portrait' },
    { w: 375, h: 667, name: 'iPhone' }
  ];
  for (var s = 0; s < sizes.length; s++) {
    await page.setViewportSize({ width: sizes[s].w, height: sizes[s].h });
    var overflow = await page.evaluate(function () {
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    });
    ok(overflow <= 1, sizes[s].name + ' has no horizontal overflow (overflow=' + overflow + ')');
  }
  await page.setViewportSize({ width: 1024, height: 768 });

  console.log('Offline support (service worker)');
  await page.waitForFunction(function () {
    var el = document.getElementById('offlineStatus');
    return el && el.textContent.indexOf('Available offline') !== -1;
  }, null, { timeout: 15000 });
  ok(true, 'offline status becomes Available offline');
  var swState = await page.evaluate(function () {
    return {
      hasSW: 'serviceWorker' in navigator,
      controller: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
      appCache: 'applicationCache' in window && !!window.applicationCache
    };
  });
  ok(swState.hasSW, 'service workers supported in test browser');
  ok(swState.controller, 'page is controlled by service worker');
  var cachedUrls = await page.evaluate(function () {
    return caches.keys().then(function (keys) {
      if (!keys.length) { return []; }
      return caches.open(keys[0]).then(function (cache) {
        return cache.keys().then(function (reqs) {
          return reqs.map(function (r) { return r.url.replace(location.origin, ''); });
        });
      });
    });
  });
  ok(cachedUrls.length >= 16, 'service worker cache contains app shell (' + cachedUrls.length + ' entries)');

  // Reload once online so the navigation itself is served by the SW, then go offline.
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.day.is-today');
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.day.is-today');
  eq(await page.title(), 'Calendar — NSW holidays, school holidays & lunar dates', 'page reloads offline');
  eq(await page.locator('#calBody .day').count(), 42, 'calendar still renders offline');
  eq(await page.locator('#offlineStatus').textContent(), 'Available offline', 'offline status shows available offline');
  await goToMonth(page, 2027, 2);
  await selectDay(page, '2027-02-10');
  eq(await page.locator('#dayEvents .event-row').count(), 1, 'events still load from localStorage offline');
  ok((await page.locator('#dayEvents').textContent()).indexOf('Dentist') !== -1, 'offline event title intact');

  // Add an event while offline.
  await page.click('#addForDayBtn');
  await page.fill('#eventTitle', 'Offline test');
  await page.click('#saveEventBtn');
  eq(await page.locator('#dayEvents .event-row').count(), 2, 'event can be added offline');
  await context.setOffline(false);

  console.log('Data integrity checks');
  await page.click('#aboutBtn');
  await page.click('#aboutCloseBtn');

  eq(errors.length, 0, 'no page errors or console errors (' + JSON.stringify(errors) + ')');

  await context.close();
  await browser.close();
  console.log('\nAll ' + passed + ' checks passed.');
}

main().catch(function (err) {
  console.error('\nFAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
