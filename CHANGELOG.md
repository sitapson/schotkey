# Changelog

## 0.3.0 (in progress)

- **One action, SC Button:** replaces SC Hotkey and SC Gauge in the actions list. Its settings show a single **Button** dropdown, then only what applies to the choice:
  - **Hotkey:** an icon and a keybind, no game state.
  - **Hotkey with status:** landing gear, lights, doors, LAMP, VTOL, coupled, cruise, speed limiter, G-safe, gimbal lock, boost, custom field.
  - **Power:** ship power, engines, weapons, coolers, quantum drive, and new: life support, gravity, sensors. All show pips.
  - **Gauge:** engines (hydrogen), shields, quantum, boost, oxygen, health, custom field.
- **Shields gauge** (moved from Power; existing Shields keys switch over and keep their keybind): the icon follows shield generator power as before. With 5.0's shield strength, one arc shows the overall level; on ships reporting four shield faces, a full ring split diagonally into front / right / back / left quadrants shows each face, filling from its middle, with no pips. On 4.10 (no strength reported) the ring stays empty. Untested against a live 5.0 feed: the order of the faces and the 0–1 scale are assumptions.
- **Default keybinds** for each choice, from Star Citizen 4.10.2's defaults (blank where the game has none: doors, speed limiter, G-safe, coolers, quantum drive, life support, gravity, sensors). Choosing a button fills in its key, which you can re-record.
- **New default colours:** black backgrounds; white icons and pips; cyan gauge; cyan % text and white message text (ENG OFF, --%); yellow warning, red critical.
- Older SC Hotkey / SC Gauge keys keep working (those actions are hidden from the list, not removed).
- **Ready for Star Citizen 5.0** (untested: no 5.0 build has served telemetry since late November):
  - Sends the 5.0 app passphrase (`authorization: Bearer …`) from a private, git-ignored `telemetry.local.json`; the log says when the game refuses it.
  - Uses the 5.0 schema, a superset of 4.10 that also reads LIVE 4.10; the 4.10 schema is kept as `telemetry-4.10.protoset`.
  - Packaged releases leave out `telemetry.local.json`, logs and snapshots.

## 0.2.0 (27 Nov 2026)

Tested against Star Citizen LIVE 4.10 (telemetry on 127.0.0.1:2942).

- **Icons:** every key shows an icon, no text. Supplied SVG icons (`imgs/icons/`, measured by `npm run measure-icons`) and built-in line icons; gauges and hotkeys share one picker of named icons, each key defaulting to its system's icon.
- **Icon boundary:** icons are scaled by what they actually draw to fill a fixed 62 px square centred on the key, so they all match in size and place.
- **Animations:** landing gear swings, lights beam out, doors slide, LAMP letters light in turn; they repeat after a press until the game confirms. A spinning cog shows other moving systems; the icon pulses while a system powers on.
- **New hotkeys:** ship power, doors, LAMP (light amplification). Power keys show pips (a ring or a row; the game doesn't report pip levels, so two-thirds are lit when on).
- **Gauges:** 18 styles (rings, arcs, bars, pip rows, big-icon layouts); fuel sweeps and pips light one at a time when they change; text colour setting; the icon stays lit while the system is off but the game is reporting.
- **Colours:** set per state (on, off, moving, offline) for background, icon and pips; one faded strength for dim parts. No borders: backgrounds fill the whole key.
- **Keys:** recorded by pressing them (e.g. hold Right Alt and press L) instead of typing; left / right modifiers supported.
- Gear and VTOL count only DEPLOYED as ON; "only press if" treats DEPLOYING as already heading ON.
- Fixes: health and oxygen gauge icons were blank (invalid SVG); quick toggles no longer show a false ⚠.

## 0.1.0 (26 Nov 2026)

Saved in `releases/`: `sc-telemetry-deck-v0.1.0.streamDeckPlugin` (double-click to install) and `sc-telemetry-deck-v0.1.0-source.zip` (the project source).

Tested against Star Citizen LIVE 4.10.201.48085 (telemetry on 127.0.0.1:2942).

- **SC Hotkey:** sends a key and shows ON / OFF / OFFLINE from the game. Plain-English choices: landing gear, lights, VTOL, boost, engine / shield / weapon / cooler / quantum drive power, coupled, cruise, speed limiter, G-safe, gimbal lock, or a custom field. Tap, hold or long press; "only press if not already on/off"; ⚠ if a press changed nothing.
- **SC Gauge:** segmented ring (1–24 segments, partial fill) with icon and percentage. Choices: hydrogen fuel, quantum fuel, boost reserves, oxygen, health, or custom. Yellow / red thresholds (default 50% / 15%), all colours adjustable, optional key on press.
  - Hydrogen follows engine power: engines off shows an empty, dimmed ring with "ENG OFF", matching the game's 0%.
  - Quantum follows quantum drive power (the drive's status light): "QT OFF" when off. LIVE never sends quantum fuel, so it shows "--%" rather than a false 0%.
- **Telemetry Status:** LIVE / FROZEN / CONNECTING / OFFLINE with messages per second; press to save a snapshot of every field.
- Buttons go OFFLINE when the feed drops, freezes (nothing changes for 5 s, e.g. after a server disconnect) or stops sending a field (e.g. you left the ship).
- Tools: `npm run probe`, `npm run extract-schema`, `npm run list-fields`, `npm run fake-game`, `npm.cmd run logs` (live log).
