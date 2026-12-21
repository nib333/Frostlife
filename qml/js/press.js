/*
 * press.js — timing rules for touches, with no QML in them so they test
 * under node. Pure JavaScript, ES5. Schedulers are injected:
 *     { setTimeout(fn, ms) → id, clearTimeout(id), now() → ms }
 *
 *  - press and hold: tap = ±1, hold = ±5 repeating. The first ±5 fires
 *    when the hold engages (Qt's default pressAndHold delay, 800 ms).
 *    The second comes after a longer pause, so a hold meant as a single
 *    ±5 is easy to let go of; then they follow at a steady rate. A hold
 *    never also fires the tap, and a tap only counts when the release
 *    lands inside the control it started on.
 *    A press that is cancelled (something opened over the control) is
 *    over: lifting the finger later does nothing.
 *  - tap, then tap again to confirm (table End game), with a guard
 *    against double taps.
 *  - the big die and coin: the faces it flickers through, and when a
 *    tap may close it.
 */

var TAP_DELTA = 1;
var HOLD_DELTA = 5;
var HOLD_ENGAGE_MS = 800;        // Qt's default MouseArea pressAndHold delay
var HOLD_FIRST_REPEAT_MS = 1000; // first step → second step
var HOLD_REPEAT_MS = 450;        // every step after the second
var TAP_GUARD_MS = 300;          // taps ignored this long after something opens

/* How long after hold step number `stepsDone` (1 = the step that fired
 * when the hold engaged) the next one comes. */
function holdDelay(stepsDone) {
    return stepsDone <= 1 ? HOLD_FIRST_REPEAT_MS : HOLD_REPEAT_MS;
}

/* One press lifecycle: down() → up(inside) | cancel().
 * callbacks: onTap(), onHold() (one step each). */
function createPressHandler(scheduler, callbacks) {
    var engageTimer = null, repeatTimer = null, held = false, steps = 0, live = false;

    function stopTimers() {
        if (engageTimer !== null) { scheduler.clearTimeout(engageTimer); engageTimer = null; }
        if (repeatTimer !== null) { scheduler.clearTimeout(repeatTimer); repeatTimer = null; }
    }
    function step() {
        steps++;
        callbacks.onHold();
        // onHold may end this very press (the control went away)
        if (held) repeatTimer = scheduler.setTimeout(function () {
            repeatTimer = null;
            step();
        }, holdDelay(steps));
    }

    return {
        down: function () {
            stopTimers();
            held = false;
            live = true;
            steps = 0;
            engageTimer = scheduler.setTimeout(function () {
                engageTimer = null;
                held = true;
                step();
            }, HOLD_ENGAGE_MS);
        },
        /* inside: the release is still on the control it started on */
        up: function (inside) {
            var tap = live && !held && inside !== false;
            stopTimers();
            held = false;
            live = false;
            if (tap) callbacks.onTap();
        },
        /* the press is over: no more steps, and no tap when it lifts */
        cancel: function () {
            stopTimers();
            held = false;
            live = false;
        },
        isHeld: function () { return held; }
    };
}

/* Tap, then tap again to confirm. tap(id, startedAt) returns true when
 * it confirms: the same id again, by a press that started at least
 * TAP_GUARD_MS after the one that selected it. A quicker one (a double
 * tap, or a finger that was already down) is ignored. Any other id
 * becomes the selection. */
function createConfirm(scheduler) {
    var selected = null, selectedAt = 0;
    return {
        selected: function () { return selected; },
        tap: function (id, startedAt) {
            if (id === selected) return startedAt - selectedAt >= TAP_GUARD_MS;
            selected = id;
            selectedAt = scheduler.now();
            return false;
        }
    };
}

/* ---- the big die and coin ----
 * The roll flickers through a decelerating chain of faces: 40, 50,
 * 62 … ms, six in all, and the last one IS the result. */
var DIE_TICKS = 6;
var DIE_START_MS = 40;
var DIE_FACTOR = 1.25;
var DIE_ROLL_MS = Math.round(DIE_START_MS * (Math.pow(DIE_FACTOR, DIE_TICKS) - 1) / (DIE_FACTOR - 1));

/* The delay before tick number `tick` (1-based). */
function dieTickDelay(tick) { return DIE_START_MS * Math.pow(DIE_FACTOR, tick - 1); }

/* May a tap that starts at `now` close a roll that settled at
 * `settledAt` (null while it still rolls)? */
function rollAcceptsTap(settledAt, now) {
    return settledAt !== null && settledAt !== undefined && now - settledAt >= TAP_GUARD_MS;
}

/* One big roll. roll() gives a face and onFace(face, last) shows it:
 * one face at once, so the die is never empty, then DIE_TICKS more, and
 * the last of those is the result.
 *   start()              begins (again)
 *   acceptsTap(startedAt) may a tap that started then close it?
 *   cancel()             stops the flickering; nothing more is shown */
function createBigRoll(scheduler, opts) {
    var timer = null, tick = 0, settledAt = null;
    function stop() {
        if (timer !== null) { scheduler.clearTimeout(timer); timer = null; }
    }
    function next() {
        timer = scheduler.setTimeout(function () {
            timer = null;
            tick++;
            var last = tick >= DIE_TICKS;
            if (last) settledAt = scheduler.now();
            opts.onFace(opts.roll(), last);
            if (!last) next();
        }, dieTickDelay(tick + 1));
    }
    return {
        start: function () {
            stop();
            tick = 0;
            settledAt = null;
            opts.onFace(opts.roll(), false);
            next();
        },
        acceptsTap: function (startedAt) { return rollAcceptsTap(settledAt, startedAt); },
        cancel: stop
    };
}

/* 6 and 9 read as each other from across the table. */
function needsUnderline(face) { return face === 6 || face === 9; }

/* ---------- node test shim (inert in QML) ---------- */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        TAP_DELTA: TAP_DELTA, HOLD_DELTA: HOLD_DELTA,
        HOLD_ENGAGE_MS: HOLD_ENGAGE_MS,
        HOLD_FIRST_REPEAT_MS: HOLD_FIRST_REPEAT_MS,
        HOLD_REPEAT_MS: HOLD_REPEAT_MS,
        TAP_GUARD_MS: TAP_GUARD_MS,
        DIE_TICKS: DIE_TICKS, DIE_START_MS: DIE_START_MS, DIE_FACTOR: DIE_FACTOR,
        DIE_ROLL_MS: DIE_ROLL_MS,
        holdDelay: holdDelay,
        createPressHandler: createPressHandler,
        createConfirm: createConfirm,
        dieTickDelay: dieTickDelay,
        rollAcceptsTap: rollAcceptsTap,
        createBigRoll: createBigRoll,
        needsUnderline: needsUnderline
    };
}
