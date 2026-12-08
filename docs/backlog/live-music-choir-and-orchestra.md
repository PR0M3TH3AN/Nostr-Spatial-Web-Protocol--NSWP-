# Live music: a choir and an orchestra of Docent agents

- **Asked:** 2026-12-04, by the owner, in the agents session. His words, whole, as he typed them: "ok i want to
  focus on some cool new skills. This is gonna be more geared towards entertainment. I have a project called
  /home/user/Documents/GitHub/thesaurus-musicae-sacrae and in it i am using Chimera to make individual singers in a
  midi Choir. And id like to make this a series of skills that we can make NPC agents sing and play each instrument
  i have on this sites archive. So we would need voices with individual docent agents all arranged in a choir with a
  director and orchestra with a director. All moving according to their lines like they are singing or playing an
  instrument. we would need models for their outfits and instruments and new animations that are triggered by their
  music midi or voices. My goal is to be able to play and sing any song on this site
  https://music.theologyinsights.org/ with a choir and orchestra of docent agents and have them be animated and
  move based on the music they are individually playing or singing.  This way we can have live music in game for
  events and stuff. All data driven. These need to be general skills and reusable elements that anyone can take and
  use in other worlds. The end result will be a way to do live entertainment."
- **His three answers, the same day,** each a choice the agents session put to him:
  - **How the music sounds in a world** (a Chimera singer renders at about half real time on a laptop, so a choir
    can't be made live on a visitor's device): "Stems now, live later": build on stems first, and keep the format
    open so live synthesis can replace the stems for small groups later.
  - **Who makes the instruments and outfits:** "Code stand-ins first": simple instruments and robes made from code,
    described as data, so a whole performance works now; the artist's models replace them later, by name, with
    nothing else changing.
  - **The first performance:** "Doxology, choir only": OLD HUNDREDTH, four voices, no orchestra. It proves the
    singers, their mouths and breathing, the choir's director, and everyone in the room in time.
- **Generated on the device, then played from what is kept (the owner, to the orchestrator, the same day):** "when
  we do live, can we have it "generate" the parts then play them from cache? So the director could say "we will be
  back in a moment." While its generating in the background? This way we would not need to store the audio?" And,
  told that a phone was thought too slow: "i can generate all these on my phone with no issue from the website. Just
  not in real time". So this is the main way for every device: the parts are made on the visitor's device from the
  score, kept in the browser, and played from there, with the conductor covering the wait in the world. No audio is
  kept on the world's host unless he wants a work to start at once. What is left to find out is how long the wait
  is and how to spend it well, not whether a phone can do it.
- **Decided, and a host for the room (the owner, the same day):** "yeah id like to make that the main way to do it.
  And if we are live with others in the room we allow the host to generate for everyone." So generating on the
  device is the main way; and where people are in a room together, a host generates the parts once and gives them to
  everyone there. To be designed in the plan before it is built: who the host is (the orchestrator's leaning: whoever
  starts the performance, shown by name); how the parts travel (over the room, peer to peer, as files, never through
  a host of ours; whether the kit's room can carry a file is to be found out, and is a kit ask if not); what a
  receiving page believes (parts only from the named host, only for the work announced, within a size and format
  bound, and the visitor may always make their own); late arrivals; the size of a room.
- **A fact found the same day:** his `thesaurus-musicae-sacrae` checkout on this machine holds only a README; the
  pipeline that makes the choir isn't here. The agents session works from the published site's data.
- **Who:** the agents session (`nswp-agents`: the skills, the conductor's rules, the score format, the first proof
  in the Agent Playground); the 3D artist later (instruments, outfits); the worlds session (a venue in a world of
  ours: the Fair's bandstand); the NSWP builder where the kit must carry sound placed per performer or keep a room
  in time.
- **State (2026-12-08):** live in part. Live: the plan (nswp-agents 34, 37, 43, 49); a choir of Docents singing the
  Doxology on the playground (nswp-agents 41, 2026-12-04) and in the Cathedral (NSWP 1239, kit 0.136.0); the music in
  the kit (NSWP-18, kits 0.131.0 to 0.139.0). Merged, not live: the organist (NSWP 1292), an orchestra laid out and
  seated (1294), strings and an oboe that look played (1295). Merged: the Cathedral's choir a riser up (1303); its
  organ waits on the kit's level and fetch-order fixes.
  Earlier state: asked 2026-12-04; a plan first (`docs/plans/live-music.md` in `nswp-agents`), then the Doxology. It is
  the agents session's focus by his word, ahead of its other queued work once the playground has kit 0.127.0.

## What he wants

Live entertainment in a world: performers who are agents, each singing or playing its own line and moving with it,
led by a conductor, performing a real work from his collection. Built as general parts (a performer's skill, a
conductor's rules, a declared score, a stage) that anyone can take and use in another world.

## What the plan has to say (the orchestrator's asks of it)

- What is fetched from his music site, and when: into the world's own files when it is built, never by a visitor's
  browser while it runs, unless he says otherwise. What a work's data and stems weigh.
- How long a visitor's device takes to make a choir's parts, here and on a phone and a headset; how many at once;
  when making them starts (on arriving in the world, or when the programme is posted); what someone who arrives
  late hears; how big the kept parts are and what clears them. Whether a world's content rules already allow it
  (a live content-rule change is his word).
- How each part sounds from where its performer stands, and what that costs at 8, 20 and 60 performers.
- Whether everyone in a room hears the same bar at the same moment, and what keeps them in time.
- How it is seen and heard in a headset.
- Which parts are reusable and which are the playground's own.
- What rights the scores and recordings carry, since others are to take and use them.

## Asked after he heard the choir, 2026-12-04 (in the agents session, his words whole)

1. "the levels music should mute or fade while the player is near the performance so we dont get two things playing
   at once"
   - The orchestrator's reading: a fade of about a second each way, not a cut; the level's music comes back when the
     singing ends or the visitor walks away; a visitor's own music playing above the world keeps it down as before.
   - Found on the way: the kit's `sounds.stepBack` is one shared switch, so two holders can undo each other. Asked of
     the builder: held by reason, counted.
2. "also the front rows feet seem to be clipping through the platform"
3. "can we start working on getting the musitions in as well playing interments? So we can cover any song added to
   music.theologyinsignts.org? And we might need to tie in the game director so we can have dynamic performances that
   can move through various songs once they are generated enough to play. And have the director say "we will be back
   in a moment" or something between songs. Can these all be skills as well so others can mix and match this
   functionality?"
   - The agents session's plan: its `docs/plans/live-music.md`, section 10 (an orchestra of Docents each playing its
     own part on a stand-in instrument; a programme as data, run by a director that starts each work when it is
     ready, says a line between works and skips one that is not ready; every piece a skill).
   - Settled by the orchestrator (rule 11): the files `performance.json`, `stage.json`, `instrument.json`,
     `programme.json`; the skills `sing-a-part`, `play-a-part`, `conduct`, `host-a-programme`; a new skill category
     `perform`, derived from a new capability `agents.performance` and placed last so no published skill's category
     changes; the director's events told apart from a game's (`music.generating`, `music.ready`, `music.begun`,
     `music.ended` where the names are one flat set).
   - **"Any song added to" his site is the measure:** adding a work is data only. One build step takes a work's id
     from the site's index and writes the world's files for it; a check runs it over every work the index lists and
     names the ones that do not convert, and why.
   - **Files:** FluidSynth (LGPL, its own unmodified file with its licence) and the MuseScore General instrument
     slices (MIT) are other people's open work. The works themselves are his, and publishing them for others to
     reuse waits on his one plain yes with the exact list.
4. "can we somehow make the singing skill aware if its room? Like this large open playground doesent need reverb but in
   the church it should be aware that it needs reverb. And  we probably need to make the distance they can be heard
   from larger so in the church they can be heard from the back"
   - The orchestrator's reading: the skill does not carry a reverb of its own; it sings into the place's room, and the
     place says what it sounds like (the kit's `acoustics`, NSWP 1150: none in the open playground, a long tail in the
     cathedral). How far a singer is heard is the place's to say too, so a choir fills a hall to its back row and does
     not carry across an open yard. The agents session is building it on its second-stage branch.
5. "also can we have more slight diferences in their movements based on their notes they are singing? So if they are
   singing a higher or louder note the move in a way that a human would. Also we need some arm movement. What do you
   recomend? It should be driven by the performance. Not scripted"
   - Built on the agents session's second-stage branch as its own recommendation (each singer's expression and arms
     from its own notes); he has not yet said he likes it. His to see.

He also said "yes run npm ci" there, to the agents session's question after the flipped bit of the same day
(`docs/fleet.md`, rule 19).

## The choir's movement and words, 2026-12-04 (his words, in the agents session, in the order sent)

1. "while they are waiting to sing, can they have an idle animation (different for each) where they look relaxed and
   look around or at each other?"
2. "and they should choose to move their hands by their sides or out in front like they are now. So they are not all
   doing the same thing all the time."
3. "the choir agents arms clip through their hips and body in different was and when they move their pose from front
   to back. There should be spaces where the arms can not go. like through the agents hips"
4. "also while they are singing they still all have the same hands in front pose"
5. "also when the palyer is near the music being sung, can we have the lyrics being sung shown and followed along on
   the players screen. Have it fade in and out based on how far they are from the music. Like dynamic captions."
6. "also, any available instrument and musition should not pop in or out just because its not used in a song. They
   should all stay and just sit or stand quietly to wait until their part is ready for them to play. So the organist
   should not dissapear for Doxology."

Where each stands: 1 to 5 are live in the playground (agents PRs 47 and 48, deployed 2026-12-04): each singer's own
idle, six hand ways chosen again at each phrase, the arms kept out of the body in the shared figure so every Docent
has it, and the words on the screen fading with distance (not yet drawn in a headset). 6 is built on the agents
session's second-stage branch, every musician staying on the stage for every work; it comes with that stage.

## Into the kit, and captions everywhere, 2026-12-04 (his words, in the agents session)

"Can we make sure that dynamic caption thing works by default for any performace in any world? Its awesome. And this
performance process with chimera, the midi and data we drive all the faces and movements with should all be part of
our kit. This is really really cool."

- **Captions on by default:** every choir shows the words being sung, following along and fading with distance, unless
  a world turns them off (agents PR 48, live in the playground). The visitor's own switch, "Words of what is sung", on
  by default beside the sound settings (`sound-words`, `sound.words`), comes with the kit's piece. In a headset the
  words are drawn in the scene (asked of the agents session; not yet built).
- **Into the kit:** the agents session's plan (its `docs/plans/music-in-the-kit.md`). Names settled by the
  orchestrator: the module `nswp-sdk/music`; the formats in NSWP-18, "Performances" (performance, stage, instrument,
  programme, and the director's `music.*` events); the skills under `perform`. Handed over smallest first, each as
  its own PR to NSWP: the formats, the captions, the motion (with the body keep-out for the kit's own Docent), the
  choir, making the parts, the programme.
- **His archive's files, answered 2026-12-04:** "go with your recommendations. What would work best for users and
  other world developers?" The agents session's recommendation, which that answer takes: the engines are carried in
  the kit and served from each world's own host, so no visitor's device asks his site for anything while in a world
  (nothing tells a third party who is in which world; it works when his site is down; no page-rule exception for a
  world's maker; pinned with the kit's version). The list: his render library (19 files, published under MIT, the
  runtime's licence; told to him plainly so he can say otherwise), `engines.json`, the Chimera notes engine (MIT,
  Jameson Hodge, its licence beside it), FluidSynth 2.3.4 (LGPL-2.1, unmodified, its own replaceable file with its
  licence and notice). The soundfonts (MuseScore General, MIT) and each work's data are copied into a world only for
  what it performs, by a fetch step with pinned hashes; the hymns are public domain and each work keeps its credits
  to his archive. Where these live in the kit is the builder's and the agents session's to settle with the
  orchestrator.

## It waits on

Nothing of the owner's for the build. He answered on publishing the code a world needs to run agents the same day:
"yes publish as MIT. i want it to work where ever". Publishing his site's works for others to reuse waits on his one
plain yes with the exact list of files.

## It must not

Have a visitor's browser fetch from a site outside the world while a performance runs, without his word. Be built
only for the playground: the Fair's bandstand, or a stranger's world, is the test of "reusable".
