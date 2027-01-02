import * as T from "three";

// These controls are local to the display. No change to a saved pane,
// the light it casts through a window or the physics of a body of water.
type Option = "wet" | "thick" | "fracture" | "caustics" | "reflection";
type Settings = Record<Option, boolean>;
const storageKey = "forge.waterGlass";
const settings: Settings = { wet:false, thick:false, fracture:false, caustics:false, reflection:true };
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
  for (const key of Object.keys(settings) as Option[]) if (typeof saved?.[key] === "boolean") settings[key] = saved[key];
} catch { /* Storage is optional. */ }

export const waterGlassOn = (key:Option) => settings[key];
export const paneReflection = { value: settings.reflection };
export const causticLens = { value: settings.caustics };
const film = { value:new T.Vector3(+settings.wet, +settings.thick, +settings.fracture) };
const panes = new Set<WeakRef<T.ShaderMaterial>>();

// Exactly two glass programs. Ordinary glass has no extra varyings, clock,
// reads or film math. The three options share one program when enabled.
function select(m:T.ShaderMaterial) {
  const enabled = settings.wet || settings.thick || settings.fracture;
  if (enabled === !!m.defines.FG_PANE_DETAIL) return;
  if (enabled) m.defines.FG_PANE_DETAIL = 1;
  else delete m.defines.FG_PANE_DETAIL;
  m.needsUpdate = true;
}

export function glassOptions(m:T.ShaderMaterial, clock:T.IUniform<number>) {
  const pane = new WeakRef(m);
  panes.add(pane);
  m.addEventListener("dispose", () => panes.delete(pane));
  m.uniforms.paneFilm = film;
  m.uniforms.paneTime = clock;
  select(m);
}

export function setWaterGlass(key:Option, on:boolean, save=true) {
  settings[key] = on;
  paneReflection.value = settings.reflection;
  causticLens.value = settings.caustics;
  film.value.set(+settings.wet, +settings.thick, +settings.fracture);
  for (const pane of panes) {
    const m = pane.deref();
    if (m) select(m);
    else panes.delete(pane);
  }
  if (!save) return;
  try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* This session only. */ }
}
