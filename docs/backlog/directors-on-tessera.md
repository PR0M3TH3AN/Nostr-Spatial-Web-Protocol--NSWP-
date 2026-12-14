# Directors published and installed like skills

- **Asked:** 2026-12-11. The owner shared an outside review of the whole project (Astra 6.3, read-only: it walked the live site as a guest, Cyberspace and the Observatory, and read the repositories) and asked: "Can we address some of the issues and concerns it brought up?"
  The owner, in the same conversation: "Im also pretty excited about the portable items and agent skills as well
  as our concept for the director system."
- **The idea (the review's, after reading nswp-agents' World Director and skill library):** a Director (village life,
  a mystery, a wildlife ecosystem, a festival) published through Tessera like a skill, saying which world
  capabilities, agent skills and items it needs, so a world that has them becomes a different experience by loading
  it. People who make things, people who make behaviours, people who make experiences. With it, the companion that
  travels with you (`agents-8-a-companion-across-worlds`).
- **The owner, the same night, after reading the idea:** "Portable an publishable directors is also a really cool
  idea".
- **Who:** nswp-agents, when it is taken up.
- **State:** designed (2026-12-11): nswp-agents PR 168, `docs/plans/portable-directors.md`, merged by the orchestrator.
  A Director is a Tessera plugin of data only (no code runs; only the world's own calls, with bounded arguments); its
  needs are read from the file and checked against what a world offers ("offers 9 of 10; missing: …"); one shared
  vocabulary with the skills (contract 1.1); several Directors run in the world's order; the world's maker chooses,
  and a home's owner at home; per area by default; about half a microsecond for an event no rule waits for, up to
  0.2 ms when a rule teaches 1,000 agents. The first proof, when built: the café's grudge Director loaded by address
  in the café and in a fresh template world. Asked of the same session: how a Director still remembers a visitor
  through the world's own calls and save (the plan's "no per-visitor memory"). Earlier: briefed, design only. After the orchestrator's account of what exists and what is missing
  (a shared vocabulary, a declared needs list, several at once, who chooses), the owner: "Yes, design it". The NSWP-Agents
  session writes `docs/plans/portable-directors.md` in nswp-agents: the file format beside the declared skill format,
  data only; what a Director needs and how a world checks the fit; a small common vocabulary of events and calls
  (with `worlds-declare-for-agents`); several at once; who chooses (the world's maker, a visitor in their own home);
  scale; and the first proof, one playground Director published through Tessera and loaded by two different worlds.
  No code, and behind the sign-in work.
