# The Agents program as an easy installer

- **Asked:** 2026-12-15, by the owner: "can we make the runner an additional nice download file on the bitbrowser
  site once we work out all the kinks. It should be pretty simple. Just a login for bitlogin i think and maybe some
  setup with codex and/or claude code? Can we make it an easy installer? Like .exe, .dmg, flatpak, .deb etc?"
  ("The runner" here is the Agents program, the nswp-agents host: the program on a computer that lets the VR Agents
  panel see and talk to its Claude Code and Codex sessions.)
- **Who:** NSWP-Agents builds it; BitBrowser's site carries the downloads; BitLogin adds the "Add this computer" step.
- **When:** after the Agents host's current work (H2–H6, `start` and `app`, the permission relay for terminal
  sessions), and after the owner's own laptop and desktop have run it without trouble.
- **State:** planned. Code-signing certificates cost money, so buying them is the owner's word (below).

## What a visitor does

1. Download "BitPortal Agents" from the BitBrowser site for their system, and install it like any app.
2. It opens a small window and sits in the tray or menu bar, starting with the computer.
3. **Sign in with BitLogin:** the window shows a QR code. They scan it with their phone, where BitLogin asks "Add this
   computer to your Agents?". One yes, and the computer appears in their Agents panel in every world, with no npub to
   copy.
   - The program makes its own key on that computer, and that key never leaves it. BitLogin keeps the list of the
     account's computers, so it follows the account.
4. **Claude Code and Codex:** it finds them if they're installed, and says whether each is signed in. It uses the
   visitor's own sign-ins, never an API key. If one isn't installed, it links to how to get it. It never installs
   them itself.
5. **The window shows:** which sessions are shared, a switch to pause sharing, the folders it may start new sessions
   in, and how much a session started from VR may do on its own (the plan's `startIn` and `mostAutonomy`).

## Formats

| System | Files | Notes |
|---|---|---|
| Windows | `.exe` installer (also `.msi` for managed machines) | Unsigned, Windows shows a SmartScreen warning |
| macOS | `.dmg`, one build for Apple silicon and Intel | Unsigned, macOS refuses to open it without a right-click |
| Linux | `.deb`, `.rpm` and an AppImage | Free; no signing needed |
| Flatpak | **not recommended** | Its sandbox blocks reading `~/.claude` and `~/.codex` and running `claude` and `codex`. Opening those up is what Flathub's review refuses, and a Flatpak that can't see sessions does nothing |

## How it's built

- The host stays the same Node program as today, bundled with its own Node, so nothing else is needed.
- The window and tray are a small native wrapper around it (Tauri, about 10 MB, rather than Electron's 100 MB).
- Installers are made by the wrapper's own bundler on each system. The release builds run on the owner's desktop for
  Linux; Windows and macOS builds need those systems (a GitHub runner, or a borrowed machine).
- **It updates itself** from the BitBrowser site, checking a signed release note, like BitBrowser's own updates
  ([bitbrowser-dev-updates-itself](bitbrowser-dev-updates-itself.md)).

## The owner's word needed

- **Signing certificates (money):**
  - Apple Developer Program, $99 a year, to sign and notarize the `.dmg`.
  - Windows signing: Azure Artifact Signing, about $10 a month, or a certificate at $200–400 a year.
  - Without them both still install, but with the scary warnings above.
- **The download page** on the BitBrowser site is a new public page.
