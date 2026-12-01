// Dart blaster: five darts, then a reload, and no end of darts. Its note says how far a dart flies, how many it holds,
// how long a reload takes, and which sound and pose go with each moment, and the kit keeps the count
// (docs/plans/games-with-items.md). This says only that a press fires.
item.on("use", function () {
  item.send("dart");
});
