// Turns an exported backup into the localStorage a device would hold, so a test can start the app "on that device".
"use strict";
function exportToStorage(d) {
  const ls = {};
  const put = (k, v) => { if (v !== undefined && v !== null) ls["frverbs." + k] = JSON.stringify(v); };
  put("settings", Object.assign({ schema: 1 }, d.settings));
  put("schedule", d.schedule); put("formsched", d.formsched);
  put("timing", d.timing); put("history", d.history); put("session", d.session); put("days", d.days);
  return ls;
}
module.exports = { exportToStorage };
