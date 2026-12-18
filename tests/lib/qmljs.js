/* Load a qml/js module under node.
 *
 * QML JS files import each other with `.import "x.js" as X` lines, which
 * node can't parse. This strips those lines (and `.pragma`), then runs
 * the file with each import bound to the module it names, loaded the
 * same way. Every module ends with the usual `module.exports` shim. */
"use strict";
const fs = require("fs");
const path = require("path");

const JS_DIR = path.join(__dirname, "..", "..", "qml", "js");
const cache = {};

function load(file) {
    if (cache[file]) return cache[file];
    const src = fs.readFileSync(path.join(JS_DIR, file), "utf8");
    const names = [], deps = [];
    const body = src.split("\n").map(function (line) {
        const m = /^\.import\s+"([^"]+)"\s+as\s+(\w+)\s*;?\s*$/.exec(line);
        if (m) { names.push(m[2]); deps.push(load(m[1])); return ""; }
        if (/^\.pragma\b/.test(line)) return "";
        return line;
    }).join("\n");
    const module = { exports: {} };
    // eslint-disable-next-line no-new-func
    new Function(["module"].concat(names).join(","), body).apply(null, [module].concat(deps));
    cache[file] = module.exports;
    return module.exports;
}

module.exports = { load, JS_DIR };
