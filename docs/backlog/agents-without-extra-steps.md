# Writing to your agents with your sign-in alone

**Asked by the owner, 2026-12-25,** in a headset: "to send messages to agents i had to click something on a strange phone sized
bitlogin screen projected in from bitbrowser. i hate this. please make it work with just the users profile logged into bitportal
and no extra steps." (spelling mended) And later that day: "It should just all work seamlessly across device, applications,
interfaces etc. With one login and no annoyance".

## The aim

Whoever is signed in reaches their agents from every app of ours, with no BitLogin window in between: not the first time, not
after a reload, not on another device.

## What has to be found out first (BitAgents)

- Which question it was, and whether it comes again.
- Every BitLogin window between putting on the headset and an agent having the message, and what opens it.

## The direction

- The yes belongs to the moment somebody adds their computer in BitAgents, once, in one plain line. After that none of our own
  apps asks. The apps are a fixed list of exact addresses, and each can still be taken back under "Sites you allowed".
- Other people's worlds never get this by a sign-in ([bitagents-in-strangers-worlds](../plans/bitagents-in-strangers-worlds.md)).
- Questions that stay, such as paying, come as a panel in BitBrowser's own look, not as a window the size of a phone.

## Found (2026-12-25, read in the code)

- The window the owner met was the Forge's own question before somebody's first comment to an agent. It comes once for each account
  and counts on all devices. It goes away with the line below.
- BitPortal also opened BitLogin's window for BitAgents without checking whether there was anything to ask. Mended in BitPortal's
  pull request 820: it asks without a window first. In testing, not live yet.
- The shape of a phone is BitBrowser's: every window a page opens over a world has one fixed size, however wide the page asks for.
  It gets the size of BitBrowser's menu and a Close button in its larger update after the next.

## Decided (the owner's yes, 2026-12-25)

Adding a computer in BitAgents counts as the yes for our own apps to write to one's agents: "one line says so when you add the
computer, and none of our apps opens that window again. You can still take it back for each app."

- The yes names exact addresses, today only the Forge. An app added later is told by the same line under Computers in BitAgents,
  with OK, and without a window.
- Whoever added a computer earlier sees the line there once. Whoever turned it off is never overruled.
- It doesn't let an app read the chats. That stays a question of its own.
- Order: BitPortal's 820, then BitLogin's part after its next releases, then the line. Nothing of the line is built yet.

## Done when

On a Quest: put it on, open the Forge, leave a comment for an agent, and the agent has it, without a single BitLogin window.
