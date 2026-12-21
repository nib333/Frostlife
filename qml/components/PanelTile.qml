import QtQuick 2.6
import "../js/palette.js" as Palette

/* A tile of an open panel: an icon, a number or both over a label.
 * It is a TouchZone, so tapped() and held() are the tile's own.
 *   look  "tile"     the panel's tile shade
 *         "on"       filled with the panel's ink, drawn in its colour
 *         "outline"  no fill, a thin outline
 *         "dashed"   no fill, a dashed outline (something to add)
 * Sizes are layout units (u px each). */
TouchZone {
    id: tile

    property real u: 1
    property string colourId: "blue"        // the panel's colour
    property string look: "tile"
    property string icon: ""
    property real iconSize: 20
    property string number: ""              // beside the icon, or instead of it
    property real numberFont: 18
    property string label: ""
    property real labelFont: 11
    property bool twoLines: false           // a name of up to 16 letters
    property real labelLine: 14             // the label's line height
    property real spacing: 2
    property real topHeight: 24             // the row of the icon and the number
    property bool tight: false              // a small panel: closer letters

    readonly property bool on: look === "on"
    readonly property color ink: Palette.inkOf(colourId)
    readonly property color paint: on ? Palette.fillOf(colourId) : ink
    readonly property string inkName: on ? "on-" + colourId : Palette.inkNameOf(colourId)

    Rectangle {
        anchors.fill: parent
        radius: 8 * tile.u
        color: tile.on ? tile.ink : tile.look === "tile" ? Palette.tileOf(tile.colourId) : "transparent"
        border.width: tile.look === "outline" ? 1.5 * tile.u : 0
        border.color: tile.ink
        // filled with the ink: pressing lets the panel colour through
        opacity: tile.on && tile.down ? 0.7 : 1
    }
    DashedFrame {
        anchors.fill: parent
        visible: tile.look === "dashed"
        u: tile.u
        radius: 8 * tile.u
        color: tile.ink
    }
    Rectangle { // pressed: a veil of the ink
        anchors.fill: parent
        radius: 8 * tile.u
        color: tile.ink
        opacity: !tile.on && tile.down ? 0.22 : 0
    }

    Column {
        anchors.centerIn: parent
        spacing: tile.spacing * tile.u

        Row {
            anchors.horizontalCenter: parent.horizontalCenter
            height: tile.topHeight * tile.u
            spacing: 2 * tile.u
            Icon {
                visible: tile.icon !== ""
                anchors.verticalCenter: parent.verticalCenter
                name: tile.icon
                ink: tile.inkName
                size: tile.iconSize * tile.u
            }
            Text {
                visible: tile.number !== ""
                anchors.verticalCenter: parent.verticalCenter
                text: tile.number
                color: tile.paint
                font.pixelSize: Math.max(1, tile.numberFont * tile.u)
                font.bold: true
            }
        }
        Text { // one line; a little smaller if the tile is too narrow for it
            visible: !tile.twoLines
            anchors.horizontalCenter: parent.horizontalCenter
            width: Math.max(1, tile.width - 2 * tile.u)
            height: tile.labelLine * tile.u
            horizontalAlignment: Text.AlignHCenter
            verticalAlignment: Text.AlignVCenter
            fontSizeMode: Text.HorizontalFit
            minimumPixelSize: Math.max(1, Math.round(8 * tile.u))
            clip: true
            text: tile.label
            color: tile.paint
            font.pixelSize: Math.max(1, tile.labelFont * tile.u)
            font.weight: Font.DemiBold
            font.letterSpacing: tile.tight ? -0.5 * tile.u : 0
        }
        Text { // up to two lines, broken inside a word if it must be
            visible: tile.twoLines
            anchors.horizontalCenter: parent.horizontalCenter
            width: Math.max(1, tile.width - 4 * tile.u)
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.Wrap
            maximumLineCount: 2
            lineHeightMode: Text.FixedHeight
            lineHeight: tile.labelLine * tile.u
            clip: true
            text: tile.label
            color: tile.paint
            font.pixelSize: Math.max(1, tile.labelFont * tile.u)
            font.weight: Font.DemiBold
            font.letterSpacing: tile.tight ? -0.5 * tile.u : 0
        }
    }
}
