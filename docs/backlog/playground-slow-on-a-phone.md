# The playground runs slowly on a phone

- **Asked:** 2026-12-03, by the owner: "the playground world runs really
  slowly on the mobile phone. can we optimize it further? I know there are
  alot of agents going on."
- **Who:** the agents session (the playground). The kit where the cost is
  the kit's (the Docent's figure, presence, the menu), and then for every
  world.
- **On kit 0.124.0 since 2026-12-04** (nswp-agents 27, main d8127c4, redeployed): the kit taken as the template
  has it at 27d3103, byte for byte, with the world's three own build lines. With it the playground has the kit's
  one press rule, the held thing's one place, the bar's one order and Cyberspace first in Travel. The live script
  is the orchestrator's own build, by its hash; no page errors on a phone-sized look.
- **Redeployed earlier on 2026-12-04** (nswp-agents main 0699427: D216, D217 and PRs 20 to 22). The live script is the
  orchestrator's own build, by its hash; a read-only look on a phone-sized screen: the plaza drawn, no page
  errors, one 404 in the console. D217 (nswp-agents 24) is the plaza texture leak: each replayed Docent left its
  skeleton's bone texture and its screens' two textures, and each line said left a bubble's; by the agents
  session's ten-minute soak, textures alive 68 → 74 where main went 68 → 199. Canvases made still rise about 30 a
  minute (collected, not leaked); pooling a pit's bodies across replays would stop that and the replay hitch, and
  is written down for after a verdict. The square in a fighter's step: a finding and a proposal are coming as a
  docs PR, with the clock test turned into counted work.
- **State (2026-12-08):** still over a phone's budget as last measured; a verdict waits for a quiet machine or the
  owner's phone. Since the line below: the plaza's texture leak is fixed and live, with the draw-call cuts
  (nswp-agents 23 and 24, redeployed 2026-12-04, above), and the square in a fighter's step is found and a grid
  proposed, with the test counting work (nswp-agents 25).
  Earlier state: **five rounds in, still over a phone's budget; a verdict waits for a quiet machine or the owner's
  phone.** Live on the playground (deployed 2026-12-03/04): three leaks stopped, unseen pits not posed, far
  agents drawn simpler, fighters thinking in turn; it no longer grew while open in the yard. Merged 2026-12-04,
  not deployed (nswp-agents 23, D216): nothing under a pixel on the screen is drawn; draw calls from the plaza
  274 → 160, the café 203 → 136, the vault 437 → 280, by the agents session's measure. It went back once: the
  orchestrator read that it would hold every far ball and prop removed while hidden; fixed, with a ten-minute
  plaza soak. **Found by that soak, live today:** standing in the plaza, about 15 textures and 25 canvases a
  minute are never freed (two a Docent each time a far pit replays its round); its fix is the agents session's
  next PR, then one redeploy. **Also found:** a fighter's step costs about the square of the fighters (10: 0.37
  ms; 50: 8.1 ms), and the test that guards it counts the clock; a finding and a proposal are asked for, since
  every agent decision assumes big worlds (`agents-at-scale`).

## Wanted

- **Measured before anything is changed.** On a phone's limits (a slow
  processor and a phone's screen, and on his own phone when he can), the
  frame time in the yard, the coffee shop and the vault, and where it
  goes: drawing (draw calls, triangles, lights, shadows, what is drawn
  twice), each agent's thinking and moving per frame, physics, sound,
  and anything that grows the longer the page is open
  (`cyberspace-stutters-over-time` found such things there).
- **A budget, written down:** the frame time a phone must hold, and what
  each agent may cost in it.
- **Fixed in a way that holds with more agents, not fewer** (the owner,
  on every agent decision: big worlds full of players, NPCs and agents).
  Far or unseen agents think and move less often and are drawn simpler;
  work is spread over frames; nothing is done per agent per frame that
  can be done once. Taking agents out of the world is not the fix.
- **A phone is told apart by what it can do, not by its name,** and the
  world looks the same in kind on it: fewer details, never missing
  things.
- **A trial that fails** when the frame time on the phone's limits goes
  over the budget, so it can't creep back.
- **Numbers to the owner:** before and after, in the three places.

## It must not

Make the agents visibly worse where the visitor is looking, or change
what an agent decides, only how often and how finely.
