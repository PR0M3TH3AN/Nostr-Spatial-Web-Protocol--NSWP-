# Checking a shared kit rollout

Run `npm run release:coverage` from NSWP alongside a current BitPortal checkout. It reads the public version of Portal and the manifests of the managed worlds. It exits nonzero for missing release paths, unreachable versions and mismatches. It does not deploy anything.

Before deploying, `npm run release:all` compares the managed projects with the reference sites and Portal starter catalog. Register any new first-party origin explicitly in the release workflow. A catalog URL alone never authorizes publishing to a site. Independently hosted worlds are listed separately and never contacted by this check.

The synchronized release still uploads its eleven builds. Forge and Agent Playground have separate production projects. Coordinate the same kit revision with those projects, preserve the custom runner and agent integrations, and run each project's checks. After the uploads, the release verifies all managed sites, including these two. If only a separate release is outstanding, finish it and run `npm run release:coverage` again. Do not repeat successful uploads just to check coverage.

A matching version confirms the kit a site reports. Also test actual crossings after changes to the world host or the Airlock. For independent worlds the publisher can use the template's update workflow to review an upgrade, test it and publish it on their own schedule.
