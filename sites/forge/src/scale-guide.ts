import * as T from "three";

// One unit per metre. The arrows and the person share the model transform.
// In plan view only, turn the person to face the viewer so its height remains legible.
export function scaleGuide() {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const black = 0x101114;
  const up = new T.Vector3(0, 1, 0);
  function rings(color: number, x: number, z: number, profile: number[][], axis = up) {
    const rotation = new T.Quaternion().setFromUnitVectors(up, axis);
    const c = new T.Color(color);
    const n = 10,
      start = positions.length / 3;
    for (const [y, width, depth, offset = 0, lean = 0] of profile) {
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n;
        const v = new T.Vector3(width * Math.cos(a) + offset, y, depth * Math.sin(a) + lean).applyQuaternion(rotation);
        positions.push(v.x + x, v.y, v.z + z);
        colors.push(c.r, c.g, c.b);
        const j = positions.length / 3 - 1,
          k = i === n - 1 ? j - n + 1 : j + 1;
        if (j >= start + n) indices.push(j - n, j, k, k, k - n, j - n);
      }
    }
  }
  rings(0xe9dfc7, 0, 0, [
    [-0.06, 0, 0],
    [-0.06, 0.49, 0.49],
    [0, 0.47, 0.47],
    [0, 0, 0],
  ]);
  rings(black, 0, 0, [
    [0.79, 0, 0],
    [0.85, 0.16, 0.114],
    [0.99, 0.146, 0.1],
    [1.27, 0.194, 0.117],
    [1.43, 0.206, 0.107],
    [1.49, 0.132, 0.09],
    [1.52, 0.065, 0.062],
    [1.59, 0.062, 0.06],
    [1.59, 0, 0],
  ]);
  rings(black, 0, 0, [
    [1.55, 0, 0],
    [1.57, 0.063, 0.078, 0, 0.03],
    [1.67, 0.093, 0.111],
    [1.74, 0.084, 0.096],
    [1.788, 0.048, 0.06],
    [1.8, 0, 0],
  ]);
  for (const side of [-1, 1]) {
    rings(black, 0.106 * side, 0, [
      [0, 0, 0],
      [0, 0.063, 0.125, 0, 0.055],
      [0.073, 0.063, 0.12, 0, 0.05],
      [0.13, 0.04, 0.049],
      [0.29, 0.062, 0.067],
      [0.5, 0.059, 0.065, 0, 0.016],
      [0.77, 0.086, 0.094, -0.022 * side],
      [0.93, 0.084, 0.094, -0.026 * side],
      [0.94, 0, 0],
    ]);
    rings(black, 0.206 * side, 0, [
      [0.77, 0, 0, 0.08 * side],
      [0.8, 0.032, 0.044, 0.082 * side],
      [0.918, 0.034, 0.049, 0.09 * side],
      [1.07, 0.047, 0.052, 0.071 * side],
      [1.175, 0.044, 0.05, 0.045 * side, -0.028],
      [1.36, 0.062, 0.063],
      [1.435, 0.05, 0.056, -0.015 * side],
      [1.461, 0, 0, -0.033 * side],
    ]);
  }
  function mesh() {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    const part = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: T.DoubleSide }),
    );
    positions.length = colors.length = indices.length = 0;
    part.raycast = () => {};
    return part;
  }
  const figure = mesh();
  figure.name = "scale-person";
  const axes = [
    ["X", 0xff5456, new T.Vector3(1, 0, 0)],
    ["Z", 0x479aff, new T.Vector3(0, 0, 1)],
    ["Y", 0x43d486, up],
  ] as const;
  let planarCount = 0;
  for (const [name, color, axis] of axes) {
    if (name === "Y") planarCount = indices.length;
    rings(
      color,
      1.6,
      0,
      [
        [0, 0.055, 0.055],
        [2.12, 0.055, 0.055],
        [2.12, 0.17, 0.17],
        [2.52, 0, 0],
      ],
      axis,
    );
  }
  const arrows = mesh();
  const guide = new T.Group();
  guide.add(figure, arrows);
  function faceCamera(plan: boolean, camera: T.Quaternion) {
    if (plan) figure.quaternion.copy(guide.parent!.quaternion).invert().multiply(camera);
    else figure.quaternion.identity();
  }
  guide.name = "forge-scale-guide";
  guide.raycast = () => {};
  // Rasterize labels once. Billboards keep the letters upright in both eyes.
  function badge(text: string, ink: number, at: T.Vector3, size: number) {
    const canvas = document.createElement("canvas");
    const wide = text.length > 1;
    canvas.width = wide ? 256 : 96;
    canvas.height = 96;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#16201f";
    g.beginPath();
    g.roundRect(2, 2, canvas.width - 4, 92, 46);
    g.fill();
    g.fillStyle = "#" + ink.toString(16).padStart(6, "0");
    g.font = "bold 64px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, canvas.width / 2, 50);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const label = new T.Sprite(new T.SpriteMaterial({ map, toneMapped: false, fog: false, depthWrite: false }));
    label.scale.set((size * canvas.width) / 96, size, 1);
    label.position.copy(at);
    label.raycast = () => {};
    guide.add(label);
    return label;
  }
  const height = badge("1.8 m", 0xfff3d8, new T.Vector3(-1.6, 2.9, -1.8), 1.25);
  const labels = axes.map(([name, color, axis]) =>
    badge(
      name,
      color,
      axis
        .clone()
        .multiplyScalar(3.13)
        .add(new T.Vector3(1.6, 0, 0)),
      1.08,
    ),
  );
  return Object.assign(guide, {
    orient(plan: boolean, camera: T.Quaternion) {
      faceCamera(plan, camera);
      // Viewed down Y, perspective projects the tip over the person. Mark the hub instead.
      arrows.geometry.setDrawRange(0, plan ? planarCount : Infinity);
      labels[2]!.position.y = plan ? 0.09 : 3.13;
      if (plan) height.position.set(-1.2, 2.9, 0).applyQuaternion(figure.quaternion);
      else height.position.set(-1.6, 2.9, -1.8);
    },
  });
}
