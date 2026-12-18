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
 * grabDrags: when the finger moves past the drag threshold, keep it
 * (true) or let an enclosing SilicaFlickable take it (false: the press
 * is cancelled and the flickable scrolls or opens its pulley menu).
 */
MultiPointTouchArea {
    id: zone

    signal tapped()
    signal held()

    property bool grabDrags: true
    readonly property bool down: point.pressed

    minimumTouchPoints: 1
    maximumTouchPoints: 1
    touchPoints: [ TouchPoint { id: point } ]

    // ends a press without a tap, e.g. when an overlay opens over it
    function cancel() { if (_handler) _handler.cancel() }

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
            onHold: function () { zone.held() }
        })
        return _handler
    }
    Component.onDestruction: cancel()

    onPressed: handler().down()
    onReleased: handler().up(point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height)
    onCanceled: handler().cancel()
    onGestureStarted: if (grabDrags) gesture.grab()
}
