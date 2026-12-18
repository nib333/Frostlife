import QtQuick 2.6
import Sailfish.Silica 1.0
import "../js/press.js" as Press

/* One player's tile.
 * - Tap left/right half: -1 / +1 life
 * - Press-and-hold left/right: -5 / +5, repeating: the first when the
 *   hold engages, the second 1 s later, then every 0.45 s (js/press.js)
 * - Tap the name row: opens PlayerDetailPage (counters + commander damage)
 * The panel binds to `app.rev` so it refreshes on any game mutation.
 *
 * Vertical layout (panel-local) reserves space by construction: name
 * row fixed at the top, status chips right under it, the life number
 * centered in the remaining band, and ALL pills (damage + counters) in
 * a bottom strip of structurally reserved rows — thumb-reachable, and
 * the full-width −/+ life band at the number's height stays pill-free
 * by construction. Same structure in rows and around modes.
 */
Rectangle {
    id: panel

    property int playerIndex: 0
    property bool flipped: false          // 180° for across-the-table players (rows mode)
    property real seatRotation: flipped ? 180 : 0   // side seats override with ±90
    // Which LOCAL panel edge sits at the physical screen top, where the
    // front-camera cutout eats pixels: "" none, "bottom" = flipped panel
    // in the top row (the pill strip needs clearance), "left"/"right" =
    // upper side seats in around-the-table mode (content insets from
    // that edge).
    property string cutoutEdge: ""
    // Side seats are short-and-WIDE for their player: same structure as
    // stacked panels, but the life font budgets from width and the pill
    // strip fits more columns per row. Rows-mode panels never set this.
    property bool wideLayout: false
    // read-through helpers; `app.rev` dependency forces re-evaluation
    readonly property var pl: app.rev >= 0 ? app.game.players[playerIndex] : null

    // ---- bottom pill strip: structural budget ----
    // Everything here derives from panel size, theme constants and pill
    // COUNTS — never from rendered content (that would be a binding
    // loop). Every pill caps its own width AND label to pillColW via
    // maxWidth, so a long commander/counter name can never widen a row
    // past the panel; clip is the backstop.
    readonly property int stripCols: wideLayout ? 4 : 2
    // Finger-safe gap between adjacent pills: one pill's + sits next to
    // its neighbor's −, so paddingSmall made mid-strip taps ambiguous.
    // Must match the strip Grid's columnSpacing — the cell cap shrinks
    // to pay for it, and the overflow rules absorb any lost slots.
    readonly property real _stripGap: Theme.paddingLarge
    readonly property real pillColW: (width
        - ((cutoutEdge === "left" || cutoutEdge === "right")
           ? Theme.itemSizeExtraSmall : 0)
        - Theme.paddingMedium * 2
        - (stripCols - 1) * _stripGap) / stripCols

    // max single-commander damage + number of nonzero sources, for the
    // compact aggregate chip and the strip slot math
    readonly property var dmgAgg: {
        if (app.rev < 0 || !pl) return { max: 0, n: 0 }
        var max = 0, n = 0
        for (var s = 0; s < app.game.players.length; s++) {
            if (s === playerIndex) continue
            var dRow = pl.cmdDamage[s]
            if (!dRow) continue
            for (var k = 0; k < 2; k++)
                if (dRow[k] > 0) { n++; if (dRow[k] > max) max = dRow[k] }
        }
        return { max: max, n: n }
    }
    // nonzero counter pills in priority order (built-ins, then customs)
    readonly property var counterPills: {
        if (app.rev < 0 || !pl) return []
        var out = []
        var defs = [
            { key: "poison",     glyph: "☠", accent: app.pal.success },
            { key: "energy",     glyph: "⚡", accent: app.pal.warning },
            { key: "experience", glyph: "✧", accent: app.pal.frostBlue },
            { key: "cmdTax",     glyph: "⛁", accent: app.pal.mutedText },
            // the partner's tax: the same pill, marked B as in "Commander B";
            // optional in older saves (missing reads as 0, so no pill)
            { key: "cmdTaxPartner", glyph: "⛁ B", accent: app.pal.mutedText },
            { key: "rad",        glyph: "☢", accent: app.pal.warning }  // optional: older saves lack it
        ]
        for (var i = 0; i < defs.length; i++)
            if (pl.counters[defs[i].key] > 0)
                out.push({ label: defs[i].glyph, accent: defs[i].accent,
                           value: pl.counters[defs[i].key],
                           action: { type: "counter", player: playerIndex,
                                     counter: defs[i].key } })
        for (var j = 0; j < pl.customCounters.length; j++)
            if (pl.customCounters[j].value > 0)
                out.push({ label: pl.customCounters[j].name, accent: app.pal.frostBlue,
                           value: pl.customCounters[j].value,
                           action: { type: "customCounter", player: playerIndex,
                                     index: j } })
        return out
    }
    // Height estimates from theme constants only — overestimating
    // slightly just drops into compact/overflow early; the strip clips
    // whatever still won't fit.
    readonly property real _pillH: Theme.itemSizeExtraSmall * 0.72 + Theme.paddingSmall / 2
    readonly property real _lifeH: Math.min((wideLayout ? width : height) * 0.42,
                                            Theme.fontSizeHuge * 2.2) * 1.2
    readonly property real _nameH: Theme.fontSizeMedium * 1.4 + Theme.paddingMedium * 2
    readonly property real _statusH: Theme.itemSizeExtraSmall * 0.6 + Theme.paddingSmall
    readonly property real _stripClear: cutoutEdge === "bottom" ? Theme.itemSizeExtraSmall
                                                                : Theme.paddingSmall
    // Rows the strip RESERVES — fixed even when empty, so the life
    // number's centered position NEVER depends on pill presence. As
    // many rows as genuinely fit under the centered life, clamped 1–2;
    // anything beyond overflows into the "+N" chip / detail page.
    readonly property int stripRows: Math.max(1, Math.min(2, Math.floor(
        (height - _nameH - _statusH - _lifeH - _stripClear
         - Theme.paddingMedium * 2) / _pillH)))

    // ---- space priority: life, then damage pill(s), then counters ----
    readonly property int stripSlots: stripCols * stripRows
    // damage collapses to ONE aggregate chip only when everything
    // wouldn't fit individually (and there is more than one to merge)
    readonly property bool compact: dmgAgg.n > 1
        && dmgAgg.n + counterPills.length > stripSlots
    readonly property int _dmgSlots: compact ? Math.min(1, dmgAgg.n) : dmgAgg.n
    readonly property int counterCapacity: Math.max(0, stripSlots - _dmgSlots)
    readonly property int countersShown: counterPills.length <= counterCapacity
        ? counterPills.length
        : Math.max(0, counterCapacity - 1)   // one slot goes to the "+N" pill

    // ---- status chips, capped to the panel width with a "+N" chip ----
    readonly property var statusChips: {
        if (app.rev < 0 || !pl) return []
        var out = []
        if (pl.monarch) out.push("♛")
        if (pl.initiative) out.push("⚔")
        if (pl.cityBlessing) out.push("♜")
        for (var j = 0; j < pl.customStatuses.length; j++)
            if (pl.customStatuses[j].on) out.push(pl.customStatuses[j].name)
        return out
    }
    function _chipW(text) { // estimated CounterChip width (label + padding)
        return text.length * Theme.fontSizeExtraSmall * 0.7 + Theme.paddingMedium * 2
    }
    readonly property int chipsShown: {
        var avail = width - Theme.paddingMedium * 2
        var gap = Theme.paddingSmall
        var total = 0
        for (var i = 0; i < statusChips.length; i++)
            total += _chipW(statusChips[i]) + (i ? gap : 0)
        if (total <= avail) return statusChips.length
        avail -= _chipW("+9") + gap          // reserve room for the overflow chip
        var used = 0, n = 0
        for (var j = 0; j < statusChips.length; j++) {
            used += _chipW(statusChips[j]) + (j ? gap : 0)
            if (used > avail) break
            n++
        }
        return n
    }

    // ---- transient life-delta indicator ----
    // Rapid taps give no glanceable total, so consecutive life changes
    // within 1.5 s accumulate into one "+3"/"−5" beside the life number
    // (green gain / red loss), then fade. Purely visual — reads life
    // through the same app.rev path as everything else.
    readonly property int lifeNow: pl ? pl.life : 0
    property int _lifeSeen: 0
    property int _lifeDelta: 0
    property bool _lifeLive: false   // suppress the initial binding evaluation
    onLifeNowChanged: {
        if (!_lifeLive) { _lifeSeen = lifeNow; return }
        var d = lifeNow - _lifeSeen
        _lifeSeen = lifeNow
        deltaFade.stop()   // mid-fade = window over: onStopped zeroes the tally first
        _lifeDelta += d
        if (_lifeDelta === 0) { deltaLabel.opacity = 0; deltaTimer.stop() }
        else { deltaLabel.opacity = 1; deltaTimer.restart() }
    }
    Component.onCompleted: { _lifeSeen = lifeNow; _lifeLive = true }
    Timer { id: deltaTimer; interval: 1500; onTriggered: deltaFade.start() }
    NumberAnimation {
        id: deltaFade
        target: deltaLabel; property: "opacity"; to: 0; duration: 400
        onStopped: panel._lifeDelta = 0
    }

    signal detailRequested(int playerIndex)

    rotation: seatRotation
    color: app.pal.surface
    border.color: pl && pl.monarch ? app.pal.frostBlue : app.pal.hairline
    border.width: pl && pl.monarch ? 2 : 1
    radius: Theme.paddingSmall
    clip: true   // content must never bleed onto neighboring panels

    // ---- life tap zones: full panel, behind all content ----
    Row {
        anchors.fill: parent
        Repeater {
            model: 2 // 0 = minus, 1 = plus
            MouseArea {
                width: panel.width / 2
                height: panel.height
                property int sign: index === 0 ? -1 : 1

                onClicked: app.act({ type: "life", player: playerIndex, delta: sign * Press.TAP_DELTA })
                // pressAndHold fires after Qt's default 800 ms (Press.HOLD_ENGAGE_MS;
                // the interval isn't settable before Qt 5.9)
                onPressAndHold: holdTimer.begin()
                onReleased: holdTimer.stop()
                onCanceled: holdTimer.stop()

                Timer { // one-shot chain: a step, then the next delay
                    id: holdTimer
                    property int steps: 0
                    function fire() {
                        steps++
                        app.act({ type: "life", player: playerIndex, delta: sign * Press.HOLD_DELTA })
                        interval = Press.holdDelay(steps)
                        restart()
                    }
                    function begin() { steps = 0; fire() }
                    onTriggered: fire()
                }

                Rectangle { // pressed feedback
                    anchors.fill: parent
                    color: app.pal.surfaceAlt
                    opacity: parent.pressed ? 0.5 : 0
                    Behavior on opacity { FadeAnimation {} }
                }

                Label { // faint +/- affordance
                    text: sign < 0 ? "−" : "+"
                    color: app.pal.mutedText
                    opacity: 0.35
                    font.pixelSize: Theme.fontSizeLarge
                    anchors {
                        verticalCenter: parent.verticalCenter
                        left: sign < 0 ? parent.left : undefined
                        right: sign > 0 ? parent.right : undefined
                        margins: Theme.paddingMedium
                    }
                }
            }
        }
    }

    // ---- middle content: the life number, alone in its band between
    // the status row and the pill strip. The full-width −/+ tap band at
    // life's height is pill-free BY CONSTRUCTION — no pill ever renders
    // here. ----
    Item {
        id: contentArea
        clip: true
        anchors {
            top: chipRow.bottom
            bottom: pillStrip.top
            left: parent.left
            right: parent.right
            leftMargin: panel.cutoutEdge === "left" ? Theme.itemSizeExtraSmall : 0
            rightMargin: panel.cutoutEdge === "right" ? Theme.itemSizeExtraSmall : 0
        }

        /* Life is the ANCHOR element: centered by anchors, not
         * positioner flow, so pills appearing/disappearing can NEVER
         * move it — the strip below reserves its rows even when empty.
         * (History: a flow-Grid once put life in a cell between its
         * siblings; on-device diag showed it off-center even at
         * baseline and drifting as pills came and went. Don't go back.) */

        Label { // life total — the hero number, centered by construction
            id: lifeLabel
            anchors.centerIn: parent
            text: pl ? pl.life : ""
            color: pl && pl.dead ? app.pal.mutedText : app.pal.primaryText
            font.pixelSize: Math.min((panel.wideLayout ? panel.width : panel.height) * 0.42,
                                     Theme.fontSizeHuge * 2.2)
            font.bold: true

            Label { // accumulated life delta (see panel properties);
                    // a child so it follows the number in both layouts
                    // and rotates with the panel, without affecting
                    // the life number's own centering
                id: deltaLabel
                opacity: 0
                visible: opacity > 0
                text: panel._lifeDelta > 0 ? "+" + panel._lifeDelta
                                           : "−" + (-panel._lifeDelta)
                color: panel._lifeDelta > 0 ? app.pal.success : app.pal.error
                font.pixelSize: Theme.fontSizeLarge
                font.bold: true
                anchors {
                    left: parent.right
                    leftMargin: Theme.paddingSmall
                    verticalCenter: parent.verticalCenter
                }
            }
        }

    }

    // ---- pill strip: ALL pills (damage first, then counters, then the
    // "+N" overflow) in rows along the panel-local bottom edge — the
    // thumb-reachable strip for the player facing the panel. Height is
    // RESERVED by construction (stripRows × _pillH, even when empty) so
    // pills can never move the life number. ----
    Item {
        id: pillStrip
        height: panel.stripRows * panel._pillH
        clip: true                               // never past the panel edge
        anchors {
            bottom: parent.bottom
            // a flipped top-row panel (or a side seat rotated so its
            // local bottom faces up) has this edge at the physical
            // screen top — clear the front-camera cutout there
            bottomMargin: panel._stripClear
            left: parent.left
            right: parent.right
            leftMargin: Theme.paddingMedium
                + (panel.cutoutEdge === "left" ? Theme.itemSizeExtraSmall : 0)
            rightMargin: Theme.paddingMedium
                + (panel.cutoutEdge === "right" ? Theme.itemSizeExtraSmall : 0)
        }
        Grid { // row-major flow: damage reads first, a single row hugs
               // the thumb edge (bottom-anchored). Every cell is capped
               // at pillColW, so stripCols columns always fit the width.
            anchors { horizontalCenter: parent.horizontalCenter; bottom: parent.bottom }
            columns: panel.stripCols
            // _stripGap (finger-safe) — both pills at the pillColW cap
            // still leave this much between one's + and the other's −
            columnSpacing: panel._stripGap
            rowSpacing: Theme.paddingSmall / 2
            horizontalItemAlignment: Grid.AlignHCenter
            verticalItemAlignment: Grid.AlignVCenter

            Repeater { // commander damage received — the urgent pills
                model: app.rev >= 0 ? app.game.players.length * 2 : 0 // source × partner slot
                delegate: CounterPill {
                    readonly property int src: Math.floor(index / 2)
                    readonly property int slot: index % 2
                    label: app.rev >= 0 && src !== panel.playerIndex
                           ? "⚔ " + app.cmdLabel(src, slot) : ""
                    value: app.rev >= 0 && src !== panel.playerIndex
                           ? panel.pl.cmdDamage[src][slot] : 0
                    visible: !panel.compact && value > 0
                    accent: app.pal.error
                    maxWidth: panel.pillColW
                    action: ({ type: "cmdDamage", player: panel.playerIndex,
                               source: src, slot: slot })
                }
            }
            CounterChip { // compact: one aggregate chip in the damage
                          // slot; tap opens the full matrix
                visible: panel.compact && panel.dmgAgg.n > 0
                glyph: "⚔ " + panel.dmgAgg.max
                       + (panel.dmgAgg.n > 1 ? " +" + (panel.dmgAgg.n - 1) : "")
                accent: app.pal.error
                // same cap as the individual damage pills — keeps every
                // damage-pill path capped with no exceptions
                maxWidth: panel.pillColW
                MouseArea {
                    anchors.fill: parent
                    onClicked: panel.detailRequested(panel.playerIndex)
                }
            }
            Repeater { // counter pills, in priority order
                model: panel.countersShown
                delegate: CounterPill {
                    readonly property var cp: index < panel.counterPills.length
                                              ? panel.counterPills[index] : null
                    label: cp ? cp.label : ""
                    accent: cp ? cp.accent : app.pal.mutedText
                    value: cp ? cp.value : 0
                    maxWidth: panel.pillColW
                    action: cp ? cp.action : ({})
                }
            }
            CounterChip { // "+N" overflow; tap opens the detail page
                visible: panel.counterPills.length > panel.countersShown
                glyph: "+" + (panel.counterPills.length - panel.countersShown)
                accent: app.pal.mutedText
                MouseArea {
                    anchors.fill: parent
                    onClicked: panel.detailRequested(panel.playerIndex)
                }
            }
        }
    }

    // ---- status chips: fixed-height row right under the name, at the
    // panel-local top — glanceable state, away from the thumb strip ----
    Item {
        id: chipRow
        height: Theme.itemSizeExtraSmall * 0.6   // reserved even when no chip shows
        clip: true                               // never past the panel edge
        anchors {
            top: nameArea.bottom
            left: parent.left
            right: parent.right
            leftMargin: panel.cutoutEdge === "left" ? Theme.itemSizeExtraSmall : 0
            rightMargin: panel.cutoutEdge === "right" ? Theme.itemSizeExtraSmall : 0
        }
        Row {
            anchors.horizontalCenter: parent.horizontalCenter
            spacing: Theme.paddingSmall
            Repeater { // active chips (♛ / ⚔ / ♜ / custom), capped to fit
                model: panel.chipsShown
                CounterChip {
                    glyph: index < panel.statusChips.length ? panel.statusChips[index] : ""
                    accent: app.pal.frostBlue
                }
            }
            CounterChip { // "+N" overflow; tap opens the detail page
                visible: panel.statusChips.length > panel.chipsShown
                glyph: "+" + (panel.statusChips.length - panel.chipsShown)
                accent: app.pal.frostBlue
                MouseArea {
                    anchors.fill: parent
                    onClicked: panel.detailRequested(panel.playerIndex)
                }
            }
        }
    }

    // ---- name row (tap → detail page) ----
    MouseArea {
        id: nameArea
        height: nameLabel.height + Theme.paddingMedium * 2
        anchors {
            top: parent.top
            left: parent.left
            right: parent.right
            leftMargin: panel.cutoutEdge === "left" ? Theme.itemSizeExtraSmall : 0
            rightMargin: panel.cutoutEdge === "right" ? Theme.itemSizeExtraSmall : 0
        }
        onClicked: panel.detailRequested(playerIndex)
        Label {
            id: nameLabel
            text: pl ? pl.name : ""
            textFormat: Text.PlainText
            color: pl && pl.monarch ? app.pal.frostBlue : app.pal.primaryText
            font.pixelSize: Theme.fontSizeMedium
            anchors { top: parent.top; topMargin: Theme.paddingMedium; horizontalCenter: parent.horizontalCenter }
        }
        Rectangle {
            anchors.fill: parent
            color: app.pal.surfaceAlt
            opacity: nameArea.pressed ? 0.5 : 0
        }
    }

    // ---- eliminated overlay: the player is frozen out ----
    Rectangle {
        anchors.fill: parent
        radius: panel.radius
        color: app.pal.deadOverlay
        visible: pl ? pl.dead : false
        // still allow taps through to fix mistakes (life can be corrected)
        enabled: false

        Row { // ❄ ☠ ❄ — frost-blue, calm, not cartoonish
            anchors.centerIn: parent
            spacing: Theme.paddingLarge
            Label {
                text: "❄"
                font.pixelSize: Theme.fontSizeHuge * 0.9
                color: app.pal.frostBlue
                opacity: 0.4
                anchors.verticalCenter: parent.verticalCenter
            }
            Label {
                text: "☠"
                font.pixelSize: Theme.fontSizeHuge * 2
                color: app.pal.frostBlue
                opacity: 0.9
                anchors.verticalCenter: parent.verticalCenter
            }
            Label {
                text: "❄"
                font.pixelSize: Theme.fontSizeHuge * 0.9
                color: app.pal.frostBlue
                opacity: 0.4
                anchors.verticalCenter: parent.verticalCenter
            }
        }
    }
}
