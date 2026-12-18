/* Run every node test file; exit non-zero if any fails.
 * run: node tests/run_all.js */
"use strict";
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const files = fs.readdirSync(__dirname).filter((f) => /^test_.*\.js$/.test(f)).sort();
let failedFiles = 0;
for (const f of files) {
    const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: "utf8" });
    const summary = (r.stdout.trim().split("\n").pop() || "").trim();
    const fails = (r.stdout + r.stderr).split("\n").filter((l) => /✗ FAIL|Error/.test(l));
    console.log((r.status === 0 ? "ok    " : "FAIL  ") + f.padEnd(22) + summary);
    fails.forEach((l) => console.log("        " + l.trim()));
    if (r.status !== 0) failedFiles++;
}
console.log(failedFiles ? failedFiles + " file(s) failed" : "all " + files.length + " files passed");
process.exit(failedFiles ? 1 : 0);
