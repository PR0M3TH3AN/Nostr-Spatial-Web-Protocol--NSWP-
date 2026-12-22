# A game UI editor in the Forge: bars, a toolbar, menus, modular and shared

- **Asked:** 2026-12-15, by the owner: "Next once that is done I want astra to think about a UI/HUD editor in the forge
  worlds that can be enabled by the world owner. It should include toggles for health bar, stamina bar. Scrollable
  tool bar and maybe even an inventory system? And we could have an "other" bar for magic or some other thing. And
  within that tool we should also have customized menus. That can do various things like crafting, maps, inventory
  etc. These should all be modular and customized for the game by the world owner. And they should be easily saved,
  shared and mixed and matched with by other worlds and owners like we do for skills."
- **Who:** Astra (the Forge) designs it first. The kit (the NSWP builder) owns the pieces' format and what draws them,
  so any kit world can use them; the Forge is where a maker puts them together.
- **When:** after [forge-worlds-are-bitportal-worlds](forge-worlds-are-bitportal-worlds.md) is done. That item's "a
  world's own game UI waits for a Forge UI system" is this.
- **Related (2026-12-21):** [forge-place-on-the-player](forge-place-on-the-player.md): holsters, a backpack and wrist menus
  set by hand in VR, in Forge.
- **State (2026-12-15):** [Woodland Dive and the first editor](../forge-game-hud.md) are implemented locally. The standalone catalog, shared actor authority and device measurements remain open.

## Wanted

- **Switched on by the world's maker**, per world. Off by default: a world with none switched on is the plain
  BitPortal world.
- **Pieces, each a toggle:**
  - a health bar;
  - a stamina bar;
  - an "other" bar the maker names (magic, fuel, oxygen);
  - a scrollable toolbar;
  - an inventory.
- **Menus the maker makes**, for the game: crafting, a map, an inventory and others. Each does what that game needs.
- **Modular:** each bar, toolbar and menu is a piece the maker picks, arranges and sets up for their game.
- **Saved, shared and mixed:** a piece or a whole layout can be saved, published and taken up by other worlds and
  makers, as skills are ([agent-skills-published](agent-skills-published.md)): signed, by its maker, findable, and
  usable in any world that allows it.

## It must

- **Work in VR as at a desk and on a phone**: bars and the toolbar on the wrist or at the view's
  edge in a headset, menus on the kit's own panels, chosen by pointing and trigger, never by number keys.
- **Sit with the BitPortal HUD,** not replace it. The HUD's menu, sign-in and the way home stay where they are.
- **Be the kit's,** so the playground, COMBATRIG and every template world can use the same pieces.
- **Share its values with what already exists:**
  - health and what is carried go through a door ([state-carried-through-doors](state-carried-through-doors.md));
  - the inventory is the one in [things-to-pick-up-and-an-inventory](things-to-pick-up-and-an-inventory.md), not a
    second one;
  - the toolbar shows the visitor's items from their Bag.
- **Hold up in big worlds** full of players and agents. Agents can read and use the same bars and
  menus.

## For the design to settle

- The piece format: what a bar, a toolbar and a menu declare, and how a menu's actions are named so they are safe to
  share (data and named actions, never code from a stranger).
- Where pieces are published (Nostr events, Tessera as for skills) and how a world says which it allows.
- How a menu like crafting reads a world's own rules.
- What the maker sees in the Forge: placing, previewing at a desk and in the headset, saving and publishing.
