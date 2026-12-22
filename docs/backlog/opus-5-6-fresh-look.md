# A fresh look at the whole stack, on Opus 5.6

- **Asked:** 2026-12-21. The owner: "Ok your on Opus 5.6 now. As are all the other sessions. (make sure they all are). Please use your new abilities to continue our work and look for ways to improve them. In design, artistic choices, performance (especially performance on Forge and BitBrowser on Quest 3S) and also user experience and usability of this crazy stack we are building. Let all the session know."
- **Who:** every session for its own project; the orchestrator ranks what comes back.
- **State (2026-12-21):** briefed, and findings are coming in. The ranked list is below; it grows as sessions report.

## The ranked list (2026-12-21, evening)

Ranked by how badly it hurts the person who meets it. "Merged" isn't live.

| # | What a person meets | Found by | State |
|---|---|---|---|
| 1 | Someone who already paid for a thing can be charged for it again, after a reload or a second Buy | BitUnlock | Live (BitUnlock 141 and 142, BitLogin 267, 2026-12-21). The owner is testing it with two real payments |
| 2 | Your reply in BitPortal Agents reached 1 of 15 Claude sessions | BitAgents | Most have opened an inbox. The lasting fix is approved; it goes in after nswp-agents 240 |
| 3 | After you press Allow in BitLogin's panel, the next thing you ask of it can fail until the page is reloaded. A new account couldn't buy | BitUnlock, cause by BitLogin | Live (BitLogin 266, 2026-12-21) |
| 4 | Arriving at BitRoad by a product link, the shop holds only that product | BitRoad | Live (BitRoad 16, 2026-12-21) |
| 5 | A battle saved in COMBATRIG is lost at each update, and the game doesn't say why | Worlds | The message is built, then saves that last |
| 6 | Worlds in BitBrowser smooth their edges by an expensive route | BitBrowser | Written (BitBrowser 167 and 169), not built. The saving isn't measured on a Quest |
| 7 | A payment code that runs out ends the sale, even half paid | BitUnlock | Live (BitUnlock 135, 2026-12-21) |
| 8 | BitBrowser's Clear buttons for site data and cache do nothing | BitBrowser | Written (BitBrowser 169), not built |
| 9 | The Library's wall says nobody sees you until you press Join | Worlds | Live (NSWP 2020, kit 0.172.0) |
| 10 | The world template's first instructions didn't work | Builder | Merged (template 317) |
| 11 | In Intense, the first click only takes the mouse | Orchestrator | Live (NSWP 2025, kit 0.172.0) ([its own page](first-click-takes-and-presses.md)) |
| 12 | A buyer pays and isn't shown what they bought | BitUnlock | Live (BitUnlock 138, 2026-12-21) |
| 13 | A maker lists a product and gets nothing to share | BitUnlock | Its BitRoad page is the answer (decision C, yes); being built |
| 14 | On 320 and 640 m Forge maps, only the middle 94 m has sun shadows | Forge | From the code; to be photographed, then costed |
| 15 | The starter room opens on the back of a bench, all in one colour | Builder | Layout ready (template 319); the owner chose warm lamps beside the benches, being built |
| 16 | In the Observatory, the Cyberspace door hides the centrepiece | Builder | Merged (NSWP 2041), live with the next kit release |
| 17 | Publishing a world takes about eight commands and an upload | Builder | A plan first |
| 18 | The playground's agents can't answer plain questions: 1 of 14 remarks got a fitting reply, and "What is this place?" was taken as an insult | NSWP-Agents | Written, being tested |
| 19 | The talk panel covers the agent you are talking to, and the same line shows in three places | NSWP-Agents | Approved, after 18 |
| 20 | In a headset you can't talk to an agent in your own words | NSWP-Agents | A plan first, starting from BitBrowser's dictation |

Quest speed has its own list: [performance-whole-stack](performance-whole-stack.md).

## How it runs

1. Each session resumes and finishes what was in flight.
2. It then walks its own project as a visitor would, on a phone, at a desk and in the made-up headset, and sends at
   most five ranked findings on design, performance and use. Each has its evidence: a picture, a count or a measurement.
3. It does its first finding if that is small and wholly its own. A change to a look the owner has chosen, or one that
   crosses projects, comes to the orchestrator first.
4. The orchestrator puts the findings in one ranked list here, and gives larger ones their own backlog file.

## What leads

- **Quest 3S performance in the Forge and BitBrowser.** One ranked list for browser, kit and worlds, kept by
  Performance in [performance-whole-stack](performance-whole-stack.md). The Forge's part is
  [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md); its test readout moves up its list,
  since nothing about Quest speed can be judged without it.
- **The first minutes of a stranger:** arriving, moving, a door, meeting someone, signing in, coming back.
- **Approvals:** where one clear question could replace several.

## Done looks like

- One ranked list the owner can read in two minutes, with what was changed and what each change did.
- Every claimed gain has a before and an after measured the same way. Anything only a real Quest can settle is a Quest
  check, not a claim.
