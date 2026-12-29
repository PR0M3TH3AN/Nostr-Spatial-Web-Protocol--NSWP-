const { panel, editor, shot, settle, id, f, hand, root, view } = await import("./panel.ts");
if (process.env.PHONE) view([-40, 22, 70], [8, 4, -10]);
panel.show(); await settle();
const N = process.env.PHONE ? "phone-" : "";
editor.use([{ material: "meadow" }, { material: "talus", slope: [26, 90] }, { material: "granite", slope: [38, 90] }, { material: "snow", slope: [0, 50], height: [18000, 384000], heightFade: 1500, breakup: 35 }]); await settle(); await shot(N + "1");
hand(id("edge-bottom"), [0, 0, 400, 180], [100, 60], [[100, 80], [100, 101]]); await settle(); console.log(editor.layer.height); await shot(N + "2");
if (process.env.PHONE) { await shot(N + "3", 330); process.exit(0); }
id("layer2").click(); await settle(); hand(id("edge-left"), [0, 0, 360, 180], [152, 60], [[110, 80], [96, 101]]); await settle(); console.log(editor.layer.slope); await shot("3");
root().querySelectorAll(".swatch")[1].click(); await settle(); id("sandstone").click(); await settle(); await shot("4", 0);
id("add").click(); await shot("5"); root().querySelector(".back").click(); await settle();
// brush an area
id("area-new").click(); await settle(); console.log(editor.area, editor.brushing, f.blockout.regionSet);
id("layer3").click(); await settle(); id("eye3").click(); await settle(); id("layer0").click(); await settle(); root().querySelectorAll(".swatch")[3].click(); await settle(); id("desert").click(); await settle();
const s = structuredClone(f.blockout.state); (s.marks ??= []).push({ kind: "region", set: 1, softness: 40, radius: 14000, points: [[-38000, 14000, 0], [-14000, 24000, 0], [8000, 30000, 0], [30000, 34000, 0]] }); await f.change(s); editor.update(); await settle(); await shot("6");
process.exit(0);
