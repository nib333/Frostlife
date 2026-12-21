import QtQuick 2.6

/* A fill with rounded corners on its outer side only: a whole box
 * ("only"), or the left ("first") or right ("last") half of a split
 * box. QML's radius rounds all four corners, so a square patch covers
 * the inner ones. */
Item {
    property color color: "transparent"
    property real radius: 0
    property string side: "only"

    Rectangle {
        anchors.fill: parent
        color: parent.color
        radius: parent.radius
    }
    Rectangle { // squares off the inner corners of a half
        visible: parent.side !== "only"
        width: Math.min(parent.radius, parent.width)
        height: parent.height
        x: parent.side === "first" ? parent.width - width : 0
        color: parent.color
    }
}
