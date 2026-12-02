# bitportal-kit: a plugin that teaches an agent to build on the kit

A bundle of skills for a coding agent (the [agent plugins](https://agent-plugins.org/) format, as Tessera publishes
them). It teaches; it carries no kit code. Asked for by the owner on 2026-12-01
(`docs/backlog/kit-plugin-on-tessera.md`).

This is the first cut, written for kit 0.110.0, from what is written down today: starting a world from the template,
writing a scene, doors and announcing, checking at a desk, on a phone and in a headset, keeping up with the kit, and
adding the kit to a site that already exists. Items, games, controls, agents, a world's HUD, looks, a world's own
server and levels are not in it yet; `skills/bitportal-kit/SKILL.md` says so to the agent.

Every signing, publishing, key-making and uploading step is the human's: a skill stops there and hands over the exact
command.

It is not published anywhere. Saving it to Tessera, even as a private draft, is signed with a key and is the owner's
word.

Not yet done: a check in the gate that every command and name a skill uses still exists
(`docs/backlog/kit-plugin-cut-with-each-release.md`), and a trial where an agent with only this plugin builds a world
(`docs/backlog/kit-plugin-fresh-agent-trial.md`). Until then, a change to the template's scripts or its `AGENTS.md`
can leave a skill wrong.
