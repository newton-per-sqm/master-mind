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
