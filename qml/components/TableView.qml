import QtQuick 2.6
import "../js/gamestate.js" as Game
import "../js/seating.js" as Seating

/* The table layout, closed panels: every seat (TableSeat) placed by
 * seating.js around the centre bar (TableBar), for 2-6 players. A drag
 * that starts on a seat, or in a gutter beside it, belongs to the
 * table; only the bar lets a pull through to the page's pulley menu. */
Item {
    id: table

    property real gutter: 6              // px between areas, and the margin
    property real cut: 0                 // px of camera clearance at the top of the screen

    signal detailRequested(int playerIndex)
    signal openRequested(int playerIndex)
    signal newGameRequested()

    readonly property int n: app.rev >= 0 ? app.game.players.length : 2
    readonly property real u: Math.min(width, height) / 390
    readonly property var colours: app.rev >= 0 ? Game.playerColours(app.game.players) : []
    // Whatever reaches the top of the screen is `cut` taller, and keeps
    // that much clear of the camera inside (TableSeat, TableBar).
    readonly property var layout: {
        if (width <= 0 || height <= cut) return null
        var L = Seating.tableLayout(n, 0, width, height - cut, u, gutter, gutter)
        function lift(r) {
            r.y += cut
            r.touch.y += cut
            if (r.atTop) { r.y -= cut; r.height += cut; r.touch.y -= cut; r.touch.height += cut }
        }
        L.seats.forEach(lift)
        lift(L.bar)
        return L
    }
    // a seat's place; while the count changes, a delegate on its way out
    // may ask past the end
    readonly property var nowhere: ({ x: 0, y: 0, width: 0, height: 0, rotation: 0, face: "bottom",
                                      atTop: false, touch: { x: 0, y: 0, width: 0, height: 0 } })
    function seatAt(i) {
        return layout && i < layout.seats.length ? layout.seats[i] : nowhere
    }

    // Under the seats: they take whatever the seats' own controls don't,
    // gutters included, so a drag there never opens the pulley.
    Repeater {
        model: table.layout ? table.n : 0
        TouchZone {
            readonly property var t: table.seatAt(index).touch
            x: t.x; y: t.y; width: t.width; height: t.height
        }
    }
    Repeater {
        model: table.layout ? table.n : 0
        TableSeat {
            readonly property var cell: table.seatAt(index)
            x: cell.x; y: cell.y; width: cell.width; height: cell.height
            playerIndex: index
            faceRotation: cell.rotation
            u: table.u
            colours: table.colours
            cutoutEdge: Seating.cutoutEdge(cell.face, cell.atTop)
            cut: table.cut
            onDetailRequested: table.detailRequested(playerIndex)
            onOpenRequested: table.openRequested(playerIndex)
        }
    }
    TableBar {
        visible: table.layout !== null
        x: table.layout ? table.layout.bar.x : 0
        y: table.layout ? table.layout.bar.y : 0
        width: table.layout ? table.layout.bar.width : 0
        height: table.layout ? table.layout.bar.height : 0
        direction: table.layout ? table.layout.bar.direction : "row"
        u: table.u
        topClear: table.layout && table.layout.bar.atTop ? table.cut : 0
        onNewGameRequested: table.newGameRequested()
    }
}
