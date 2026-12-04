# A page's new name goes up before a line it says

- **Asked:** 2026-12-04, from BitPortal (its PR 345, the "Your room" line), through the orchestrator: a line a page says
  goes up to the client above at once (`onSay`), while a new title goes up with the next description, at most every
  400 ms; so a place that changes its name and says a line in the same moment has the line shown under the old name.
  BitPortal waits 1.2 s before its line.
- **Who:** the NSWP builder (`packages/sdk/src/menu-above.ts`).
- **The kit's half:** all of it: before a line goes up, a description that is waiting (or differs from the last sent)
  goes first, so no page has to wait.
- **Done looks like:** a page that sets its title and says a line in one moment has the line shown under the new name
  in its client; a kit test of the order of the words; BitPortal's 1.2 s wait can go.
- **When:** a small kit ask, behind the loop's work.
- **State:** asked.
