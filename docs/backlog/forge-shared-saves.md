# The Forge: saves in parts, with a history of edits, that several people can build on

- **Asked:** 2026-12-24, by the owner, in the Forge session: "Would it be better to have it the way we do now? Or save each chuck
  of the world in real time as well as a history of edits? This way users editing a map together can save and edit the same file
  from nostr/blossom rather than saving local and uploading the other users view and then saving the entire map as one massive
  chunk. […] Users could always save as a new named version if they wanted to make a new map or save it as a checkpoint version.
  The host would need to grant the co-editor some kinda read/write to their blossom files within that projects folder. I just want
  to make sure we architect this saving and streaming and co-working editor flow correctly so it scales and we dont need to change
  it much once users start actually using it." And: "this idea is more like streaming saves to blossom rather than saving the entire
  map at one point."
- **Who:** the Forge session. BitLogin (the folder and its permission), BitRelay (room and limits) and the NSWP builder (the kit's
  calls) have to agree before anything is built.
- **And, the same day, to the orchestrator:** "and when will the streaming save system be in place?  That too is an important aspect of getting this design
  loop working". And: "yeah i see it as one design loop just with different tools to solve different legs of the loop."
- **State (2026-12-24):** begun. The form is agreed with BitLogin and BitRelay. It no longer waits behind the building pieces: it is built beside the agents'
  building in VR ([forge-agents-build-too](forge-agents-build-too.md)), which already writes the same record for each edit. Nothing of it can be used yet.
- **Related:** [forge-worlds-grow](forge-worlds-grow.md), [forge-smaller-worlds](forge-smaller-worlds.md),
  [forge-delete-comments-keyboard-saves](forge-delete-comments-keyboard-saves.md), the study
  [forge-edit-from-inside](../plans/forge-edit-from-inside.md) and [districts and buildings](../plans/forge-districts-and-buildings.md).

## Live since 2026-12-25: a save stands in two places

Forge f98a2023 (NSWP 2569). A world saved to the account is signed records on relays. When only one relay had taken a save, nothing sent it on.

- After a save the page looks which relays said they have each record. Where only one has it, the Forge sends the same signed record to others by itself, also at the next visit. Nobody signs anything again.
- Saves from before are looked at too: the newest version of each world first, then the named ones, then the rest. That happens while the page is open and nobody plays or shapes.
- What was deleted or taken down doesn't come back, and an older record never goes where a newer one stands.
- A version that no relay takes steps aside for a while, so that it doesn't hold up the others.
- The line beside the world's name says "On its way" while only one relay has it. After a day: "In your account, one copy only", with **Save to Files**.

Tried with made-up relays only. An ordinary save of five records took 4.8 seconds until "In your account" in Chrome on the desktop.

## Live since 2026-12-25, late: saves use the person's own BitRelay storage

Forge d6cda275 (NSWP 2574, with the kit's 2570 and 2575).

- A save goes to BitRelay through BitLogin, so that it counts towards the person's own storage there. While BitRelay is still taking it in, the page says "Saved. More copies are on their way."
- Saves from before go there too, by themselves: the newest version of each world, then the named ones, forty records a visit at most, and only while nobody plays, builds or saves. The other older versions stay on the public relays.
- When that storage is full, or no more goes that day, it stops. Nothing is cleared for it, and nobody is asked anything.
- At the end of a save the page says "Checking that it's all there."
- "Go to your agents" keeps the drawing first, and the way back opens the same world again.

Tried with made-up relays and a made-up account only, on the desktop; not on a Quest.

## Live since 2026-12-26: what the page says about a save is what was looked up

Forge aafc4117 (NSWP 2578).

- "In your account" stands beside the world's name once the whole save was read back from the account.
- A drawing that finds no room on the device waits in its tab, and the page says so.
- Deleting one drawing leaves the others alone.

## Live since 2026-12-26: a world changed on two devices keeps both versions

Forge db491a92 (NSWP 2582).

- The line beside the name says "Changed on two devices". A press shows both, with a picture, the device and the time: look at the
  other one at the same spot, go on with either, or keep both as two worlds. The one put aside stands in Earlier versions.
- A save that waited on one device while the world was deleted on another asks before it brings the world back.
- Saved again while a save is on its way: the newer one goes next, and "Saved" is said only once that one is there.
- My Worlds says how many versions are in the account and how many only on this device.

Tried with made-up relays and a made-up account, at a desk, on a phone and in a made-up headset; not on a Quest. A save takes about a
quarter of a second longer than in the release two before it. When BitRelay doesn't answer at all, "In your account" takes clearly longer to
come; the world is on the device meanwhile. That wait gets shorter in a later release.

## Live since 2026-12-26: a save goes on while BitRelay says nothing

Forge 500211b8 (NSWP 2594).

- Once another relay has a part of the save, the next part goes. BitRelay is sent every part all the same, and gets what it missed at the
  next visit. Until then the page says "More copies are on their way."
- The card with the two versions of a world stays open while you compare them, with a map of each from above. Version history says which
  version is on screen and what each one holds.
- A copy of a shared world has its own name from the first moment. With two worlds to save, the page says which one is there and which goes next.

On the desktop, in a browser with made-up relays: with a silent BitRelay a save takes 11.5 seconds, without this change 34.5. With BitRelay
answering, 5.1 seconds both ways. Not tried on a Quest.

**Next:** the version put aside goes to the account by itself; after Undo to an earlier version the line says so, and which one the other devices
open; and a page that stays open sends BitRelay what it missed, without waiting for the next visit.

## What is there today

| | Today |
|---|---|
| The world itself | Already an ordered list of strokes and things, not a finished mesh |
| A private save | The whole world each time, packed and cut into pieces. At most 1 MiB unpacked |
| A published world | On large maps: parts, each a file named by its hash, loaded by nearness |
| Building together | Only the edits travel, live. The host puts them in order |
| Its limits | Host and three others, 128 edits a session, all start from the same saved version, and it ends when the host leaves |
| Afterwards | Everybody saves a whole copy of their own |

So the published side already has the parts, and building together already has the edits. Private saves have neither.

## The proposal: one shape for saving, streaming and building together

**Saving streams.** While somebody builds, the parts they changed go up in the background, a few at a time. There is no one moment when the
whole map is sent. Pressing **Save** then only gives the state of that moment a name.

1. **Parts.** A world is cut into the same parts for private saves and for visitors. A save uploads only the parts that changed.
   - **Published worlds** keep one file for each part, since visitors load them by nearness.
   - **Private saves** put all changed parts of one save into **one file**, with the version's list in front. A person has a number of
     uploads a day (100 with the BitLogin allowance, 20 without), so 40 files for a first save would be too many.
2. **A version is a small list** of the parts it is made of: which file, where it starts, how long. A part from an earlier save is named in
   the earlier file. A checkpoint, a named version and "Save as a new world" are each a list more. Parts that are the same are shared, so a
   checkpoint costs next to nothing.
3. **Edits since the last version** are kept beside it. They are written down at once on the device, go live to the others, and go
   to the account in bundles every few minutes. After a crash or a dead battery the world is the last version plus its edits.
4. **Folding.** In a pause, or after so many edits, they are folded into new parts and a new list. Then their slot
   is emptied. The folded edits go into the same file as the parts, with their authors, so that the history stays.

**Not every part at every stroke:** one wide stroke touches many parts, and uploads are counted by the day. The edit is small and is kept at
once. The parts follow in a pause.

### Measured on 24 December

Two 640 m maps, cut with the parts that published worlds use today, packed, without sealing. A whole save of Palm Bay is 56,128 bytes, and
one of Bellwater is 12,782. What one edit would send:

| Edit | Palm Bay | with lasting numbers | Bellwater | with lasting numbers |
|---|---|---|---|---|
| One dig | 902 bytes, 2 parts | 904 bytes | 4,212 bytes, 2 parts | 4,213 bytes |
| One plant more | 212 bytes, 1 part | 217 bytes | 1,095 bytes, 1 part | 1,096 bytes |
| An early plant deleted | **75,633 bytes, 25 of 39 parts** | **3,153 bytes, 1 part** | 3,189 bytes, 2 parts | 1,073 bytes, 1 part |

- So a streamed save of a small edit is far smaller than a whole one, and grows with the edit and not with the world.
- Without lasting numbers one deleted plant sends 25 of the 39 parts again, and more bytes than a whole save. They have to come first.
- All parts together take more room than one whole save: 78,704 bytes against 56,128 in Palm Bay. That is made up from the second version on, since
  unchanged parts are shared. The list of parts comes on top of these figures.

### A made-up day of building

96 saves of 12 edits each on Palm Bay (plants added and taken out, digs, rooms), each save one file with its list, 28 bytes added for
sealing each part. A model of the bytes, nothing was uploaded.

| Builder works | 96 whole saves | 96 streamed saves | A later save | Files the newest version needs |
|---|---|---|---|---|
| in one place for an hour, then the next | 5,728 KB | 535 KB | 5 KB on average, 22 KB at most | 17, together 209 KB |
| anywhere on the map | 5,703 KB | 514 KB | 5 KB on average, 27 KB at most | 36, together 289 KB |

Old files keep parts that no longer count, so the newest version has to fetch more than its own 90 KB. Moving the last few parts out of files that are
hardly used, whenever a save goes anyway, brings that to 12 or 13 files and 146 to 179 KB, for 1 to 4 % more upload.

### In the form agreed with BitLogin

One file for each save, at most 10 files for a version, and a whole file again when that would be more or over half of the bytes are unused. Palm Bay,
12 edits a save, measured on this laptop in its low-power profile:

| | In one place for an hour | Anywhere on the map |
|---|---|---|
| First save | 80 KB | 80 KB |
| The 20 small ones after it | 4.5 KB on average, 7.6 KB at most | 2.9 KB on average, 5.9 KB at most |
| Files the newest version needs then | 3, together 91 KB | 9, together 109 KB |
| After 48 saves | 7 files, 104 KB, never a whole one again | 10 files, 115 KB, whole again 3 times |
| Unpacking all of it, against one whole save | 4 ms against 2 ms | 7 ms against 4 ms |

So opening costs a few milliseconds more on the device. The downloads weren't measured: up to 10 files in place of one, side by side.

**The edits of ten minutes in one slot of 32,768 bytes,** made-up edits:

| Ten minutes of | As text | Strokes written as steps |
|---|---|---|
| 300 single plants | 4,902 | |
| 60 plant strokes of 20 plants each | 11,540 | |
| 60 strokes of 32 points | 20,558 | 11,779 |
| 120 strokes of 32 points | 40,674 | 23,499 |
| 60 strokes of 96 points, the longest there are | 58,700 | 34,439 |
| 120 strokes of 96 points | 116,774 | 68,935 |

Enough for most building, not for quick sculpting. So strokes are written as steps, and at three quarters full the next save goes early.

### Rules for the form

Agreed on 24 December between the Forge, BitLogin and the orchestrator, except the last two, which are the Forge's proposal:

1. **The edits since the last version are the newest state of somebody's work.** Opening always takes the version plus the edits, on every device. A
   Forge that can't read them says that newer edits exist, and saves nothing over them. A test opens a version with newer edits beside it.
2. **The reader goes live one release before the writer.** The list and the edits each carry a form number. A Forge that doesn't know the number says so
   and doesn't save.
3. **A save names the files it still needs** (`uses`) and the version it was made from (`base`). If a newer version is there by then, nothing is
   saved, and the person is asked or it becomes a world of its own. BitLogin decides what may be deleted. The Forge never deletes a file for it.
4. **The list says which key its parts are sealed with,** from the first version on. Absent means the person's own.
5. **A whole copy of a world can always be had from the Forge itself.** Files shows a world and its versions, and offers "Open in the Forge".
6. **The Forge shows that it saves by itself, and when it last did.**
7. **Edits are numbered, and a version says up to which one it holds.** Otherwise a save that broke off between the file and the slot would put the same
   edits in twice.
8. **A save repeated because its answer was lost is not "newer".** The same file again is answered as done, before `base` is looked at.

### What BitRelay says

Read by its session from its code, not tried. It needs no change for this.

- The edits since the last version are one sealed record that is written over each time, 128 KB at most.
- With the allowance: edits at most every 2 minutes, a save in parts at most every 5 to 10. Without it: every 10 and every 30. The device keeps every
  edit at once, so only a lost device costs those minutes.
- The live edits between builders can't go through BitRelay. They need the kit's room or the Forge's own way.
- An unchanged part is never sealed again: that would make a new file of it. The list says which key opens which part.
- A file goes only when no version of **any** of the account's worlds names it, since "Save as a new world" shares files.
- The file goes up first. The record that names it as the newest follows once the file is confirmed.
- A co-editor's edits lie in their own storage, and they can delete them. So the owner's next save takes them in.
- Who writes when, and how much, stays visible to others.

## Building together

- **Nobody gets write access to somebody else's files.** Blossom has no such right: a file belongs to who uploaded it. With a shared
  right, one mistake or one bad guest could also empty the project.
- **Instead, the project has a list of its people,** signed by the owner: who may build, who may only suggest, who may look. A key of the
  project, sealed for each of them, opens its files.
- **Each person signs their own edits** and keeps them in their own storage. Everybody's Forge takes in the edits of those on the list.
  So it is always clear who made what, and one person's work can be undone alone.
- **Somebody leaves the list:** their new edits no longer count, and new parts get a new key. What they have already seen can't be taken back.
  The words on screen have to say so.
- **The order matters:** add, then dig gives another ground than dig, then add. One device keeps the order, the host's at first. If it
  goes, another builder's takes over. Edits in different places never wait for each other.
- **Built apart, without a network:** what doesn't touch the same thing joins by itself. Two changes to the same wall are shown side by side,
  and a person chooses. Nothing is ever dropped without a word.

## To be right before many people use it

These are hard to change later:

1. **A lasting number for every thing and stroke,** with who made it. Today co-editing points at places in a list, and those shift when
   somebody else adds something. Two devices also give two strokes the same number. Building pieces get lasting numbers in world
   format 23. Strokes, plants, lights and the rest need them too.
2. **How the world is cut:** the size of a part, and what belongs to a part and what to the whole world.
3. **The form of an edit:** its author, its number, what it was made on, and a version, so that an older Forge can say that it doesn't know it.
4. **The folder in Files:** agreed so far, and not built, is one file for each version. It should be parts and lists from the start.

## Order

Set by the orchestrator on 24 December, after the owner's question above:

1. **The reader:** a release that reads lasting numbers, authors, lists of parts and edits. It writes none of them yet.
2. **On the device first:** every edit and every changed part kept as it happens, versions as lists, the history, and taking back one job. It needs no other
   app, and it already gives small, quick saves that a crash doesn't lose. Older saves stay readable.
3. **Into the account,** once BitLogin's folder for a site is there. That comes right after comments sent straight to an agent.
4. **An agent on any computer** reads a world the person let it into, and works while the headset is off. Its work is shown as its own, and the person's Forge
   takes it in or not. It never gets a right to write into the person's files. The question for this needs the owner's yes to its words.
5. **Building together** on top: the list of people, building on while the host is away, and more people and edits.

## To find out first

- How many signatures the uploads need. One that covers several files at once would keep a steady stream within what a sign-in allows.
- How long a world with 100, 1,000 and 5,000 edits since its last version takes to open. That says when to fold.
- Two, four and eight people at once on a Quest.

## Must hold

- **What others built stays in the owner's world.** The owner, 2026-12-24, to the orchestrator: "the owner of the map should be able to import
  others work into their worlds. So the person who made them cant detelet and destroy their map out of spite or somthing". And: "like in AfterEffects
  where we collect and package all assets into a project folder lol". How that is meant to work is in the next section.
- The last good version stays whole until the new one is confirmed.
- **Joined maps of several districts are covered too.** Today they are kept in one browser alone, also for somebody who is signed in, so clearing its site
  data ends them (seen as a gap on 2026-12-24). They get a copy in the account and belong to "Collect everything into this world".
- Worlds saved today open for good. A world somebody has alone stays as simple as now: they press Save, or nothing at all.
- A private world's parts are sealed. What stays visible, such as sizes and times, is written down for the person.
- Publishing stays a press of its own. A co-editor's edit never reaches visitors by itself.

## Nobody can destroy the owner's world by leaving

The orchestrator's reading of the owner's words above, with the Forge's additions. Not the owner's words, and not built.

1. **Taking in is the normal case and needs no press.** When the owner's Forge accepts a co-editor's edit, the edit and everything it needs (ground,
   pieces, pictures, sounds) goes into the owner's own next version, in the owner's own storage. From then on it changes nothing in the world
   if the co-editor deletes their files, leaves, or is taken off the list.
2. **What isn't taken in yet is shown,** for example after the owner was away: "3 changes by <name> aren't in your copy yet", with "Bring
   them in". Another builder's Forge that has them can hand them over, if the author's signature still fits.
3. **Deleting is an edit like any other** and is kept in the history. The owner undoes it in one step: "Undo everything by <name> since <time>".
   Nobody but the owner can remove versions or the history.
   - The state before that step is kept as a version of its own, so it can be taken back.
   - Where somebody else has built on top since, that is listed first, and the owner chooses. Their work never goes without a word.
   - So the history has to stay in the owner's storage after folding. How far back it reaches when the room gets short has to be decided, and shown.
4. **A finished piece or a whole world by somebody else** can be brought in the same way, as a copy with its author named, when they share it with the owner.
5. **The co-editor is told before they start:** "What you build here stays in this world, even if you leave or delete your own copy." The owner sees
   these words before building together goes live.

### "Collect everything into this world"

One plain press for the owner, besides the taking in that happens by itself:

1. It goes through all the world uses: pieces, ground textures, pictures, sounds, models, and other people's files by address.
2. It copies what isn't the owner's into the world's own folder, and checks each copy by its hash.
3. Then it says "Everything this world needs is in your files", or lists by name what couldn't be fetched, and who has it.

- **At each named save** the same check runs quietly. A line shows only when something still lies with somebody else.
- **The whole folder can be had as one download.** That is the whole copy that rule 5 of the form asks for, and it opens again without a network.
- **A file named by its hash keeps its name** when it is copied, so the world itself doesn't change. The owner's copy is only one more place to
  find it. The published world has to name that place too, or visitors would still depend on the other person's.
- **What isn't a file stays a link** and is named as one: a door to another world, a live feed.
- **Bought or licensed things** are copied only as far as their maker allows, and otherwise named.
- **It counts as uploads and takes room.** The press says beforehand how many files and how much. A large first collecting may take more than one go within the
  day's share. It goes on where it stopped, and until it is done it never says that everything is there.

**Counted as taken in** is only what is confirmed in the owner's storage. If that is full, the Forge says that these changes aren't safe yet.

**The test:** a co-editor builds, the owner takes it in, the co-editor deletes everything of theirs, and the world opens whole on a fresh device of the
owner's. A second one: the co-editor deletes everything in the shared world, and the owner has it back in one step, with the work of a third
person untouched. A third: after collecting, every address but the owner's own is cut off, and the world opens whole.
