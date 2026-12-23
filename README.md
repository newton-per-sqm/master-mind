# master-mind

A local adventure library and direct WebRTC table for the game master of a How to be a Hero session. Prepare scenes, play with physical or digital dice, and run combat with Hero Dossier, browser players and paper seats. See the [product roadmap](GM_WEB_APP_PLAN.md) and [phase 2 design](PHASE_2.md).

## Start the app

Install Node.js 22 or newer and npm. In the extracted master-mind folder or a checkout of this version, run the following commands.

```sh
npm ci
npm start
```

Open [the local GM screen](http://127.0.0.1:8787/). The library starts with no lobby. After installing dependencies, local preparation and paper play work without internet. Keep the local process running to open or reload the page.

For phones on the same trusted Wi-Fi, start with `npm run lan` in place of `npm start`. Open the **printed LAN address** on the GM computer before inviting players. Choose a private interface with `HOST=192.168.1.25 npm run lan` when needed. The HTTP server and local address discovery use TCP and UDP port 8787 by default. Override with `PORT`. Set `STUN_URL` to an empty string to disable address discovery.

## Language

Master Mind 0.3.2 supports English and German. The table and join screens start in the first supported language in the browser's preference list, with English as the fallback. Use the selector at the top right to switch at any time. The choice is saved locally for this site when browser storage is available.

The GM and each browser player choose independently. Switching keeps the connection, current encounter and pending player inputs intact. The separate character sheet window follows the GM. Dice notation and labels change with the interface. For example, a D100 in English is a W100 in German.

Start or copy **Mist over Holm** in the language you want for its scenes and NPCs. After creation, the text is part of your adventure. Switching languages preserves saved text, character names, custom skills and equipment. Existing backups remain compatible.

## Choose a game mode

Select **Game mode** in the library to set the default for new adventures and the example. Each adventure keeps its own choice. Use the **Game mode** button in an open adventure to change it. Copies and backups preserve the selection. Earlier physical and digital adventures open in modes 2 and 3 respectively.

1. **Free play** keeps scenes, NPC sheets and notes at hand. Roll physical dice and decide the turn order and damage at the table. Use **Damage / heal** to record a final amount on an NPC sheet. You decide changes to the NPC's condition.
2. **Guided play** uses physical dice throughout. Add paper players, start combat and choose **Set participants**. Use **Enter initiative** for each player and **Enter NPC rolls** for the group. Master Mind sorts the order, tracks rounds and calculates hits and damage. Use **Make active** to give someone the turn. Choose **Player attack**, select the target and enter the D100 and any damage dice. The preview shows the HP change before you confirm. Use **Assign attacks** and **Resolve** for NPCs.
3. **Connected play** is the initial default. Invite Hero Dossier and browser players. Initiative, attacks and parries start with digital dice. Players can choose physical dice for each request. Paper players can join the same encounter using the GM's controls.

The two local modes run without a lobby. If a table is open, switching to local play asks for confirmation before closing the invitation and disconnecting players. Switching modes cancels outstanding requests and clears attack undo history. Free play pauses the current turn order. Return to guided or connected play to resume it.

## Prepare and play

1. Select **Play example → The forest path** for the three-wolf encounter. To prepare your own game, use **New adventure**, choose a template or a one-shot and save. **Start run** creates an independent copy of a template. Choose a campaign to group runs. **Details** edits the session notes and game mode.
2. Use **Edit scene** for public text, private clues, GM notes, checks, the starting scene and linked exits. **Player preview** is a local view of the public text. It sends nothing. Reorder scenes with the arrows. Duplicating a scene retains links to its NPCs.
3. Choose **+ NPC or group**. Increase the member count for a group and enable **Combatant** for HP and attacks. Use **From library** to link the same characters across scenes or copy them independently. **Members** expands a group. Use **Sheet** to change one member, or **Damage / heal** to apply a final amount. Connected play also allows GM dice and unused player rolls.
4. For the remaining steps select **Connected play**. Choose **+ Paper player** or **Invite party**. For an unprepared session, **Quick table** opens the same live controls. Use **Adventures** to return without dropping connections.
5. Choose **Start combat**. Select the players and scene NPCs, then **Request initiative**. Hero Dossier 0.6.0 or later and current browser clients prompt the selected players. Each can roll, enter a physical D10 or decline. Use **Enter / roll** for a paper player, an older client, a declined roll or a lost connection. A 0.5.0 user can roll Initiative on the character sheet and the GM can assign that total once.
6. Roll individually or select **Roll for selected NPCs**. Review D10 + Action + modifier, use **Tie ↑** for equal totals and confirm **Start round 1**. **Add participants** can defer a late arrival to the next round. **Next turn** advances the round and refreshes parries when the order wraps.
7. Use **Assign attacks** and select a shared target or individual targets. Use **Resolve** on the attacker's turn. Enter the physical D100 or choose **Roll D100**. A parry may use shared skills or an assigned player roll. If the attack deals damage, roll the weapon's D10s separately. **Adjust damage after rolling** lets you set the final amount once all dice are present. **Confirm action** updates the encounter and sends final damage to the affected player on compatible clients. Review a mismatch under **Seat**. **Undo last attack** is available while its previous values remain in memory.

## Interactive turns

Use Master Mind 0.3.2 with Hero Dossier 0.7.1 or a player browser loaded from this server. Each connection negotiates support after admission. The GM can mix interactive clients, older clients and paper players. Hero Dossier 0.6.0 still receives initiative prompts and uses manual combat.

- **Choose visible opponents.** The active NPCs you select for combat become targets by name. Check **Keep these NPCs hidden from players** to withhold a selection. Use **Player targets** to change the list. Only the current player sees the names, with up to 24 choices per offer. Future scenes, NPC statistics and GM notes stay private. After resuming a saved run, select targets again.
- **Take a turn.** The player receives a weapon and target prompt when their turn starts. Hero Dossier uses the character selected at admission. Browser players can choose an example weapon or enter a custom one and supply the adjusted attack value. On a digital hit the D100 stays fixed until the player chooses **Roll damage**. Hero Dossier 0.7.2 opens a separate motion-controlled tray for each throw. With **Physical dice**, enter the D100 and the individual D10s on a hit. The GM receives the complete attack in one response. Players can pass before rolling. **Offer attack** repeats a cancelled or declined request.
- **Review a player attack.** Check the proposed target, weapon, D100 and damage dice under **Review attack**. The GM can adjust the final damage for a hit. Only **Confirm attack** changes NPC HP and sends the result to the attacker. A cancelled request or a response from a previous turn cannot apply damage.
- **Defend.** During **Resolve**, select **Ask player to parry** on an eligible NPC hit. Only that defender receives the request. They may use Action or a relevant skill, roll digitally or physically, or pass. The GM reviews the result and can still enter values manually.
- **Record damage.** The affected player receives the GM's final amount and the proposed HP change. On Android, **Apply damage** is available only if the linked hero's current HP match the starting value. The app applies the final amount once without repeating trait adjustments. **Record manually** leaves the sheet untouched. Browser players acknowledge and record their own HP. A reversal prompts the affected player to check their sheet. It never silently rewrites a player's HP.

Interactive requests use the established direct channel and do not require live sheet sharing. The GM sees the submitted selection, adjusted check value, attack formula, applicable rage flag, result and dice. Player attacks are reported by the player and reviewed by the GM. When a connection drops, continue manually. Requests do not replay when a seat rejoins.

## Save and resume

The library saves in IndexedDB in the GM's browser. Wait for **Saved** before closing. A different browser profile, host address or port opens a different library. Export a **GM backup** before switching from localhost to LAN, moving devices or clearing browser data. **Export template** saves reusable starting content. Both file types contain private GM information. **Restore backup** checks the version, fields, references and 5 MiB limit, then creates a separate copy. A stale tab cannot overwrite a newer revision.

Runs remember scenes, clues, NPCs, local seat labels, confirmed initiative, rounds, turns, queued attacks and damage decisions. Connections, invitation secrets, player roll history, live sheets and current player HP are transient. When returning, use **Seat** to re-enter current values or link each returning connection explicitly. The player chooses whether to share again. Request missing initiative results individually. Confirmed damage is never replayed.

## Delete a library entry

In the adventure library, choose **Delete** next to a saved adventure, template or campaign. Check the name and select **Delete permanently** to confirm. Export a backup first if you may want to restore the adventure later.

- Deleting a run removes its scenes, notes and progress. Its campaign and other runs stay in the library.
- Deleting a template keeps all runs already started from it.
- Deleting a campaign removes its private notes. The confirmation shows how many linked runs will remain as standalone adventures. Their progress stays intact.

## Invite the party

In **Connected play**, open **Table & rolls**. The first visit opens a temporary lobby. A localhost invitation only works on that computer.

1. Share the same QR code or link with the group. The browser join screen asks for a display name. In [Hero Dossier 0.5.0 or later](https://github.com/newton-per-sqm/hero-dossier/releases/latest), open **Campaigns → Join master-mind**, scan the QR code or paste the link, check the selected character and tap **Join table**. The selected character supplies the display name. Scanning with a regular phone camera opens the browser player.
2. Select **Admit** for each expected player. Each admitted seat has a separate connection to the GM. The candidate types under each seat identify the direct network path.
3. Select **Close lobby** when the group is seated. Existing connections stay open. **Open lobby** creates a fresh invitation for additional players. An open invitation expires after 15 minutes.
4. Use **Request test rolls** for an automatic D100 round trip. Then have players roll for themselves. Browser players choose a die and use **Roll & share**. Android players return to the app and use the ordinary dice screen or a character sheet.
5. The GM sees the most recent 100 player rolls, newest first. Other players see only their own browser rolls. Automatic test responses stay separate. **Leave table** stops sharing. Closing or refreshing the GM tab ends the live connections. Saved runs remain in the library.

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

A restrictive router, isolated Wi-Fi or an unresolved browser mDNS address can prevent a direct connection. Try the same non-isolated network or a trusted STUN endpoint. During a temporary disconnect the table waits up to 30 seconds for the direct route to return. A late test roll does not remove a player. A closed or failed channel ends the session for that seat. Rejoin using a fresh invite if necessary. Rebind the connection to a saved seat manually.

## Verification

See [test results](TESTING.md) for the setup, commands and limitations.
