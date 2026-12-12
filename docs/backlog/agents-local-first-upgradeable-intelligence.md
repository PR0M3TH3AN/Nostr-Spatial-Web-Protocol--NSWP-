# Agents run on the device first, with intelligence that can be upgraded over a character's life

- **Asked:** 2026-12-11, by the owner, sharing a longer conversation with an outside reviewer (Astra 6.3) about the
  agents' layers: "I know recently we have focused mostly on NPC and skills. But eventually id like to get back into
  the AI aspect of our agent systems." His question to it: "for the AI companion and even the AI cast member, we
  have tried to develop a dynamic vision system ... ASKII vision ... using JEV and for even more info using
  screenshots and image analysis. And decision making using JEV also with data about the world and its options. Is
  this the best approach? This is one area i have held off on developing further until i know its the right path for
  scalable intelligent NPCs and companion agents in game." And then: "i want as much to run as on device NCP as
  possible. But as local browser webllm becomes better and API cost for intelligence becomes cheaper i expect that
  LLM driven NPCs will be affordable and i want to position bitportal to be ready for that."
- **The review's answer, in short:** the simulation, not a model, should give agents most of their understanding:
  local senses limited per agent, and each agent's own beliefs (seen, remembered, told, guessed, unknown) and memory,
  as the highest priority. JEV is kept for choosing among a few valid actions; ASCII vision is kept but narrowed and
  measured (in its benchmark, targeted rays were about 100 times faster than the 32×16 grid); screenshots stay a rare
  fallback. One agent design whose decision-maker can be swapped (local rules, a small local model, JEV, WebLLM, a
  remote model) without changing the world, skills or Directors. "AI level of detail" by how much an agent matters
  now, a shared inference budget per world and per device, and one decision-maker for each shared character.
- **Two things it found in nswp-agents' code, checked by the orchestrator the same day:**
  - `src/agent/eyes-test.ts` counts a thing as seen when any thing with the same label is in view (`inView` is a set
    of labels), so a duplicate label can mark a hidden thing seen.
  - `src/cast-mind.ts` asks the model for the task before the local rules try the player's own words, so "follow me"
    waits on a model call it may not need.
  - Its other point: the vision test's legend already says each thing's direction, so how much the grid itself adds
    is not yet measured.
- **Who:** NSWP-Agents (nswp-agents). BitBrowser later, for a model kept loaded between worlds; BitPortal's content
  rules (no WebAssembly today) would have to change for in-page local models, which is the owner's word.
- **The owner's decision, the same night:** "Yes i think local LLM is not something we need to do yet. But API driven
  LLM is something i want in. And keys stored in the bitlogin vault so its seamless across worlds. lets just document
  all this advice from astra and get back to getting bitlogin and our user experience working well." So: no on-device
  models for now; models reached by API are wanted, with the visitor's keys kept in BitLogin's vault and used in every
  world without being typed again (`agents-6-keys-in-bitlogin`); the agents' local rules, senses and memory stay the
  base every model builds on. For now only the advice is written down (NSWP-Agents, a plan in nswp-agents); the two
  fixes and the comparison wait with it, and the work goes back to BitLogin and the visitor's experience.
- **State:** documenting (2026-12-11), on the owner's word above; then waits. Earlier: asked (2026-12-11). "Eventually": behind the HUD, sign-in and `close-the-loop`, and after the portable
  Director design (`directors-on-tessera`). First, at no cost: the two fixes above and a written plan for the layers.
  A paid comparison of the ways of seeing and deciding waits for the owner's word, with its cost said first.
- **Related:** `agents-4-what-it-remembers`, `agents-5-thinking-deciding-speaking`, `agents-7-shared-and-always-on`,
  `agents-8-a-companion-across-worlds`, `a-visitors-own-llm-speaks-for-cast`, `ai-keys-and-agents`,
  `ai-credits-subscription`, `worlds-declare-for-agents`; and the owner's standing word that every agent decision assumes big worlds full of players, NPCs and agents.
