(function () {
  'use strict';

  var DATA = window.CalendarData || {};
  var Lunar = window.Lunar;
  var STORAGE_KEY = 'nsw-calendar.events.v1';

  var MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  var state = {
    todayKey: '',
    selectedKey: '',
    viewMode: 'month',
    viewYear: 2026,
    viewMonth: 0,
    events: [],
    editingId: null,
    lastFocus: null,
    highlights: {
      'public': true,
      school: true,
      lunar: true,
      event: true
    }
  };

  var els = {};
  var touchStart = null;
  var suppressClickUntil = 0;

  /* ---------------------------------------------------------------
   * Small helpers (ES5 only: iOS 9.3.5 Safari has no ES6 modules)
   * ------------------------------------------------------------- */

  function byId(id) {
    return document.getElementById(id);
  }

  function createEl(tag, className, text) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined && text !== null) {
      node.appendChild(document.createTextNode(String(text)));
    }
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function hasClass(node, cls) {
    return !!(node && node.className && (' ' + node.className + ' ').indexOf(' ' + cls + ' ') !== -1);
  }

  function closestByClass(node, cls, root) {
    while (node && node !== root) {
      if (node.nodeType === 1 && hasClass(node, cls)) {
        return node;
      }
      node = node.parentNode;
    }
    return null;
  }

  function closestByAttr(node, attr, root) {
    while (node && node !== root) {
      if (node.nodeType === 1 && node.getAttribute && node.getAttribute(attr)) {
        return node;
      }
      node = node.parentNode;
    }
    return null;
  }

  function trimStr(value) {
    return String(value === undefined || value === null ? '' : value).replace(/^\s+|\s+$/g, '');
  }

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function keyFromParts(y, m, d) {
    return y + '-' + pad2(m) + '-' + pad2(d);
  }

  function keyFromDateObj(date) {
    return keyFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  function parseKey(key) {
    var p = String(key).split('-');
    return { y: parseInt(p[0], 10), m: parseInt(p[1], 10), d: parseInt(p[2], 10) };
  }

  function isValidKey(key) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(key))) {
      return false;
    }
    var p = parseKey(key);
    if (p.y < 1900 || p.y > 2999) {
      return false;
    }
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d));
    return dt.getUTCFullYear() === p.y && dt.getUTCMonth() === p.m - 1 && dt.getUTCDate() === p.d;
  }

  function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  function dayOfWeek(key) {
    var p = parseKey(key);
    return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  }

  function addDaysKey(key, delta) {
    var p = parseKey(key);
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d + delta));
    return keyFromParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  function addMonthsKey(key, delta) {
    var p = parseKey(key);
    var target = new Date(Date.UTC(p.y, p.m - 1 + delta, 1));
    var ty = target.getUTCFullYear();
    var tm = target.getUTCMonth() + 1;
    var td = Math.min(p.d, daysInMonth(ty, tm));
    return keyFromParts(ty, tm, td);
  }

  function formatFullDate(key) {
    var p = parseKey(key);
    return WEEKDAYS[dayOfWeek(key)] + ' ' + p.d + ' ' + MONTHS[p.m - 1] + ' ' + p.y;
  }

  /* ---------------------------------------------------------------
   * Holiday / lunar lookups
   * ------------------------------------------------------------- */

  function getPublicHoliday(key) {
    var map = DATA.publicHolidays || {};
    return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
  }

  function getSchoolHoliday(key) {
    var ranges = DATA.schoolHolidays || [];
    var i;
    for (i = 0; i < ranges.length; i++) {
      if (key >= ranges[i].start && key <= ranges[i].end) {
        return ranges[i];
      }
    }
    return null;
  }

  function getLunar(key) {
    var p = parseKey(key);
    return Lunar.toLunar(p.y, p.m, p.d);
  }

  function getFestival(key, lunar) {
    return Lunar.festivalFor(key, lunar, DATA.solarFestivals || {});
  }

  /* ---------------------------------------------------------------
   * Local storage
   * ------------------------------------------------------------- */

  function loadEvents() {
    var list = [];
    var raw;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      return list;
    }
    if (!raw) {
      return list;
    }
    try {
      var parsed = JSON.parse(raw);
      if (Object.prototype.toString.call(parsed) !== '[object Array]') {
        return list;
      }
      var i;
      for (i = 0; i < parsed.length; i++) {
        var item = parsed[i];
        if (item && typeof item.id === 'string' && typeof item.title === 'string' &&
            isValidKey(item.date)) {
          list.push({
            id: item.id,
            title: item.title.slice(0, 80),
            date: item.date,
            createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0
          });
        }
      }
    } catch (err2) {
      return [];
    }
    return list;
  }

  function commitEvents(newList) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(newList));
      state.events = newList;
      return true;
    } catch (err) {
      return false;
    }
  }

  function eventsOn(key) {
    var list = [];
    var i;
    for (i = 0; i < state.events.length; i++) {
      if (state.events[i].date === key) {
        list.push(state.events[i]);
      }
    }
    list.sort(function (a, b) {
      if (a.createdAt !== b.createdAt) {
        return a.createdAt - b.createdAt;
      }
      return a.title < b.title ? -1 : (a.title > b.title ? 1 : 0);
    });
    return list;
  }

  function findEvent(id) {
    var i;
    for (i = 0; i < state.events.length; i++) {
      if (state.events[i].id === id) {
        return state.events[i];
      }
    }
    return null;
  }

  function makeEventId() {
    return 'ev-' + (new Date()).getTime().toString(36) + '-' + Math.floor(Math.random() * 1000000000).toString(36);
  }

  /* ---------------------------------------------------------------
   * State changes
   * ------------------------------------------------------------- */

  function updateToday(now) {
    state.todayKey = keyFromDateObj(now);
  }

  function refreshToday() {
    var now = new Date();
    var newKey = keyFromDateObj(now);
    if (newKey === state.todayKey) {
      return;
    }
    var oldToday = state.todayKey;
    var hadTodaySelected = state.selectedKey === oldToday;
    updateToday(now);
    if (hadTodaySelected) {
      state.selectedKey = newKey;
      state.viewYear = now.getFullYear();
      state.viewMonth = now.getMonth();
    }
    renderAll();
  }

  function goToDate(key) {
    if (!isValidKey(key)) {
      return;
    }
    var p = parseKey(key);
    state.selectedKey = key;
    state.viewYear = p.y;
    state.viewMonth = p.m - 1;
    renderAll();
  }

  function stepMonth(delta) {
    var selected = parseKey(state.selectedKey);
    var target = new Date(Date.UTC(state.viewYear, state.viewMonth + delta, 1));
    var ty = target.getUTCFullYear();
    var tm = target.getUTCMonth() + 1;
    var day = Math.min(selected.d, daysInMonth(ty, tm));
    state.viewYear = ty;
    state.viewMonth = tm - 1;
    state.selectedKey = keyFromParts(ty, tm, day);
    renderAll();
  }

  function goToday() {
    var now = new Date();
    updateToday(now);
    state.selectedKey = state.todayKey;
    state.viewMode = 'month';
    state.viewYear = now.getFullYear();
    state.viewMonth = now.getMonth();
    renderAll();
  }

  function stepYear(delta) {
    var y = state.viewYear + delta;
    var p = parseKey(state.selectedKey);
    var d = Math.min(p.d, daysInMonth(y, p.m));
    state.viewYear = y;
    state.selectedKey = keyFromParts(y, p.m, d);
    renderAll();
  }

  function stepView(delta) {
    if (state.viewMode === 'year') {
      stepYear(delta);
    } else {
      stepMonth(delta);
    }
  }

  function setClassFlag(node, cls, on) {
    if (!node) {
      return;
    }
    var current = node.className || '';
    var re = new RegExp('(^|\\s)' + cls + '(?=\\s|$)');
    var has = re.test(current);
    if (on && !has) {
      node.className = trimStr(current + ' ' + cls);
    } else if (!on && has) {
      node.className = trimStr(current.replace(new RegExp('\\s*' + cls + '(?=\\s|$)', 'g'), ''));
    }
  }

  function setHighlightCategory(category, on) {
    state.highlights[category] = on;
    var id = 'legend' + category.charAt(0).toUpperCase() + category.slice(1);
    var btn = els[id];
    if (btn) {
      setClassFlag(btn, 'is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    setClassFlag(els.mainCard, 'is-quiet-' + category, !on);
  }

  function bindLegendButton(id, category) {
    var btn = els[id];
    if (!btn) {
      return;
    }
    btn.addEventListener('click', function () {
      var on = !state.highlights[category];
      setHighlightCategory(category, on);
      var label = btn.getAttribute('title') || category;
      announce((on ? 'Show ' : 'Dim ') + label + ' highlights.');
    }, false);
  }

  function toggleViewMode() {
    if (state.viewMode === 'year') {
      state.viewMode = 'month';
      renderAll();
      announce('Month view: ' + MONTHS[state.viewMonth] + ' ' + state.viewYear + '.');
    } else {
      state.viewMode = 'year';
      renderAll();
      announce('All months of ' + state.viewYear + '.');
    }
  }

  function openMonthFromOverview(y, mIndex) {
    var p = parseKey(state.selectedKey);
    var day = Math.min(p.d, daysInMonth(y, mIndex + 1));
    state.selectedKey = keyFromParts(y, mIndex + 1, day);
    state.viewYear = y;
    state.viewMonth = mIndex;
    state.viewMode = 'month';
    renderAll();
    announce(MONTHS[mIndex] + ' ' + y + ' opened.');
  }

  /* ---------------------------------------------------------------
   * Rendering
   * ------------------------------------------------------------- */

  function renderAll() {
    var yearMode = state.viewMode === 'year';
    setClassFlag(els.mainCard, 'is-year-view', yearMode);
    setClassFlag(els.calendarPanel, 'is-year-view', yearMode);
    if (yearMode) {
      els.monthName.textContent = 'All months';
      els.yearName.textContent = state.viewYear;
      els.monthTitle.setAttribute('aria-label', 'All months of ' + state.viewYear);
      setClassFlag(els.viewToggleBtn, 'is-year-view', true);
      els.viewToggleBtn.setAttribute('aria-label', 'Show month view for ' + state.viewYear);
      els.viewToggleBtn.setAttribute('title', 'Month view');
      renderYearOverview();
      return;
    }
    els.monthName.textContent = MONTHS[state.viewMonth];
    els.monthTitle.setAttribute('aria-label', MONTHS[state.viewMonth] + ' ' + state.viewYear);
    setClassFlag(els.viewToggleBtn, 'is-year-view', false);
    els.viewToggleBtn.setAttribute('aria-label', 'Show all months of ' + state.viewYear);
    els.viewToggleBtn.setAttribute('title', 'Year view');
    els.yearName.textContent = state.viewYear;
    renderCalendar();
    renderDayPanel();
    els.calTable.setAttribute('aria-label', 'Calendar for ' + MONTHS[state.viewMonth] + ' ' + state.viewYear);
  }

  function renderCalendar() {
    var tbody = els.calBody;
    clearNode(tbody);

    var firstDate = new Date(state.viewYear, state.viewMonth, 1, 12);
    var firstDow = (firstDate.getDay() + 6) % 7; /* Monday = 0 */
    var gridStart = new Date(state.viewYear, state.viewMonth, 1 - firstDow, 12);
    var fragment = document.createDocumentFragment();
    var w, c;

    for (w = 0; w < 6; w++) {
      var tr = document.createElement('tr');
      for (c = 0; c < 7; c++) {
        var offset = w * 7 + c;
        var cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + offset, 12);
        var y = cellDate.getFullYear();
        var m = cellDate.getMonth() + 1;
        var d = cellDate.getDate();
        var key = keyFromParts(y, m, d);
        var inMonth = y === state.viewYear && (m - 1) === state.viewMonth;
        var isWeekend = c === 5 || c === 6;
        var lunar = inMonth ? Lunar.toLunar(y, m, d) : null;
        var festival = inMonth ? getFestival(key, lunar) : null;
        var pub = inMonth ? getPublicHoliday(key) : null;
        var school = inMonth ? getSchoolHoliday(key) : null;
        var dayEvents = inMonth ? eventsOn(key) : [];
        var isToday = key === state.todayKey;
        var isSelected = key === state.selectedKey;

        var classes = ['day'];
        if (!inMonth) {
          classes.push('is-outside');
        }
        if (isWeekend) {
          classes.push('is-weekend');
        }
        if (isToday) {
          classes.push('is-today');
        }
        if (isSelected) {
          classes.push('is-selected');
        }
        if (pub) {
          classes.push('is-public');
        }
        if (school) {
          classes.push('is-school');
        }
        if (festival) {
          classes.push('is-festival');
        }
        if (dayEvents.length) {
          classes.push('has-events');
        }

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = classes.join(' ');
        btn.setAttribute('data-date', key);
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        if (isToday) {
          btn.setAttribute('aria-current', 'date');
        }

        var aria = WEEKDAYS[dayOfWeek(key)] + ' ' + d + ' ' + MONTHS[m - 1] + ' ' + y;
        if (inMonth) {
          if (lunar) {
            aria += ', lunar ' + lunar.cn;
          }
          if (pub) {
            aria += ', ' + pub.name;
          }
          if (school) {
            aria += ', ' + school.label;
          }
          if (festival) {
            aria += ', ' + festival.en;
          }
          if (dayEvents.length) {
            aria += ', ' + dayEvents.length + (dayEvents.length === 1 ? ' event' : ' events');
          }
        } else {
          aria += offset < firstDow ? ', previous month' : ', next month';
        }
        btn.setAttribute('aria-label', aria);

        var head = createEl('span', 'day-head');
        head.appendChild(createEl('span', 'num', d));
        if (dayEvents.length) {
          var dot = createEl('span', 'event-dot');
          dot.setAttribute('aria-hidden', 'true');
          head.appendChild(dot);
        }
        btn.appendChild(head);

        if (inMonth) {
          if (pub) {
            btn.appendChild(createEl('span', 'holiday-label', pub.short));
          }
          var lunarText = '';
          if (festival) {
            lunarText = festival.short;
          } else if (lunar) {
            lunarText = lunar.day === 1 ? lunar.cnMonth : lunar.cnDay;
          }
          if (lunarText) {
            var lunarEl = createEl('span', 'lunar' + (festival ? ' is-festival-label' : ''), lunarText);
            btn.appendChild(lunarEl);
          }
        }

        var td = document.createElement('td');
        td.appendChild(btn);
        tr.appendChild(td);
      }
      fragment.appendChild(tr);
    }
    tbody.appendChild(fragment);
    fitCalendar();
  }

  /* Size the day buttons to the exact height left in the grid. This is done
   * in JS because old iOS 9 Safari cannot resolve percentage heights inside
   * flexbox children, which otherwise leaves a gap under the last row. */
  function fitCalendar() {
    if (state.viewMode === 'year') {
      return;
    }
    var wrap = els.calTable.parentNode;
    var head = els.calTable.tHead;
    var days = els.calBody.getElementsByTagName('button');
    if (!wrap || !days.length) {
      return;
    }
    var avail = wrap.clientHeight - (head ? head.offsetHeight : 0);
    if (avail <= 0) {
      return;
    }
    var h = (avail / 6).toFixed(3) + 'px';
    for (var i = 0; i < days.length; i++) {
      days[i].style.height = h;
    }
  }

  function renderYearOverview() {
    var grid = els.yearWrap;
    clearNode(grid);
    var year = state.viewYear;
    var weekdayHeads = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    var fragment = document.createDocumentFragment();
    var m, i, w, c;

    for (m = 0; m < 12; m++) {
      var card = createEl('div', 'mini-month');
      card.setAttribute('data-month', m);
      var inner = createEl('div', 'mini-month-inner');

      var head = createEl('button', 'mini-month-head', MONTHS[m]);
      head.type = 'button';
      head.setAttribute('aria-label', 'Open ' + MONTHS[m] + ' ' + year);
      inner.appendChild(head);

      var table = createEl('table', 'mini-cal');
      table.setAttribute('aria-label', MONTHS[m] + ' ' + year);
      var thead = document.createElement('thead');
      var headRow = document.createElement('tr');
      for (i = 0; i < 7; i++) {
        var th = createEl('th', null, weekdayHeads[i]);
        th.setAttribute('scope', 'col');
        headRow.appendChild(th);
      }
      thead.appendChild(headRow);
      table.appendChild(thead);

      var tbody = document.createElement('tbody');
      var firstDow = (new Date(year, m, 1, 12).getDay() + 6) % 7;
      var totalDays = daysInMonth(year, m + 1);
      for (w = 0; w < 6; w++) {
        var tr = document.createElement('tr');
        for (c = 0; c < 7; c++) {
          var offset = w * 7 + c;
          var dayNum = offset - firstDow + 1;
          var td = document.createElement('td');
          if (dayNum < 1 || dayNum > totalDays) {
            td.className = 'mini-empty';
            tr.appendChild(td);
            continue;
          }
          var key = keyFromParts(year, m + 1, dayNum);
          var lunar = Lunar.toLunar(year, m + 1, dayNum);
          var festival = getFestival(key, lunar);
          var pub = getPublicHoliday(key);
          var school = getSchoolHoliday(key);
          var dayEvents = eventsOn(key);
          var isWeekend = c === 5 || c === 6;
          var classes = ['mini-day'];
          if (isWeekend) {
            classes.push('is-weekend');
          }
          if (pub) {
            classes.push('is-public');
          }
          if (school) {
            classes.push('is-school');
          }
          if (key === state.todayKey) {
            classes.push('is-today');
          }
          if (festival) {
            classes.push('is-festival');
          }
          if (dayEvents.length) {
            classes.push('has-events');
          }
          td.className = classes.join(' ');
          td.setAttribute('data-date', key);

          var desc = WEEKDAYS[dayOfWeek(key)] + ' ' + dayNum + ' ' + MONTHS[m] + ' ' + year;
          if (pub) {
            desc += ', ' + pub.name;
          } else if (school) {
            desc += ', ' + school.label;
          }
          if (festival) {
            desc += ', ' + festival.en;
          }
          if (dayEvents.length) {
            desc += ', ' + dayEvents.length + (dayEvents.length === 1 ? ' event' : ' events');
          }
          td.setAttribute('title', desc);
          td.appendChild(createEl('span', 'mini-num', dayNum));

          if (festival || dayEvents.length) {
            var dots = createEl('span', 'mini-dots');
            dots.setAttribute('aria-hidden', 'true');
            if (festival) {
              dots.appendChild(createEl('i', 'mini-dot mini-dot-festival'));
            }
            if (dayEvents.length) {
              dots.appendChild(createEl('i', 'mini-dot mini-dot-event'));
            }
            td.appendChild(dots);
          }
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      inner.appendChild(table);
      card.appendChild(inner);
      fragment.appendChild(card);
    }
    grid.appendChild(fragment);
  }

  function dayOffsetFromToday(key) {
    var p = parseKey(key);
    var t = parseKey(state.todayKey);
    var target = Date.UTC(p.y, p.m - 1, p.d);
    var today = Date.UTC(t.y, t.m - 1, t.d);
    return Math.round((target - today) / 86400000);
  }

  function relativeDayLabel(key) {
    var offset = dayOffsetFromToday(key);
    if (offset === 0) {
      return 'Today';
    }
    if (offset === 1) {
      return 'Tomorrow';
    }
    if (offset === -1) {
      return 'Yesterday';
    }
    if (offset > 1) {
      return offset + ' days ahead';
    }
    return (-offset) + ' days ago';
  }

  function renderDayPanel() {
    var key = state.selectedKey;
    var p = parseKey(key);
    var lunar = getLunar(key);
    var festival = getFestival(key, lunar);
    var pub = getPublicHoliday(key);

    els.dayEyebrow.textContent = relativeDayLabel(key);

    els.selNum.textContent = p.d;
    els.selWeekday.textContent = WEEKDAYS[dayOfWeek(key)];
    els.selMonthYear.textContent = MONTHS[p.m - 1] + ' ' + p.y;

    if (lunar) {
      els.selLunarCn.textContent = lunar.cn;
      els.selLunar.style.display = '';
    } else {
      els.selLunar.style.display = 'none';
    }

    clearNode(els.selTags);
    if (pub) {
      var pubText = pub.name.indexOf('Additional public holiday for ') === 0
        ? 'Public holiday · Additional day for ' + pub.name.substring('Additional public holiday for '.length)
        : 'Public holiday · ' + pub.name;
      els.selTags.appendChild(createEl('div', 'tag tag-public', pubText));
    }
    if (festival) {
      els.selTags.appendChild(createEl('div', 'tag tag-festival', festival.en + ' · ' + festival.cn));
    }

    renderDayEvents(key);
  }

  function makeEventRow(ev) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'event-row';
    btn.setAttribute('data-event-id', ev.id);
    btn.setAttribute('aria-label', 'Edit event: ' + ev.title);

    var dot = createEl('span', 'event-row-dot');
    dot.setAttribute('aria-hidden', 'true');
    btn.appendChild(dot);

    var text = createEl('span', 'event-row-text');
    text.appendChild(createEl('span', 'event-row-title', ev.title));
    btn.appendChild(text);

    var li = document.createElement('li');
    li.appendChild(btn);
    return li;
  }

  function renderDayEvents(key) {
    clearNode(els.dayEvents);
    var list = eventsOn(key);
    var i;
    if (!list.length) {
      els.dayEvents.appendChild(createEl('li', 'empty', 'No events yet.'));
      return;
    }
    for (i = 0; i < list.length; i++) {
      els.dayEvents.appendChild(makeEventRow(list[i]));
    }
  }

  /* ---------------------------------------------------------------
   * Modals and forms
   * ------------------------------------------------------------- */

  function anyModalOpen() {
    return hasClass(els.eventModal, 'is-open') ? els.eventModal : null;
  }

  function openModal(backdrop) {
    state.lastFocus = document.activeElement;
    backdrop.className = backdrop.className.replace(/\s*is-open\b/g, '') + ' is-open';
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.className = (' ' + document.body.className + ' ').indexOf(' modal-open ') === -1
      ? trimStr(document.body.className + ' modal-open') : document.body.className;
  }

  function closeModal(backdrop) {
    backdrop.className = trimStr(backdrop.className.replace(/\s*is-open\b/g, ''));
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.className = trimStr((' ' + document.body.className + ' ').replace(/ modal-open /g, ' '));
    if (anyModalOpen()) {
      return;
    }
    if (state.lastFocus && state.lastFocus.focus) {
      try {
        state.lastFocus.focus();
      } catch (err) {
        /* focus is best-effort only */
      }
    }
    state.lastFocus = null;
  }

  function showFormError(message) {
    els.formError.textContent = message || '';
  }

  function openEventModal(eventId, dateKey) {
    showFormError('');
    if (eventId) {
      var ev = findEvent(eventId);
      if (!ev) {
        return;
      }
      state.editingId = ev.id;
      els.eventModalTitle.textContent = 'Edit event';
      els.eventTitle.value = ev.title;
      els.eventDate.value = ev.date;
      els.deleteEventBtn.className = 'btn btn-danger is-visible';
    } else {
      state.editingId = null;
      els.eventModalTitle.textContent = 'Add event';
      els.eventTitle.value = '';
      els.eventDate.value = dateKey || state.selectedKey;
      els.deleteEventBtn.className = 'btn btn-danger';
    }
    openModal(els.eventModal);
    try {
      els.eventTitle.focus();
    } catch (err) {
      /* ignore */
    }
  }

  function closeEventModal() {
    closeModal(els.eventModal);
    state.editingId = null;
    showFormError('');
  }

  function handleEventSubmit(e) {
    if (e && e.preventDefault) {
      e.preventDefault();
    }
    var title = trimStr(els.eventTitle.value);
    var dateKey = trimStr(els.eventDate.value);

    if (!title) {
      showFormError('Please enter a title for the event.');
      els.eventTitle.focus();
      return;
    }
    if (!isValidKey(dateKey)) {
      showFormError('Please enter a valid date in the form YYYY-MM-DD.');
      els.eventDate.focus();
      return;
    }

    var newList = state.events.slice();
    var i;
    var saved = null;
    if (state.editingId) {
      var found = false;
      for (i = 0; i < newList.length; i++) {
        if (newList[i].id === state.editingId) {
          saved = {
            id: newList[i].id,
            title: title,
            date: dateKey,
            createdAt: newList[i].createdAt
          };
          newList[i] = saved;
          found = true;
          break;
        }
      }
      if (!found) {
        showFormError('That event no longer exists.');
        return;
      }
    } else {
      saved = {
        id: makeEventId(),
        title: title,
        date: dateKey,
        createdAt: (new Date()).getTime()
      };
      newList.push(saved);
    }

    if (!commitEvents(newList)) {
      showFormError('Could not save on this device. Check that Safari is not in Private Browsing and that website storage is allowed.');
      return;
    }

    var wasEditing = !!state.editingId;
    closeEventModal();
    goToDate(saved.date);
    announce((wasEditing ? 'Event updated for ' : 'Event saved for ') + formatFullDate(saved.date) + '.');
  }

  function handleDelete() {
    if (!state.editingId) {
      return;
    }
    var ev = findEvent(state.editingId);
    if (!ev) {
      closeEventModal();
      return;
    }
    if (!window.confirm('Delete “' + ev.title + '”?')) {
      return;
    }
    var newList = [];
    var i;
    for (i = 0; i < state.events.length; i++) {
      if (state.events[i].id !== state.editingId) {
        newList.push(state.events[i]);
      }
    }
    if (!commitEvents(newList)) {
      showFormError('Could not delete on this device. Check that website storage is allowed.');
      return;
    }
    var date = ev.date;
    closeEventModal();
    goToDate(date);
    announce('Event deleted.');
  }

  function announce(message) {
    if (!els.srStatus) {
      return;
    }
    els.srStatus.textContent = '';
    els.srStatus.textContent = message;
  }

  function trapFocus(e, backdrop) {
    var nodes = backdrop.querySelectorAll('button, [href], input, select, textarea');
    var focusable = [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (!n.disabled && (n.offsetWidth > 0 || n.offsetHeight > 0 || n.getClientRects().length > 0)) {
        focusable.push(n);
      }
    }
    if (!focusable.length) {
      return;
    }
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    var active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !backdrop.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last || !backdrop.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  }

  function onDocumentKeyDown(e) {
    var k = e.keyCode || e.which;
    if (k === 27) {
      if (hasClass(els.eventModal, 'is-open')) {
        closeEventModal();
      }
      return;
    }
    if (k === 9) {
      var open = anyModalOpen();
      if (open) {
        trapFocus(e, open);
      }
    }
  }

  /* ---------------------------------------------------------------
   * Calendar interactions
   * ------------------------------------------------------------- */

  function focusSelectedDay() {
    var btn = els.calBody.querySelector('.day.is-selected');
    if (btn && btn.focus) {
      try {
        btn.focus();
      } catch (err) {
        /* ignore */
      }
    }
  }

  function onCalendarClick(e) {
    if ((new Date()).getTime() < suppressClickUntil) {
      return;
    }
    var target = e.target || e.srcElement;
    var btn = closestByClass(target, 'day', els.calBody);
    if (!btn) {
      return;
    }
    var key = btn.getAttribute('data-date');
    if (key) {
      goToDate(key);
    }
  }

  function onCalendarKeyDown(e) {
    var target = e.target || e.srcElement;
    var btn = closestByClass(target, 'day', els.calBody);
    if (!btn) {
      return;
    }
    var key = btn.getAttribute('data-date');
    if (!key) {
      return;
    }
    var k = e.keyCode || e.which;
    var nextKey = null;
    var mondayIndex = (dayOfWeek(key) + 6) % 7;

    if (k === 37) {
      nextKey = addDaysKey(key, -1);
    } else if (k === 39) {
      nextKey = addDaysKey(key, 1);
    } else if (k === 38) {
      nextKey = addDaysKey(key, -7);
    } else if (k === 40) {
      nextKey = addDaysKey(key, 7);
    } else if (k === 36) {
      nextKey = addDaysKey(key, -mondayIndex);
    } else if (k === 35) {
      nextKey = addDaysKey(key, 6 - mondayIndex);
    } else if (k === 33) {
      nextKey = addMonthsKey(key, -1);
    } else if (k === 34) {
      nextKey = addMonthsKey(key, 1);
    }

    if (!nextKey) {
      return;
    }
    if (e.preventDefault) {
      e.preventDefault();
    }
    goToDate(nextKey);
    focusSelectedDay();
  }

  function onYearClick(e) {
    var target = e.target || e.srcElement;
    var card = closestByClass(target, 'mini-month', els.yearWrap);
    if (!card) {
      return;
    }
    var dayEl = closestByAttr(target, 'data-date', card);
    if (dayEl) {
      var key = dayEl.getAttribute('data-date');
      state.viewMode = 'month';
      goToDate(key);
      announce('Opened ' + formatFullDate(key) + '.');
      return;
    }
    var m = parseInt(card.getAttribute('data-month'), 10);
    if (isNaN(m) || m < 0 || m > 11) {
      return;
    }
    openMonthFromOverview(state.viewYear, m);
  }

  function onDayEventsClick(e) {
    var target = e.target || e.srcElement;
    var btn = closestByAttr(target, 'data-event-id', els.dayEvents);
    if (!btn) {
      return;
    }
    openEventModal(btn.getAttribute('data-event-id'), null);
  }

  function bindSwipe() {
    var panel = els.calendarPanel;
    panel.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length === 1) {
        touchStart = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          time: (new Date()).getTime()
        };
      } else {
        touchStart = null;
      }
    }, false);

    panel.addEventListener('touchend', function (e) {
      if (!touchStart) {
        return;
      }
      var t = e.changedTouches && e.changedTouches[0];
      var start = touchStart;
      touchStart = null;
      if (!t) {
        return;
      }
      var dx = t.clientX - start.x;
      var dy = t.clientY - start.y;
      var elapsed = (new Date()).getTime() - start.time;
      if (elapsed < 700 && Math.abs(dx) > 70 && Math.abs(dy) < 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        suppressClickUntil = (new Date()).getTime() + 450;
        stepView(dx < 0 ? 1 : -1);
      }
    }, false);

    panel.addEventListener('touchcancel', function () {
      touchStart = null;
    }, false);
  }

  /* ---------------------------------------------------------------
   * Offline support: AppCache for iOS 9, service worker for modern
   * ------------------------------------------------------------- */

  function setOfflineStatus(cls, text) {
    if (!els.offlineStatus) {
      return;
    }
    els.offlineStatus.className = 'offline-status ' + cls;
    els.offlineStatus.textContent = text;
  }

  function registerServiceWorker(onDone) {
    if (!('serviceWorker' in navigator)) {
      onDone(false);
      return;
    }
    var run = function () {
      navigator.serviceWorker.register('./sw.js').then(function () {
        if (navigator.serviceWorker.ready && navigator.serviceWorker.ready.then) {
          navigator.serviceWorker.ready.then(function () {
            onDone(true);
          }, function () {
            onDone(false);
          });
        } else {
          onDone(true);
        }
      }, function () {
        onDone(false);
      });
    };
    if (document.readyState === 'complete') {
      run();
    } else {
      window.addEventListener('load', run, false);
    }
  }

  function initAppCache(appCache) {
    var showUpdateBanner = function () {
      els.updateBanner.className = 'update-banner is-visible';
    };

    appCache.addEventListener('checking', function () {
      if (els.offlineStatus && els.offlineStatus.textContent.indexOf('Available') === -1) {
        setOfflineStatus('is-saving', 'Checking offline copy…');
      }
    }, false);
    appCache.addEventListener('downloading', function () {
      setOfflineStatus('is-saving', 'Saving for offline use…');
    }, false);
    appCache.addEventListener('cached', function () {
      setOfflineStatus('is-ready', 'Available offline');
    }, false);
    appCache.addEventListener('noupdate', function () {
      if (appCache.status === appCache.IDLE || appCache.status === appCache.UPDATEREADY) {
        setOfflineStatus('is-ready', 'Available offline');
      }
    }, false);
    appCache.addEventListener('updateready', function () {
      showUpdateBanner();
      setOfflineStatus('is-ready', 'Available offline');
    }, false);
    appCache.addEventListener('error', function () {
      setOfflineStatus('is-error', navigator.onLine === false ? 'Offline · not saved yet' : 'Offline copy not ready');
    }, false);

    if (appCache.status === appCache.UPDATEREADY) {
      showUpdateBanner();
    }
    if (appCache.status === appCache.IDLE || appCache.status === appCache.UPDATEREADY) {
      setOfflineStatus('is-ready', 'Available offline');
    }
  }

  function initOffline() {
    /* Modern browsers use a service worker. iOS 9 has no service workers,
     * so it falls through to AppCache. */
    if ('serviceWorker' in navigator) {
      registerServiceWorker(function (ok) {
        if (ok) {
          setOfflineStatus('is-ready', 'Available offline');
        } else {
          setOfflineStatus('is-error', navigator.onLine === false ? 'Offline · not saved yet' : 'Offline copy not ready');
        }
      });
      return;
    }

    var appCache = window.applicationCache || null;
    if (appCache) {
      initAppCache(appCache);
      return;
    }

    setOfflineStatus('is-error', 'Online only');
  }

  /* ---------------------------------------------------------------
   * Boot
   * ------------------------------------------------------------- */

  function cacheElements() {
    var ids = [
      'mainCard', 'calendarPanel', 'prevBtn', 'nextBtn', 'viewToggleBtn', 'yearWrap',
      'legendPublic', 'legendSchool', 'legendLunar', 'legendEvent',
      'monthTitle', 'monthName', 'yearName', 'todayBtn', 'calTable', 'calBody', 'dayEyebrow', 'selNum', 'selWeekday',
      'selMonthYear', 'selLunar', 'selLunarCn', 'selTags', 'addForDayBtn', 'dayEvents',
      'eventModal', 'eventModalTitle', 'eventModalClose', 'eventForm', 'eventTitle', 'eventDate',
      'dateHint', 'formError', 'deleteEventBtn', 'cancelEventBtn', 'saveEventBtn',
      'updateBanner', 'updateBtn', 'srStatus'
    ];
    var i;
    for (i = 0; i < ids.length; i++) {
      els[ids[i]] = byId(ids[i]);
    }
  }

  function bindEvents() {
    els.prevBtn.addEventListener('click', function () { stepView(-1); }, false);
    els.nextBtn.addEventListener('click', function () { stepView(1); }, false);
    els.todayBtn.addEventListener('click', goToday, false);
    els.viewToggleBtn.addEventListener('click', toggleViewMode, false);
    bindLegendButton('legendPublic', 'public');
    bindLegendButton('legendSchool', 'school');
    bindLegendButton('legendLunar', 'lunar');
    bindLegendButton('legendEvent', 'event');
    els.yearWrap.addEventListener('click', onYearClick, false);
    els.addForDayBtn.addEventListener('click', function () {
      openEventModal(null, state.selectedKey);
    }, false);

    els.calBody.addEventListener('click', onCalendarClick, false);
    els.calBody.addEventListener('keydown', onCalendarKeyDown, false);
    els.dayEvents.addEventListener('click', onDayEventsClick, false);

    els.eventForm.addEventListener('submit', handleEventSubmit, false);
    els.deleteEventBtn.addEventListener('click', handleDelete, false);
    els.cancelEventBtn.addEventListener('click', closeEventModal, false);
    els.eventModalClose.addEventListener('click', closeEventModal, false);
    els.eventModal.addEventListener('click', function (e) {
      if ((e.target || e.srcElement) === els.eventModal) {
        closeEventModal();
      }
    }, false);

    els.updateBtn.addEventListener('click', function () {
      if (window.applicationCache) {
        try {
          window.applicationCache.swapCache();
        } catch (err) {
          /* reload anyway */
        }
      }
      window.location.reload();
    }, false);

    document.addEventListener('keydown', onDocumentKeyDown, false);
    window.addEventListener('resize', fitCalendar, false);
    window.addEventListener('orientationchange', fitCalendar, false);
    window.addEventListener('pageshow', function () {
      refreshToday();
    }, false);
    document.addEventListener('visibilitychange', function () {
      var hidden = document.hidden;
      if (hidden === undefined) {
        hidden = document.webkitHidden;
      }
      if (!hidden) {
        refreshToday();
      }
    }, false);
    document.addEventListener('webkitvisibilitychange', function () {
      var hidden = document.webkitHidden;
      if (hidden === undefined) {
        hidden = document.hidden;
      }
      if (!hidden) {
        refreshToday();
      }
    }, false);

    bindSwipe();
  }

  function initDateInput() {
    var probe = document.createElement('input');
    probe.setAttribute('type', 'date');
    var nativeDate = probe.type === 'date';
    if (nativeDate) {
      els.dateHint.textContent = 'Tap the date to choose it.';
    } else {
      els.eventDate.setAttribute('placeholder', 'YYYY-MM-DD');
      els.dateHint.textContent = 'Enter the date as YYYY-MM-DD, e.g. 2027-01-26.';
    }
  }

  function init() {
    cacheElements();

    var now = new Date();
    updateToday(now);
    state.selectedKey = state.todayKey;
    state.viewYear = now.getFullYear();
    state.viewMonth = now.getMonth();
    state.events = loadEvents();

    initDateInput();
    bindEvents();
    renderAll();
    initOffline();
  }

  init();
})();
