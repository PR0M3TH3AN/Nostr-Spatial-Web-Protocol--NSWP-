// Wrist and floating layouts share GPU textures but have distinct canvases.
// Swapping layouts forces both uploads even if their pixels were cached.
export function menuUploads() {
  let last: object | undefined;
  return {
    sheet: false, bar: false,
    begin(layout: object) {
      this.sheet = this.bar = last !== layout;
      last = layout;
    },
    painted(part: "sheet" | "bar") { this[part] = true; },
  };
}
