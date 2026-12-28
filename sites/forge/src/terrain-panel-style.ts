import type { Paint } from "./catalog.js";
import { frame } from "./panel-layout.js";
import { lookOf, toHex, type GroundLayer } from "./terrain-rules.js";

/** The colour a layer begins with, before the grain darkens it, for the colour field. */
export const hue = (p: Paint, l: GroundLayer) => toHex(lookOf(p, l).rgb);

/** Docked beside the land on a wide screen, and a sheet over its lower half on a phone. */
export const terrainStyle = (wide: string) => `
 :host{position:fixed;z-index:12;left:0;right:0;bottom:0;height:56vh;height:56dvh;display:flex;flex-direction:column;box-sizing:border-box;
   background:#202020;color:#eee;border-top:1px solid #494949;border-radius:16px 16px 0 0;box-shadow:0 -6px 24px #0005;
   font:500 13px/1.4 system-ui,sans-serif;text-align:left;user-select:none;-webkit-user-select:none;pointer-events:auto;overflow:hidden}
 :host([hidden]),[hidden]{display:none!important}
 *{box-sizing:border-box}
 header{display:flex;align-items:center;gap:8px;padding:10px 16px;flex:none}
 header strong{flex:1;font-size:15px;font-weight:620}
 main{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#555 transparent;padding:4px 16px 20px}
 button,input{font:inherit;color:inherit;margin:0}
 button{background:none;border:0;padding:0;text-align:left;cursor:pointer;border-radius:8px;min-height:36px}
 :is(button,input,summary,.edge):focus-visible{outline:2px solid #fff;outline-offset:2px}
 svg{width:18px;height:18px;flex:none;display:block}
 .done{padding:0 14px;background:#333}
 .back{width:32px;font-size:22px;line-height:1}
 .done:hover,.chip:hover,.pair button:hover{background:#444}
 b{font-weight:560}
 small,.ends,.scale,.across,.note,output,.value span,.to{color:#b4b4b4;font-size:12px}
 .note{margin:0 0 12px}
 h2{font-size:13px;font-weight:620;margin:0}
 h3{font-size:12px;font-weight:560;color:#b4b4b4;margin:18px 0 8px}
 .line{display:flex;align-items:center;justify-content:space-between;gap:12px}

 .areas{margin-bottom:16px}
 .chips{display:flex;flex-wrap:wrap;gap:6px}
 .chip{padding:0 13px;background:#2e2e2e;border-radius:18px}
 .chip.new{background:none;color:#c8c8c8;padding:0 8px}
 [aria-pressed=true],[aria-pressed=true]:hover{background:#eee!important;color:#161616}
 .pair{display:flex;gap:6px;margin-top:12px}
 .pair button{flex:1;padding:0 13px;background:#2e2e2e}

 .chart{display:grid;grid-template-columns:auto 1fr;column-gap:10px;row-gap:5px;margin-bottom:20px}
 .scale{display:flex;flex-direction:column;justify-content:space-between;font-variant-numeric:tabular-nums}
 .across{grid-column:2;display:flex;justify-content:space-between}
 .plot{position:relative;height:180px}
 .chart .note{grid-column:2;margin:0}
 .plot canvas{width:100%;height:100%;display:block;border-radius:8px;cursor:pointer}
 .frame{position:absolute;border:2px solid #fff;border-radius:4px;box-shadow:0 0 0 1px #0008,inset 0 0 0 1px #0005;pointer-events:none}
 .edge{position:absolute;pointer-events:auto;touch-action:none}
 .edge::after{content:"";position:absolute;background:#fff;border-radius:4px;box-shadow:0 0 0 1px #0007}
 .edge.left,.edge.right{top:0;bottom:0;width:24px;cursor:ew-resize}
 .edge.top,.edge.bottom{left:0;right:0;height:24px;cursor:ns-resize}
 .edge.left{left:-13px}.edge.right{right:-13px}.edge.top{top:-13px}.edge.bottom{bottom:-13px}
 .edge.left::after,.edge.right::after{left:9px;width:6px;top:50%;height:26px;margin-top:-13px}
 .edge.top::after,.edge.bottom::after{top:9px;height:6px;left:50%;width:26px;margin-left:-13px}

 .head{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}
 .add{padding:0 0 0 12px;color:#fff}
 .add:hover,.plain:hover{text-decoration:underline}
 .layers{list-style:none;margin:0 -8px 16px;padding:0}
 .layer{padding:0 8px;border-radius:12px;position:relative}
 .layer[data-chosen]{background:#2b2b2b;margin:4px 0}
 .layer[data-here]{box-shadow:0 0 0 2px #fff inset}
 .layer:has([data-held]){z-index:1;background:#383838}
 .layer:has(>.row [data-held]) .details{display:none}
 .row{display:flex;align-items:center;gap:10px;min-height:54px}
 .grip{width:20px;color:#8a8a8a;cursor:grab;touch-action:none;display:flex;align-items:center;justify-content:center}
 .grip svg{width:10px;height:16px}
 .swatch{width:38px;height:38px;flex:none;border-radius:9px;overflow:hidden}
 .swatch canvas{width:38px;height:38px;display:block}
 .swatch:hover{outline:2px solid #fff}
 .name{flex:1;min-width:0;min-height:46px;display:flex;flex-direction:column;justify-content:center}
 .name span{font-size:14px;font-weight:560}
 .name small,.name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .eye{width:36px;display:flex;align-items:center;justify-content:center;color:#b4b4b4}
 .eye:hover,.grip:hover{color:#fff}
 [data-off] :is(.swatch,.name){opacity:.45}
 .details{padding:6px 6px 12px 30px}

 .range{margin:0 0 16px}
 .values{display:flex;align-items:center;gap:7px}
 .value{display:flex;align-items:center;background:#1a1a1a;border-radius:7px;padding:0 8px;height:30px;width:62px}
 .value input{flex:1;min-width:0;width:0;background:none;border:0;padding:0;text-align:right;outline:none;font-variant-numeric:tabular-nums;user-select:text;-webkit-user-select:text}
 .value:has(input:placeholder-shown) .unit{visibility:hidden}
 .value input::placeholder{color:#8a8a8a}
 .value:focus-within{box-shadow:0 0 0 2px #fff}
 .value span{margin-left:3px}
 .track{position:relative;height:28px;margin:4px 9px 0;touch-action:none;cursor:pointer}
 .track::before{content:"";position:absolute;left:-9px;right:-9px;top:12px;height:4px;border-radius:2px;background:#4a4a4a}
 .fill{position:absolute;top:12px;height:4px;background:#eee}
 .thumb{position:absolute;top:5px;width:18px;height:18px;min-height:0;margin-left:-9px;border-radius:50%;background:#fff;box-shadow:0 1px 4px #0008;touch-action:none;cursor:ew-resize}
 .ends{display:flex;justify-content:space-between}
 .bar{display:block;margin:0 0 14px}
 .two{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:12px}
 .two .bar{margin:0}
 input[type=range]{appearance:none;-webkit-appearance:none;display:block;width:100%;height:28px;background:none;cursor:pointer;touch-action:pan-y}
 input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(to right,#eee var(--at),#4a4a4a var(--at))}
 input[type=range]::-moz-range-track{height:4px;border-radius:2px;background:linear-gradient(to right,#eee var(--at),#4a4a4a var(--at))}
 input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-7px;border-radius:50%;background:#fff;box-shadow:0 1px 4px #0008}
 input[type=range]::-moz-range-thumb{width:18px;height:18px;border:0;border-radius:50%;background:#fff;box-shadow:0 1px 4px #0008}

 details{border-top:1px solid #363636}
 summary{display:block;padding:11px 0;cursor:pointer;font-weight:560;list-style:none}
 summary::-webkit-details-marker{display:none}
 summary::after{content:"›";float:right;color:#8a8a8a;font-size:16px;line-height:1.1}
 details[open]>summary::after{transform:rotate(90deg)}
 .details details{border:0}
 .details summary{padding:4px 0;color:#c8c8c8}
 details[open]{padding-bottom:12px}
 .plain{color:#d8d8d8}
 .wide{display:flex;align-items:center;gap:9px;width:100%}
 .colour,.named{display:flex;align-items:center;gap:12px;min-height:40px}
 .colour b,.named b{flex:1}
 .colour input{width:46px;height:28px;padding:0;border:0;border-radius:7px;background:none;cursor:pointer}
 .text{width:190px;height:34px;border:0;border-radius:8px;background:#1a1a1a;padding:0 10px;user-select:text;-webkit-user-select:text}

 .grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
 .material{display:block;border-radius:10px;overflow:hidden;background:#2b2b2b}
 .material canvas{display:block;width:100%;height:58px}
 .material span{display:block;padding:6px 7px 8px;font-size:12px;line-height:1.25}
 .material:hover{background:#3a3a3a}
 .picker h3:first-child{margin-top:4px}
 @media not all and ${wide}{button,summary{min-height:44px}.chip,.done{min-height:40px}.thumb{min-height:0;width:22px;height:22px;top:3px;margin-left:-11px}input,.value input{font-size:16px}.value{height:38px}.plot{height:150px}.swatch{min-height:0}.eye{width:44px}.grip{width:30px}.details{padding-left:6px}}
 @media (max-height:500px){@media not all and ${wide}{:host{left:auto;width:min(56vw,420px);top:0;height:auto;border-radius:0}}}
 @media ${wide}{
   ${frame.trim()}
   :host{left:auto;right:var(--edge);top:var(--below);bottom:120px;height:auto;width:400px;border:1px solid #424242;border-radius:12px;box-shadow:0 3px 10px #0003}
 }
`;
