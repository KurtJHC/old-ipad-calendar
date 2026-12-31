/*
 * Chinese lunar calendar conversion for 1900–2100.
 *
 * The lunarInfo table encodes, for each lunar year:
 *   - bits 0x8000..0x10: whether months 1..12 have 30 days (1) or 29 days (0)
 *   - bit 0x10000: whether the leap month has 30 days
 *   - low 4 bits: the leap month number (0 when there is no leap month)
 *
 * 1900-01-31 (Gregorian) is lunar 1900-01-01. The table is the widely used
 * compact lunar data set; it is only valid for dates from 1900-01-31 through
 * 2100-12-31.
 */
(function (root) {
  'use strict';

  var lunarInfo = [
    /* 1900 */ 0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
    /* 1910 */ 0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977,
    /* 1920 */ 0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
    /* 1930 */ 0x06566, 0x0d4a0, 0x0ea50, 0x16a95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
    /* 1940 */ 0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
    /* 1950 */ 0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0,
    /* 1960 */ 0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
    /* 1970 */ 0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6,
    /* 1980 */ 0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570,
    /* 1990 */ 0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x05ac0, 0x0ab60, 0x096d5, 0x092e0,
    /* 2000 */ 0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
    /* 2010 */ 0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930,
    /* 2020 */ 0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530,
    /* 2030 */ 0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
    /* 2040 */ 0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
    /* 2050 */ 0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0,
    /* 2060 */ 0x092e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4,
    /* 2070 */ 0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0,
    /* 2080 */ 0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160,
    /* 2090 */ 0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252,
    /* 2100 */ 0x0d520
  ];

  var MIN_KEY = '1900-01-31';
  var MAX_KEY = '2100-12-31';
  var DAY_MS = 86400000;
  var BASE_UTC = Date.UTC(1900, 0, 31);

  var CN_MONTHS = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
  var CN_DAYS = [
    '', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
    '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
    '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'
  ];
  var ZODIAC = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function dateKey(y, m, d) {
    return y + '-' + pad2(m) + '-' + pad2(d);
  }

  function leapMonth(year) {
    return lunarInfo[year - 1900] & 0xf;
  }

  function leapDays(year) {
    if (leapMonth(year)) {
      return (lunarInfo[year - 1900] & 0x10000) ? 30 : 29;
    }
    return 0;
  }

  function monthDays(year, month) {
    return (lunarInfo[year - 1900] & (0x10000 >> month)) ? 30 : 29;
  }

  function yearDays(year) {
    var sum = 348;
    var bit;
    for (bit = 0x8000; bit > 0x8; bit >>= 1) {
      if (lunarInfo[year - 1900] & bit) {
        sum += 1;
      }
    }
    return sum + leapDays(year);
  }

  function isRealDate(y, m, d) {
    if (typeof y !== 'number' || typeof m !== 'number' || typeof d !== 'number') {
      return false;
    }
    if (y !== Math.floor(y) || m !== Math.floor(m) || d !== Math.floor(d)) {
      return false;
    }
    if (m < 1 || m > 12 || d < 1 || d > 31) {
      return false;
    }
    var probe = new Date(Date.UTC(y, m - 1, d));
    return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
  }

  /*
   * Convert a Gregorian date to the Chinese lunar calendar.
   * Returns { year, month, day, isLeap, monthDays, zodiac, cn, cnDay, cnMonth } or null.
   */
  function toLunar(year, month, day) {
    if (!isRealDate(year, month, day)) {
      return null;
    }
    var key = dateKey(year, month, day);
    if (key < MIN_KEY || key > MAX_KEY) {
      return null;
    }

    var offset = Math.round((Date.UTC(year, month - 1, day) - BASE_UTC) / DAY_MS);
    var i = 1900;
    var temp = 0;

    for (i = 1900; i < 2101 && offset > 0; i++) {
      temp = yearDays(i);
      offset -= temp;
    }
    if (offset < 0) {
      offset += temp;
      i -= 1;
    }

    var lunarYear = i;
    var leap = leapMonth(lunarYear);
    var isLeap = false;

    for (i = 1; i < 13 && offset > 0; i++) {
      if (leap > 0 && i === leap + 1 && !isLeap) {
        i -= 1;
        isLeap = true;
        temp = leapDays(lunarYear);
      } else {
        temp = monthDays(lunarYear, i);
      }
      if (isLeap && i === leap + 1) {
        isLeap = false;
      }
      offset -= temp;
    }

    if (offset === 0 && leap > 0 && i === leap + 1) {
      if (isLeap) {
        isLeap = false;
      } else {
        isLeap = true;
        i -= 1;
      }
    }
    if (offset < 0) {
      offset += temp;
      i -= 1;
    }

    var lunarMonth = i;
    var lunarDay = offset + 1;
    var monthLen = isLeap ? leapDays(lunarYear) : monthDays(lunarYear, lunarMonth);

    return {
      year: lunarYear,
      month: lunarMonth,
      day: lunarDay,
      isLeap: isLeap,
      monthDays: monthLen,
      zodiac: ZODIAC[(lunarYear - 4) % 12],
      cn: cnMonthName(lunarYear, lunarMonth, isLeap) + CN_DAYS[lunarDay],
      cnDay: CN_DAYS[lunarDay],
      cnMonth: cnMonthName(lunarYear, lunarMonth, isLeap)
    };
  }

  function cnMonthName(year, month, isLeap) {
    return (isLeap ? '闰' : '') + CN_MONTHS[month - 1] + '月';
  }

  function ordinal(n) {
    var mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) {
      return n + 'th';
    }
    switch (n % 10) {
      case 1: return n + 'st';
      case 2: return n + 'nd';
      case 3: return n + 'rd';
      default: return n + 'th';
    }
  }

  function english(lunar) {
    if (!lunar) {
      return '';
    }
    return 'Lunar ' + ordinal(lunar.day) + ' day of ' + (lunar.isLeap ? 'the leap ' : 'the ') +
      ordinal(lunar.month) + ' month · Year of the ' + lunar.zodiac;
  }

  function nextDateKey(key) {
    var parts = key.split('-');
    var next = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10) + 1));
    return dateKey(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
  }

  /*
   * Festival lookup. `solarFestivals` is the optional map from data.js
   * (currently Qingming). Returns { en, cn, short, type } or null.
   */
  function festivalFor(key, lunar, solarFestivals) {
    var solar = solarFestivals && solarFestivals[key];
    if (solar) {
      return { en: solar.en, cn: solar.cn, short: solar.short || solar.cn, type: 'solar' };
    }
    if (!lunar) {
      return null;
    }

    var festival = null;
    if (!lunar.isLeap) {
      if (lunar.month === 1 && lunar.day === 1) {
        festival = { en: 'Chinese New Year', cn: '春节', short: '春节' };
      } else if (lunar.month === 1 && lunar.day === 15) {
        festival = { en: 'Lantern Festival', cn: '元宵节', short: '元宵' };
      } else if (lunar.month === 5 && lunar.day === 5) {
        festival = { en: 'Dragon Boat Festival', cn: '端午节', short: '端午' };
      } else if (lunar.month === 7 && lunar.day === 7) {
        festival = { en: 'Qixi Festival', cn: '七夕节', short: '七夕' };
      } else if (lunar.month === 8 && lunar.day === 15) {
        festival = { en: 'Mid-Autumn Festival', cn: '中秋节', short: '中秋' };
      } else if (lunar.month === 9 && lunar.day === 9) {
        festival = { en: 'Double Ninth Festival', cn: '重阳节', short: '重阳' };
      } else if (lunar.month === 12 && lunar.day === 8) {
        festival = { en: 'Laba Festival', cn: '腊八节', short: '腊八' };
      }
    }

    if (!festival) {
      var nextLunar = toLunarFromKey(nextDateKey(key));
      if (nextLunar && !nextLunar.isLeap && nextLunar.month === 1 && nextLunar.day === 1) {
        festival = { en: "Lunar New Year's Eve", cn: '除夕', short: '除夕' };
      }
    }

    if (festival) {
      festival.type = 'lunar';
    }
    return festival;
  }

  function toLunarFromKey(key) {
    var p = key.split('-');
    return toLunar(parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10));
  }

  root.Lunar = {
    MIN_KEY: MIN_KEY,
    MAX_KEY: MAX_KEY,
    toLunar: toLunar,
    toLunarFromKey: toLunarFromKey,
    english: english,
    ordinal: ordinal,
    festivalFor: festivalFor,
    dateKey: dateKey,
    nextDateKey: nextDateKey
  };
})(typeof window !== 'undefined' ? window : this);
