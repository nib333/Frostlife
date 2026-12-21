import QtQuick 2.6
import "../js/seating.js" as Seating

/* The centre bar of the table layout: a row across the phone (2-4
 * players) or the spine along it (5 and 6). Undo, New game, coin, d20
 * and Menu; the last coin and d20 show in gold. All but Undo open
 * something over the table (TableOverlay). The buttons are plain
 * MouseAreas, which a flickable may take a drag from: the bar is the
 * one place where a pull opens the pulley menu. A disabled button takes
 * no touch at all, so a pull can start on it too.
 *
 * The bar stays where it is on the phone when the page turns, but its
 * buttons are for whoever holds the phone: upright on the page, and in
 * order from the reader's left or top (`turns`, Seating.barButtons). */
Item {
    id: bar

    property string direction: "row"     // "row" | "column"
    property real u: 1
    property real topClear: 0            // camera clearance at the spine's top end
    property int turns: 0                // how the table is turned on the page

    signal newGameRequested()
    signal rollRequested(string kind)    // "coin" | "d20"
    signal menuRequested()

    readonly property var keys: ["undo", "newgame", "coin", "d20", "menu"]
    readonly property var m: Seating.barButtons(keys.length, direction, turns, width, height, u, topClear)

    Repeater {
        model: bar.keys.length
        MouseArea {
            id: button
            objectName: "bar:" + key
            readonly property string key: bar.keys[index]
            readonly property bool usable: key === "undo" ? app.canUndo : true
            readonly property bool rolled: key === "coin" ? app.tableCoin !== ""
                                         : key === "d20" ? app.tableDie > 0 : false
            readonly property bool lit: pressed && !dead
            readonly property string ink: lit ? "accent" : rolled ? "gold" : "bar"
            readonly property color inkColour: lit ? "#8cc4ea" : rolled ? "#f0d27a" : "#dbe6ed"
            // When the table turns (app.tableQuiet), a press under way is
            // over, and one that begins in that moment never counts: the
            // finger does nothing when it lifts. (Switching `enabled` off
            // would not do: a MouseArea still clicks for a press it has.)
            property bool dead: false
            onPressed: dead = app.tableQuiet
            Connections {
                target: app
                onTableQuietChanged: if (app.tableQuiet) button.dead = true
            }

            enabled: usable
            opacity: usable ? 1 : 0.35
            width: bar.m.width
            height: bar.m.height
            x: bar.m.cells[index].x
            y: bar.m.cells[index].y

            onClicked: {
                if (dead) return
                if (key === "undo") app.undoAction()
                else if (key === "newgame") bar.newGameRequested()
                else if (key === "coin" || key === "d20") bar.rollRequested(key)
                else bar.menuRequested()
            }

            Item { // upright for the reader
                anchors.centerIn: parent
                rotation: bar.m.rotation

                Icon {
                    anchors.centerIn: parent
                    size: 32 * bar.u
                    ink: button.ink
                    name: button.key === "coin" ? (app.tableCoin ? "coin" : "coin-rim") : button.key
                }
                Text { // the result on the coin, the face on the d20 (20 before a roll)
                    visible: button.key === "d20" || (button.key === "coin" && app.tableCoin !== "")
                    anchors.centerIn: parent
                    text: button.key === "coin" ? app.tableCoin.charAt(0) : String(app.tableDie || 20)
                    color: button.inkColour
                    font.pixelSize: 13 * bar.u
                    font.bold: true
                }
            }
        }
    }
}
