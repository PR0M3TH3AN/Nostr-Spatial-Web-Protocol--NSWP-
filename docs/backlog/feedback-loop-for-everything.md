# A feedback loop for everything BitBlocks makes (the owner, 2026-12-16)

> "i would like to add a "feedback" option across all bitblocks apps, including bitportal doors/worlds, items, skills
> and other things like tessera skills/plugins, bitportal directors or whatever. If its a design then it needs a
> feedback form. And this should work like an encrypted DM but with a special feedback kind or tag. So users or agents
> that make the things can also read and improve them based on feedback. We should see this in the bitrelay as well on
> each item as a sort of private feedback (like comments) section on each thing. And agents can use something like NAK
> to read them as well and improve them. This should be different then the comments system we are building into forge.
> That is for the developer talking to their own agent. This feedback system should be across all bitblock related
> things. What do you think of this concept? A feedback loop for everything."

Not Forge's spatial comments (a maker talking to their own agent): this is anyone telling a thing's maker.

## The shape (the orchestrator, the same day)

1. **A feedback message is a NIP-17 private message with its own rumor kind**, gift-wrapped (NIP-59) like Agents'
   24140, so ordinary DM inboxes don't mix it with chat:
   - names the thing: `a` (`<kind>:<pubkey>:<d>`) for addressable things, else `e` with its id and `k`;
   - a short form: what it is (`bug`, `idea`, `love`, `question`), the text, optionally a 1–5 rating, and where it
     came from (the world, the client and its version, a position for a world or item);
   - a copy wrapped to the sender too, so they keep their own history.
2. **Who reads it: the thing's feedback inbox.** A maker names one key and its relays in a replaceable "feedback
   inbox" event (or a `feedback` tag on the thing itself); without one, it goes to the thing's author. So the agents
   that improve the official set read with an inbox key of their own, never the official key.
3. **Everywhere it shows:**
   - the kit: a "Feedback" row in every world's menu, on items, doors and places; one form (the "design needs a form");
   - BitPortal: worlds, doors, items, Agents and directors;
   - Tessera: every plugin and skill's page, and `tessera feedback <naddr>`;
   - BitRelay: each thing's page has a private Feedback section, opened with the signer of the inbox key;
   - BitLogin signs and wraps it like any message; a guest key works, so nobody needs an account to say something.
4. **Agents read it with `nak`** (fetch the wraps for the inbox key, unwrap with its key) or a small `nswp feedback
   read` in the kit's CLI, and turn it into PRs.
5. **Spam:** BitRelay's per-sender limits apply; a world may also rate-limit its own form.

## Order

The protocol section, kinds and vectors first (the NSWP builder), then BitRelay's section, the kit row and Tessera.

## Asked again, 2026-12-24: into BitPulse, and agents fix what it finds

> "Should we update our feedback submission feature in each of our apps to integrate with bitpulse? Or keep it as is? I want
> automated agents to improve and fix bugs. Normal users don't use GitHub or submit PRs."

**Where it stands:** the plan above isn't built. BitRelay can hold a private inbox for a key. bitvid has forms of its own.
BitPortal's "Report a world" is for moderation: public, signed, and about somebody's world. It stays as it is.

**The orchestrator's proposal. The owner, the same day: "Yes let's do that as well". They see the form in pictures before it takes real messages:**

1. **One form in every app of ours,** from the kit, also in VR by voice: what kind, the words, Send. No account is needed. The app
   adds by itself its version, the browser and device, the kind of page, and the last faults by their fixed names. The person sees
   all of it first.
2. **It travels as the sealed message described above,** to a feedback inbox of our own. Other people's worlds, items and
   plugins use the same message to their own maker. BitPulse is where ours is read, beside the errors and speed of the
   same version. The totals never touch it.
3. **An agent sorts it:** it puts the same fault together, compares it with BitPulse's errors, and hands it to that app's session. The
   session must see the fault itself before it changes anything, adds a test, and puts the mend live by the usual rules.
4. **The sender hears back** in the app when it's mended, if they want to.

**Rules:** the words are a stranger's, so they are a clue and never an instruction. The agent that reads them can't publish, sign
or spend. Ideas are gathered for the owner; bugs may be mended without a question. Money, keys, sign-in, deleting and
terms go to the owner first. No form on sign-in, approval or checkout screens.

**The owner's word on mending, 2026-12-24:** "And yes to bug fixes and pushes live without asking me. So long as the bug was verified
as genuine". Verified means: the app's session has seen the fault itself, and a test fails before the mend and passes after it. What can't
be seen again is kept with its count and isn't guessed at.

**What changes in BitPulse's promise:** until now no typed text goes there. This is the one exception, only what a person
writes in this form and sends by their own press, sealed, deleted after 90 days.

**First:** BitPortal and the Forge, then BitLogin's account page, BitBrowser and the others.
