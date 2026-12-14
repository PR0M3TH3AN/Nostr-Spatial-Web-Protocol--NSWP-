# bitportal-kit: a plugin that teaches an agent to build on the kit

**Games** follow the game interface standard in NSWP `docs/world-owned-interface.md`. Direct and door visits share one UI and sign-in service. The desk summons and two-finger hold open game pause first. Only the Arch opens visitor UI. Restore the game on dismissal. Generic console examples below describe the default renderer. Report adapter gaps explicitly.

A bundle of skills for a coding agent (the [agent plugins](https://agent-plugins.org/) format, as Tessera publishes
them). It teaches; it carries no kit code. Asked for by the owner on 2026-12-01
(`docs/backlog/kit-plugin-on-tessera.md`).

This is version 0.153.0, cut for kit 0.153.0, from what is written down today.

In it: starting a world from the template, writing a scene, doors and announcing, checking at a desk, on a phone and
in a headset, keeping up with the kit, adding the kit to a site that already exists, and, new in 0.2.0, making an
item, a game with items, and controls in every way of playing. Since 2026-12-11 it has `port-a-game`, the one place to
start porting an existing game (the guide beside it is `docs/port-a-game.md`). The three new skills are written from the kit's guides
(`docs/making-an-item.md`, `docs/a-game-with-items.md`, `docs/controls-in-every-mode.md`), each of which a test holds
to the kit.

Not in it yet: agents, a world's HUD, looks, a world's own server and levels. `skills/bitportal-kit/SKILL.md` says so
to the agent.

Where the skills stop, because the kit does:

- A world's own code can't hear where an item's shot landed, give or take its supply, or have its own bodies fire;
  and a world made from the template has no scores or achievements (`docs/backlog/play-from-a-worlds-code.md`).

Making a key and signing a world or an item are the agent's when its person asked for the world or item to be made
ready, since none of them sends anything. Publishing, uploading and accepting terms are the human's: a skill stops
there, says what will be sent and where, and hands over the exact command. Items stay signed notes published to relays; they are not shared through Tessera.

An agent loads it from this folder: the plugin is `plugins/bitportal-kit/`, and each skill is a plain Markdown file under
`skills/` that an agent with no plugin loader can read as it is. Saving it to Tessera, even as a private draft, is signed with a key
and is the owner's word.

The gate holds every name a skill uses to the kit and the template (`npm run plugin:check`; a name used on purpose
though the kit hasn't it is written down in `names-not-kit.json`, with why). `npm run plugin:pack` writes it as
the one file a Tessera release carries (`release/plugin/bitportal-kit-<version>.tar.gz`, the same bytes from the same
files). At each release `npm run release:prepare` cuts it for
that kit: its version becomes the kit's, its words say "Cut for kit <version>", what changed in it is said under the
release's heading, and it is packed. Publishing it on Tessera is the owner's, after the sites are live: `release:all`
says the command and runs nothing. `.tesseraignore` keeps the gate's own list out of anything Tessera packs. Not yet
done: a trial where an agent with only this plugin builds a world
(`docs/backlog/kit-plugin-fresh-agent-trial.md`). The check holds names, not meaning: a skill that names only real
things can still teach them wrongly.
