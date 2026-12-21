# Privacy Policy — Frostlife

Frostlife does not collect, transmit, or share any data.

- **No network access.** The app has no internet permission and makes no
  network requests of any kind — not for analytics, not for updates, not
  for anything. The one link out is "Support Frostlife" in Settings:
  tapping it opens the donation page in your browser, and that page is
  outside the app.
- **No accounts.** There is no sign-in, no user identifier, and nothing
  tied to you personally.
- **All data stays on your device.** Game state, settings, and stats
  (player names and win/loss records you choose to record) are stored
  locally on your phone and never leave it.
- **No third parties.** Nothing is shared with Jolla, the developer, or
  anyone else. There is no telemetry or crash reporting.

You can delete recorded stats at any time with the in-app "Clear stats"
option on the Stats page. Starting a new game replaces the saved game.

Saved game state, settings and stats live in your user configuration
database on the device (dconf, under `/apps/harbour-frostlife/`) and
never leave it. Uninstalling the app may not remove them: Sailfish OS
keeps this database when an app is removed, so the saved game, settings
and stats may still be there if you install the app again. To remove
them for good, run `dconf reset -f /apps/harbour-frostlife/` in a
terminal on the phone.
