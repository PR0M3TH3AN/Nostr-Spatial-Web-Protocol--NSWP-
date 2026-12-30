// Rifle: 30 rounds, then a reload. Its note says how a shot flies, how many it holds, how fast it may fire and which
// sound and pose go with each moment, and the kit keeps the count. This says only when a shot is asked for, by its mode.
var modes = {
  // One for each press.
  single: { use: function () { item.send("tracer"); } }
};
var mode = modes.single;
item.on("use", function () { mode.use(); });
