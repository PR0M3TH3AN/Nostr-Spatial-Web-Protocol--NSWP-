# Every system's docs kept current, on its site and in its repository

- **Asked:** 2026-12-02, by the owner: "lets make sure we are documenting
  how each of these systems work as we go so their websites reflect the
  latest documentation and functionality. And lets make sure our bitportal
  and the build kits agent skills and site documentation or repo
  documentation are also kept up to date so we can get users to build and
  publish worlds as easily as possible."
- **Who:** every session, each for its own repository (NSWP and the
  template, BitPortal, BitFeed, BitGate, BitLogin, BitUnlock, BitBrowser,
  the agents playground); the orchestrator checks it at review and at each
  release.
- **State:** a standing rule from 2026-12-02, sent to every working session;
  resting sessions get it with their next brief.

## The rule

1. **A PR that changes what a system does changes its docs in the same
   PR:** the repository's README and docs, and the pages its website is
   built from. A review asks "where is this written down?" and a PR
   without the answer goes back.
2. **What a builder reads is kept current first,** because the aim is
   people building and publishing worlds easily:
   - the kit's docs;
   - the template's README, AGENTS.md and its world.json reference;
   - the kit's plugin for agents (`plugins/bitportal-kit/`);
   - BitPortal's own docs on hosting a copy and keeping its lists.
3. **The kit's plugin is cut again at each kit release**
   (`kit-plugin-cut-with-each-release`). A release names any skill whose
   calls changed. Publishing the plugin to Tessera stays the owner's word.
4. **A website shows its docs only once its main deploys.**
   - BitFeed's and BitGate's sites deploy from main, so their new docs wait
     on "merge next to main", the owner's word.
   - The NSWP sites and BitPortal show new docs with a kit release.
   - The orchestrator says which docs are live and which are only merged,
     as it does for features.
5. **Nobody is left to explain something only in a message.** A design
   answered between sessions is written into the repository it belongs to.
