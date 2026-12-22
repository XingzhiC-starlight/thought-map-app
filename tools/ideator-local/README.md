# Ideator Local

A second, personal Ideator whose cards show up on the System Map by themselves (NEW-77).
A card's title becomes a question's text; the rest of the card becomes that question's note.

It is its own build of Ideator, made from the thought-map-ideator repository, that keeps its cards in
its own folder (`~/Documents/Ideator Local`), plus a small bridge that serves that folder to the map and
asks Ideator Local to move the cards the map archives into Archive, and back out. Your everyday Ideator,
its cards and its AI tools setup are untouched.

## Start it

```sh
tools/ideator-local/ideator-local.sh install   # builds Ideator Local from thought-map-ideator's main (needs Xcode)
tools/ideator-local/make-app.sh                # once: makes ~/Applications/Ideator Local.app
open ~/Applications/Ideator\ Local.app         # starts the bridge, then Ideator Local
```

Or without the app: `tools/ideator-local/ideator-local.sh` (`bridge` starts only the bridge, `stop`
stops it). The bridge logs to `~/Library/Logs/ideator-bridge.log`.

Ideator Local is named Ideator Local, with a blue icon and its own bundle id, so you can tell the two
apart in the Dock. `install` keeps a checkout of XingzhiC-starlight/thought-map-ideator and the app it
builds in `~/Library/Application Support/Ideator Local`; run it again, with Ideator Local quit, to take
a newer main (`IDEATOR_LOCAL_REF=<branch>` builds another branch). It never updates itself, and it never
runs the installed Ideator. The first `install` copies Ideator's settings, license included, so that
Ideator Local can write. After that its settings are its own, and Ideator's are only ever read. Ideator
Local is signed for this Mac only, so its first start after an install may ask once for access to the
Documents folder.

You can also open Ideator Local itself, for example from the Dock or at login. It is the same copy that
the launcher opens, but only the launcher starts the bridge. To have the bridge start with the Mac, add
the launcher (`~/Applications/Ideator Local.app`) in **System Settings › General › Login Items**. Ideator
Local's global shortcut starts out the same as Ideator's, so if you keep both open, change one of them in
its Settings.

After you pull a change to the launcher or the bridge, run `ideator-local.sh stop` and `make-app.sh`,
then open the launcher again. You don't need to quit Ideator Local.

## Link a map

The map shows an Ideator pill in its bottom left corner once the connector is on in that browser:

- the local dev server: set `VITE_IDEATOR_BRIDGE=http://127.0.0.1:55340` in `apps/web/.env.development.local`;
- any other copy of the app: open it once with `?ideator=on` at the end of its address (`?ideator=off` turns it off).

Click the pill, then **Link this map**. Every card in Ideator Local's Current, Backlog and Archive
arrives as a question, and new or changed cards follow while that map is open.

## What it does and doesn't do

- Archiving is written back (NEW-85). When a question from Ideator Local is in the map's Archive and
  its card is in Current or Backlog, the card moves to Archive, however the question got there. The
  question then turns sage. Taking the question out of the map's Archive moves its card back to the
  list it came from, Current or Backlog (NEW-86).
- The bridge never moves a card file itself. It asks Ideator Local to, through the `move_cards` tool
  of Ideator's AI tools helper (`Contents/Helpers/ideator-mcp` in the copy, which the launcher hands
  it as `IDEATOR_HELPER`), so a card keeps its color and deadline, exactly as Manage Cards moves it.
  A card that comes back into Current goes on top of the stack, as from Manage Cards. When Ideator Local isn't running, the helper starts it in the background, so
  a move can take up to about a minute.
- When a move does nothing, the card stays where it is, the bridge's log says why, and the map asks
  again the next time Ideator Local's cards change. That covers Ideator Local refusing it (its AI
  tools are off in Settings, say), no answer within 75 seconds, and an Ideator whose helper has no
  `move_cards`. A card Ideator Local answers for but keeps where it is (its list holds a card of that
  name, say) is not asked for again. Without `IDEATOR_HELPER`, as when `bridge.mjs` is run by hand,
  the bridge takes no writes; `/v1/health` says so as `moves: false`.
- Nothing else on the map is written back to Ideator.
- Once you edit an imported question's text or note on the map, the map wins: later edits to its card
  no longer reach it. Moving, resizing, recoloring or compiling it doesn't count.
- A question's color tells its card's list (NEW-78): Current yellow, Backlog lilac, Archive sage. It
  changes when the card moves to another list; a recolor on the map stays until then.
- Nothing is deleted: deleting a card leaves its question, and deleting the question on the map keeps
  it deleted.
- Select a question that isn't in a document yet and click **Note ▾** to read its note. Questions with
  a note show a small mark in their bottom right corner.

## Files

- `bridge.mjs`: the bridge, Node with no dependencies, on 127.0.0.1:55340 only.
- `cards.mjs`: reads Ideator's card files (`# Title` and one line per row) into the card feed, and
  asks Ideator's helper to move cards between lists. It never writes the folder.
- `ideator-local.sh`, `make-app.sh`: the launcher and the app that wraps it.
- `AppIcon.icns`: Ideator Local's blue icon. `AppIcon.svg` is its source, the Ideator mark on the
  cobalt tile from the Instagram profile pictures.
- `cards.test.mjs`: `node --test tools/ideator-local/cards.test.mjs`. It runs the bridge against a
  fake helper, so it needs no Ideator.
