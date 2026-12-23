# Separate attack and damage rolls

Use `npm run test:initiative` for the browser checks. With Hero Dossier 0.7.2 installed on a disposable Android emulator, set the two environment variables described below and run `npm run test:android-tray`. The latter command exercises digital initiative and attacks with the dice tray. The earlier `test:android-modes` command targets Hero Dossier 0.7.1.

- Chromium held a digital D100 hit across a language change. No damage dice were generated until the player chose **Roll damage**. The D10s were 4 and 7 and the GM saw 11. A critical miss generated no damage dice. The GM cancelled another pending hit by advancing the turn.
- Opening an NPC attack left its D100 empty. Entering a final damage adjustment alone could not confirm the action without the weapon's damage dice.
- The Android 16 emulator connected directly with a browser GM, two browser guests and a paper seat. The initiative result matched at both ends. A missed attack went straight to review. On a hit, the GM received no completed attack until the player threw seven separate D10s together and sent the result. The proposed damage matched the GM review.

# Game mode verification

Master Mind 0.3.2 and the signed Hero Dossier 0.7.1 release build passed the following local checks. Run the browser checks below with Playwright Chromium installed. For the last command, install the APK on a disposable Android emulator with the example character available. Set `ANDROID_SERIAL` to that emulator and `TEST_HOST` to a trusted LAN address reachable from the emulator.

```sh
npm test
npm run test:modes
npm run test:adventure
npm run test:languages
npm run test:initiative
npm run test:browser
npm run test:blocked
npm run test:recovery
npm run test:android-modes
```

| Check | Result | Observation |
| --- | --- | --- |
| Mode persistence | PASS | Both legacy dice sources and free play survived template copies and backup restoration. Unknown values were rejected. The library default and an individual run's mode survived reload. |
| Free play | PASS | The GM entered final damage, checked that the NPC condition stayed unchanged, undid the HP change and recorded a note. Entering free play paused an existing encounter and kept its log. |
| Guided play | PASS | Physical initiative sorted three wolves and a paper player. The GM overrode the turn and chose Wolf 2. A hit for 13 reduced its HP from 30 to 17. Undo restored 30. A critical miss dealt zero damage. A wolf then dealt 13 to the player. Both local flows opened zero WebSockets and generated zero digital rolls. |
| Connected play | PASS | Cancelling a switch to local play kept a pending initiative request. Confirming disconnected the guest and cleared the prompt. A new invitation worked after returning to connected play. |
| Android and browsers | PASS | Hero Dossier, two browser guests and a paper seat shared the table. Android displayed the mode and defaulted to digital initiative. Switching to physical and back worked. Direct combat continued after signaling and STUN stopped. The player received a parry request, applied 5 damage once and chose a weapon and target on their turn. |

These checks used Chromium and an Android 16 API 36 x86_64 emulator on one computer. They did not cover a physical phone or separate internet connections.

# Bilingual interface verification

Master Mind 0.3.1 was tested locally with Node.js 26.13.1 and Chromium via Playwright. Follow the dependency setup below, then run the checks from the project directory.

```sh
npm test
npm run test:languages
npm run test:adventure
npm run test:initiative
npm run test:browser
npm run test:blocked
npm run test:recovery
```

| Check | Result | Observation |
| --- | --- | --- |
| Language selection | PASS | German and English regional preferences, saved override after reload, English fallback, manual switching with storage disabled and translated validation errors. |
| Adventure content | PASS | Created English and German examples. Custom text containing UI labels and literal markup stayed intact. The English interface restored the German run with the same combat results. |
| Mixed-language combat | PASS | German GM and English player on a direct channel. After lobby closure the player parried, acknowledged 13 damage and changed language with a knife attack filled in. The GM confirmed 8 damage. The roll history and combat log changed language without replay. |
| Character sheets | PASS | A browser fixture sent Hero Dossier messages over WebRTC. Both GM views followed language changes, retained expanded details, updated from 75 to 70 HP and cleared on revocation. |
| Layout | PASS | Checked 360 and 390 px mobile views and a 1360 px desktop view. |

This pass used browser profiles on one computer. It did not use an Android device or a second network. The Android checks below describe earlier versions.

# Interactive combat verification

Local checks on 22 December 2026 with master-mind 0.3.0, Hero Dossier 0.7.0, Android 16 API 36 x86_64 and Chromium. Install the dependencies as described below. Use `npm run test:initiative` for the browser flow and `npm run test:combat` with the signed 0.7.0 APK on a disposable emulator. The Android command requires `TEST_HOST` and `ANDROID_SERIAL` and fails if the client does not negotiate interactive turns.

| Check | Result | Observation |
| --- | --- | --- |
| Rules and messages | PASS | 21 Node tests, including wrong-seat, expired, duplicate and invalid target replies, critical damage and the player attack backup format. |
| Browser turn | PASS | Two guests, one paper seat and the GM. A request to parry reached only the defender. The physical D100 and D10s produced 13 incoming damage. The player chose Wolf 2 and a knife from a two-target list on a 390 px viewport. The GM reduced the proposed 11 to 8. Undo restored the NPC. A cancelled digital attack left HP unchanged. |
| Android and browser | PASS | Closed signaling and the local STUN fixture before combat. The Android user declined a parry, accepted five damage once, selected Wolf 2 and the inventory revolver, rolled and received the GM's decision. A separate player browser and paper participant remained in the same encounter. |
| Compatibility | PASS | The previously published Hero Dossier 0.6.0 APK stayed connected and used its existing initiative and manual HP flow. The signed 0.7.0 build installed over it. |
| Android | PASS | Both debug and release builds passed 26 JVM tests each. All eight on-device tests passed on the emulator. Release lint reported zero errors and eleven warnings. |
| Existing flows | PASS | Paper combat, local backup and restore, direct browser rolls, simulated interruption and recovery. |

Physical Android hardware and separate internet connections were not tested. Weapon values are reported by the player. The GM should review the proposed result before applying it.

# Phase two verification

Local test on 22 December 2026 using Node.js 26.13.1, Chromium via Playwright, Android 16 API 36 x86_64 and a disposable emulator. The Android tests used the same private LAN address as the GM browser. No TURN relay or external STUN service was configured.

## Reproduce

After `npm ci` and `npx playwright install chromium --only-shell` run the following commands in master-mind.

```sh
npm test
npm run test:adventure
npm run test:initiative
npm run test:browser
npm run test:blocked
npm run test:recovery
```

For the Android checks, use a disposable emulator with the built-in Mara Falk example first in the character list. Set `ANDROID_SERIAL` and `TEST_HOST` as described below, with adb on PATH. The mixed test changes HP temporarily, stores rolls and checks the contents of a GM backup. Install version 0.5.0 before testing the upgrade.

```sh
adb install -r Hero-Dossier-0.5.0.apk
npm run test:legacy
adb install -r Hero-Dossier-0.6.0.apk
npm run test:mixed
npm run test:sheets
```

## Results

| Check | Result | Observation |
| --- | --- | --- |
| Rules, storage format and protocol | PASS | 17 Node tests. Includes scoped initiative, early and late sheet updates, merged HP, group duplication, turn persistence, critical hits and parry limits. |
| Paper adventure | PASS | No lobby during preparation or combat. Entered 38, 64 and 4 + 7, confirmed 13 damage, undid and reapplied once. Restored at Wolf 2 with the parry spent, a second attack queued and no copied player HP. |
| Editor and storage | PASS | Created a custom group with a second attack, shared state across scenes, reordered and removed scenes. Checked a mobile-width restore in a fresh profile, stale tab, rejected file and simulated write failure. |
| Direct browser initiative | PASS | Two guest pages. Only the selected guest received the initial prompt. Ties, late entry, cancellation, delayed duplicate responses and manual completion on disconnect worked. |
| Hero Dossier 0.5.0 | PASS | The previously released app remained connected, shared its sheet and sent an ordinary initiative roll. The GM assigned the total once. |
| Hero Dossier 0.6.0 | PASS | Installed the signed release over 0.5.0. Verified matching signing certificates. The GM, two guest pages, Android and a paper seat shared the encounter. Signaling and STUN stopped before initiative. Android sent a digital roll and the selected browser guest reported a physical D10. The GM assigned a browser damage roll once. |
| Live encounter | PASS | Split the pack across two targets. Withdrawing sharing closed the attack preview and removed HP. Restoring sharing and recording a five-point hit on Android reconciled HP without double damage. No guest names, copies of live sheets or request secrets appeared in the exported run. |
| Existing connection checks | PASS | Normal rolls, simulated blockage, temporary interruption, background screen-off check and revoking the separate sheet window passed. |
| Android builds | PASS | Debug and release each passed 23 JVM tests. Eight instrumentation tests passed on the debug app. Both lint runs reported 0 errors and 11 warnings. |
| Hardware and wider networks | NOT TESTED | No physical phone, extended idle period, separate internet connections or browsers other than Chromium. |

The browser tests capture local screenshots under ignored `artifacts/`. Playwright test downloads and invitation screenshots can contain private information.

# Phase one verification

## Reproduce the tests

Install the dependencies and the Chromium headless shell, then run the checks from this repository.

```sh
npm ci
npx playwright install chromium --only-shell
npm test
npm run test:browser
npm run test:blocked
npm run test:recovery
TEST_HOST=192.168.1.25 npm run test:search
```

For the mixed test, start a disposable Android emulator with a working keyboard and install the signed [Hero Dossier 0.5.0 APK](https://github.com/newton-per-sqm/hero-dossier/releases/tag/v0.5.0). Put `adb` on PATH. The test stops and starts Hero Dossier, enters an invitation and records test dice in the emulator's local history. Use a disposable device image. The test deliberately accepts only emulator serial numbers.

```sh
export ANDROID_SERIAL=emulator-5554
adb install -r Hero-Dossier-0.5.0.apk
TEST_HOST=192.168.1.25 npm run test:android
TEST_HOST=192.168.1.25 npm run test:sheets
```

The sheet test assumes the built-in Mara Falk example is the first playable hero. It temporarily changes HP, sends the app to the background and locks and wakes the disposable emulator. The search test uses LAN multicast and briefly lists a test table.

Replace the example serial and IPv4 address with those of the running emulator and its host's LAN interface. The temporary HTTP listener binds to that interface on a random port. The test starts an IPv4 [STUN Binding](https://www.rfc-editor.org/rfc/rfc8489.html#section-14.2) responder restricted to the private subnet. It helps the emulator behind virtual NAT reach Chromium when mDNS names do not resolve. An explicitly supplied `STUN_URL` replaces that fixture. Do not configure external STUN when reproducing the fully local test.

The test captures the invitation and live table in ignored `artifacts/` files. Treat the invitation screenshot as private. `TEST_TRACE=1` prints signaling message types and candidate classes without addresses or tokens.

## Observed results

Local test on 22 December 2026 using Node.js 26.13.1, Playwright 1.66.1, Chromium headless shell 161.0.8219.4, Android Emulator 37.3.10, Android 16 API 36 x86_64 and native WebRTC 150.7871.10. Chromium ran with its default WebRTC settings in the final test.

| Check | Result | Observation |
| --- | --- | --- |
| Protocol tests | PASS | Nine tests covering sheet validation, search ticket visibility, LAN selection, subnet boundaries, data-only descriptions, selected pairs, relay rejection, roll validation, signaling misuse and expired invites. |
| Android regression checks | PASS | Debug and release APKs built. Each variant passed 21 unit tests. All eight on-device instrumentation tests passed. Lint reported zero errors and eleven warnings per variant. |
| Browser player | PASS | Two separate browser processes established a direct path. Two D100 checks and a player-initiated D20 matched at both ends after the service stopped. |
| Mixed admission | PASS | The signed Android release and a browser player used one invitation. Both appeared in the GM's pending list before individual admission. No relay candidate was selected. |
| Independent data path | PASS | Closed all signaling sockets and stopped both the HTTP service and local STUN fixture before rolling. Two D100 requests returned matching results from each player. |
| Live rolls | PASS | The GM feed matched a manual D20 from the browser and a D6 from the ordinary Hero Dossier dice screen. The browser did not receive Android's roll. Leaving stopped sharing subsequent Android rolls. |
| Unavailable path | PASS, simulated | Withheld every remote ICE candidate from both peers in the browser test. The UI reported failure. No player was admitted, no roll control became available and the only signaling messages were create, join, offer and answer. |
| Local search | PASS | Real multicast query with a private interface. Hidden until listed. Revocation invalidated the search ticket and the original QR invitation remained valid. |
| Camera | PASS | Emulator camera decoded a synthetic invitation rendered with the web app’s QR library. The complete link appeared in the form and the player still had to confirm. |
| Live sheet | PASS | The active character supplied the player name. Both GM views updated from 86 to 81 HP and cleared on revocation. No sheet appeared in the other player's browser. |
| Background and recovery | PASS | The Android app responded to a check after 15 seconds in the background with the screen off. The foreground service and partial wake lock ended on leave. Simulated disconnect and recovery plus a late test result preserved a real browser channel. |
| Physical phone, real Wi-Fi multicast to Android, extended sleep, separate internet connections, other browsers | NOT TESTED | All three endpoints ran on one machine. Real network reachability remains dependent on the devices and router. |

The initial emulator attempt without address discovery timed out. Android also sometimes signaled that gathering was complete before the local description contained its candidates. The client now waits for candidates and allows a short delay for selected-pair statistics to catch up with route changes. A relay or an unresolved route blocks gameplay.
