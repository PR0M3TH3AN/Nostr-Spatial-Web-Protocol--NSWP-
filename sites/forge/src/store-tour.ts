import type { Object3D } from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { Furniture } from "./furniture-models.js";
import type { exhibit } from "./store-tour-view.js";

type Display = ReturnType<typeof exhibit>;
type Host = {
  /** Lit floor marker, metres, local +Z facing the visitor. */
  anchor: Object3D;
  refresh(): void;
  say(message: string): void;
  section?: string;
};

// Only the host owns the tour menu, camera and world. Creating the action
// needs neither Studio nor the catalogue. Closing also cancels a late import.
export function furnitureGallery(host: Host) {
  let current: Display | undefined;
  let generation = 0, busy = false, disposed = false;
  const section = host.section ?? "my-worlds";
  const active = () => busy || !!current;

  async function open(id: Furniture = "bar") {
    if (disposed || current?.id === id && !busy) return;
    const ticket = ++generation;
    busy = true;
    host.refresh();
    try {
      const { exhibit } = await import("./store-tour-view.js");
      if (ticket !== generation) return;
      const next = exhibit(id);
      current?.dispose();
      current = next;
      host.anchor.add(next.group);
    } catch {
      if (ticket === generation) host.say("Couldn’t show that model. Try again.");
    } finally {
      if (ticket === generation) {
        busy = false;
        host.refresh();
      }
    }
  }

  function close() {
    if (!active()) return;
    generation++;
    busy = false;
    current?.dispose();
    current = undefined;
    host.refresh();
  }

  const action: UiAction = {
    id: "tour-furniture", label: "Furniture gallery", detail: "Pub, cabin, bunker and village",
    section, careful: false, hidden: () => disposed || active(), act: () => open(),
  };
  const controls: UiAction[] = [
    { id: "piece", kind: "line", label: () => busy ? "Opening…" : current?.caption ?? "", act() {} },
    { id: "previous", label: "Previous piece", act: () => current && open(current.previous) },
    { id: "next", label: "Next piece", act: () => current && open(current.next) },
    { id: "turn", label: "Turn a quarter", act: () => { if (current) current.group.rotation.y += Math.PI / 2; } },
    { id: "collection", label: () => "See " + (current?.nextCollection.title ?? "more"),
      act: () => current && open(current.nextCollection.first) },
    { id: "close", label: "Back to tour", act: close },
  ];
  const buttons: UiAction[] = controls.map(row => ({
    ...row, id: action.id + "-" + row.id, section, careful: false,
    hidden: () => disposed || !active() || (busy && row.id !== "close" && row.id !== "piece"),
  }));
  return {
    action, actions: [action, ...buttons], open, close,
    get active() { return active(); },
    get current() { return current?.id; },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (active()) close();
      else host.refresh();
    },
  };
}
