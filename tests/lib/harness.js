/* Minimal test harness shared by the node test files: ok(), section(),
 * done(). Each file runs on its own: node tests/<file>.js */
"use strict";

let passed = 0, failed = 0;

function ok(cond, name) {
    if (cond) { passed++; console.log("  ✓ " + name); }
    else { failed++; console.error("  ✗ FAIL " + name); }
}

/* ok() for a function that must throw */
function throws(fn, name) {
    let threw = false;
    try { fn(); } catch (e) { threw = true; }
    ok(threw, name);
}

/* deep equality through JSON (the values here are all JSON-safe) */
function same(a, b, name) {
    const x = JSON.stringify(a), y = JSON.stringify(b);
    if (x !== y) console.error("      got:      " + x + "\n      expected: " + y);
    ok(x === y, name);
}

function section(s) { console.log("\n" + s); }

function done() {
    console.log("\n=========================");
    console.log(passed + " passed, " + failed + " failed");
    process.exit(failed ? 1 : 0);
}

module.exports = { ok, throws, same, section, done };
