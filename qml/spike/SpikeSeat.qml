import QtQuick 2.6
import Sailfish.Silica 1.0
import "../components"
import "../js/palette.js" as Palette

/* DEVICE SPIKE ONLY (see TableSpikePage.qml). One seat: an unrotated
 * cell holding a panel turned toward its player, with − and + halves
 * that are TouchZones. The life number and the counts are local to the
 * spike; the real game is never touched. */
Item {
    id: seat

    property int seatIndex: 0
    property string colourId: "blue"
    property real faceRotation: 0       // 0, 90, 180 or -90 (seating.js rotationFor)
    property real unit: 1               // px per layout unit
    property bool grabDrags: true

    property int life: 40
    property int tapsMinus: 0
    property int tapsPlus: 0
    property int holdsMinus: 0
    property int holdsPlus: 0
    function reset() { life = 40; tapsMinus = 0; tapsPlus = 0; holdsMinus = 0; holdsPlus = 0 }

    readonly property bool sideways: faceRotation === 90 || faceRotation === -90
    readonly property color ink: Palette.inkOf(colourId)
    readonly property string inkName: Palette.inkOf(colourId) === Palette.BLACK_INK ? "black" : "white"

    Item {
        id: inner
        // turned a quarter: the panel's own width runs along the cell's height
        width: seat.sideways ? seat.height : seat.width
        height: seat.sideways ? seat.width : seat.height
        anchors.centerIn: parent
        rotation: seat.faceRotation

        Rectangle {
            id: panel
            anchors { fill: parent; margins: 4 * seat.unit }
            radius: 8 * seat.unit
            color: Palette.fillOf(seat.colourId)
            border.width: Palette.edgeOf(seat.colourId) ? 1 : 0
            border.color: Palette.edgeOf(seat.colourId) || "transparent"
            clip: true

            Row {
                anchors.fill: parent
                TouchZone {
                    width: panel.width / 2; height: panel.height
                    grabDrags: seat.grabDrags
                    onTapped: { seat.life -= 1; seat.tapsMinus++ }
                    onHeld: { seat.life -= 5; seat.holdsMinus++ }
                    Rectangle { anchors.fill: parent; color: seat.ink; opacity: parent.down ? 0.22 : 0 }
                }
                TouchZone {
                    width: panel.width / 2; height: panel.height
                    grabDrags: seat.grabDrags
                    onTapped: { seat.life += 1; seat.tapsPlus++ }
                    onHeld: { seat.life += 5; seat.holdsPlus++ }
                    Rectangle { anchors.fill: parent; color: seat.ink; opacity: parent.down ? 0.22 : 0 }
                }
            }

            Label {
                text: "Seat " + (seat.seatIndex + 1) + " · " + seat.colourId
                color: seat.ink
                font.pixelSize: 16 * seat.unit
                anchors { top: parent.top; topMargin: 6 * seat.unit; horizontalCenter: parent.horizontalCenter }
            }
            Label { text: "−"; color: seat.ink; font.pixelSize: 28 * seat.unit
                    anchors { left: parent.left; leftMargin: 14 * seat.unit; verticalCenter: parent.verticalCenter } }
            Label { text: "+"; color: seat.ink; font.pixelSize: 28 * seat.unit
                    anchors { right: parent.right; rightMargin: 14 * seat.unit; verticalCenter: parent.verticalCenter } }
            Label {
                id: lifeLabel
                text: seat.life
                color: seat.ink
                font.bold: true
                font.pixelSize: Math.min(panel.height * 0.4, panel.width * 0.26)
                anchors.centerIn: parent
            }
            Label {
                text: "taps −" + seat.tapsMinus + " +" + seat.tapsPlus
                      + "   holds −" + seat.holdsMinus + " +" + seat.holdsPlus
                color: seat.ink
                font.pixelSize: 12 * seat.unit
                anchors { top: lifeLabel.bottom; horizontalCenter: parent.horizontalCenter }
            }
            Row { // the icons as a seat would show them, in this panel's ink
                spacing: 4 * seat.unit
                anchors { bottom: parent.bottom; bottomMargin: 6 * seat.unit; horizontalCenter: parent.horizontalCenter }
                Repeater {
                    model: ["poison", "energy", "experience", "rad", "monarch", "initiative", "blessing", "dead"]
                    Image {
                        width: 22 * seat.unit; height: width
                        sourceSize.width: width; sourceSize.height: height
                        source: "../icons/" + modelData + "-" + seat.inkName + ".svg"
                    }
                }
            }
        }
    }
}
