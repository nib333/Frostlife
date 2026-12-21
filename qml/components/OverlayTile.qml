import QtQuick 2.6
import "../js/overlay.js" as Overlay

/* A button of a card that is open over the table (TableOverlay): an
 * icon over a label. It is a TouchZone, so it works with other fingers
 * on the screen, and it acts once, on release: picked().
 *   primary   filled with the accent (Close, Start); otherwise a raised
 *             dark tile with its icon in the accent
 *   usable    false: greyed. It still takes the touch, so a tap on it
 *             is not a tap beside the card.
 *   quietUntil  a press that started before this time (ms) does nothing
 * Sizes are layout units (u px each). */
TouchZone {
    id: tile

    property real u: 1
    property string icon: ""
    property real iconSize: 28
    property string label: ""
    property bool primary: false
    property bool usable: true
    property real quietUntil: 0

    signal picked()

    readonly property color accent: "#8cc4ea"
    readonly property color accentInk: "#0e161d"

    holds: false
    onTapped: if (usable && pressedAt >= quietUntil) picked()
    opacity: usable ? 1 : 0.4

    Rectangle {
        anchors.fill: parent
        radius: Overlay.TILE_RADIUS * tile.u
        color: tile.primary ? tile.accent : "#25343f"
    }
    Rectangle { // pressed: lighter
        anchors.fill: parent
        radius: Overlay.TILE_RADIUS * tile.u
        color: "#ffffff"
        opacity: tile.usable && tile.down ? 0.16 : 0
    }
    Column {
        anchors.centerIn: parent
        spacing: 4 * tile.u

        Icon {
            anchors.horizontalCenter: parent.horizontalCenter
            name: tile.icon
            ink: tile.primary ? "ink" : "accent"
            size: tile.iconSize * tile.u
        }
        Text { // one line, or two for something like "Reset (life 40)"
            anchors.horizontalCenter: parent.horizontalCenter
            width: Math.max(1, tile.width - 8 * tile.u)
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.WordWrap
            maximumLineCount: 2
            elide: Text.ElideRight
            lineHeightMode: Text.FixedHeight
            lineHeight: 20 * tile.u
            text: tile.label
            color: tile.primary ? tile.accentInk : app.pal.primaryText
            font.pixelSize: Math.max(1, 16 * tile.u)
            font.weight: Font.DemiBold
        }
    }
}
