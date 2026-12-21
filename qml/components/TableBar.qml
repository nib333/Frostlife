import QtQuick 2.6

/* The centre bar of the table layout: a row across the phone (2-4
 * players) or the spine along it (5 and 6). Undo, New game, coin, d20
 * and Menu; the last coin and d20 show in gold. The buttons are plain
 * MouseAreas, which a flickable may take a drag from: the bar is the
 * one place where a pull opens the pulley menu. A disabled button takes
 * no touch at all, so a pull can start on it too. */
Item {
    id: bar

    property string direction: "row"     // "row" | "column"
    property real u: 1
    property real topClear: 0            // camera clearance at the spine's top end
    property bool menuReady: false       // the menu card comes with the overlays

    signal newGameRequested()
    signal menuRequested()

    readonly property bool across: direction === "row"
    readonly property real bw: (across ? 60 : 44) * u
    readonly property real bh: Math.min((across ? 48 : 60) * u, across ? height : (height - topClear) / 5)
    readonly property var keys: ["undo", "newgame", "coin", "d20", "menu"]

    Repeater {
        model: bar.keys.length
        MouseArea {
            id: button
            readonly property string key: bar.keys[index]
            readonly property bool rolled: key === "coin" ? app.tableCoin !== ""
                                         : key === "d20" ? app.tableDie > 0 : false
            readonly property string ink: pressed ? "accent" : rolled ? "gold" : "bar"
            readonly property color inkColour: pressed ? "#8cc4ea" : rolled ? "#f0d27a" : "#dbe6ed"

            enabled: key === "undo" ? app.canUndo : key === "menu" ? bar.menuReady : true
            opacity: enabled ? 1 : 0.35
            width: bar.bw
            height: bar.bh
            // across: spread evenly with half a share at each end; along: equal gaps
            x: bar.across ? (bar.width - bar.keys.length * bar.bw) / bar.keys.length * (index + 0.5) + bar.bw * index
                          : (bar.width - bar.bw) / 2
            y: bar.across ? (bar.height - bar.bh) / 2
                          : bar.topClear + (bar.height - bar.topClear - bar.keys.length * bar.bh)
                            / (bar.keys.length + 1) * (index + 1) + bar.bh * index

            onClicked: {
                if (key === "undo") app.undoAction()
                else if (key === "newgame") bar.newGameRequested()
                else if (key === "coin") app.flipCoin()
                else if (key === "d20") app.rollDie()
                else bar.menuRequested()
            }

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
