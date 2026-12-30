// node trials/forge-walk-things.mjs <dist> <out> desk|phone|headset
// Share the sealed page, controller presses and error checks with the Library walk.
import {runLibrary} from "./forge-library.mjs";

await runLibrary("things",async({models,through,press,enter,shot})=>{
  // Turn in hand, place two, reopen, select one, move, scale, duplicate,
  // delete and check Undo/Redo. At a desk also use Shift+D, Escape and fine drag.
  await models();
  await enter("example=cabin-cuts");
  await through("lamp","lights",async()=>{
    await press("Lights");
    await press("Light without a lamp");
  },[-4.8,.63,-1.65]);
  await through("fire","effects",async()=>{
    await press("Effects");
    await press("Fire");
  },[-4.1,0,-1.6]);
  await through("finish","skins",async()=>{
    await press("Materials");
    await press("Brick");
  },[-4.8,1.2,-1.25]);
  await shot("restored");
});
