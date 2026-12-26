// All "today" logic uses Malaysia time, whatever time zone the server is in.
const TIME_ZONE = 'Asia/Kuala_Lumpur';

function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date()); // YYYY-MM-DD
}

function addDays(isoDate, days) {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// YYYY-MM-DD strings compare correctly as text
function noticeStatus(startDate, endDate, now = today()) {
  if (startDate > now) return 'Upcoming';
  if (endDate < now) return 'Completed';
  return 'Active';
}

module.exports = { TIME_ZONE, today, addDays, noticeStatus };
