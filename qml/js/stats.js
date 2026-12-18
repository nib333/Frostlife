/*
 * stats.js — the finished-game records kept across games (the dconf
 * stats store holds them as one JSON array). Pure JavaScript, ES5, no
 * QML dependencies; the app root imports it as Stats. The record shape
 * is exactly what gamestate.js summarizeGame produces.
 */

var MAX_STATS_RECORDS = 200;   // the most recent are kept, the oldest drop off

/* Shallow shape check for one record: exactly the fields the Stats page
 * relies on, so one malformed entry can never break the whole view. */
function isValidRecord(r) {
    return !!(r && Array.isArray(r.players) && typeof r.winner === "string"
              && typeof r.endedAt === "number");
}

/* The valid records in a store string. Unparseable or non-array content
 * reads as no records: stats are display data, never worth failing over.
 * An empty or missing store reads as "[]". */
function parseRecords(json) {
    var arr;
    try { arr = JSON.parse(json || "[]"); } catch (e) { return []; }
    if (!Array.isArray(arr)) return [];
    return arr.filter(isValidRecord);
}

/* A new array with `record` appended, keeping the most recent
 * MAX_STATS_RECORDS. */
function appendRecord(records, record) {
    var arr = records.concat([record]);
    if (arr.length > MAX_STATS_RECORDS)
        arr = arr.slice(arr.length - MAX_STATS_RECORDS);
    return arr;
}

/* ---------- node test shim (inert in QML) ---------- */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        MAX_STATS_RECORDS: MAX_STATS_RECORDS,
        isValidRecord: isValidRecord,
        parseRecords: parseRecords,
        appendRecord: appendRecord
    };
}
