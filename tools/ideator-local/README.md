# Ideator Local

A second, personal copy of Ideator whose cards show up on the System Map by themselves (NEW-77).
A card's title becomes a question's text; the rest of the card becomes that question's note.

It is a copy of the installed Ideator, run on its own folder (`~/Documents/Ideator Local`) with
Ideator's `-CardsFolder` option, plus a small read-only bridge that serves that folder to the map.
Your everyday Ideator, its cards and its AI tools setup are untouched.

## Start it

```sh
tools/ideator-local/make-app.sh          # once: makes ~/Applications/Ideator Local.app
open ~/Applications/Ideator\ Local.app   # starts the bridge, then Ideator Local
```

Or without the app: `tools/ideator-local/ideator-local.sh` (`bridge` starts only the bridge, `stop`
stops it). The bridge logs to `~/Library/Logs/ideator-bridge.log`.

Ideator Local runs its own copy of Ideator, named Ideator Local with a blue icon, so you can tell the
two apart in the Dock. The copy lives in `~/Library/Application Support/Ideator Local` and is remade
from the installed Ideator whenever Ideator updates. At every start it takes Ideator's settings, license
included, so it can write. It is signed for this Mac only, so its first start may ask once for access
to the Documents folder. After pulling a change to the icon or the launcher, quit Ideator Local and
run `make-app.sh` again.

## Link a map

The map shows an Ideator pill in its bottom left corner once the connector is on in that browser:

- the local dev server: set `VITE_IDEATOR_BRIDGE=http://127.0.0.1:55340` in `apps/web/.env.development.local`;
- any other copy of the app: open it once with `?ideator=on` at the end of its address (`?ideator=off` turns it off).

Click the pill, then **Link this map**. Every card in Ideator Local's Current, Backlog and Archive
arrives as a question, and new or changed cards follow while that map is open.

## What it does and doesn't do

- One way only: nothing on the map is ever written back to Ideator.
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
- `cards.mjs`: reads Ideator's card files (`# Title` and one line per row) into the card feed.
- `ideator-local.sh`, `make-app.sh`: the launcher and the app that wraps it.
- `AppIcon.icns`: Ideator Local's blue icon. `AppIcon.svg` is its source, the Ideator mark on the
  cobalt tile from the Instagram profile pictures.
- `cards.test.mjs`: `node --test tools/ideator-local/cards.test.mjs`.
