import { chrDraft, ChrStudio, type ChrCommand } from "./character-commands.js";
import type { Model, Part } from "./studio-model.js";

export const chrNames = ["villager", "child", "robot", "dog", "spider", "spirit"] as const;
export type ChrName = (typeof chrNames)[number];

// A travelling troupe of painted clockwork toys. Every piece fits the Studio bench.
export function chrExample(name: ChrName) {
  const model: Model = { version: 1, parts: [], next: 1 };
  const steps: ChrCommand[] = [{ do: "propose" }];
  const ink = "Iron",
    cream = "Porcelain",
    gold = "Brass",
    teal = "Enamel",
    light = "Amber";
  const add = (
    name: string,
    shape: Part["shape"],
    finish: Part["finish"],
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth = width,
  ) => {
    const part: Part = { id: model.next++, name, shape, finish, x, y, z, width, height, depth, yaw: 0 };
    model.parts.push(part);
    return part;
  };
  const ball = (label: string, f: Part["finish"], x: number, y: number, z: number, w: number, h = w, d = w) =>
    add(label, "Sphere", f, x, y, z, w, h, d);
  const band = (label: string, f: Part["finish"], x: number, y: number, z: number, w: number, h: number, d = w) =>
    add(label, "Cylinder", f, x, y, z, w, h, d);
  const eye = (x: number, y: number, z: number, w: number) => {
    ball("Eye", ink, x, y, z, w, w * 1.25, w * 0.75);
    ball("Eye light", cream, x - 2, y + 3, z + w * 0.3125, 4);
  };
  let scale = 1;
  if (name === "villager" || name === "child" || name === "robot") {
    const machine = name === "robot",
      small = name === "child";
    scale = machine ? 2.15 : small ? 1.72 : 2.35;
    const hip = machine ? 210 : small ? 250 : 340,
      arm = machine ? 180 : small ? 94 : 110;
    const shoulder = hip + (machine ? 193 : small ? 124 : 170);
    const head = shoulder + (machine ? 88 : small ? 86 : 92);
    const half = Math.round((hip - 32) / 4) * 2;
    for (const sign of [-1, 1]) {
      const x = sign * (machine ? 78 : 44),
        w = machine ? 102 : 64;
      band("Boot", ink, x, 12, 10, w + 12, 24, w + 46);
      ball("Toe", machine ? teal : gold, x, 32, 14, w + 10, 44, w + 32);
      add("Shin", machine ? "Cylinder" : "Capsule", machine ? gold : ink, x, 32 + half / 2, 0, w - 8, half + 12, w - 6);
      add("Thigh", "Capsule", machine ? ink : teal, x, hip - half / 2 - 5, 0, w, half + 10);
      ball("Knee", machine ? cream : ink, x, 32 + half, 7, w, 54, w);
      band("Spat", gold, x, 54, 0, w, 12);
      const sx = sign * arm;
      const span = small ? 80 : machine ? 112 : 122;
      add("Sleeve", "Capsule", small ? gold : teal, sx, shoulder - span / 2, 0, machine ? 98 : 62, span);
      ball("Epaulet", machine ? gold : teal, sx, shoulder - 10, 0, machine ? 112 : 65);
      add("Forearm", "Capsule", machine ? cream : ink, sx, shoulder - span * 1.5, 0, machine ? 82 : 46, span + 22);
      band("Cuff", gold, sx, shoulder - 2 * span + 16, 0, machine ? 88 : 54, 21);
      ball(
        "Mitten",
        machine ? ink : cream,
        sx,
        shoulder - 2 * span,
        0,
        machine ? 87 : 52,
        machine ? 100 : 62,
        machine ? 90 : 58,
      );
    }
    ball("Pelvis", ink, 0, hip, 0, machine ? 244 : 164, 86, machine ? 178 : 123);
    add(
      "Coat",
      "Capsule",
      small ? gold : teal,
      0,
      hip + Math.round((shoulder - hip) * 0.45),
      0,
      machine ? 302 : 177,
      shoulder - hip + 72,
      machine ? 212 : 144,
    );
    band("Belt", ink, 0, hip + 17, 0, machine ? 300 : 179, 26, machine ? 210 : 144);
    ball("Buckle", gold, 0, hip + 17, machine ? 107 : 74, 38, 28, 12);
    for (let i = 0; i < 3; i++)
      ball("Button", machine ? light : gold, 0, hip + 50 + i * (small ? 21 : 34), machine ? 106 : 72, 14);
    band("Collar", small ? teal : gold, 0, shoulder, 0, machine ? 202 : 150, 36, machine ? 159 : 125);
    if (machine) {
      add("Head", "Capsule", cream, 0, head, 0, 236, 155, 181);
      ball("Visor", ink, 0, head, 69, 207, 93, 73);
      for (const s of [-1, 1]) {
        ball("Eye", light, 48 * s, head, 101, 32, 43, 17);
        band("Ear", gold, 118 * s, head, 0, 34, 64, 57);
      }
      band("Head aerial", ink, 0, head + 96, 0, 10, 60);
      ball("Head beacon", light, 0, head + 132, 0, 35);
    } else {
      const w = small ? 192 : 158;
      ball("Hair", ink, 0, head + 19, -12, w + 12, 174, w + 8);
      ball("Head", cream, 0, head, 8, w, 165, w - 5);
      for (const s of [-1, 1]) {
        ball("Ear", cream, (s * w) / 2, head, 4, 30, 43, 24);
        eye(s * 32, head + 4, small ? 95 : 79, 16);
        ball("Cheek", gold, s * 48, head - 14, small ? 85 : 69, 22, 10, 8);
        if (small) ball("Hair bun", ink, s * 86, head + 56, -22, 73);
        else ball("Beard", cream, s * 20, head - 28, 84, 48, 21, 25);
      }
      ball("Nose", gold, 0, head - 9, small ? 101 : 87, 21, 19, 18);
      ball("Mouth", ink, 0, head - 36, small ? 88 : 80, 27, 8, 8);
      band("Hat brim", small ? teal : ink, 0, head + 48, 0, small ? 220 : 273, 14, small ? 218 : 245);
      add("Cap", "Shade", teal, 0, head + 80, 0, w + 40, 70);
      band("Hat ribbon", gold, 0, head + 63, 0, w + 25, 15);
      ball("Hat pin", light, 45, head + 68, small ? 84 : 68, 21);
    }
    if (name === "villager")
      steps.push(
        {
          do: "add",
          block: {
            kind: "hold",
            bone: "hand0",
            point: { x: -0.59, y: 1.47, z: 0.24 },
            axis: "x",
            strength: 1,
            phase: 0,
            tempo: 1,
            when: "greeting",
          },
        },
        {
          do: "add",
          block: { kind: "swing", bone: "elbow0", axis: "z", strength: 0.48, phase: 0, tempo: 2, when: "greeting" },
        },
      );
    else {
      steps.push({ do: "manner", name: small ? "hurried" : "careful" });
      steps.push(
        { do: "dial", name: "lift", value: small ? 1.25 : 2.15 },
        { do: "dial", name: "sway", value: small ? 1.1 : 0.45 },
      );
      if (small)
        steps.push({
          do: "add",
          block: { kind: "bounce", bone: "chest", axis: "y", strength: 0.21, tempo: 2, phase: 0.22, when: "moving" },
        });
    }
  } else if (name === "dog") {
    scale = 1.35;
    for (const s of [-1, 1]) {
      for (const z of [-137, 137]) {
        const x = s * 73;
        band("Paw", ink, x, 12, z, 59, 24, 88);
        ball("Toe", cream, x, 26, z + 5, 60, 35, 76);
        add("Shin", "Capsule", cream, x, 91, z, 51, 144);
        add("Thigh", "Capsule", z < 0 ? gold : ink, x, 199, z, 73, 142, 92);
      }
      ball("Ear", ink, s * 90, 340, 212, 59, 156, 112);
      eye(s * 41, 371, 293, 16);
      ball("Brow", cream, s * 44, 394, 285, 42, 19, 23);
      ball("Muzzle", cream, s * 24, 326, 302, 86, 68, 93);
    }
    ball("Body", gold, 0, 273, 0, 213, 196, 454);
    ball("Bib", cream, 0, 274, 154, 200, 204, 163);
    band("Collar", teal, 0, 325, 183, 206, 36, 172);
    ball("Tag", gold, 0, 292, 253, 35, 44, 12);
    ball("Head", gold, 0, 359, 207, 206, 188, 197);
    ball("Nose", ink, 0, 348, 343, 57, 33, 32);
    ball("Mouth", ink, 0, 301, 318, 55, 17, 19);
    ball("Tail", gold, 0, 298, -256, 52, 62, 192);
    ball("Tail tip", cream, 0, 308, -337, 57, 60, 92);
    steps.push({
      do: "add",
      block: { kind: "swing", bone: "tail", axis: "y", strength: 0.72, tempo: 2, phase: 0.1, when: "always" },
    });
  } else if (name === "spider") {
    scale = 1.65;
    for (let row = 0; row < 4; row++) {
      const z = 135 - 90 * row;
      for (const s of [-1, 1]) {
        // Sloping plates made by shifting opposite faces of a Studio box.
        const plate = (label: string, x: number, y: number, w: number, h: number, offset: number) => {
          const p = add(label, "Box", label === "Shin" ? teal : gold, x * s, y, z, w, h, 32);
          p.edits = [
            ["Face", 2, s * offset, 0, 0],
            ["Face", 3, -s * offset, 0, 0],
          ];
        };
        band("Foot", ink, 278 * s, 10, z, 33, 20, 42);
        plate("Shin", 245, 112, 28, 204, -1179);
        plate("Thigh", 152, 177, 42, 74, 1429);
        ball("Knee", gold, 212 * s, 214, z, 49);
      }
      steps.push(
        {
          do: "move",
          bone: "hip" + row * 2,
          mirror: true,
          at: { x: -0.092 * scale, y: 0.14 * scale, z: z * 0.001 * scale },
        },
        {
          do: "move",
          bone: "knee" + row * 2,
          mirror: true,
          at: { x: -0.212 * scale, y: 0.214 * scale, z: z * 0.001 * scale },
        },
      );
    }
    ball("Body", teal, 0, 148, -62, 260, 220, 338);
    ball("Head", ink, 0, 140, 126, 219, 167, 171);
    for (const s of [-1, 1]) {
      ball("Eye", light, 39 * s, 163, 202, 53);
      ball("Eye", light, 82 * s, 154, 178, 28);
      ball("Cheek", gold, 47 * s, 104, 189, 43, 61, 39);
      for (let i = 0; i < 3; i++) ball("Pearl", cream, 63 * s, 236, -117 + i * 58, 26);
    }
  } else {
    scale = 1.45;
    ball("Head", light, 0, 241, 0, 225, 281, 225);
    for (const s of [-1, 1]) {
      eye(42 * s, 253, 104, 16);
      ball("Ear", cream, 137 * s, 247, -12, 99, 62, 59);
      ball("Ear", gold, 157 * s, 258, -12, 111, 37, 39);
    }
    ball("Mouth", ink, 0, 215, 109, 23, 13, 12);
    for (const y of [121, 361]) {
      band("Head rim", teal, 0, y, 0, 243, 28);
      band("Head gilt", gold, 0, y + 12, 0, 250, 8);
    }
    add("Head roof", "Shade", teal, 0, 412, 0, 301, 74);
    band("Crown", gold, 0, 453, 0, 142, 11);
    add("Crown loop", "Ring", gold, 0, 501, 0, 101, 112, 8);
    ball("Head drop", gold, 0, 77, 0, 63, 87);
    ball("Head spark", light, 0, 18, 0, 29);
    steps.push({
      do: "add",
      block: { kind: "swing", bone: "head", axis: "z", strength: 0.11, tempo: 0.65, phase: 0, when: "always" },
    });
  }
  const studio = new ChrStudio(chrDraft(model, scale));
  const result = studio.run(steps);
  if (!result.ok) throw Error(name + " — " + result.error);
  studio.current.example = name;
  return studio.current;
}
