import QtQuick 2.6

/* A dashed outline: dashes along the four straight edges, the rounded
 * corners left open (a Rectangle's border can only be solid). */
Item {
    id: frame

    property real u: 1
    property real radius: 0
    property color color: "black"
    property real line: 1.5 * u
    property real dash: 5 * u
    property real gap: 4 * u

    // dashes on an edge `length` long, spread so that it starts and
    // ends with one
    function countFor(length) {
        return Math.max(1, Math.floor((length - 2 * radius + gap) / (dash + gap)))
    }
    function stepFor(length) {
        var n = countFor(length)
        return n > 1 ? (length - 2 * radius - dash) / (n - 1) : 0
    }

    Repeater { // top and bottom
        model: frame.visible ? frame.countFor(frame.width) * 2 : 0
        Rectangle {
            readonly property int n: frame.countFor(frame.width)
            x: frame.radius + (index % n) * frame.stepFor(frame.width)
            y: index < n ? 0 : frame.height - height
            width: frame.dash
            height: frame.line
            color: frame.color
        }
    }
    Repeater { // left and right
        model: frame.visible ? frame.countFor(frame.height) * 2 : 0
        Rectangle {
            readonly property int n: frame.countFor(frame.height)
            x: index < n ? 0 : frame.width - width
            y: frame.radius + (index % n) * frame.stepFor(frame.height)
            width: frame.line
            height: frame.dash
            color: frame.color
        }
    }
}
