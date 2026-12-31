/*
 * Static checks: asset graph, offline manifests, iOS meta tags, ES5 syntax
 * and iOS 9-safe CSS. No dependencies required; if `acorn` is resolvable
 * (e.g. via NODE_PATH) the ES5 syntax check uses a real parser.
 *
 * Usage: node tests/static-checks.js
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.resolve(__dirname, '..');
var failures = [];
var passed = 0;

function ok(condition, message) {
  if (condition) {
    passed++;
    console.log('  ok - ' + message);
  } else {
    failures.push(message);
    console.log('  FAIL - ' + message);
  }
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function assetRefsFromHtml(html) {
  var refs = [];
  var re = /(?:href|src)="([^"]+)"/g;
  var m;
  while ((m = re.exec(html))) {
    var value = m[1];
    if (/^(https?:|mailto:|#|data:)/.test(value)) {
      continue;
    }
    refs.push(value.replace(/^\.\//, ''));
  }
  return refs;
}

function parseAppCache(text) {
  var cache = [];
  var section = 'CACHE';
  var lines = text.split(/\r?\n/);
  lines.forEach(function (line) {
    line = line.trim();
    if (!line || line.charAt(0) === '#') {
      return;
    }
    if (line === 'CACHE MANIFEST') {
      return;
    }
    if (/^(CACHE|NETWORK|FALLBACK):$/.test(line)) {
      section = line.slice(0, -1);
      return;
    }
    if (section === 'CACHE') {
      cache.push(line);
    }
  });
  return cache;
}

function parseSwList(text) {
  var m = text.match(/var APP_SHELL = \[([\s\S]*?)\];/);
  if (!m) {
    return [];
  }
  var list = [];
  var re = /'([^']+)'|"([^"]+)"/g;
  var x;
  while ((x = re.exec(m[1]))) {
    list.push(x[1] || x[2]);
  }
  return list;
}

console.log('HTML, manifest and asset graph');
var html = read('index.html');
ok(/<html[^>]*\smanifest="calendar\.appcache"/.test(html), 'html element declares calendar.appcache');
ok(/<meta name="apple-mobile-web-app-capable" content="yes">/.test(html), 'iOS web app capable meta tag');
ok(/<meta name="apple-mobile-web-app-status-bar-style" content="default">/.test(html), 'iOS status bar style meta tag');
ok(/<meta name="apple-mobile-web-app-title" content="Calendar">/.test(html), 'iOS home screen title meta tag');
ok(/<meta name="viewport"[^>]*width=device-width/.test(html), 'viewport meta tag');
ok(/<link rel="apple-touch-icon" sizes="152x152"/.test(html), '152px apple-touch-icon');
ok(/<link rel="apple-touch-icon" sizes="120x120"/.test(html), '120px apple-touch-icon');
ok(/<link rel="apple-touch-icon" sizes="76x76"/.test(html), '76px apple-touch-icon');
ok(/<link rel="apple-touch-icon" sizes="180x180"/.test(html), '180px apple-touch-icon');
ok(/<link rel="manifest" href="manifest\.webmanifest">/.test(html), 'web app manifest link');

var htmlRefs = assetRefsFromHtml(html);
htmlRefs.forEach(function (ref) {
  ok(exists(ref), 'referenced asset exists: ' + ref);
});
ok(exists('calendar.appcache'), 'calendar.appcache exists');

// External links are only navigation anchors; no external scripts/fonts/images/styles.
ok(!/<script[^>]+src="https?:/.test(html), 'no external script');
ok(!/<link[^>]+href="https?:/.test(html), 'no external stylesheet/font/icon');
ok(!/@import/.test(read('css/style.css')), 'no CSS @import');
ok(!/url\(\s*['"]?https?:/.test(read('css/style.css')), 'no remote CSS url()');

var manifest = JSON.parse(read('manifest.webmanifest'));
ok(manifest.name && manifest.short_name, 'web manifest has name and short_name');
ok(manifest.display === 'standalone', 'web manifest display is standalone');
ok(manifest.start_url === './' && manifest.scope === './', 'web manifest uses relative start_url and scope');
ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, 'web manifest lists icons');
manifest.icons.forEach(function (icon) {
  ok(exists(icon.src), 'manifest icon exists: ' + icon.src);
  ok(/^\d+x\d+$/.test(icon.sizes), 'manifest icon size format: ' + icon.sizes);
});

console.log('Offline caches');
var appCacheText = read('calendar.appcache');
var appCacheList = parseAppCache(appCacheText);
var swText = read('sw.js');
var swList = parseSwList(swText);

ok(appCacheText.split(/\r?\n/)[0] === 'CACHE MANIFEST', 'appcache starts with CACHE MANIFEST');
ok(/^NETWORK:\s*$/m.test(appCacheText) && /^\*$/m.test(appCacheText), 'appcache has NETWORK: *');
ok(/# VERSION: \d+/.test(appCacheText), 'appcache has a version marker');
ok(/var CACHE_NAME = '[^']+';/.test(swText), 'service worker has CACHE_NAME');

appCacheList.forEach(function (entry) {
  if (entry === './') {
    ok(true, 'appcache entry is the start URL: ./');
    return;
  }
  ok(exists(entry), 'appcache entry exists: ' + entry);
});

var da = appCacheList.slice().sort();
var db = swList.slice().sort();
ok(JSON.stringify(da) === JSON.stringify(db), 'AppCache and service worker lists match');
ok(swList.indexOf('index.html') !== -1 && swList.indexOf('./') !== -1, 'service worker caches both start URL and index.html');

var missingInCaches = htmlRefs.filter(function (ref) {
  return ref !== 'calendar.appcache' && swList.indexOf(ref) === -1;
});
ok(missingInCaches.length === 0, 'every local HTML asset is in the offline caches (missing: ' + missingInCaches.join(', ') + ')');

// The app shell list should not include build/test-only files.
ok(swList.indexOf('README.md') === -1 && swList.indexOf('sw.js') === -1 && swList.indexOf('calendar.appcache') === -1, 'caches exclude README, sw.js and appcache manifest');

console.log('Service worker safety');
ok(/request\.method !== 'GET'/.test(swText), 'service worker ignores non-GET requests');
ok(/url\.origin !== self\.location\.origin/.test(swText), 'service worker ignores cross-origin requests');
ok(/caches\.match\(request\)/.test(swText), 'service worker uses cache-first matching');
ok(/request\.mode === 'navigate'/.test(swText), 'service worker has navigation offline fallback');
ok(/skipWaiting/.test(swText) && /clients\.claim/.test(swText), 'service worker activates updates promptly');

console.log('ES5 syntax');
var acorn = null;
try {
  acorn = require('acorn');
} catch (err) {
  acorn = null;
}
var jsFiles = ['js/data.js', 'js/lunar.js', 'js/app.js', 'sw.js'];
jsFiles.forEach(function (file) {
  var src = read(file);
  if (acorn) {
    var parsed = true;
    try {
      acorn.parse(src, { ecmaVersion: 5, sourceType: 'script' });
    } catch (e) {
      parsed = false;
      console.log('    ' + file + ': ' + e.message);
    }
    ok(parsed, 'ES5 parse passes: ' + file);
  } else {
    var banned = [/=>/, /\bconst\s/, /\blet\s/, /`/, /\bclass\s+[A-Za-z_$]/, /\basync\s+function\b/, /\bawait\s/, /\.\.\./, /\bfor\s*\([^)]*\bof\b/];
    var clean = banned.every(function (re) { return !re.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:\\.|[^'\\])*'/g, "''")); });
    ok(clean, 'no obvious ES6 syntax: ' + file + ' (install acorn for a full parse)');
  }
  try {
    new vm.Script(src, { filename: file });
    ok(true, 'JS parses in Node: ' + file);
  } catch (e2) {
    ok(false, 'JS parses in Node: ' + file + ' (' + e2.message + ')');
  }
});
ok(!/\.includes\(|\.startsWith\(|\.endsWith\(|Array\.from\(|Object\.assign\(|Number\.is|\.find\(|\.findIndex\(|classList|\.closest\(|\.dataset\b|\.forEach\(/.test(read('js/app.js')), 'app.js avoids modern DOM/array APIs');
ok(!/\bfetch\(/.test(read('js/app.js')), 'app.js does not call fetch');
ok(!/setInterval|setTimeout/.test(read('js/app.js')), 'app.js uses no timers or polling');
ok(!/requestAnimationFrame/.test(read('js/app.js')), 'app.js uses no animation loops');

// Runtime sanity: run the data and lunar scripts in a sandbox.
var sandbox = { window: {} };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(read('js/lunar.js'), sandbox, { filename: 'js/lunar.js' });
vm.runInContext(read('js/data.js'), sandbox, { filename: 'js/data.js' });
var Lunar = sandbox.window.Lunar;
var Data = sandbox.window.CalendarData;
ok(!!Lunar && typeof Lunar.toLunar === 'function', 'lunar.js exports Lunar.toLunar');
ok(!!Data && !!Data.publicHolidays && !!Data.schoolHolidays, 'data.js exports holiday data');

var pub2027 = Object.keys(Data.publicHolidays).filter(function (k) { return k.indexOf('2027-') === 0; });
var pub2028 = Object.keys(Data.publicHolidays).filter(function (k) { return k.indexOf('2028-') === 0; });
var pubOther = Object.keys(Data.publicHolidays).filter(function (k) { return !/^(2027|2028)-/.test(k); });
ok(pub2027.length === 14, '14 NSW public holiday dates in 2027 (got ' + pub2027.length + ')');
ok(pub2028.length === 12, '12 NSW public holiday dates in 2028 (got ' + pub2028.length + ')');
ok(pubOther.length === 0, 'no public holiday data outside 2027–2028');
ok(!Data.publicHolidays['2027-08-02'] && !Data.publicHolidays['2028-08-07'], 'August Bank Holiday excluded');

function isPublic(k) { return Object.prototype.hasOwnProperty.call(Data.publicHolidays, k); }
['2027-01-01', '2027-01-26', '2027-03-26', '2027-03-27', '2027-03-28', '2027-03-29', '2027-04-25', '2027-04-26', '2027-06-14', '2027-10-04', '2027-12-25', '2027-12-26', '2027-12-27', '2027-12-28',
  '2028-01-01', '2028-01-03', '2028-01-26', '2028-04-14', '2028-04-15', '2028-04-16', '2028-04-17', '2028-04-25', '2028-06-12', '2028-10-02', '2028-12-25', '2028-12-26'].forEach(function (k) {
  ok(isPublic(k), 'public holiday present: ' + k);
});

// School holidays: validate range shape and boundaries.
var ranges = Data.schoolHolidays;
ok(ranges.length === 9, '9 Eastern-division school holiday ranges (got ' + ranges.length + ')');
ranges.forEach(function (r) {
  ok(/^\d{4}-\d{2}-\d{2}$/.test(r.start) && /^\d{4}-\d{2}-\d{2}$/.test(r.end) && r.start <= r.end, 'school range valid: ' + r.start + '..' + r.end);
});
var expectedRanges = [
  ['2026-12-18', '2027-01-27'],
  ['2027-04-12', '2027-04-23'],
  ['2027-07-05', '2027-07-16'],
  ['2027-09-27', '2027-10-08'],
  ['2027-12-21', '2028-01-28'],
  ['2028-04-10', '2028-04-21'],
  ['2028-07-10', '2028-07-21'],
  ['2028-10-03', '2028-10-13'],
  ['2028-12-22', '2029-01-25']
];
expectedRanges.forEach(function (pair, i) {
  ok(ranges[i] && ranges[i].start === pair[0] && ranges[i].end === pair[1], 'school range ' + (i + 1) + ': ' + pair[0] + ' to ' + pair[1]);
});

// Key lunar / solar festival dates.
function festivalAt(key) {
  var p = key.split('-');
  var lunar = Lunar.toLunar(parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10));
  return Lunar.festivalFor(key, lunar, Data.solarFestivals);
}
[
  ['2027-02-05', 'Lunar New Year\'s Eve'],
  ['2027-02-06', 'Chinese New Year'],
  ['2027-02-20', 'Lantern Festival'],
  ['2027-04-05', 'Qingming Festival'],
  ['2027-06-09', 'Dragon Boat Festival'],
  ['2027-08-08', 'Qixi Festival'],
  ['2027-09-15', 'Mid-Autumn Festival'],
  ['2027-10-08', 'Double Ninth Festival'],
  ['2028-01-26', 'Chinese New Year'],
  ['2028-04-04', 'Qingming Festival'],
  ['2028-05-28', 'Dragon Boat Festival'],
  ['2028-10-03', 'Mid-Autumn Festival']
].forEach(function (pair) {
  var f = festivalAt(pair[0]);
  ok(f && f.en === pair[1], pair[1] + ' on ' + pair[0] + (f ? '' : ' (missing)'));
});

console.log('\n' + passed + ' checks passed, ' + failures.length + ' failed.');
if (failures.length) {
  failures.forEach(function (f) { console.error('  FAILED: ' + f); });
  process.exit(1);
}
