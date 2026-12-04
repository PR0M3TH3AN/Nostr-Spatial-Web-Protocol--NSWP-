# Arrive in the room: a design note

From the NSWP builder, 2026-12-04, asked by the orchestrator. The owner chose it on "Take your picks"
(`docs/backlog/opened-up-for-visitors.md`, the piece "Arrive in the room"): in a world, and in their own room, a
visitor is in the open room and seen as soon as they arrive, microphone off until they turn it on (or on, where it
carries by the client's word, as now). One switch, theirs, to arrive unseen instead, and it travels with them.

This note covers two things only, as asked: what joining unasked costs a visitor's device and the relays in a busy
world, with the kit's lobby limits as they are; and where the switch lives and how it travels. Then the build.

## What changes for the visitor

- **Today** (NSWP-06's first lines): nobody is in a room until they choose to join one, and joining shows their IP
  address to the others in it. A visitor who doesn't press Join sees nobody and is seen by nobody.
- **Arriving,** a visitor joins the world's open room (its `lobby`, filling on to `lobby-2` and on, as now) as soon as
  the world is up, and is told at once: "You are in the room: others here can see you. Leave is where Join was." Their
  microphone is off, and offered one press away, unless their client's word carries it on (the microphone's carry,
  unchanged).
- **What it gives away is what Join gives away today:** to the others in their lobby, their IP address (WebRTC is peer
  to peer), their look, and their name where they go by one. The owner has ruled this is the default ("If users want
  privacy they can use a VPN"). The switch below is the visitor's way out, and it travels.
- **A private room** is still entered only by its link, and a visitor with an invitation in their address still joins
  that room, not the lobby.

## 1. What it costs, with the kit's limits as they are

The limits are unchanged: 8 members to a lobby (`ROOM_LIMITS.defaultMaxMembers`), 32 lobbies (`ROOM_LIMITS.lobbies`,
so 256 people in one world's default room), the kit's 8 room relays (`ROOM_RELAYS`), a `hello` every 20 seconds, poses
at 15 a second.

**A visitor's device**, joined, in a full lobby, is what pressing Join costs today:

- **Up to 7 peer connections** (a full mesh of 8).
- **Poses:** 88 bytes, 15 a second, to and from each, about 9 KB a second each way before the transport's own
  overhead, perhaps 20 KB a second each way with it.
- **The audio line** is agreed but carries nothing while everyone's microphone is off. Each microphone that is on adds
  one Opus stream, some 4 to 6 KB a second, from each speaker.
- **Up to 7 more people drawn:** the kit's Docent at its levels of detail, already budgeted for a full lobby.
- **On a phone,** the radio stays awake for the poses: the same battery a joined visitor spends today, now from the
  first second. That is the real new cost for someone who would never have pressed Join. A visitor alone in a world
  spends next to nothing: one `hello` every 20 seconds, and nobody to connect to.

**The relays**, per member:

- **Steady:** one `hello` every 20 seconds, written to each of the 8 relays it reaches, and one subscription per relay
  to its lobby's topic.
- **Joining:** a `hello`, then for each member already there a `welcome`, an `offer` and an `answer` (each one event),
  so about 22 events for a full lobby, each written to the 8 relays.
- **A full world** (256 people): some 13 `hello`s a second in all, written to each relay, and their reads. Each event
  is signed by a throwaway session key and is under 1 KB. Free public relays limit by key and by address, and a visitor
  sends one event every 20 seconds, so no one visitor comes near a limit. What a relay sees is the sum.
- **A crowd arriving at once** is the hard case, a show starting, say. Each newcomer is sent on lobby by lobby while
  the first ones fill (`full`, up to 15 seconds a step if a `full` is missed, a moment if it comes), and every step is
  a new `hello` and a new round of offers.

**What changes in amount:** nothing per member. What changes is how many members there are: every visitor in place of
the few who press Join. So the first world to fill its 32 lobbies is a busy world with people in it, which is the
point, and the costs above are what that means.

**What I don't know, and how to find it:** how the 8 free relays take a few hundred writers at once. The trial below
runs two visitors. Beyond that, `agents-at-scale` already asks for a crowd mode for rooms past the kit's 8 a lobby, and
a server to carry it (BitPortal's `people in Cyberspace` plan). Arriving in the room doesn't need that first: it fills
the lobbies we have. A measure of the relays under load, with stand-in visitors on a stand-in relay, could be a
follow-up if the orchestrator wants a number before a big world fills.

**One cost the kit can take away now:** a visitor who is joined but has not moved or been near anyone for a while
needn't send poses 15 times a second. That is a separate small piece, and nothing here waits on it.

## 2. The switch: "Arrive unseen"

- **Where it lives:** in the visitor's settings that travel (core `settings.ts`, NSWP-11 "Settings that travel"), as
  `unseen: true`. Left out, they arrive in the room.
- **Where it is turned:**
  - In the Room tab, as a switch row, "Arrive unseen", with one line of what it means: "Next time, you'll arrive out of
    the room: nobody sees you until you join."
  - Where a client has the menu, the row is the client's own, as the switches for pictures, models and chat are, since
    it is a setting that travels and the client keeps it.
  - At the top of a tab, the world's own row, kept on its site.
- **How it travels:**
  - **In the client's first word,** in `settings`, as every travelling setting does, both ways: `unseen: true` or
    `unseen: false`. That word is believed only from a client the world names, so a client can turn it off too.
  - **In an arrival's `settings`** (NSWP-03), which a link writes, only `unseen: true` travels: a link can make a
    visitor more private, never less. This is the rule `filesOwnHosts` already follows. A `false` there is dropped as it
    is read.
- **What it does:**
  - With it on, a visitor arrives out of the room, and the room tab offers Join, as today.
  - An arrival that says `joined` (they were in a room where they came from, and their client says they stay among
    people) still joins: staying joined is their own, more recent choice, and the switch is about arriving, not about
    leaving a room they are in.
  - Turning the switch on while in a room doesn't leave the room: Leave does that.
- **The microphone:** unchanged. Off on arrival, offered in one press; on only where the client's own word carries it.
- **A world's own say:** a world may still choose that nobody joins unasked (a single-player game, a quiet library):
  `addRoomControls(…, { arrive: "asked" })`. Left out, `"seen"`. The template's default is the kit's.

## 3. The build

1. **Core:** `unseen` in the travelling settings, cleaned both ways (only `true` from an arrival), with vectors from the
   generator.
2. **SDK:** `room-controls.ts` joins the open room on arrival unless the switch is on, or the world said `"asked"`, or
   an invitation names a private room. It says so at once, as staying joined does now. The "Arrive unseen" switch row is
   in the Room tab, the client's own under a client; `portBelow` carries it like the other switches.
3. **The template:** nothing to wire: it calls `addRoomControls`. Its README and RULES.md say what a visitor gets, and
   how a world says `"asked"`. The plugin's skills say the same.
4. **Protocol:** NSWP-06's first lines (who is in a room), NSWP-11 (the setting), NSWP-03 (`settings`, the
   `true`-only rule).
5. **Trial,** two visitors in the Gallery as built, a stand-in relay, sealed:
   - A arrives: in the lobby, told so, microphone off. B arrives: A and B see each other.
   - B turns "Arrive unseen" on, and goes through a door and back: B arrives out of the room, Join offered, and A sees
     one person fewer.
   - Under the stand-in client, the client's word says `unseen: false`, and B arrives seen again.
   - A link's `unseen: false` changes nothing.
   - A template world: the same as A.
6. **BitPortal's piece** (its own room joins on arrival, and its own switch row) can start once the kit is vendored.
   I'll tell BitPortal directly then.

Size: about a day and a half for the kit with its trial; BitPortal's half is its own.
