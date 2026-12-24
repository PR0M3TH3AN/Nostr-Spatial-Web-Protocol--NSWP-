# Your files, your money and your agents, at every level of the stack

**The owner, 2026-12-23:** "Am I being clear about how I want bitagents, bitlogin files, bitlogin wallet and stuff to work? They
are just protocols. And I want a web client for them, integration in apps for them and directly integrate them into bitportal
menus in any world and integrate the seamlessly into Bitbrowser as panels in the browser theme with all functions everywhere. This
way, no matter what level of the stack you are in, you can still access your files, money and agents."

This page is the rule the other pages follow. Where one of them says less, this one counts.

## The rule

1. **BitAgents, Files and Wallet are protocols first.** Each has one description that anybody can build on, and one shared piece of
   code that our own apps use. No place has a copy with rules of its own.
2. **Four places, always:**
   - **a web client** of its own, in any browser;
   - **inside our apps** (the Forge, BitRelay, BitPortal's own pages and the rest), and offered to everybody else's;
   - **BitPortal's menu, in any world,** at a desk, on a phone and in a headset;
   - **BitBrowser,** as panels of the browser in the browser's own look, over a page and over a world. Never a tab.
3. **All functions in all four.** A place that lacks one says so on the list below, and the list gets shorter with each release.
4. **The same state everywhere:** one sign-in, the same thread, folder, draft and balance, wherever it was left.
5. **Looks fit the place, words stay the same.** "Add sats" is "Add sats" everywhere.

6. **A list, not three fixed places.** These are the special apps of our stack, and [BitSocial](../backlog/bitsocial.md), a social
   network with private messages, joins them later. Menus, docks and panels are built so that one more fits in.

## Where it stands (read from the code and the docs, 2026-12-23; BitBrowser's column 2026-12-24)

| | Web client | Inside our apps | BitPortal's menu, desk | BitPortal's menu, headset | BitBrowser |
|---|---|---|---|---|---|
| **Files** | live, bitlogin.network | in part: a frame, and saving from the Forge; the shared way for apps is written, not live | a row under You ("Your files, at bitlogin.network"), not a tab; it opens BitLogin's panel over the world, with the menu put away meanwhile. In the room only once signed in | a tab in the kit's worlds for whoever chose "Use BitLogin inside VR"; otherwise one step out of VR. Not confirmed on a Quest | opens a tab; the built-in panel is written (2026-12-24), not tried on a Quest; it waits for BitLogin's page in the browser's look |
| **Wallet** | live, bitlogin.network | the checkout | no row of its own: reached through "Your account" under You. BitPortal's panel can open the wallet page itself, but nothing in the menu asks for it | as Files | opens a tab; the built-in panel is written; it follows Files, once a payment is shown to survive a closed panel |
| **BitAgents** | live, portal.bitblocks.network/agents | nothing yet; comments from the Forge are asked for | a tab in every world | only the room and Cyberspace; our own worlds come next | a built-in panel, one press away, over a world too |

**With the kit release after 0.178.0**, the kit's own menu has Wallet, Files and BitAgents as three tabs side by side, in every
world and in a headset too. In BitBrowser one press on the tab opens the app over the world. Elsewhere the tab draws it, or
says what its one button does. The columns for BitPortal's menu above change once that release is live.

## In a headset, in somebody else's world

A browser without a panel of its own lets only the world draw in VR. So the world can read what it draws and press it. For Files and
Wallet the owner has already settled how to deal with that: the person chooses once, on their phone, between "Use BitLogin inside
VR" and "Step out to BitLogin each time", in plain words, and the choice holds for every world.

**BitAgents follows the same way:** one choice, not one for each world, with its own plain sentence, since an agent can run commands
on the person's computers. Whoever says no still has it in our own worlds, in the room and in BitBrowser. A window of the browser's
own over the world (WebXR's DOM Overlay) is tried as well; where it works, nobody has to choose. The owner reads the sentence before
it goes live.

## Who brings which piece

| Piece | Who |
|---|---|
| The description of BitAgents for other apps, one shared client, the full list of its functions by place | BitAgents |
| The same for Files and Wallet; the shared way for apps (Drive); the bare view for BitBrowser | BitLogin |
| Files and Wallet as tabs of their own in the menu; BitAgents lent to worlds | BitPortal |
| The three tabs in the kit's own menu, all functions, in VR | NSWP builder |
| The three panels in the browser's look, one press from a page and from a world | BitBrowser |
| Their own apps on the shared code | Forge, BitRelay and the rest |

## Order

1. What is under way: BitAgents in our own worlds, the pointer in every menu, BitBrowser's panels.
2. Files and Wallet as tabs in BitPortal's menu (asked first on 2026-11-23), and a look at the headset's Wallet and Files tabs on a
   Quest, which nobody has confirmed.
3. The lists of functions by place, and the gaps in order of how often they are met.
4. The shared code and the descriptions for others.
