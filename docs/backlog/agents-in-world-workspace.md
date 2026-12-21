# Agents in the BitPortal VR menu

**Asked 2026-12-21** by the owner

> threads on the left, chat on the right and all the features layed out the same as [https://portal.bitblocks.network/agents/](https://portal.bitblocks.network/agents/)
>
> it should look like chatGPT
>
> but with the bitportal menu style
>
> ditch the two column button thing

**Who** — BitPortal owns its client, paired computer permissions and private
conversations. NSWP owns local panel rendering and controller input. The
[BitBrowser panel](agents-panel-in-bitbrowser.md) has a separate release and test path.

**State 2026-12-21** — building. The local console panel is on kit branch
`codex/vr-agents-letters` at 16c366ba. The eight quick gate checks passed.
The Portal integration is on `codex/agents-vr-parity` at d68de95. The paired
trial passed 32 checks including opening the wrist menu in Room, switching
threads, editing drafts, cancelling a new thread, saving a verified test file
and Wake. The browser fixture checked independent scrolling, a fixed composer,
modal isolation and sign-out. Portal passed 1,017 tests with the integrated kit.
The Cyberspace controller walk and physical Quest 3S checks remain open.
Neither branch is a release. Update this entry and BitPortal's `docs/TODO.md` with each completed
step. Record the merge, public kit and client versions and device results separately.

## Acceptance

- The menu in Room and Cyberspace opens directly onto the thread sidebar
  and conversation with the composer below. Keep the BitPortal menu palette.
- Use the website's thread controller for search, groups, drafts, computer
  selection and chat. The world must never receive the visitor's private UI.
- Check scrolling each side, switching threads, explicit Send, cancellation,
  approvals, recording, file selection and return from BitLogin on Quest 3S.
  Simulated controller runs cover only the interactions they exercise.
