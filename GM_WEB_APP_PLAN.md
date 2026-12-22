# master-mind · Game master web app

Product plan for How to be a Hero. See the [prototype guide](README.md) for the features implemented through phase two and its limitations. This extends the [Android concept](https://github.com/newton-per-sqm/hero-dossier/blob/52c52bffddb3f5b143bd96e692cb6d3aa2a3e99b/APP_CONCEPT.md) with a separate product for running a game.

## Agreed direction

- The game master (GM) prepares and runs the adventure in a standalone web app. The GM screen, party, NPCs and combat are in the first release.
- Players can join from Hero Dossier on Android or a browser. The entire group uses one link or QR code to request a seat.
- Each player connects directly to the GM. The GM can see new player rolls in a live session feed. A service may coordinate joining. No server relays gameplay, even as a fallback.
- The GM can configure the adventure. The same tools support an ongoing campaign and a standalone adventure.
- Scenes organize short NPC sheets and groups. The GM chooses who enters combat, requests initiative from those players and resolves NPC attacks using available character data. Digital and physical dice can be mixed throughout play.

The following design and milestones are proposals. In particular, account-free play, local storage, the exact rule options and the initial group size are working assumptions.

## What happens at the table

1. **Prepare.** The GM creates a campaign, selects an adventure or starts a one-shot, adds scenes and NPCs, prepares encounters and previews what players will see.
2. **Open the table.** The GM starts a session and displays one QR code. The same invitation works as a link. The GM sees who is waiting, accepts or rejects each player, assigns returning players to their seats and can close admission.
3. **Choose a character.** The player selects a local hero on Android, imports a character file locally in the browser or takes a prepared character. They review the fields to share. The GM accepts the character or requests changes.
4. **Play.** The GM opens a scene, calls for checks, reveals clues and runs encounters. Players see their own sheet, requests, released material and the public turn order. Someone with physical dice can report a result for the GM to record.
5. **Pause or finish.** The GM saves the current scene, open clues, party and combat state. Players review any changes to their own characters. The next evening uses a fresh invitation and the same campaign seats.

### Example of a configurable scene

| GM setting | Example in *Nebel über Holm* |
| --- | --- |
| Scene and entry point | The ferry landing, after the inn. The GM can also jump here directly. |
| Read aloud | The ferryman calls Mara's name. Somebody below deck answers. |
| Private fact | A double boarded yesterday. The ferryman is protecting her. |
| Check | Request Perception at −10. If the character lacks that skill, offer Knowledge or let the GM choose a different skill. |
| Clue and recipients | Yesterday's ticket. Reveal it to Mara alone, then optionally to the whole party. |
| Alternative discovery | If the party misses the ticket, the ferryman can produce it at departure. |
| Exits | Question the ferryman, go below deck or leave the pier. The GM chooses the transition. |
| Encounter | Start with one double. Add two deckhands from a template if things escalate. |

The GM can improvise, skip a scene, return to it or change the next encounter during play. A failed roll never locks the group out of another route. The ticket stays discovered for its recipients if the party returns.

## Two workspaces

### Prepare an adventure

| Object | Editable content | Scope |
| --- | --- | --- |
| Campaign | Title, setting, party seats, recurring NPCs, notes and past sessions | Persists across adventures |
| Adventure template | Chapters, starting scene, linked scenes, NPCs, encounters, handouts and default rules | Reusable without player data |
| Adventure in play | A copy of a template, local edits, current scene, discoveries, NPC state and unresolved threads | One campaign or one-shot |
| Session | Attendance, admission, active encounter, rulings and event log | One evening, resumable after interruption |

Provide a scene list with reorder, duplicate and link actions. Flag missing references and offer a player preview before release. Support plain text and limited-size images first. An adventure can start with one scene. No graph editor or scripting language is required.

Proposed settings include character admission, the starting skill budget, hit points (LP), optional traits and disadvantages, when to refill inspiration points (GBP), roll visibility and the default dice source. Allow a different source for each roll. Show deviations from the selected ruleset before players share their characters. Preview the effects of a rule change on the current party before applying it. Editing a template leaves existing games intact.

### Run a session

On a laptop, keep scenes and the party visible while the center changes between storytelling and combat. On a tablet, move the side panels into drawers. Keep the vocabulary and visual identity of the German and English Android app.

| Area | Frequent actions |
| --- | --- |
| GM screen | Read the current scene, consult private notes, mark clues, release a handout to selected recipients, roll secretly and jump to a linked scene |
| Party | See connection state, LP, GBP by aptitude, conditions and agreed skills. Request one or several checks and distinguish pending, completed and disconnected players. |
| NPCs | Browse short sheets by scene with the current scene expanded. Create a name, motivation and two skills. Add LP, Handeln and attacks as needed. Expand a group to manage each member independently. |
| Combat | Select players and NPCs, request initiative, record physical dice and resolve ties. Advance turns, assign NPC targets, track parries, confirm damage or healing and undo a mistake. Keep hidden enemies out of the public order. |
| Journal | Capture milestones and GM notes. Preview the player recap separately and release only selected entries. |

In [phase 2 combat](PHASE_2.md#starting-combat-with-selected-players), the GM selects participants from the current scene and party. Only selected players receive initiative prompts on compatible clients. Roll D10 plus Action (Handeln) and any agreed modifier once per combat. The GM confirms the order, advances turns and refreshes parries with each new round. Use shared or manually entered values to [resolve NPC attacks](PHASE_2.md#resolving-an-npc-attack). Keep confirmed HP changes in the GM's encounter until players record them on their own sheets. Phase 4 adds shared combat views and automatically skips surprised participants in round one.

## Connecting the group

The GM's browser hosts the game. With three players there are three separate [WebRTC data channels](https://webrtc.org/getting-started/data-channels), one per player connection. Each player needs to reach only the GM. Players never exchange complete game state with each other.

```text
Joining only       GM browser  ···  short-lived lobby  ···  Android or browser

During play        Android player A  <──────>  GM browser
                   Browser player B  <──────>  GM browser
                   Android player C  <──────>  GM browser
```

1. **Invite.** Create an expiring room with a random group invitation and a separate GM credential. The shared HTTPS URL opens a verified [Android App Link](https://developer.android.com/training/app-links/about) when supported. Provide a browser entry point outside the app-link path, plus pasting the link into Android. Camera access is optional and used only when the player chooses to scan a QR code.
2. **Establish each connection.** A small HTTPS/WSS lobby matches a joining peer to the host and exchanges offers, answers and ICE candidates. Isolate simultaneous joins by connection ID and limit outstanding requests. Keep only short-lived routing state in memory. The lobby never receives characters, campaign titles or game actions. Keep invitation secrets and connection descriptions out of logs. [WebRTC signaling](https://webrtc.org/getting-started/peer-connections) is separate from the data channel.
3. **Require a direct path.** Allow local candidates and STUN address discovery during setup. Configure no TURN servers. Reject relay candidates in both session descriptions and incremental updates. Verify both ends of the selected pair before sending game data and whenever the path changes. Pause if the path is unknown or relayed. The [WebRTC transport policy](https://www.w3.org/TR/webrtc/#rtcicetransportpolicy-enum) has no dedicated direct-only switch. Verify the behavior on Android and in each supported browser.
4. **Admit.** After a direct connection exists, exchange only a join request and compatibility information until the GM accepts. Bind a seat to that connection. A shared invite never authorizes acting as another player. The player then confirms their character preview.
5. **Close the lobby.** Once everyone is seated, close signaling. Established direct sessions continue if the lobby disappears. Reopen admission explicitly for late arrivals or a new connection after a disconnect. A removed participant loses access to future updates. Rotate a leaked invitation.

The web app needs an initial download. New joins and fresh negotiations need the lobby. Offline preparation and a running direct session are separate from offline joining. A fully disconnected first join is outside this proposal.

**Connection failure is an expected outcome.** Some routers, isolated guest networks and firewalls prevent [direct WebRTC connections](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Protocols). Show the failed step, offer retry or a different network, and allow the GM to manage that seat manually. Never switch to a relay or carry actions over the lobby. Explain before connecting that [direct peers may learn each other's network addresses](https://www.rfc-editor.org/rfc/rfc8828.html).

## Who owns each change

| Data | Authority | What travels over the direct channel |
| --- | --- | --- |
| Original character | Player | A reviewed selection of identity, game values, skills and relevant equipment goes to the GM. Portraits and optional background fields require explicit selection. |
| Adventure and hidden notes | GM | Only released content per recipient. Never send the full adventure, future scenes, hidden identifiers or secret roll history to players. |
| Session character and combat | GM | Players request actions for their seat. The GM validates the action, applies it once and returns the permitted result to each recipient. |
| Permanent character changes | Player | At the end, show a before/after comparison. Let the player accept changes, retain the original or save a separate copy. |

Use the same visibility rules for live events, snapshots, journals, assets and rejoining. A handout that was already delivered cannot reliably be recalled. Show a recipient preview before sending. Keep the GM backup separate from an adventure template export and a player recap.

**Example action.** The GM requests Perception at −10 from two players. Each sees their own adjusted target and taps to roll. In phase one, players roll locally and share the outcome. A future host-resolved mode would require explicit agreement on who rolls. A physical result is labelled as manual. An ordinary failure can offer a GBP reroll in the right aptitude. A repeated request after reconnecting must return the original result without spending another point. Secret checks run only on the GM device.

### Keeping a session consistent

- Use reliable, ordered messages with a protocol version, session ID and unique action ID. Bind the sender to the admitted connection. Check permissions, phase, references, sizes and rule limits before applying a change.
- Save the event and updated state together on the GM device before acknowledging it. Each recipient gets its own sequence of visible updates. On a gap or stale action send a fresh filtered snapshot. Avoid replaying an unconfirmed roll automatically.
- When a player drops, flag the seat and preserve the character. For a fresh connection, require individual resumption proof or renewed GM approval. Keep only one active controller per seat. Joining again never refills GBP.
- When the GM closes the tab or the host sleeps, pause shared play. The GM resumes the saved session and reopens the lobby. Do not elect another player as host or send them private material.
- Save campaigns locally in IndexedDB and offer versioned file export and restore. Request persistent storage where available and flag failed saves immediately. [Browser storage can be evicted](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria). Offer a backup after every evening and test restoration in another browser profile.

## Integration with Hero Dossier

| Existing behavior | Planned integration |
| --- | --- |
| [Android model](https://github.com/newton-per-sqm/hero-dossier/blob/52c52bffddb3f5b143bd96e692cb6d3aa2a3e99b/app/src/main/java/de/heldenakte/htbah/Model.kt) and [store](https://github.com/newton-per-sqm/hero-dossier/blob/52c52bffddb3f5b143bd96e692cb6d3aa2a3e99b/app/src/main/java/de/heldenakte/htbah/Store.kt) use a local campaign ID. Export clears it and import creates a new hero ID. | Define separate campaign membership, seat and session IDs. Keep a local mapping to a hero. Never use a character name, file ID or shared link as proof of seat ownership. |
| The version 1 character file can include private notes, secrets and earlier rolls. | Parse the file locally for browser players. Build an explicit list of permitted fields for live sharing. Mirror [import validation](https://github.com/newton-per-sqm/hero-dossier/blob/52c52bffddb3f5b143bd96e692cb6d3aa2a3e99b/app/src/main/java/de/heldenakte/htbah/CharacterImport.kt) and test malformed files. |
| [Android rules](https://github.com/newton-per-sqm/hero-dossier/blob/52c52bffddb3f5b143bd96e692cb6d3aa2a3e99b/app/src/main/java/de/heldenakte/htbah/Rules.kt) and [tests](https://github.com/newton-per-sqm/hero-dossier/blob/52c52bffddb3f5b143bd96e692cb6d3aa2a3e99b/app/src/test/java/de/heldenakte/htbah/RulesTest.kt) cover rounding, critical ranges, traits, LP and GBP. | Version the network protocol independently of character files and rules. Run identical example inputs through Kotlin and the web app. Reject incompatible major versions before play. |
| [Hero Dossier 0.5.0](https://github.com/newton-per-sqm/hero-dossier/releases/tag/v0.5.0) supports direct WebRTC, QR scanning, Wi-Fi discovery, player-initiated rolls and optional live sheets. | Keep these flows working during scene navigation. Negotiate initiative prompts with updated clients. Assign existing rolls manually for older clients. A saved adventure never restores a player's consent to share. Solo play stays offline. |

The current implementation uses JavaScript modules for the GM and browser player, a Node.js lobby and a native Android WebRTC client. Keep adventure logic independent of the interface and transport. A future option is caching the web interface after the first HTTPS visit for [offline preparation](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers).

## Delivery order and acceptance

Each milestone ends with a playable or testable outcome. The first public version includes both client types. The [phase 2 plan](PHASE_2.md) describes the GM workflow, save boundaries and acceptance checks for preparing, running and resuming an adventure.

| Step | Work | Evidence needed to proceed |
| --- | --- | --- |
| 1 · Direct connection trial | Minimal host page, temporary lobby, one Android player and one browser player | Both join concurrently via the same invitation. Verify non-relay candidate pairs on both ends. Close signaling and exchange actions. Block the direct path and confirm a clear failure with no fallback. |
| 2 · Run an adventure | Adventure editor, scene-based NPC sheets and groups, targeted initiative, mixed dice, GM-managed combat, player preview, local saves and backup | Select two of three players for a fight with wolves. Check who receives prompts, confirm the order and resolve attacks with mixed dice. Restore the encounter without replaying damage or altering another run. |
| 3 · Play a scene | Character selection, group overview, checks, recipient-specific reveals and reconnect | An Android hero and a browser hero resolve the same check. Only Mara receives the ticket, including after both players rejoin. Inspect actual messages for private data. |
| 4 · Synchronize combat | Player combat views, surprise, automatic turn progression and synchronized actions and corrections | Run two rounds with a surprised participant. Check each player's visible order, apply duplicate actions once and resume mid-turn without resetting the turn, LP or GBP. |
| 5 · Finish a campaign evening | Recap, player-approved updates, fresh invitation, browser and device tests | Run a complete session with one GM and four mixed players. Resume on another evening with the original seats. Confirm old invitations fail and standalone Android play still works. |

For the first trial, test a real phone and laptop on the same Wi-Fi, separate networks with a viable direct path, and a network that blocks direct traffic. Check mobile backgrounding, browser reload, stale links, conflicting seat claims, denied local access and simultaneous joins. Record the OS, client, network type, selected path and outcome without storing invitation tokens or peer addresses.

**Decision after the trial.** Confirm the supported browser and Android combinations, who operates the lobby and STUN endpoint, and the practical group size. Keep visual node editing, cloud accounts, automatic host transfer, voice, video and tactical maps outside the first release.
