# "Enter Cyberspace": the portal's front door leads to Cyberspace, a place of its own

- **Asked:** 2026-12-02, by the owner: "when we are ready, id like to change
  the "walk in" button on the main landing page to be "Enter Cyberspace"
  and link directly to this cyberspace world. This should be its own
  location. Not Home. That is the users set home world. This is the
  default entry and search area. For now at least. We may add a tutorial
  world as one more entry if its the users first time. Then at the end of
  the tutorial have a door that leads them into cyberspace."
- **Who:** BitPortal (the landing page, the shell, Cyberspace's address).
- **State:** **live since kit 0.115.0** (2026-12-03): the landing's "Enter Cyberspace" leads to
  `/walk/cyberspace/` (BitPortal 309). Two live fixes were needed at the release: Vercel refused a regex rewrite
  source (BitPortal 318), and the host's trailingSlash and cleanUrls left `/walk/cyberspace/` a 404 until the rewrite
  went to `/walk/` (BitPortal 320, tried on a preview first). The tutorial world is still to come.

## Wanted

- **The landing page's button** reads "Enter Cyberspace" (today "Walk in",
  `src/landing/index.html`, `#walk-in`, to `/walk/`) and leads straight
  into Cyberspace.
- **Cyberspace is a location of its own,** with its own address and
  title: not the visitor's home and not "Your room". Today it is a second
  scene of `/walk/` (`#cyberspace`). Its own address must keep it under
  the portal's existing content rules (same origin, a route of the same
  page or a page with the same rule row), so the design says which and
  why.
- **Home stays the visitor's chosen home world.** The menu's Home goes
  there from Cyberspace, as from anywhere; the portal's room is one place
  among others, reachable by a door in Cyberspace.
- **Cyberspace is the default entry and the search area,** for now.
- **Later, a tutorial world for a first visit:** a first-time visitor
  enters the tutorial instead, and its last door leads into Cyberspace. Now its own plan:
  [tour-as-the-first-visit](tour-as-the-first-visit.md) (2026-12-26).
  How "first time" is known stays on their device. A design when asked.

## It must not

Send a first visit, or anything about where someone enters, anywhere; or
give Cyberspace any permission the room doesn't have.
