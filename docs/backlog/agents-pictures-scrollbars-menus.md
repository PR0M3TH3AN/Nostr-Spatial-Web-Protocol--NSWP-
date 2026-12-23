# Agents: replies in their place, pictures to desktop sessions, our own scroll bars, a click menu

- **Asked:** 2026-12-21, by the owner, in the Agents panel and to the orchestrator: "i have not gotten any new messages
  from your session on BitAgents ince the initial "Test" message. Also why are image attachments not working?" and "also for
  the bitagents webpage, can we add custom scroll bars? The stock ones look out of place. Also we need left click menu with
  options on things like sessions or messages in chat."
- **Who:** the BitAgents session (BitPortal's Agents page and the nswp-agents helper); the BitBrowser session looks at the
  design first; the orchestrator merges, installs the helper and puts it live.
- **State (2026-12-22):** replies in their place (BitPortal 627) and pictures (648) are live. Pictures: one marked 6.8 MB test
  picture, sent from the owner's Brave, arrived as 875 KB and was read. Not tried from a phone or the Quest. The menu and the
  scroll bars (649) and keeping the reader's place (652) are built and not merged. What was asked since is at the end.

## What was found

1. **Replies.** They do arrive. A message to a Claude desktop session is read from an inbox, so it never appears in the
   session's record as typed words, and the page draws such messages last. The owner's own words stayed at the bottom, "Queue
   accepted · awaiting confirmation", under every reply. Seen on the live page in the owner's browser. BitPortal 627 puts
   them where they were sent.
2. **Pictures.** Both sides refuse files for a desktop session: the page before any upload, and the helper if it were asked.
   Even where files work, the limit is 2 MB and HEIC isn't taken, so most phone photos would fail.

## Done looks like

- **Pictures:** a photo chosen on a phone reaches a Claude desktop session and is read there. It's made smaller on the device
  first. Where it can't work, the page says why before one is chosen.
- **Scroll bars:** slim, in the page's own colours, easy to grab, in every scrolling part.
- **Menu:** the same menu on a thread or a message by right click, long press, the "…" button and the keyboard. Only actions
  that work. Selected text and links keep the browser's own menu. ("Left click" is read as this; the owner was told.)
- **In a headset:** the same actions, after the web page.

## Keeping the reader's place (asked 2026-12-22, UTC)

- The owner, in the Agents panel: "inside of the bit agents chat we need to make sure that we don't override the location of
  where the user has scroll to in the conversation whenever there's a new message from the agent". And their own design for it:
  "the just show like an arrow pointing down indicating that there's a new message but not actually move them down to the into
  the chat".
- **Done looks like:** somebody who has scrolled up stays exactly where they were when a message comes. An arrow pointing down
  says there is a new one, and pressing it goes there. Somebody already at the end keeps following the conversation.

## The whole thread, on both sides (asked 2026-12-22, UTC)

- The owner: "all the messages that i am sending to you on this laptop in claude directly are not synced over to bitportal
  agents chat. So i cant see the messages i have sent in the past over there". And: "the entire thread from agent and user
  should be synced".
- **Why:** the helper on the computer dropped a typed message whenever the desktop app had put a background note in front of it.
  In one session that was 23 of 54 messages on 22 December, and 19 of 66 the day before.
- **Fixed on 22 December** (nswp-agents 255 and 257, on the owner's laptop the same night). The lost messages were seen back on
  the live page, and older parts of a thread can be loaded.
- **Left:** older pages that were loaded go away again while a session is working (652 is meant to end that), and messages sent
  from the panel can show out of place or twice.

## A voice message froze BitBrowser (reported 2026-12-22, UTC)

- The owner: "in bitbrowsers latest build, when i try to leave a voice message in the BitAgents chat for you the browser
  crashes". Asked how: "Froze on screen", then "and screen when black". It was the microphone "On the keyboard".
- **Likely why:** the listening box of the keyboard's microphone opened behind the Agents menu, where it couldn't be reached.
- **State:** BitBrowser's build 2026-12-21-voice opens that box in front, and is on the update feed. **Not proven on a Quest.**
  If the screen still goes black, there is another cause.
- In that build, listening ends at the first pause of about a second. Speak without a break, or press again.

## Pictures Claude sends, in the chat (asked 2026-12-22)

- The owner, in the Agents panel: "I still can not see images that Claude sends in its thoughts or chat inside agents chat.
  The runner should post them to blossom and link them as private image files in my blossom".
- **Why:** the helper only ever offered a file in an export folder, linked by its path. Claude's sessions don't work that way. In
  three days those on the laptop had sent about 1,350 pictures and looked at about 4,700, and none could show.
- **Done looks like:** a picture Claude sent stands in its reply and opens by itself. One it looked at is under its steps.
  Blossom holds only sealed bytes.
- **State:** live since 22 December 19:10 for the laptop's sessions (nswp-agents 284 and 287, D393; BitPortal 701 and 702; the
  laptop's helper restarted at 18:40). The desktop's helper still has to be updated: until then its pictures show buttons.
  Looked at in the owner's Brave at 22:52: smaller pictures show by themselves; the one over 60 KB was broken (below). Not
  tried on a Quest. A page opened before that has to be loaded again.
- **Sending a picture** asked for BitLogin's permission again and again: mended, live since 21:19 (BitPortal 708).
- **A picture a reply only names by its path** (asked the same evening): nswp-agents 288, D397, live for the laptop's
  sessions since 21:41, and seen in the owner's Brave. The desktop's helper takes it with its one restart, together with
  the move to BitRelay, on the owner's yes.
- **Pictures over 60 KB were broken** where a computer has ffmpeg: the smaller copy it made said a size of 0, and Brave draws
  no such picture. nswp-agents 289, not merged on 22 December 23:20. It needs the helper's restart.
- **The owner's own pictures** showed only in the tab that sent them; after a reload, or on another device, there was a card
  without the picture. Built, not merged: branch `bitagents/your-pictures` in nswp-agents (D398) and in BitPortal. One
  sent from the panel shows for the day it is kept on the computer. One put in with the Claude app shows as well. BitPortal's
  half also says so when a picture can't be drawn, instead of the browser's broken sign.
- **Not as asked yet** (agents-files-in-my-own-servers.md): they are held on Blossom for a day under the computer's own key, not in the owner's own Files. Only
  BitLogin can write there, with a press each time. After a day the computer sends them again, if it still has them.
- **Left:** Codex's pictures, and clips.
