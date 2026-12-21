import QtQuick 2.6
import "../js/press.js" as Press

/* A tap-and-hold control that works with other fingers on the screen.
 *
 * A MouseArea only ever sees the first finger (Qt turns only the first
 * touch point into mouse events), so a second player tapping their own
 * panel at the same moment is lost. Each TouchZone takes one touch point
 * of its own instead. The rules come from js/press.js: tapped() on a
 * quick press released inside, held() when the hold engages and then
 * on every repeat; never both.
 *
 * A zone tells the root window while a finger is on it
 * (app.zoneTouched). The main page's Flickable is switched off for that
 * time, so it can't take the finger for a scroll or its pulley menu:
 * that is what keeps the pulley to the bar. Do NOT keep a finger with
 * gesture.grab() instead (grabDrags). It also grabs Qt's mouse, and a
 * MultiPointTouchArea never gives that back: after one slide on a zone,
 * the next finger that starts on a MouseArea or on the Flickable is
 * handed to the zone after its first small move, and a pull from the
 * bar no longer opens the menu until a plain tap clears the grab.
 * grabDrags stays only for the device spike page.
 */
MultiPointTouchArea {
    id: zone

    signal tapped()
    signal held()

    property bool grabDrags: false
    // false for a control that only acts once: a tap on release,
    // however long the press was
    property bool holds: true
    // when the current (or last) press began, ms: a view that has just
    // changed under the finger can ignore the press that was under way
    property real pressedAt: 0
    readonly property bool down: point.pressed

    minimumTouchPoints: 1
    maximumTouchPoints: 1
    touchPoints: [ TouchPoint { id: point } ]

    // Ends a press without a tap, e.g. when an overlay opens over it
    // (app.endTouches). The finger may stay down for a while yet: when
    // it lifts, nothing happens.
    property bool _dead: false
    function cancel() {
        _dead = true
        if (_handler) _handler.cancel()
    }

    Component { id: timerComponent; Timer {} }

    // Made on first use, so it never depends on the order in which
    // Component.onCompleted handlers run.
    property var _handler: null
    function handler() {
        if (_handler) return _handler
        // press.js wants setTimeout/clearTimeout/now; one-shot Timers
        // made on demand stand in for them
        var scheduler = {
            setTimeout: function (fn, ms) {
                var t = timerComponent.createObject(zone, { interval: ms })
                t.triggered.connect(function () { t.destroy(); fn() })
                t.start()
                return t
            },
            clearTimeout: function (t) { if (t) { t.stop(); t.destroy() } },
            now: function () { return Date.now() }
        }
        _handler = Press.createPressHandler(scheduler, {
            onTap: function () { zone.tapped() },
            // a hold never outlives its finger (see onDownChanged)
            onHold: function () { if (zone.down) zone.held(); else zone.cancel() }
        })
        return _handler
    }

    // Qt does not always say that a finger has lifted: with a second
    // finger inside the same zone, released() never comes, and the hold
    // would repeat for ever. The touch point's own state is always
    // right, so a press ends with it at the latest. A normal release
    // has already been handled by then (onReleased), and this does
    // nothing.
    Timer { id: endTimer; interval: 1; onTriggered: if (!zone.down) zone.cancel() }
    onDownChanged: {
        app.zoneTouched(zone, down)
        if (!down) endTimer.restart()
    }
    Component.onDestruction: {
        cancel()
        if (down) app.zoneTouched(zone, false)
    }

    onPressed: {
        pressedAt = Date.now()
        _dead = app.tableQuiet      // the table has just turned: this press does nothing
        if (holds && !_dead) handler().down()
    }
    onReleased: {
        if (_dead) return
        var inside = point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height
        if (holds) handler().up(inside)
        else if (inside) tapped()
    }
    onCanceled: cancel()
    onGestureStarted: if (grabDrags) gesture.grab()
}
