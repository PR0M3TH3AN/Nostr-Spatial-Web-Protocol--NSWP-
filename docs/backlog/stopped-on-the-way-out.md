# Stopped on the way out: the visitor stayed behind the closed cover

Found 2026-12-22 by `trials/door-stays-shut.mjs`, in the Grove and in a template world alike. Fixed the same day, for
kit 0.173.2. The template's page needed its half besides, for its menu's rows: Home, your doors and the main place, and
those that go to the visitor's own client.

**What happened.** In an ordinary browser (one that doesn't take doors itself), a door closes the cover and sends the
page to the visitor's Airlock. If that page never came (Stop, an empty answer, no answer), the world was still there and
nothing let the visitor go: the cover stayed closed, the door stayed taken, and only loading the page again helped. Home,
the main place, your doors, signing in, your look and your agents did the same.

**What happens now.** Every way out of the kit goes by one function (`leaveFor`, `packages/sdk/src/index.ts`):

- Stop is heard at once where the browser says so (the Navigation API's signal on its `navigate` event);
- otherwise the visitor is let go of after 10 seconds with this page in view (`GO_UNANSWERED_S`, the same as for a
  browser that takes doors and gives no answer);
- nothing is called off. A slow page that comes later still comes, and until then the visitor has the world and the
  words "That door didn't open. Walk in or press it to try again.";
- the door or the row works again.

**Not tried:** Firefox and Safari's engine (one without the Navigation API waits the ten seconds for Stop too), and the
browser's own Stop button pressed by hand: the trial stops the load through Chrome's debugging port.
