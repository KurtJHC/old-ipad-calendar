/*
 * Holiday data for the calendar (2027–2028).
 *
 * Sources (checked 31 December 2026):
 *   Public holidays 2027: https://www.nsw.gov.au/about-nsw/public-holidays
 *   School holidays 2027: https://www.nsw.gov.au/about-nsw/school-holidays
 *   Term dates & school holidays 2028 (and summer boundaries):
 *     https://education.nsw.gov.au/schooling/calendars/future-and-past-nsw-term-and-vacation-dates
 *
 * Notes:
 *   - 2027 public holidays are the official NSW Government list. At the time
 *     of writing that page publishes dates through 2027 only. The 2028 public
 *     holidays below are calculated from the standard rules in the Public
 *     Holidays Act 2010 (NSW): New Year's Day on a Saturday adds the following
 *     Monday; Easter is 14–17 April 2028; Anzac Day is Tuesday 25 April 2028
 *     (no substitute day); King's Birthday is the second Monday in June;
 *     Labour Day is the first Monday in October. Re-check when NSW publishes
 *     its official 2028 list.
 *   - The first Monday in August (Bank Holiday) is not a declared public
 *     holiday, so it is not shown. Local and regional public holidays are not
 *     included.
 *   - School holidays are for the Eastern division of NSW. They cover the
 *     2027 and 2028 school years, plus the boundary summer ranges that begin
 *     in December 2026 and December 2028 so every month of 2027 and 2028 is
 *     complete. 2028 student attendance days were not yet published, but the
 *     Department of Education's term boundaries and holiday dates are.
 */
(function (root) {
  'use strict';

  root.CalendarData = {
    meta: {
      checked: '31 December 2026',
      publicHolidays: '2027–2028 (2028 calculated from the Public Holidays Act 2010)',
      schoolHolidays: 'Eastern division · 2027–2028 school years, with boundary summer ranges',
      lunar: '1900–2100'
    },

    publicHolidays: {
      /* 2027 — official NSW Government list */
      '2027-01-01': { name: "New Year's Day", short: "New Year's Day" },
      '2027-01-26': { name: 'Australia Day', short: 'Australia Day' },
      '2027-03-26': { name: 'Good Friday', short: 'Good Friday' },
      '2027-03-27': { name: 'Easter Saturday', short: 'Easter Saturday' },
      '2027-03-28': { name: 'Easter Sunday', short: 'Easter Sunday' },
      '2027-03-29': { name: 'Easter Monday', short: 'Easter Monday' },
      '2027-04-25': { name: 'Anzac Day', short: 'Anzac Day' },
      '2027-04-26': { name: 'Additional public holiday for Anzac Day', short: 'Anzac Day (add.)' },
      '2027-06-14': { name: "King's Birthday", short: "King's Birthday" },
      '2027-10-04': { name: 'Labour Day', short: 'Labour Day' },
      '2027-12-25': { name: 'Christmas Day', short: 'Christmas Day' },
      '2027-12-26': { name: 'Boxing Day', short: 'Boxing Day' },
      '2027-12-27': { name: 'Additional public holiday for Christmas Day', short: 'Christmas (add.)' },
      '2027-12-28': { name: 'Additional public holiday for Boxing Day', short: 'Boxing Day (add.)' },

      /* 2028 — calculated from the Public Holidays Act 2010 (NSW) */
      '2028-01-01': { name: "New Year's Day", short: "New Year's Day" },
      '2028-01-03': { name: "Additional public holiday for New Year's Day", short: "New Year's Day (add.)" },
      '2028-01-26': { name: 'Australia Day', short: 'Australia Day' },
      '2028-04-14': { name: 'Good Friday', short: 'Good Friday' },
      '2028-04-15': { name: 'Easter Saturday', short: 'Easter Saturday' },
      '2028-04-16': { name: 'Easter Sunday', short: 'Easter Sunday' },
      '2028-04-17': { name: 'Easter Monday', short: 'Easter Monday' },
      '2028-04-25': { name: 'Anzac Day', short: 'Anzac Day' },
      '2028-06-12': { name: "King's Birthday", short: "King's Birthday" },
      '2028-10-02': { name: 'Labour Day', short: 'Labour Day' },
      '2028-12-25': { name: 'Christmas Day', short: 'Christmas Day' },
      '2028-12-26': { name: 'Boxing Day', short: 'Boxing Day' }
    },

    schoolHolidays: [
      /* Boundary range: summer holidays that lead into the 2027 school year */
      { label: 'Summer school holidays', start: '2026-12-18', end: '2027-01-27' },

      /* 2027 school year */
      { label: 'Autumn school holidays', start: '2027-04-12', end: '2027-04-23' },
      { label: 'Winter school holidays', start: '2027-07-05', end: '2027-07-16' },
      { label: 'Spring school holidays', start: '2027-09-27', end: '2027-10-08' },
      { label: 'Summer school holidays', start: '2027-12-21', end: '2028-01-28' },

      /* 2028 school year */
      { label: 'Autumn school holidays', start: '2028-04-10', end: '2028-04-21' },
      { label: 'Winter school holidays', start: '2028-07-10', end: '2028-07-21' },
      { label: 'Spring school holidays', start: '2028-10-03', end: '2028-10-13' },
      { label: 'Summer school holidays', start: '2028-12-22', end: '2029-01-25' }
    ],

    /* Qingming is calculated from the sun's position, not the moon. */
    solarFestivals: {
      '2027-04-05': { en: 'Qingming Festival', cn: '清明节', short: '清明' },
      '2028-04-04': { en: 'Qingming Festival', cn: '清明节', short: '清明' }
    }
  };
})(window);
