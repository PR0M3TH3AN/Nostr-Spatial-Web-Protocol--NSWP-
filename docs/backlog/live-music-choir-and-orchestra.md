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
- **State:** asked 2026-12-04; a plan first (`docs/plans/live-music.md` in `nswp-agents`), then the Doxology. It is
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

## It waits on

Whether the code a world needs to run agents may be published, and under what licence (asked of the owner
2026-12-04). Until then the reusable parts are designed as declared data and skills, which are MIT by his word.

## It must not

Have a visitor's browser fetch from a site outside the world while a performance runs, without his word. Be built
only for the playground: the Fair's bandstand, or a stranger's world, is the test of "reusable".
