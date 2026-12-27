// Sibling shadow roots share one desktop frame. The top bar may grow when
// the browser reserves space for its horizontal scrollbar.
export const desktop = "(min-width:941px)";
export const frame = `
  :host{--edge:12px;--rail:132px;--side:clamp(232px,21vw,310px);
    --below:calc(var(--edge) + var(--top-height,46px) + var(--edge));
    --beside:calc(var(--edge) + var(--rail) + var(--edge))}
`;
export const panelLayout = `
  @media ${desktop}{
    ${frame}
    :host{box-sizing:border-box;top:var(--below);right:var(--edge);width:var(--side);
      max-height:calc(100dvh - var(--below) - 120px)}
    :host([data-expanded]){inset:var(--below) var(--edge) calc(var(--edge) + var(--notice-space,0px)) var(--beside);
      width:auto;height:auto;max-width:none;max-height:none;margin:0;
      border-radius:10px;background:#202020;box-shadow:0 3px 10px #0002}
  }
`;
