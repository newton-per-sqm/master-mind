# Phase 2 · Prepare, run and resume an adventure

**Status** · Implemented in master-mind 0.2.0 and Hero Dossier 0.6.0. See the [play guide](README.md) and [verification notes](TESTING.md). Hero Dossier 0.5.0 can use its existing initiative button.

## What the GM should be able to do

Prepare one adventure, run it independently for two groups and pick up either group's story next week. Run a whole evening with paper sheets and physical dice, use direct digital rolls, or mix the two at the same table. With master-mind running locally, preparation and in-person play need no internet connection, lobby or player devices. A GM can also open a quick table without preparing an adventure.

### A first playable example — Nebel über Holm

1. **Prepare.** Create the scenes *The inn*, *The ferry landing*, *Below deck* and *The forest path*. Start at the inn. Place the ferryman at the landing, two deckhands below deck and three wolves on the path. Link the landing to the other scenes.
2. **Preview.** At the landing, set the public text to “The ferryman calls Mara's name. Somebody below deck answers.” Keep “A double boarded yesterday” in GM notes. Add a Perception check at −10 and yesterday's ticket as a hidden clue. The preview shows the public text. It omits the private fact, check, ticket, exits and NPC notes.
3. **Run.** Start a copy for Friday's campaign. At the landing, record that the party found the ticket. Mara and Finn take the forest path while Liv stays behind. Call for initiative for Mara, Finn and the wolves. Resolve one wolf's attack and injure a different wolf. Leave and return. The clue and each wolf retain their individual state.
4. **Resume.** Close the GM tab after the save indicator confirms the change. Reopen Friday's run on the forest path. Continue with physical dice or open a fresh invitation for connected players.
5. **Reuse.** Start Saturday's one-shot from the original template. It begins at the inn with the ticket undiscovered. Export Friday's run and restore it in a clean browser profile. Neither Saturday's game nor the original changes.

## GM workspace

| View | Main actions |
| --- | --- |
| Library | Continue the most recent run, start a one-shot, create a campaign, edit a template, duplicate a run, restore a file or open a quick table. Show the last saved scene and time. |
| Adventure editor | Reorder, duplicate and link scenes. Edit the public title, read-aloud text, private notes, clues, suggested checks and exits. Assign NPCs and choose one starting scene. Allow a single scene and intentional dead ends. |
| NPC library | Create short NPC sheets and reusable groups. Place a new instance or link an existing recurring NPC. Organize appearances by scene. |
| GM screen | Keep scene navigation on the left, the current scene, notes and its NPCs in the center, and the party on the right. Offer linked exits, free jumps and a private clue checklist. Select combatants, request initiative and resolve attacks without leaving the scene. Collapse side panels on smaller screens. |
| Player preview | Render only the selected scene's public title and read-aloud text in a local preview. Marking a clue as found records progress for the GM. Sending material to players belongs to phase 3. |

Keep **Table & rolls**, **Character sheets** and the separate sheet window available while running an adventure. Changing scenes or switching views must preserve the existing peer connections. Closing the lobby still leaves admitted players connected.

## NPCs by scene

The editor groups NPCs under scene headings in adventure order. Moving a scene moves its heading and roster together. Put unassigned templates last. During play, expand the current scene first and keep other scenes collapsed in adventure order. Within a scene the GM can drag cards into the desired order. A free jump or a return to a previous scene changes the visible roster without recreating anyone.

Show the essentials on a **short NPC sheet**. A name and role are enough for a speaking part. Hide unused combat fields. Selecting the card reveals the GM-only motivation, a roleplaying cue and any secrets. The following values are editable examples.

| Scene | NPC or group | Short sheet | GM actions |
| --- | --- | --- | --- |
| The ferry landing | Ivo, ferryman | Nervous witness · Social 14 · Persuasion 48 · Wants to protect the stowaway | Check, notes, link to another scene |
| Below deck | Deckhands ×2 | Two active · Expand for individual HP and conditions | Expand, add member, select targets |
| The forest path | Wolves ×3 | Three active · Bite 55 · 2D10 + 2 damage | Expand, select attackers, assign targets |
| ↳ Wolf 2 | Pack member | 26/30 HP · Wounded · Action 15 · Bite 55 · 2D10 + 2 | Attack, take damage, heal, withdraw |

Each combatant has a stable run ID, current and maximum HP, conditions, relevant aptitudes and skills, and one or more attacks with a target value, attack type and damage formula. A group stores a template and starting count. Each member has independent state. Keep labels stable when a member drops out. A returning named NPC uses the same ID across scenes. Duplicating a member creates a new ID.

## Digital and physical dice at one table

Choose a default per table and override it for each roll, including separate choices for attack, parry and damage. Changing the source never restarts the encounter.

| Source | GM workflow |
| --- | --- |
| Connected player | Pick an unused roll from the admitted player's live feed. Match the seat, dice and purpose before attaching it to a pending check. A free browser roll needs explicit assignment. Ignore automatic connection tests. |
| GM digital roll | Roll locally for a selected NPC or on behalf of a player. Show the individual dice, modifier, target and result. Keep hidden NPC actions on the GM screen. |
| Physical dice | Enter the observed initiative D10, D100 check or individual damage dice. Allow an already calculated total with a clear **Final total** label. Check die ranges and never apply modifiers twice. |

Every action shows its source, actor, target, calculation and confirmation state. The GM can correct an entry or undo an applied action. A repeated click, delayed online result or resumed action must never apply damage twice. If a player disconnects, finish the pending step manually. A later digital roll remains unassigned.

## Starting combat with selected players

**Start combat → Choose participants → Request initiative → Review order → Start round 1**

1. **Choose participants.** Open **Start combat** from the active scene. Show the party by character name, including paper seats, with everyone initially unchecked. Require an explicit selection of at least one player before sending requests. Select NPCs separately, by group or individual member. Show the selected names and count before confirming. Admission to the table alone never puts a player in combat.
2. **Request initiative.** Each selected player on a compatible client receives a private **Roll initiative** prompt over their direct channel. The player can roll digitally or report a physical D10. The GM can record a physical roll at the table or roll locally on someone's behalf. Offer **Roll for selected NPCs** as one action with a separate die for each member. Unselected players receive no prompt, have no turn and cannot be targeted by combat actions.
3. **Review results.** Show who is waiting, who has rolled and whose result needs manual entry. Calculate **1D10 + Action (Handeln) + agreed modifier** once per combat, using the [Hero Dossier calculation](https://github.com/newton-per-sqm/hero-dossier/blob/v0.5.0/app/src/main/java/de/heldenakte/htbah/Play.kt). Use the chosen hero's current Action value or a GM-confirmed value when unavailable. Compare with shared values where available. Resolve discrepancies explicitly. Sort highest first and let the GM break ties.
4. **Start round 1.** Resolve each outstanding seat by recording a result, rolling on its behalf or removing it from this encounter. Only the GM confirms the order and starts play. Highlight the current combatant and let the GM advance turns and rounds. Preserve initiative between rounds. Refresh parries once per new round.
5. **Add or remove participants.** If Liv reaches the path later, select her explicitly and request only her initiative. The GM decides when her first turn occurs. Keep existing results, the current turn and spent parries. Leaving combat keeps the player at the table. Ending combat retires all open requests. A new encounter starts with a fresh selection and fresh rolls.

### Example at the forest path

The GM selects Mara, Finn and the pack of three wolves. Liv stays connected at the landing and receives no request. The GM sees the following order after one digital player roll, one physical roll and one click for the pack.

| Turn | Combatant | Source | Initiative |
| --- | --- | --- | --- |
| 1 | Mara | Hero Dossier prompt | 8 + 17 = 25 |
| 2 | Wolf 2 | GM rolls for the pack | 9 + 15 = 24 |
| 3 | Finn | Physical die entered by the GM | 5 + 14 = 19 |
| 4 | Wolf 1 | GM rolls for the pack | 2 + 15 = 17 |
| 5 | Wolf 3 | GM rolls for the pack | 1 + 15 = 16 |

### Direct messages and older clients

Negotiate support for initiative prompts in the existing **hello** and **welcome** messages. Only send prompts when both peers support them. Keep these separate from automatic D100 connection tests. Each prompt includes an encounter ID and a unique request ID. Bind the request to one admitted connection and local seat. Send no other character's data, NPC details or GM notes.

Accept one valid response for the pending request from that seat. Check for exactly one D10 in the range 1–10 and validate the calculation. A manual replacement, removal or cancellation closes the request and dismisses its prompt on a connected device. Duplicate, stale or unsolicited results never change the order. A disconnect leaves the GM free to finish manually. After readmission, explicitly reissue only unresolved requests with fresh IDs.

Hero Dossier 0.5.0 closes the connection on an unknown message type. With that version, ask the player to tap **Initiative** on their sheet and let the GM assign the incoming roll to the selected seat. Its bonus already includes Action and the modifier. For an older browser client, assign a free D10 and supply the missing values. Never treat an ordinary roll as an invitation to join combat.

## Resolving an NPC attack

1. **Choose attackers and targets.** Select one NPC or several active members in this encounter. Assign each a participating player. Support a shared target or different targets. Queue attacks in initiative order and resolve them individually on each attacker's turn. Skip withdrawn or incapacitated members and recheck each target before resolving the next attack.
2. **Check the target's data.** Use the player's voluntarily shared HP, condition, Action aptitude and applicable skills. For a paper player, browser guest, missing field or withdrawn share, let the GM enter just the needed values. Never infer effects from free-text trait names. Show unknowns explicitly and ask the GM to confirm relevant effects.
3. **Resolve the attack.** Use the NPC's attack value and situational modifier for the D100 check. A miss ends this attack. On an eligible hit offer the defender's Action value or an applicable skill for a parry. Follow the [Hero Dossier combat rules](https://github.com/newton-per-sqm/hero-dossier/blob/v0.5.0/app/src/main/java/de/heldenakte/htbah/Screens.kt). Critical attacks and firearms bypass parry. Track one parry attempt per defender per round across the entire pack. A successful parry prevents damage except for an unarmed parry against a weapon, which halves it.
4. **Preview damage.** Show dice, bonus, critical multiplier, confirmed trait adjustments, effective damage, HP before and after, and condition changes. Use [Hero Dossier calculations](https://github.com/newton-per-sqm/hero-dossier/blob/v0.5.0/app/src/main/java/de/heldenakte/htbah/Rules.kt) for parity. Flag unconsciousness below 10 HP or after losing over 60 HP from one attack, and death at zero HP. Require a fresh preview if the target's shared values change before confirmation.
5. **Confirm once.** Apply the result to the encounter. Show the GM what the player should record on paper or in Hero Dossier. Version 0.5.0 shares a read-only sheet. Use the last confirmed encounter HP for the next attack, even if the player has yet to update their sheet. Reconcile matching updates without a second deduction. Show conflicts for GM review. Undo restores the previous encounter state and flags any correction the player needs to make.

**Example.** Wolf 2 attacks Mara. The GM rolls 38 against Bite 55 digitally. Mara rolls a physical 64 against her parry value of 42 and fails. Physical damage dice of 4 and 7 plus 2 yield 13 damage. With no other modifiers, the preview shows 81 → 68 HP. A second wolf attacking Mara in this round sees that her parry is spent. When Mara updates her app to 68 HP, the GM clears the pending adjustment. No second 13 HP loss occurs.

## Save and restore

| Record | Lifetime and ownership |
| --- | --- |
| Campaign | GM-owned title, setting, notes, recurring NPCs and run list. A one-shot can exist without a campaign. |
| Adventure template | Reusable starting content. Editing a template affects future runs only. |
| Adventure run | Independent content, current scene, clues, NPC appearances and group members, session notes and encounter progress. Preserve selected participants, confirmed initiative totals, tie order, pending seats, round, current turn, spent parries and pending or applied action IDs. Duplicating a run copies its progress and remaps internal IDs and links. |
| Player state | Use local seat labels. Keep voluntarily shared fields and derived player HP in memory. Persist only the GM's encounter decisions, such as a confirmed initiative total or damage amount and its local seat reference. On resume ask for current values again and review pending actions before continuing. |
| Live table | Temporary peer connections, admission requests, names, character sheets and roll feed. Keep this data out of saves, exports and previews. After a reload, players rejoin and choose whether to share again. |

Use IndexedDB in the GM's browser. Save a complete revision in one transaction. Show **Saving**, **Saved** with time, or **Save failed** with retry and export. Keep the last successful revision on failure and prevent a stale second tab from silently overwriting a newer edit.

Show the browser address alongside the backup action. [IndexedDB is scoped to the site's origin](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB). Opening localhost instead of the LAN address, changing ports or switching browser profiles can show an empty library. Offer **Restore backup** there. Recommend a backup after each evening.

Provide two versioned JSON exports. **Template** contains starting content only. **GM backup** contains the selected run and all campaign and NPC data needed to resume it independently. Both may contain private GM notes. Label them accordingly. Validate file size, version, field types, IDs and references before writing. Restore as a new copy. A rejected file must leave the library intact.

## Delivery order

| Step | Deliverable | Acceptance check |
| --- | --- | --- |
| 2.1 | Library, one-scene template, independent runs and autosave | Create Friday and Saturday from one template. Edit Friday, reload and verify all three records. No lobby opens during preparation. |
| 2.2 | Linked scenes, notes and player preview | Build the ferry example. Reorder scenes without breaking links. Warn before deleting a referenced scene. Check the preview for a unique private test phrase. |
| 2.3 | Scene rosters, short NPC sheets and groups | Reorder scenes and jump to the forest. Wound Wolf 2, leave and return. Only that wolf has lost HP. Link the ferryman to two scenes without duplicating his state. |
| 2.4 | Participant selection and targeted initiative in master-mind and Hero Dossier | Select two of three players. Check that the third gets no request, turn or target entry. Verify the forest order, resolve a tie, add Liv later and reject duplicate or late replies. Verify the 0.5.0 fallback without disconnecting. |
| 2.5 | Mixed rolls, target selection and damage | Run the wolf example with physical dice only, then with digital and mixed rolls. Match HP and parries. Split a pack across two targets. Correct a roll, undo damage and reject duplicate applications. |
| 2.6 | Backup, restore and live-table integration | Restore once during initiative and again during a pack attack. Resume only missing rolls. Keep the current turn, spent parry and applied damage decision without replaying it. Reject corrupt files, unsupported versions and stale edits. Simulate storage failure. Resume without connecting automatically. |

**Release check.** Run the encounter without a lobby or any player devices. Repeat with one Hero Dossier player, one browser guest and one paper player. Change scenes while connected. Revoke a sheet mid-attack and verify that the GM must supply the missing values. Finish manually after a disconnect, then submit a late digital result. Verify that no hidden NPC details enter the player preview, signaling or player messages. Inspect both exports for invitation secrets, copied sheet data and the live roll feed. Run the existing [connection tests](TESTING.md) alongside the new persistence and preview tests.

**Later milestones.** Targeted handouts, general skill and aptitude requests, returning player seats and browser character import belong to phase 3. Surprise handling, automatic turn progression and synchronized combat views belong to phase 4. Player-approved permanent character updates belong to phase 5.
