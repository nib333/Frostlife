/* Touch timing: tap and hold, confirm, the big roll.
 * run: node tests/test_press.js */
"use strict";
const { ok, same, section, done } = require("./lib/harness.js");
const P = require("./lib/qmljs.js").load("press.js");

/* A fake clock: timers fire only when advance() passes them. */
function fakeScheduler() {
    let now = 0, nextId = 1;
    const timers = new Map();
    return {
        now: () => now,
        setTimeout(fn, ms) { const id = nextId++; timers.set(id, { at: now + ms, fn }); return id; },
        clearTimeout(id) { timers.delete(id); },
        advance(ms) {
            const end = now + ms;
            for (;;) {
                let first = null;
                for (const [id, t] of timers) if (t.at <= end && (!first || t.at < first[1].at)) first = [id, t];
                if (!first) break;
                timers.delete(first[0]);
                now = first[1].at;
                first[1].fn();
            }
            now = end;
        },
        pending: () => timers.size
    };
}

function press() {
    const s = fakeScheduler(), log = [];
    const h = P.createPressHandler(s, {
        onTap: () => log.push("tap@" + s.now()),
        onHold: () => log.push("hold@" + s.now())
    });
    return { s, h, log };
}

section("timing");
ok(P.HOLD_ENGAGE_MS === 800 && P.HOLD_FIRST_REPEAT_MS === 1000 && P.HOLD_REPEAT_MS === 450,
   "engage 800 ms, then 1000 ms, then every 450 ms");
same([1, 2, 3, 9].map(P.holdDelay), [1000, 450, 450, 450], "holdDelay after each step");
ok(P.TAP_DELTA === 1 && P.HOLD_DELTA === 5, "tap ±1, hold ±5");

section("tap and hold");
let t = press();
t.h.down(); t.s.advance(200); t.h.up(true);
same(t.log, ["tap@200"], "a quick press is a tap");
t = press();
t.h.down(); t.s.advance(200); t.h.up(false);
same(t.log, [], "released outside: nothing");
t = press();
t.h.down(); t.s.advance(800 + 1000 + 450 * 2 + 10); t.h.up(true);
same(t.log, ["hold@800", "hold@1800", "hold@2250", "hold@2700"], "a hold steps at 800, 1800, then every 450, and never taps");
ok(t.s.pending() === 0, "release stops every timer");
t = press();
t.h.down(); t.s.advance(900); t.h.up(true);
same(t.log, ["hold@800"], "let go after the first step: exactly one ±5");
t = press();
t.h.down(); t.s.advance(1000); t.h.cancel(); t.s.advance(5000);
same(t.log, ["hold@800"], "cancel (an overlay opened, the flickable stole it) stops the hold");
t = press();
t.h.down(); t.s.advance(1000); t.h.cancel(); t.s.advance(300); t.h.up(true);
same(t.log, ["hold@800"], "and the finger lifting afterwards does nothing");
t = press();
t.h.down(); t.s.advance(100); t.h.cancel(); t.s.advance(100); t.h.up(true);
same(t.log, [], "a cancelled press never taps, however short it was");
t.h.down(); t.s.advance(100); t.h.up(true);
same(t.log, ["tap@300"], "the next press is a new one");
t = press();
t.h.down(); t.s.advance(500); t.h.down(); t.s.advance(500);
same(t.log, [], "a new press restarts the engage delay");
t = press();
const s2 = fakeScheduler(), log2 = [];
let h2;
h2 = P.createPressHandler(s2, { onTap() {}, onHold() { log2.push(s2.now()); h2.cancel(); } });
h2.down(); s2.advance(5000);
same(log2, [800], "a hold that ends its own press steps once");

section("tap again to confirm");
let s = fakeScheduler();
let c = P.createConfirm(s);
ok(c.tap("a", s.now()) === false && c.selected() === "a", "the first tap only selects");
s.advance(100);
ok(c.tap("a", s.now()) === false, "a second tap within 300 ms is ignored");
s.advance(250);
ok(c.tap("a", s.now()) === true, "a later one confirms");
ok(c.tap("b", s.now()) === false && c.selected() === "b", "another seat moves the selection");

section("big roll");
ok(P.DIE_ROLL_MS === 450, "the roll flickers for about 0.45 s");
same([1, 2, 3].map((n) => Math.round(P.dieTickDelay(n))), [40, 50, 63], "40, 50, 62.5 … ms");
ok(!P.rollAcceptsTap(null, 1000), "no closing while it rolls");
ok(!P.rollAcceptsTap(1000, 1299) && P.rollAcceptsTap(1000, 1300), "taps count from 300 ms after it settles");
same([1, 6, 9, 16, 19].map(P.needsUnderline), [false, true, true, false, false], "6 and 9 are underlined");
function bigRoll() {
    const sch = fakeScheduler(), shown = [];
    let next = 0;
    const r = P.createBigRoll(sch, {
        roll: () => ++next,
        onFace: (face, last) => shown.push(face + "@" + Math.round(sch.now()) + (last ? " last" : ""))
    });
    return { sch, shown, r };
}
let b = bigRoll();
b.r.start();
same(b.shown, ["1@0"], "a face shows at once: the die is never empty");
ok(!b.r.acceptsTap(b.sch.now()), "and it can't be closed yet");
b.sch.advance(449);
ok(b.shown.length === 6 && !b.r.acceptsTap(b.sch.now()), "it flickers through five more faces, still not closable");
b.sch.advance(2);
same(b.shown, ["1@0", "2@40", "3@90", "4@153", "5@231", "6@328", "7@450 last"],
     "slowing down, and the seventh face after 450 ms is the result");
ok(b.sch.pending() === 0, "then nothing more happens");
const settled = b.sch.now() - 1;
ok(!b.r.acceptsTap(settled + 299) && b.r.acceptsTap(settled + 301), "a tap that starts 300 ms after it settled closes it");
b = bigRoll();
b.r.start(); b.sch.advance(100); b.r.cancel(); b.sch.advance(2000);
ok(b.shown.length === 3 && !b.r.acceptsTap(b.sch.now()), "cancelled mid-roll: no more faces, and no result");

done();
