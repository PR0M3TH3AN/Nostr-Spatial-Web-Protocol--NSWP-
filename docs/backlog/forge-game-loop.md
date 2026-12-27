# Forge · Plan and play a game loop from the wrist

**Asked** by the owner, 27 December 2026

> And we need a way of planing or designing the game loop he talks about in our engine. This might involve our game director, NPC, Triggers (like volumes or buttons or other env triggers), we also need to think about how overworld maps might work. In-game logic like crafting progressions or menus, charactor stats or other in-game  logic might work in our engine.

The owner, the same day:

> keep in mind that not every game will need cross world maps, or crafting or character stats or progression stuff.

So every piece is a choice: a world without them shows, loads and saves nothing of them, and one world alone is a whole game.

**State** · design begun 2026-12-27, in the same session as the layers. [Signal Ridge](../plans/forge-open-world-review.html) illustrates a loop. Its story is an example. [Design and existing code](../plans/forge-open-world.md) separate reusable pieces from proposed work.

**Who** · Forge gameplay, Director, characters and VR editor. Kit owners generalize reusable [game UI](forge-game-ui-editor.md) actions and meters. BitBrowser keeps the visitor’s controls and Arch available.

## Done looks like

- [ ] In VR, point at a character, place, button or station. Connect an event, conditions and results on a short card. Show the route and the next reason to go somewhere. Use the same rules from desk, touch and agent tools.
- [ ] Test replies, entering and leaving a volume, pressing a switch, a weather change and a stat threshold. Show why a step is waiting. Give required NPC interactions a fallback. Keep chains bounded and avoid firing a level condition every frame.
- [ ] Define items, tools, recipes, requirements, station, quantities, output and later unlocks. A player, a world button and an allowed agent use the same checks. Prevent double spending or duplicate rewards. Never grant a kit Bag item through a menu layout.
- [ ] Link meters and menus to scoped stats. Rehearse with test inventory and time without changing published worlds, player saves or room state. Warn about a circular requirement or missing supply. Walk the route to test reachability.
- [ ] One loop ends by revealing a new use for a familiar place. Confirm the [protected world layers](forge-protected-layers.md) stay unchanged. Check on Quest 3S at 72 Hz before the [two-site trial](forge-campaign-map.md).
