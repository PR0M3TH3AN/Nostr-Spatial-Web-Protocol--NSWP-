# BitBrowser is a general browser any app store can list; BitPortal and BitLogin are websites it visits

- **Asked:** 2026-12-11, by the owner, sharing an outside review (Astra 6.3): "I want to get the experience of
  bitbrowser, bitlogin and bitportal working really really well so this whole thing starts to come tother. i want
  bitbrowser to be an app i can list on any app store without issue. So our bitcoin ecash code doesent live in the
  app. And bitportal is simply a website it can go to and use. Bitlogin is one of any login methods and search works
  with it like a normal browser. So its less likely to get ban or taken off app stores. Its default homepage has a door
  that leads to cyberspace spacial search. and login is optional. i think thats a safer approach then trying to make a
  bitportal client as an app on quest or steam."
- **Already so** (the review, and BitBrowser's own rules): no wallet, payment or signing code in the app; the home page
  is built in and needs no BitPortal; any address opens; Cyberspace is a search engine that can be changed; BitLogin is
  its own website.
- **The review's three changes, checked by the orchestrator the same day:**
  1. **The door apart from the search engine.** Today, choosing another search engine also changes the door: with
     another engine chosen, pressing the door only focuses the search box. The door becomes its own setting (a
     spatial destination, Cyberspace by default); the address and search bar follows the chosen search engine.
  2. **No address of ours written into the browser.** `kCyberspace` in chromium's `wolvic_contents.cc` (the door's
     straight-into-VR) and `PORTAL_AIRLOCK` in wolvic's `TabWebContentsDelegate.java` name portal.bitblocks.network.
     Both follow the door's setting instead, BitPortal by default, so another spatial search gets the same treatment.
  3. **Permissions for any site.** Today the browser gives embedded storage and the microphone without asking, under
     its defaults (the owner's "just do the thing", 2026-12-09). For a browser that visits any website and is
     reviewed by stores, that was the owner's question. His answer (2026-12-11), to "ask once per site, apart from
     our worlds and anywhere you arrive through a door": "no. I still want to treat bitportals worlds like one place.
     So if its a bitportal world and the user has already given permission then it should get mic." So: BitPortal's
     worlds are one place for permissions. The first time any of them wants the microphone, the visitor is asked
     once; after a yes, every BitPortal world gets it with no question, and so does every later visit. A BitPortal
     world means a page under bitportal.network (BitPortal and its worlds), and a world reached through one of its
     doors, for as long as the visitor stays in it. Embedded storage for BitLogin's family (bitlogin.network,
     login.bitportal.network) is part of the same place. Any other website asks once, as browsers do, and its answer is
     kept for that site.
     **Then, the same night:** "Bitportal worlds should be treated as all one location. Any other website that is not
     bitportal complient should be a per-site basis for permissions." Asked how the browser knows a site is BitPortal
     (listed in Cyberspace, or any site saying so itself), his answer: "it should be : Listed in Cyberspace". So a
     BitPortal world is one listed in Cyberspace's world list, which his official key controls, wherever it is hosted,
     plus bitportal.network itself. A kit world not listed yet asks once for its own site until it is listed.
     **And 2026-12-14:** BitPortal's place file (BitPortal 492) lists the signed starter set, which includes four
     outside sites (aframe.io, immersive-web.github.io, threejs.org, moonrider.xyz). Asked whether they share the one
     microphone permission too: "Yes bitportal is one place." Worlds anyone announces on a relay stay out until
     he signs them into the set.
- **Also from the review:** the BitLogin client BitPortal uses can say a sign-in worked without saying whether it was
  kept, and BitPortal then reads the room again and can lose a sign-in kept for this visit only. BitLogin passing
  `remembered` on, and BitPortal signing in in place where it isn't kept
  (`docs/plans/sign-in-without-reading-again.md` in bitportal), move up.
- **Stores:** a store listing waits for the signing key (`bitbrowser-landing`) and, for Meta's store, a developer
  organisation in the owner's name; both his. The review: separate code doesn't promise approval; ask Meta and Valve
  before the default destination sells anything.
- **Who:** BitBrowser (1 and 2, and 3 once the owner answers); BitLogin and BitPortal (`remembered`).
- **State:** briefed (2026-12-11): 1 and 2 to BitBrowser after the phone sign-in work in hand; `remembered` to
  BitLogin after create-carries-set; 3 answered by the owner the same night and briefed to BitBrowser after 1 and 2.
