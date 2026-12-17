import { textures, type Noise } from "./environment.js";
import type { Material } from "./material-library.js";

// Authoring shortcuts only. The finished world uses ordinary editable layers.
export function starterMaterials(): Material[] {
  const brick: Noise = [textures.indexOf("brick"), 100, 0, 50, 0, 0, 0];
  const boards: Noise = [textures.indexOf("planks"), 100, 0, 50, 0, 0, 0];
  return [
    {
      name: "Fired brick",
      layer: {
        color: 0xbab1a2,
        rough: 85,
        shine: 6,
        mix: 0,
        bump: 25,
        layers: [
          {
            noise: brick,
            ramp: [
              [0, 0xbab1a2],
              [32, 0x998c79],
              [54, 0x532d26],
              [76, 0x823e2c],
              [100, 0xbd6947],
            ],
            bump: [brick, 12, 82],
            blend: "Normal",
            opacity: 100,
          },
          {
            noise: [0, 64, 9, 77, 8, 0, 48],
            ramp: [
              [0, 0x573526],
              [100, 0xffe5c0],
            ],
            mask: [brick, 52, 18, 0],
            rough: [[4, 95, 36, 62, 14, 0, 13], 55, 95],
            blend: "Overlay",
            opacity: 39,
          },
        ],
      },
    },
    {
      name: "Oak boards",
      layer: {
        color: 0x86502c,
        mix: 0,
        bump: 22,
        rough: 49,
        shine: 28,
        reflect: 12,
        layers: [
          {
            noise: boards,
            ramp: [
              [0, 0x321b11],
              [25, 0x674022],
              [70, 0xb77842],
              [100, 0xeabf7e],
            ],
            bump: [boards, 28, 75],
            blend: "Normal",
            opacity: 100,
          },
          {
            noise: [7, 135, 13, 69, 7, 90, 25],
            ramp: [
              [0, 0x805b43],
              [100, 0xffe6c3],
            ],
            mask: [[4, 131, 37, 52, 16, 0, 18], 42, 58, 0],
            shine: [[2, 84, 82, 55, 7, 0, 20], 10, 55],
            blend: "Multiply",
            opacity: 62,
          },
        ],
      },
    },
    {
      name: "Brushed alloy",
      layer: {
        color: 0x909aa1,
        pattern: "strata",
        scale: 44,
        tint: 0xe0e5eb,
        rotate: 15,
        mix: 42,
        bump: 7,
        rough: 26,
        shine: 89,
        reflect: 72,
      },
    },
    {
      name: "Slate",
      layer: {
        color: 0x374148,
        pattern: "ridged",
        scale: 145,
        tint: 0xa1b4ba,
        mix: 61,
        bump: 46,
        warp: 38,
        octave: 35,
        rough: 76,
        shine: 21,
        reflect: 8,
      },
    },
  ];
}
