import QtQuick 2.6
import Sailfish.Silica 1.0
import "../components"

/* The main page shows one of two layouts (Settings › Table):
 *
 * The table (the default): every player reads their own panel from
 * their edge of the phone, and every panel touches the centre bar
 * (seating.js). A pull on the page opens the pulley menu only when it
 * starts in the bar: everything else on the table takes its own drags.
 * The bar's coin, d20, New game and Menu open over the table
 * (TableOverlay); the pulley menu's New game and End game open their
 * pages, as in the classic layout.
 *
 * Classic: rows of panels. Panels flip 180° iff they are NOT in the
 * bottom row (the full-width panel for odd counts, the last pair for
 * even), so everyone across the table reads right-side-up:
 *   2p: stacked, top flipped          3p: pair flipped + full-width bottom
 *   4p: 2×2, top row flipped          5p: two pairs flipped + full-width bottom
 *   6p: 3×2, top two rows flipped
 */
Page {
    id: page

    Rectangle { anchors.fill: parent; color: app.canvasColor; z: -1 }
    allowedOrientations: Orientation.Portrait

    readonly property int n: app.rev >= 0 ? app.game.players.length : 2
    readonly property int gutter: Theme.paddingSmall

    // seats per row: pairs, plus a full-width last row for odd counts;
    // 2 players stack full-width
    readonly property var seatRows: {
        var rows = []
        if (n <= 2) {
            for (var i = 0; i < n; i++) rows.push([i])
        } else {
            for (var j = 0; j + 1 < n; j += 2) rows.push([j, j + 1])
            if (n % 2 === 1) rows.push([n - 1])
        }
        return rows
    }

    SilicaFlickable {
        id: flick
        anchors.fill: parent
        contentHeight: height // no scrolling; panels fill the screen
        // Off while a finger is on one of the table's own controls, so
        // only a pull that starts on the bar reaches the pulley menu
        // (see TouchZone). A pull already under way, or an open menu,
        // is never cut off by someone else touching their panel. Nor
        // does a pull start while something is open over the table.
        interactive: (!app.tableTouched && !overlay.shown) || dragging
                     || (pullDownMenu !== null && pullDownMenu.active)

        PullDownMenu {
            MenuItem { // hidden developer switch only (see app.spikeEnabled)
                text: "Table spike"
                visible: app.spikeEnabled
                onClicked: pageStack.push(Qt.resolvedUrl("../spike/TableSpikePage.qml"))
            }
            MenuItem {
                text: qsTr("New game")
                onClicked: pageStack.push(Qt.resolvedUrl("NewGameDialog.qml"))
            }
            MenuItem {
                text: qsTr("End game")
                onClicked: pageStack.push(Qt.resolvedUrl("EndGameDialog.qml"))
            }
            MenuItem {
                text: qsTr("Reset (life %1)").arg(app.game.startingLife)
                onClicked: app.reset()
            }
            MenuItem {
                text: qsTr("History")
                onClicked: pageStack.push(Qt.resolvedUrl("HistoryPage.qml"))
            }
            MenuItem {
                text: qsTr("Settings")
                onClicked: pageStack.push(Qt.resolvedUrl("SettingsPage.qml"))
            }
            MenuItem {
                text: qsTr("Tools")
                onClicked: pageStack.push(Qt.resolvedUrl("ToolsPage.qml"))
            }
            MenuItem {
                text: qsTr("Stats")
                onClicked: pageStack.push(Qt.resolvedUrl("StatsPage.qml"))
            }
            MenuItem {
                text: qsTr("Undo")
                enabled: app.canUndo
                onClicked: app.undoAction()
            }
            MenuItem {
                text: qsTr("Redo")
                visible: app.canRedo
                onClicked: app.redoAction()
            }
        }

        Loader {
            id: layoutLoader
            anchors.fill: parent
            sourceComponent: app.tableMode ? tableComponent : layoutComponent
            // Rebuild the whole panel tree whenever the app returns to the
            // foreground: layout-affecting actions triggered from a cover
            // action while minimized left permanently-stale panel geometry
            // (Qt positioner layout caches don't re-polish from that state,
            // and no binding reaches them). Recreating the tree derives
            // everything from live window dimensions again. Panel count is
            // tiny, so the rebuild on resume is unnoticeable.
            Connections {
                target: Qt.application
                onStateChanged: if (Qt.application.state === Qt.ApplicationActive) {
                    layoutLoader.active = false
                    layoutLoader.active = true
                }
            }
        }
    }

    Component {
        id: layoutComponent
        Item {
            // Explicit rows instead of Grid: Grid sizes a column to its widest
            // child, so a full-width last panel (odd player counts) inflated
            // column 0 and pushed every second panel off the right edge.
            Column {
                id: layout
                anchors { fill: parent; margins: gutter }
                spacing: gutter

                Repeater {
                    model: page.seatRows.length
                    delegate: Row {
                        readonly property var seats: page.seatRows[index]
                        readonly property bool isTopRow: index === 0
                        readonly property bool isBottomRow: index === page.seatRows.length - 1
                        width: layout.width
                        height: (layout.height - gutter * (page.seatRows.length - 1))
                                / page.seatRows.length
                        spacing: gutter

                        Repeater {
                            model: seats.length
                            delegate: PlayerPanel {
                                readonly property int seat: seats[index]
                                playerIndex: seat
                                cutoutEdge: isTopRow ? "bottom" : ""
                                // everyone except the bottom row faces the players across
                                flipped: !isBottomRow
                                width: seats.length === 1 ? parent.width
                                                          : (parent.width - gutter) / 2
                                height: parent.height
                                onDetailRequested: pageStack.push(
                                    Qt.resolvedUrl("PlayerDetailPage.qml"),
                                    { playerIndex: playerIndex })
                            }
                        }
                    }
                }
            }
        }
    }

    Component {
        id: tableComponent
        TableView {
            gutter: Theme.paddingSmall
            cut: Theme.itemSizeExtraSmall
            onDetailRequested: pageStack.push(Qt.resolvedUrl("PlayerDetailPage.qml"),
                                              { playerIndex: playerIndex })
            onNewGameRequested: overlay.openNewGame()
            onRollRequested: overlay.openRoll(kind)
            onMenuRequested: overlay.openMenu()
        }
    }

    // What opens over the table: the big die and coin, the menu card,
    // the quick New game and End game. Above the flickable, so nothing
    // under it is touched and the pulley stays shut meanwhile.
    TableOverlay {
        id: overlay
        anchors.fill: parent
        gutter: Theme.paddingSmall
        cut: Theme.itemSizeExtraSmall
        readonly property var pages: ({ newgame: "NewGameDialog.qml", history: "HistoryPage.qml",
                                        settings: "SettingsPage.qml", tools: "ToolsPage.qml",
                                        stats: "StatsPage.qml" })
        onOpened: if (flick.pullDownMenu && flick.pullDownMenu.active) flick.pullDownMenu.close(true)
        onPageRequested: pageStack.push(Qt.resolvedUrl(pages[id]))
    }
    // The page is portrait only for now. Once it turns with the phone,
    // this is where what is open hears of it.
    onOrientationChanged: overlay.turned()
}
