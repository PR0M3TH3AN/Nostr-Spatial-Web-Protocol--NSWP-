# A BitAgents tab in every world's menu

**Asked by the owner, 2026-12-25,** from the Forge in a headset, with a picture of its menu: "why is there no bitportal agents
tab in the forge bitportal menu?" Asked before on 2026-12-23: "why the heck is bitagents required to only work in my home room?!"
and "directly integrate them into bitportal menus in any world".

## Where it stands (read in the code, 2026-12-25)

- A world's own menu in a headset has no BitAgents tab. It has one row, "BitAgents", among the rows under **Travel**
  (`packages/sdk/src/ui/agents-row.ts`). In BitBrowser it opens BitAgents over the world. In any other headset browser it
  leaves for the visitor's room and comes back.
- Nobody looks for their agents under Travel.
- The kit can already draw a tab the client lends (`ui/lend-tab.ts`, `ui/lent-tab.ts`). BitPortal doesn't lend it yet.

**Evening of 2026-12-25:** step 1 is live in the Forge since release 37 (PR 2557); every other world gets it with kit 0.184.0. Step 2 is drawn on paper; showing
the chats inside the Forge needs a yes of its own from the owner.

## What comes, in this order

1. **A tab called BitAgents in every world's menu,** right after Travel, in place of the row there. It opens BitAgents over the
   world where the browser can. Elsewhere it says before the press that it leads to the room and back. Kit 0.184.0; the Forge takes
   it with its next release after that.
2. **The chats themselves in that tab,** in the owner's own worlds, the Forge first: the threads, those that need a yes on top, one
   open thread, writing with the menu's keyboard, yes and no. BitAgents and BitPortal, right after switching between Claude and
   Codex. It has to work for a Forge that was opened by its own address, too, not only for one opened inside BitPortal.
3. **Other people's worlds:** the one choice in [bitagents-in-strangers-worlds](../plans/bitagents-in-strangers-worlds.md).

## Done when

In a Quest, in the Forge: open the menu, see BitAgents beside Travel, press it, read an answer, write one and send it, without
leaving the world or VR.
