// Run on the five recipe test outputs, or on the matching sealed desk trial outputs with "desk".
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {orders} from "./forge-ai-orders.mjs";

const [dir,mode]=process.argv.slice(2);
const lesson={
  chapel:"Give trim a price per window. A passage in the rear wall does not fix a detail limit.",
  cabin:"Report the top of the deck separately from soil height. Give the minimum wall height before the first draft.",
  skylight:"List the cut depth, roof type and local origin together. A recess leaves the room covered.",
  hut:"Show the wet edge of the entire footprint and mark the keep-clear area beside the door.",
  friendly:"Check visible furniture even when it allows walking through. Ask which room when the target is ambiguous."
};
const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
let html=`<!doctype html><html lang=en><meta charset=utf-8><title>Five orders in Forge</title>
<meta name=viewport content="width=device-width,initial-scale=1">
<style>body{background:#151d23;color:#e2e3df;font:17px/1.5 system-ui;margin:5% auto;padding:0 4%;max-width:860px}
small,strong{color:#f4cb88}h1,h2{line-height:1.1;font-weight:500}section{border-top:1px solid #56666b;margin-top:3rem;padding:1.2rem 0}
summary{cursor:pointer;color:#aacfcf;margin:1rem 0}figure{display:grid;grid-template-columns:1fr 1fr;gap:2%;margin:0 0 1rem}img{width:100%;image-rendering:pixelated}figcaption{grid-column:span 2;color:#adc0c3}li{margin:.45rem 0}</style>
<small>FORGE &nbsp; / &nbsp; BUILDING BY COMMAND</small><h1>Five orders, five drawings</h1>
<p>${mode?"Rendered in Forge.":"Software studies of the checked geometry. The colours and lighting are approximate. No lighting verdict."} Each pair shows the same camera before and after one build. Draw counts are estimates.</p>`;
for(const [key,title] of Object.entries(orders)){
  const stem=mode?"forge-ai-"+key+"-"+mode+"-order":key;
  const {before,after,budget,notes,missing}=JSON.parse(readFileSync(join(dir,stem+".json")));
  html+=`<section><small>${key.toUpperCase()} &nbsp; / &nbsp; ${budget.draws} DRAWS &nbsp; / &nbsp; ${budget.fits===null?"TOTAL UNKNOWN":budget.fits?"WITHIN ESTIMATE":"OVER ESTIMATE"}</small><h2>“${escape(title)}”</h2>`;
  const pair=i=>{
    const name=after.images[i].name;
    if(!/^[a-z]+$/.test(name))throw Error("Bad view name");
    return '<figure><figcaption>'+name+' · before / after</figcaption>'+[before,after].map((view,j)=>{
      const png=view.images[i].png, label=j?"after":"before";
      if(!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png))throw Error("Expected a local picture");
      writeFileSync(join(dir,stem+"-"+label+"-"+name+".png"),Buffer.from(png.split(",")[1],"base64"));
      return '<img alt="'+name+' '+label+'" src="'+png+'">';
    }).join("")+'</figure>';
  };
  html+=pair(0)+pair(1)+"<details><summary>Detail and roof</summary>"+pair(2)+pair(3)+"</details>";
  html+="<ul>"+notes.map(n=>"<li>"+escape(n)+"</li>").join("")+"</ul><p><strong>Change the guide or command</strong> · "+lesson[key]+"</p>";
  if(missing.length)html+="<p>Unavailable pieces · "+escape(missing.join(", "))+"</p>";
  if(mode)html+="<p>Lighting · "+escape(after.lighting)+"</p>";
  html+="</section>";
}
writeFileSync(join(dir,"index.html"),html+"</html>");
