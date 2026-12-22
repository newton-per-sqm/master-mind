# master-mind

A web table for the game master of a How to be a Hero session. The [product plan](GM_WEB_APP_PLAN.md) describes the longer-term adventure editor, party, NPC and combat tools. This prototype implements **phase one** — admission, direct WebRTC connections and a live roll feed for Hero Dossier and browser players. The optional character view displays updates from Hero Dossier.

## Try a table

Use Node.js 22 or newer and npm. On the game master's computer, join the same trusted Wi-Fi as the players and run the following commands.

```sh
git clone https://github.com/newton-per-sqm/master-mind.git
cd master-mind
npm ci
npm run lan
```

Open the **address printed in the terminal** on the GM computer. Keep this tab open. Each visit to the root page creates a different table. If the computer has several private IPv4 addresses, choose the one on the players' network, for example `HOST=192.168.1.25 npm run lan`. The app serves the page and lobby over TCP and provides local address discovery over UDP on port 8787. Choose a different port with `PORT`. The discovery responder only answers clients on the same private subnet. Set `STUN_URL` to an empty string to disable it.

For a single-computer browser test, use `npm start` instead and open [the loopback GM screen](http://127.0.0.1:8787/). The invitation uses the page's origin. A loopback link only works on that same computer.

1. Share the same QR code or link with the group. The browser join screen asks for a display name. In [Hero Dossier 0.5.0 or later](https://github.com/newton-per-sqm/hero-dossier/releases/latest), open **Campaigns → Join master-mind**, scan the QR code or paste the link, check the selected character and tap **Join table**. The selected character supplies the display name. Scanning with a regular phone camera opens the browser player.
2. Select **Admit** for each expected player. Each admitted seat has a separate connection to the GM. The candidate types under each seat identify the direct network path.
3. Select **Close lobby** when the group is seated. Existing connections stay open. **Open lobby** creates a fresh invitation for additional players. An open invitation expires after 15 minutes.
4. Use **Request test rolls** for an automatic D100 round trip. Then have players roll for themselves. Browser players choose a die and use **Roll & share**. Android players return to the app and use the ordinary dice screen or a character sheet.
5. The GM sees the most recent 100 player rolls, newest first. Other players see only their own browser rolls. Automatic test responses stay separate. **Leave table** stops sharing. Closing or refreshing the GM tab ends this in-memory game.

## Finding a table over Wi-Fi

With `npm run lan`, enable **List on Wi-Fi** for an open invitation. In Hero Dossier tap **Find on Wi-Fi**, match the six-character table code, then join. On a shared network any nearby player can request a seat while the table is listed. Verify each player before admitting them. Turning off listing revokes the discovery ticket immediately. The original invitation still works. Closing or expiring the lobby ends both paths.

Search uses a short IPv4 multicast query to `239.255.87.87` on UDP port 48787. The responder checks that the caller belongs to the private interface subnet. It returns an independent ticket for each listed room and never returns the QR invitation secret. Discovery is off by default. If multicast is blocked, the server uses TLS, or the search port is unavailable, scan the QR code or paste the invitation.

## Live character sheets

After admission, the Android player can enable **Share live sheet** for the selected character. The GM can switch between **Table & rolls** and **Character sheets**, or choose **Open in new tab** to put the sheets on a separate display. Keep the original table tab open. The additional view mirrors the same table in memory without another lobby or network connection.

The character card shows HP, status, profession, all three aptitudes and remaining inspiration points. Expand **Skills & equipment** to see skill values, weapons, advantages, disadvantages and traits. Each sheet includes up to 80 skills and 16 entries in each of the other lists. A note marks truncated lists. Switching off sharing or leaving removes the sheet from both views. Browser guests can roll without a sheet. The GM cannot edit the character.

## Players on different networks

The shared link must point to a web and signaling host reachable by everyone. A GitHub checkout alone does not run that service. Use HTTPS with a trusted certificate, a reachable STUN endpoint for address discovery and a network that permits direct WebRTC. The optional TLS listener reads `TLS_KEY` and `TLS_CERT` file paths. For example, on a host you control, replace these example values and use the matching HTTPS address.

```sh
HOST=0.0.0.0 PORT=8443 TLS_KEY=/path/to/key.pem TLS_CERT=/path/to/fullchain.pem \
  STUN_URL=stun:stun.example.org:3478 npm start
```

Limit access to your group. Use plain HTTP only on a trusted local network. Closing the lobby stops admission. Once admitted, the players can continue rolling even if the signaling service goes offline. A restrictive NAT or firewall can still block direct play.

## What crosses the network

- The lobby routes one complete WebRTC data-only offer and answer per connection. It keeps short-lived room membership in memory. The host owns the room through its original socket. Guest signaling ends after the answer. Names, results and character data are outside the signaling protocol.
- The GM and player verify the selected ICE pair before using the ordered `table-v1` channel. The only allowed candidate types are `host`, `srflx` and `prflx`. An explicit `STUN_URL` overrides local discovery. No external discovery service is configured by default. No TURN configuration or gameplay relay exists. Peers may see each other's network addresses.
- After the direct hello and GM approval, players can publish new rolls. The GM uses the admitted seat's display name, checks the sequence number, die ranges and arithmetic, and displays the individual dice, modifier, total, target and outcome where applicable. These are player-reported rolls. The prototype does not independently verify random generation or character abilities.
- Hero Dossier shares roll labels, which can include custom skill, disadvantage or weapon names. Optional character updates go only to the admitted player’s GM. Character files, notes, secrets, portraits, internal identifiers and past rolls are excluded. There is no automatic replay after a disconnect.

A restrictive router, isolated Wi-Fi or an unresolved browser mDNS address can prevent a direct connection. Try the same non-isolated network or a trusted STUN endpoint. During a temporary disconnect the table waits up to 30 seconds for the direct route to return. A late test roll does not remove a player. A closed or failed channel ends the session for that seat. Rejoin using a fresh invite if necessary. Automatic reconnection and campaign persistence are future work.

## Verification

See [phase one test results](TESTING.md) for the setup, commands and limitations.
