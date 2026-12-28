# Building a game HUD in Forge

## Try Woodland Dive

Open **My Worlds → Woodland Dive · Game HUD example**. This makes a playable copy of Woodland with a deeper pond and two editable signs. Walk straight into the pond to see Oxygen. The tank lasts 40 seconds underwater. Stamina responds to walking. Surface and return to the air station near the starting point. Use the sign or choose **Refill air** and confirm the recipe. A refill costs one of three local filters. A full tank, being underwater or standing more than three metres from the sign prevents the exchange. Open **Field journal** for the station map and supplies. Near the station, select **Talk to Mira** or point at her and use the interaction control. After a refill choose **Show the ridge trail**. This activates Director channel 2 and adds **Toggle trail marker** to the journal.

Choose **Edit** or press F2 to return to building. The editor URL `/?example=woodland-dive` starts in Edit. Existing Woodland and previously signed posts keep their own content. A playtest starts a fresh local expedition. Health in this example shows exposure after the tank empties and recovers at the surface. Reaching zero has no death or respawn consequence. No real Bag item is consumed.

## Find the controls

In Woodland Dive use **L** for Field journal, **C** for Refill air, **I** for Inventory, **N** for Map and **B** for Bag items. The first nine eligible items use **1–9** when the game has the item bar and the kit hotbar does not own those keys. These shortcuts follow the HUD roles. **My controls** lists the authored page names. Changing the world interaction binding changes switches and signs separately. Typing, the editor and open menus suppress game shortcuts.

On phones, tap a page or quick item. In VR, raise your palm, open **Game** and point and trigger on the page or item. The wrist readout gives directions and shows meters. It is not a second set of targets. Use **Inventory** for more items and review requests.

## Connect the HUD to game events

Open **Game HUD → Director rules** and add an event, choose an output channel and match it to a HUD piece with signal visibility. A second rule can switch the same channel off. Use **Last play** after Explore to see which event fired and why a condition or device failed. See [Director rules](../sites/forge/effects.md#director-rules) for the Pump House alarm and the Woodland Dive refill and trail examples.

## Make a layout

1. Open **HUD** on the toolbar, or the **Game HUD** tab in the Forge inspector. On a headset, raise a palm and use the Forge tile to open the editor. Start with one piece or apply the Woodland layout to an empty layout.
2. Choose Health, Stamina or Custom meter. Change the label, size, colour, segments, warning threshold, position and visibility. Drag a meter between corners on a flat screen. A focused meter also moves with Enter. In VR, cycle Position and turn on Wrist preview, then close the console and raise your palm. VR groups the visible meters on the wrist.
3. Adjust the sample value and switch between surface and underwater. Test the refill cost in the Crafting inspector. Sample values, visibility and filters are separate from play.
4. Add Inventory and Item bar for the Bag items this room permits. The inventory has five items per page. The item bar shows one quick item on compact screens or up to three on larger displays. Open the remaining items with the page button. Selecting an item delegates to the kit. The Bag retains its own eligibility checks and confirmations. World authors cannot grant a possession by importing a layout.
5. Add a Map for a north-up sketch of painted woodland and water and a list of air stations. Press the map tile for 1×, 2× or 4×. It follows your position and draws no other participants.
6. Add a Menu and edit up to eight rows. A row can open the inventory or map, request an air refill or toggle a Director channel. Add the destination pieces to use their pages. Match channels to the world's existing signs, volumes and effects. A channel can also show or hide a piece, or drive the Custom meter as a two-state gauge.
7. For a dive, enable the separate diving rule, add a pond deep enough to submerge a visitor, and put a Start sign on the station channel at the shore. The sign is usable even without the HUD. The custom meter can show oxygen, filters or a signal. Forge uses kit health when supplied, otherwise diving provides an exposure meter. Without either provider, Health stays hidden during play.
8. Use **Explore on foot** to playtest. Open the arch for BitPortal. It hides the HUD and takes input. Closing the console returns you to the world. Menus do not stop the simulation.

## One action across devices

Choose **World Settings → Use controls**. In Explore or a published level, USER_ACTION means use the reachable control you are aiming at. A sign with a push button, a valve and a gate already accept this action. Match their signal to one or more receivers. For example, the Pump House wheel, switch and gate operate channel 1. Proximity triggers and Director events can operate the same channel without emulating a button.

| Surface | Author choice | Player feedback |
| --- | --- | --- |
| Desktop | E, F or both. Direct clicks remain available. | The prompt pairs the chosen binding with the current verb. Repeats and typing in text fields are ignored. |
| Headset | Trigger alone by default, or add A on the right controller. | Point at a nearby control. The raised cap highlights under A targeting. Choosing A reserves it during play and leaves X for jump. |
| Touch | Use, Interact or Tap | The button appears in reach and follows the current target. The panel itself remains tappable. |

**HUD → Use controls** changes the shared touch label and prompt placement. Use **Use prompt** on the wrist. Placement applies to flat screens. Test in Explore with your other meters visible. The prompt is a world interaction, available even in a world with no other HUD pieces. The optional studio.inputs object travels in world edits, saves and releases. Reusing a HUD layout alone leaves bindings untouched. Older worlds retain E and F, direct touch, click and trigger.

This first adapter has one built-in action. For the next version, let a designer declare an action with a name, verb, availability condition and press or hold behavior. Let a receiver select that action and an output signal. Resolve device conflicts before save, allow local accessibility overrides, and give the HUD a reference to the action for its glyph and enabled state. The HUD should request the same checked operation as a controller. Keep room authority, range, permission and inventory checks on that operation. Never execute a binding as code.

## Save and reuse

Undo and redo include layout changes. **My Worlds** saves the interface with the recipe. Publishing a world through the existing confirmation flow includes its layout. From a verified community listing choose **Review game HUD** to review that snapshot without loading its landscape. Review the sources and target channels before choosing **Merge** or **Replace**. Merge replaces matching piece types. No remote layout auto-updates. The destination retains its own rules, signs, visitor permissions and item policy.

**Keep layout on device** saves a reusable copy in the current account's browser storage. Inside one piece it saves just that piece. **Review saved layout** recalls the latest copy. Guests share this browser's guest slot. This convenience copy is local, unencrypted and separate from account world saves. On a flat screen, Copy and Review pasted layout also accept plain layout JSON. Pasting is hidden on the headset because the wrist keyboard has a shorter input limit.

## Kit integration and limits

`nswp-sdk/ui` supplies the closed `game-layout/1` decoder, piece defaults and visibility and reading helpers. `nswp-sdk/three` supplies the presentation. A host passes a viewer-specific `GameView`, approved buttons and its XR arm anchor. Keep handlers in trusted world code. Load a fresh presentation on layout changes and call `destroy()` on exit. A minimal host can use one meter and one local action.

```ts
import { decodeGameLayout, gamePiece, type GameView } from "nswp-sdk/ui";
import { createGameHud } from "nswp-sdk/three";

export function example(read: GameView["read"], openMap: () => void) {
  const layout = decodeGameLayout({schema:"game-layout/1", pieces:[gamePiece("health"), gamePiece("map")]});
  const hud = createGameHud(layout);
  const buttons = [{id:"map", label:"Map", press:openMap}];
  const view = {diving:false, signal:()=>false, read};
  return {
    update(covered:boolean) {
      if (covered) hud.hide();
      else hud.update(view,buttons,false);
    },
    dispose: hud.destroy
  };
}
```

The kit's own notes stand above the game's buttons along the foot of the view: the HUD says where they are, and there is nothing to pass on. A page that places the notes itself with `!important` takes that away again.

Forge registers its wrist actions in the world menu and binds the same approved actions to its flat strip. It samples presentation at most eight times a second apart from explicit changes. A visible wrist uses one 448 × 248 texture, with uploads only when readings or guidance change. No layout means no HUD surface. Measure on Quest 3S with the wrist down, raised, changing and in the map. A 72 Hz frame has 13.89 ms for the whole game.

Recipes can be public. Never write private roles, hidden clues, active inventory or credential material in labels or signals. Layouts carry presentation and local action bindings. Playtest state stays with the actor and resets between sessions. The current example does not implement authoritative multiplayer round state, remote agent actions, general crafting, cross-door health or an independent Tessera package format. Those need separate admission, versioning and recovery work. The design and future acceptance checks are in [the plan](plans/forge-game-ui-editor.md).
