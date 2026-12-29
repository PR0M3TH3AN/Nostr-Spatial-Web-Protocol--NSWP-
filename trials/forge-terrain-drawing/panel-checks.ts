const { panel, editor, shot, settle, id, f, hand, root } = await import("./panel.ts");
const ok = (a: any, b: any, m: string) => { const x = JSON.stringify(a), y = JSON.stringify(b); console.log(x === y ? "ok  " : "BAD ", m, x === y ? "" : x + " != " + y); };
panel.show(); await settle(); await shot("p1");
ok(f.saved, 0, "opening saves nothing");
editor.use([{ material: "meadow" }, { material: "talus", slope: [24, 90] }, { material: "granite", slope: [32, 90] }, { material: "snow", slope: [0, 50], height: [16000, 384000], heightFade: 1500, breakup: 35 }]); await settle(); id("layer2").click(); await shot("p2");
ok([editor.chosen, f.saved], [2, 1], "chosen granite");
// drag the left edge of the chart's frame from 32 to 45 degrees
const up = hand(id("edge-left"), [0, 0, 90, 40], [32, 20], [[40, 20], [45, 21]], true); await settle();
ok([editor.layer.slope, f.saved, f.blockout.state.paint.layers[2].slope], [[45, 90], 1, [32, 90]], "moving saves nothing yet");
ok(id("Slope-text0").value, "45", "the field follows"); up(); await settle();
ok([f.saved, f.blockout.state.paint.layers[2].slope], [2, [45, 90]], "letting go saves one step"); await shot("p3");
// snow line on the height track
id("layer3").click(); await settle(); const t = [...root().querySelectorAll(".track")][1]; hand(t, [0, 0, 400, 20], [260, 10], [[200, 10], [150, 10]]); await settle();
ok(f.saved, 3, "height drag"); console.log(editor.layer.height); await shot("p4");
// typed
id("Height-text0").value = "12,5"; id("Height-text0").dispatchEvent(new (globalThis as any).document.defaultView.Event("change")); await settle(); ok(editor.layer.height[0], 12500, "typed height");
id("Height-text0").value = ""; id("Height-text0").dispatchEvent(new (globalThis as any).document.defaultView.Event("change")); await settle(); ok(editor.layer.height, undefined, "cleared height");
// change material
root().querySelectorAll(".swatch")[1].click(); await settle(); await shot("p5"); id("slate").click(); await settle(); ok(editor.list[2].material, "slate", "changed");
// add
id("add").click(); await settle(); id("sand").click(); await settle(); ok([editor.list.length, editor.layer.material], [5, "sand"], "added"); console.log(JSON.stringify(editor.layer));
// reorder with the keyboard and by hand
id("grip4").dispatchEvent(new (globalThis as any).document.defaultView.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })); await settle(); ok(editor.list.map((l: any) => l.material), ["meadow", "talus", "slate", "sand", "snow"], "moved"); ok(editor.chosen, 3, "still sand");
// hide
id("eye4").click(); await settle(); ok(editor.list[4].off, true, "hidden"); id("eye4").click(); await settle(); ok(editor.list[4].off, undefined, "shown");
// cancelled touch
const s0 = f.saved; { const e = id("edge-left"); hand(e, [0, 0, 90, 40], [10, 20], [[30, 20]], true); e.dispatchEvent(new (globalThis as any).document.defaultView.PointerEvent("pointercancel", { pointerId: 1 })); } await settle(); ok(f.saved, s0, "a cancelled touch saves nothing");
// busy world
f.ready = false; editor.set({ breakup: 70 }); await settle(); ok([f.saved, editor.layer.breakup], [s0, 70], "waits while busy"); f.ready = true; editor.update(); await settle(); ok([f.saved, editor.layer.breakup], [s0 + 1, 70], "then saves");
{ const E = (globalThis as any).document.defaultView.Event, i = id("Ragged edges"), s1 = f.saved; const was = i.value; i.value = "33"; i.dispatchEvent(new E("input")); await settle(); ok(f.saved, s1, "ragged moves without saving"); i.value = was; i.dispatchEvent(new E("input")); i.dispatchEvent(new E("pointerup")); await settle(); ok(f.saved, s1, "back where it began saves nothing"); const j = id("Ragged edges"); j.value = "44"; j.dispatchEvent(new E("input")); j.dispatchEvent(new E("pointerup")); j.dispatchEvent(new E("change")); await settle(); ok([f.saved, editor.layer.breakup], [s1 + 1, 44], "one step for one slide"); }
// undo from outside
f.blockout.state = { ...f.blockout.state, paint: { ...f.blockout.state.paint, layers: undefined } }; editor.update(); await settle(); ok(editor.list.length, 3, "undo is followed");
process.exit(0);
