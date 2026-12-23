# Uploads with your own sign-in, without a question each time

- **Asked:** 2026-12-22 and 23. "BitAgents, BitLogin, BitBrowser, BitPortal, Forge should all be able to use blossom on bitrelay
  with the same login without being harrassed for every upload to be signed each time. please keep user experience as a top
  priority". "The key the user signs in with should be the key used to upload data to blossom. That is obviously how this should
  work". On pictures in Agents: "are these uploads to blossom on agent chat set to expire and self-delete after a time frame? If
  not then they should. Like 7 days maybe".
- **Who:** BitLogin (the permission), BitRelay (the file server), then BitAgents, BitBrowser, BitPortal and Forge.

**Decided:** an app asks once whether it may upload for the signed-in account; after that nothing asks again until the permission
ends or is taken back in BitLogin. The permission is for uploading only. BitRelay is the first server, and a person's own servers
from their list are used as well. Pictures in Agents go after seven days.

**Done looks like:** one press in BitLogin, then a picture from each of the five apps without another question; taking it back stops
the next upload; a picture in Agents is gone on the eighth day.

**State:** the seven days are live in Agents, not yet seen at work; the permission is written and waits for its place in
BitLogin's row.
