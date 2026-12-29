import { chrCycle } from "./character-gait.js";
import { chrSkinProbe } from "./character-probe.js";
import * as T from "three";
import type { WorldHandle, WorldKit } from "../../shared/world.js";
import { ChrStudio } from "./character-commands.js";
import { ChrCast } from "./character-cast.js";
import { chrPanel } from "./character-panel.js";
import { chrResidents, chrYard } from "./character-yard.js";
import { chrNames, chrExample, type ChrName } from "./character-examples.js";
import { chrSun } from "./character-place.js";
import { ChrPictures, chrEye } from "./character-preview.js";

function chrBenchmark(count: number) {
  if (![1, 8, 24].includes(count)) throw Error("Use 1, 8 or 24 characters.");
  const cast = new ChrCast(count),
    samples: number[] = [];
  try {
    let draws = 0,
      triangles = 0;
    for (let i = 0; i < 900; i++) {
      const before = performance.now();
      cast.frame(chrEye);
      const elapsed = performance.now() - before;
      if (i >= 100) samples.push(elapsed);
      draws = Math.max(draws, cast.batch.draws);
      triangles = Math.max(triangles, cast.batch.triangles);
    }
    samples.sort((a, b) => a - b);
    return {
      count,
      meanMs: samples.reduce((a, b) => a + b, 0) / samples.length,
      medianMs: samples[400],
      p95Ms: samples[759],
      maxMs: samples[799],
      draws,
      triangles,
      textureSlots: 1 + cast.batch.skins.length,
      skinned: cast.batch.skins.length,
      basis:
        "800 individual 72 Hz page updates including matrices. Browser timer resolution applies. Peak character geometry for one view. No GPU timing.",
    };
  } finally {
    cast.dispose();
  }
}

export function chrStage(kit: WorldKit): WorldHandle {
  const panel = chrPanel(kit),
    place = chrYard(),
    sun = chrSun(8.5);
  const renderer = kit.drawnWith?.renderer;
  if (renderer) renderer.shadowMap.enabled = true;
  panel.people[0].head.z = 4;
  chrResidents(panel.company, panel.people);
  const environment = kit.scene.getObjectByName("environment");
  if (environment) environment.visible = false;
  kit.scene.background = new T.Color(0xd9e3e5);
  for (const child of kit.scene.children)
    if (child instanceof T.HemisphereLight) {
      child.groundColor.setHex(0xba9988);
      child.intensity = 1.9;
    }
  kit.scene.add(sun, place.mesh);
  kit.scene.fog = new T.Fog(0xd9e3e5, 8, 26);
  let pictures: ChrPictures | undefined;
  if (navigator.webdriver && kit.drawnWith) {
    const renderer = kit.drawnWith.renderer;
    Object.assign(window, {
      __chrTrial: {
        names: chrNames,
        cycle: () => chrCycle(),
        skin: () => chrSkinProbe(renderer),
        open: () => panel.open(),
        state: () => panel.company.members.map((m) => ({ id: m.id, mode: m.mode, name: m.name })),
        cost: chrBenchmark,
        visible(on: boolean) {
          panel.visible(on);
        },
        lever() {
          return (pictures ??= new ChrPictures(renderer)).lever(chrExample("villager"));
        },
        stride(name: ChrName, center: number, off: boolean) {
          if (!chrNames.includes(name)) throw Error("Choose a character.");
          const camera = (pictures ??= new ChrPictures(renderer));
          const studio = new ChrStudio(chrExample(name), (draft, moments) => camera.stride(draft, moments, center, off));
          const answer = studio.run([{ do: "try", moments: off ? [0] : [0, 0.25, 0.5, 0.75] }]);
          if (!answer.ok) throw Error(answer.error);
          return answer.preview;
        },
      },
    });
  }
  addEventListener("pagehide", (e) => {
    if (e.persisted) return;
    pictures?.dispose();
    sun.shadow.dispose();
    place.dispose();
    sun.removeFromParent();
    Reflect.deleteProperty(window, "__chrTrial");
  });
  return {
    freeCursor: () => panel.opened,
    canStand: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 5.7,
    update(_, dt) {
      panel.update(dt);
    },
  };
}
