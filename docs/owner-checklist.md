# Waiting on you: a checklist

Everything that waits on the owner, in one place. The orchestrator keeps it current: it ticks items off as you report
them, and adds new ones the day they come up. Nothing secret is written here. Quest checks have their full steps in
[owner-quest-checks.md](owner-quest-checks.md); this list names them and says which come first.

Last updated: 2026-12-16, evening.

## On the computer (about 20 minutes in all)

### 1. Blossom on BitRelay: three Cloudflare steps (10 minutes)

BitRelay's file server ([bitrelay PR #42](https://github.com/PR0M3TH3AN/bitrelay/pull/42)) is built and green. It
waits on steps a and b. R2 is already on, and the address blossom.bitblocks.network is already approved.

- [ ] **a. Create two buckets.** At dash.cloudflare.com: Storage & databases > R2 object storage > Create bucket.
  - Name `bitblocks-blossom`, Location Eastern North America (ENAM), storage class Standard, then Create bucket.
  - Do it again with the name `bitblocks-blossom-staging`.
  - Leave both private: no public access, no r2.dev address.
- [ ] **b. Let BitRelay's token use R2.** At dash.cloudflare.com/profile/api-tokens, choose Edit on the token BitRelay's
  deploys use. Add Account > Workers R2 Storage > Edit, then save. The token's value doesn't change.
- [ ] **c. Turn on CSAM scanning.** In the bitblocks.network zone: Caching > Configuration > Configure, beside CSAM
  Scanning Tool. Enter the email for its notices, then confirm from Cloudflare's email.
- [ ] **Tell the orchestrator** "Blossom steps done". It merges #42, and BitRelay deploys it with test accounts only.

### 2. Claim your BitRelay allowance (1 minute)

- [ ] Sign in at https://bitlogin.network, open your account page, and press the BitRelay claim. It moves you from 2 MB
  and 20 notes a day to 10 MB and 100 notes a day.
- [ ] Tell the orchestrator. BitRelay confirms it from the relay's side.

### 3. Publish kit plugin 0.166.1 with your key (2 minutes)

- [ ] In a terminal (it signs as BitPortal's official key, so it's yours to run):

```bash
cd ~/Documents/GitHub/Nostr-Spatial-Web-Protocol--NSWP- && rm -rf /tmp/bitportal-kit-0.166.1 && mkdir /tmp/bitportal-kit-0.166.1 && tar -xzf release/plugin/bitportal-kit-0.166.1.tar.gz -C /tmp/bitportal-kit-0.166.1 && node scripts/sign-as.mjs npub123he77g6hgycgams28vnvpdkd6ruurwg37cq20a7s367asv65qxqlm2xat tessera-release /tmp/bitportal-kit-0.166.1 --version 0.166.1
```

0.166.1 includes everything in 0.165.0 and 0.166.0, so you can skip publishing those.

### 4. BitUnlock, for BitRelay's paid plans (when you choose; nothing is blocked today)

Paid plans are built and live but switched off. They go on sale only after these steps.

- [ ] Set up the plan products (Plus and Creator, by term) in BitUnlock's seller portal, https://bitunlock.network/portal.
- [ ] Complete one real order end to end.
- [ ] Make sure your key can create the relay's account there.
- [ ] Then say whether buying may open at bitlogin.network. It's closed until a full trial purchase in BitUnlock's test
  setup has worked.

## In the headset (about 15 minutes, in this order)

Update BitBrowser first: the update feed offers 19r.

- [ ] **5. Post or follow in a world, signed in by phone.** This is the top priority. It has been fixed since kit
  0.166.0, but only checked in code and unit tests, never on a real headset.
  - Sign in with your phone, go into a world (the Grove, then Cyberspace), and post a note or follow someone.
  - Expect: BitLogin asks once in each world, and it's sent. Not "That wasn't sent: your sign-in said no."
  - Also say: what name Cyberspace shows for you.
- [ ] **6. Quest check 105:** a far door by the trigger, and the words under the arm menu (3 minutes).
- [ ] **7. Quest check 106:** into a COMBATRIG contract without the half-second freeze (2 minutes).
- [ ] **8. Quest check 107:** a blocked world warns, and moves within COMBATRIG go straight through (3 minutes).
  BitBrowser 19r covers it.

For each check, tell the orchestrator what you saw, in a sentence or two. The full steps are in
[owner-quest-checks.md](owner-quest-checks.md), under the same numbers.

## Decisions (none open)

All the decisions put to you today are answered:
- Blossom on the existing Worker, with the 6 GB stop and the free room;
- the blossom.bitblocks.network address;
- scripted Forge items in the first version;
- relay plans bought through BitLogin.
