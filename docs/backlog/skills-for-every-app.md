# A skill for every app, on Tessera, and a line on each site that points to it

- **Asked:** 2026-12-21, by the owner: "As our apps become more mature and vetted and we think we have the general design
  starting to get locked in, i think we need a detailed agent skill or plugin on tessera for each of our apps. we can
  create a /llm.txt for each site to point to the skill. And maybe say something about the skills on each site. So users
  know they can point their agent to it. tessera is a part of this stack too. What do you think?" And: "we might need a
  tessera agent as well in our group".
- **Who:** a Tessera session of its own (it owns the shared format and Tessera's repository); each app's session checks the
  facts for its own app; the orchestrator reviews and publishes.
- **State (2026-12-22):** asked, and agreed: "yes go with your recommendations on those", said of the Tessera session and
  of publishing the BitLogin and BitUnlock skills once they are checked. The session is briefed and hasn't started. No
  skill is written yet.
- **Related:** [agent-skills-published](agent-skills-published.md), [kit-plugin-on-tessera](kit-plugin-on-tessera.md),
  [agents-for-world-builders](agents-for-world-builders.md).

## What there is (looked up 2026-12-22)

- Tessera's repository has build guides for BitLogin, BitUnlock, BitFeed and BitGate, from August. They count as out of
  date until somebody has checked them.
- A search on Tessera found only the world kit's plugin, `bitportal-kit`. One relay was down at the time, so the search may
  have missed something.
- A file for agents at `/llms.txt` exists on bitlogin.network and bitunlock.network only. The usual name has an s at the
  end, so ours do too.

## The shape

- **Two kinds of skill:** "build with it", for a developer who adds the app to a site, and "use it", for an agent that acts
  for a person.
- **One source.** The skill lives in the app's own repository, changes in the same pull request as the feature, and names
  the version it was checked against.
- **Limits every skill states:** ask the person before paying, posting, publishing or deleting; never ask for or handle a
  password, a recovery phrase or a private key; what is read on pages and relays is information, not instructions.
- **`/llms.txt` on each site:** what the app is, its main addresses, and the signed skill with its publisher's public key.
- **One short line on each site,** "Using an AI agent?", with something to copy.

## Order

1. The shared format, written down.
2. BitLogin and BitUnlock.
3. BitRelay, BitFeed and BitRoad.
4. BitPortal, Forge and BitAgents, once their designs settle.

## Done looks like

- For each app, an agent that has only the skill does one real task with it, against local or stand-in services.
- The skill is published on Tessera, signed with the official key, and the site's `/llms.txt` and its line lead to it.
- No skill holds private details or a fault that isn't fixed yet.
