/* The QML JS engine on the phone (Qt 5.6) is ES5 only. A newer feature
 * passes every node test and then fails on the device, so this scans
 * every file in qml/js/ for the ones that slip in most easily.
 * run: node tests/test_es5.js */
"use strict";
const fs = require("fs");
const path = require("path");
const { ok, section, done } = require("./lib/harness.js");
const { JS_DIR } = require("./lib/qmljs.js");

/* Code only: comments and string contents blanked out, so a "=>" or a
 * "let" in prose can't trip the check. Regex literals aren't handled;
 * keep them free of quotes and slashes-star. */
function codeOnly(src) {
    let out = "", i = 0;
    while (i < src.length) {
        const c = src[i], n = src[i + 1];
        if (c === "/" && n === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
        if (c === "/" && n === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 2; out += " "; continue; }
        if (c === '"' || c === "'") {
            out += c; i++;
            while (i < src.length && src[i] !== c) { if (src[i] === "\\") i++; i++; }
            out += c; i++;
            continue;
        }
        out += c; i++;
    }
    return out;
}

const FORBIDDEN = [
    [/\blet\s/, "let"],
    [/\bconst\s/, "const"],
    [/=>/, "arrow function"],
    [/`/, "template string"],
    [/\.\.\.[\w[(]/, "spread / rest"],
    [/\bfor\s*\([^;)]*\bof\b/, "for..of"],
    [/\bclass\s+\w/, "class"],
    [/function\s*\w*\s*\([^)]*=/, "default parameter"],
    [/\.(includes|find|findIndex|startsWith|endsWith|padStart|padEnd|repeat|fill|flat|flatMap|entries|values)\(/, "ES2015+ method"],
    [/\b(Number\.(isInteger|isFinite|isNaN|parseFloat|parseInt|EPSILON)|Object\.(assign|entries|values)|Array\.(from|of))\b/, "ES2015+ built-in"],
    [/\bnew\s+(Set|Map|WeakMap|WeakSet|Promise|Proxy)\b/, "ES2015+ collection"],
    [/\bMath\.(trunc|sign|cbrt|hypot|log10|log2)\b/, "ES2015+ Math"],
    [/\b(async|await|yield)\b/, "async / generator"]
];

section("ES5 only in qml/js/");
const files = fs.readdirSync(JS_DIR).filter((f) => f.endsWith(".js")).sort();
ok(files.length >= 1, files.length + " modules found");
for (const f of files) {
    const lines = codeOnly(fs.readFileSync(path.join(JS_DIR, f), "utf8")).split("\n");
    const hits = [];
    lines.forEach((line, i) => {
        if (/^\s*\.(import|pragma)\b/.test(line)) return;
        if (/module\.exports/.test(line)) return;
        for (const [re, what] of FORBIDDEN)
            if (re.test(line)) hits.push(f + ":" + (i + 1) + " " + what + ": " + line.trim());
    });
    hits.forEach((h) => console.error("      " + h));
    ok(hits.length === 0, f + " is ES5");
}

/* and the checker itself catches what it should */
section("the checker");
const sample = codeOnly('var a = "x => let"; // const b = 1\nlet c = (d) => d;');
ok(!/=>/.test(sample.split("\n")[0]), "strings and comments are ignored");
ok(FORBIDDEN.some(([re]) => re.test(sample.split("\n")[1])), "real ES6 is caught");

done();
