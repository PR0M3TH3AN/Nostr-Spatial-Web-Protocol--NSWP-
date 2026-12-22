# Agents: replies in their place, pictures to desktop sessions, our own scroll bars, a click menu

- **Asked:** 2026-12-21, by the owner, in the Agents panel and to the orchestrator: "i have not gotten any new messages
  from your session on BitAgents ince the initial "Test" message. Also why are image attachments not working?" and "also for
  the bitagents webpage, can we add custom scroll bars? The stock ones look out of place. Also we need left click menu with
  options on things like sessions or messages in chat."
- **Who:** the BitAgents session (BitPortal's Agents page and the nswp-agents helper); the BitBrowser session looks at the
  design first; the orchestrator merges, installs the helper and puts it live.
- **State (2026-12-21):** the first is built (BitPortal 627) and waits for its trial; the other three are handed over.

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
