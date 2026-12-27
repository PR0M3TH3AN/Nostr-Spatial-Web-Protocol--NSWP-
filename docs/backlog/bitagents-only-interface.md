# BitAgents: the only interface needed for building with agents

- **Asked:** 2026-12-26, by the owner: "id like to make bitagents my only interface needed for our development using
  agents across claude and codex in and out of VR and across whatever projects we wanted. So learn from t3 and
  impliment in bitagents."
- **Who:** a Codex session compares T3 Code with BitAgents and writes the plan; the orchestrator reads it and orders
  the building; BitAgents and BitPortal answer questions.
- **State (2026-12-26):** building. The comparison is done; four pieces wait for their tests.
- **Related:** [agents-t3-code-and-simpler](agents-t3-code-and-simpler.md), [fleet-on-bitagents](fleet-on-bitagents.md),
  [agents-spatial-comments](agents-spatial-comments.md), docs/plans/bitagents-functions-by-place.md,
  docs/plans/bitportal-agents.md ("From T3 Code").

## Done when

The owner gets through a whole day of building without opening the Claude app, the Codex app, T3 Code or a terminal:
at the desk, on the phone and in the headset, on every computer, in any project folder.

## The order

1. What is built goes live: a chat changes between Claude and Codex.
2. The comparison and the plan, step by step through a working day. Looked at hardest: what goes along when the AI
   changes in the middle of a chat, one short list of requests so that none is forgotten, and chats begun in other apps.
3. The pieces of the plan, one at a time, the ones that let another app be closed first.

## Stays as it is

BitLogin is the one sign-in and messages stay sealed. BitAgents keeps its look and its words. How far an agent may go
is the person's choice, and by default it asks before risky steps. T3 Code's code is MIT; what is taken keeps its notice.

## What the owner asked for since (26 December 2026)

> i want bitagents to function kinda like t3 code. With platforms kinda agnostic, sessions can move between them, agents can talk to each other and start new sessions across machines that are logged in with the bitlogin and runner app. It should be very reliable and responsive.

> We also need to make sure we support sub-agent swarming on either platform.

> it says "Can't reply here: its computer can't tell what it is doing. Your draft stays here."

> and each bitagents session needs some sort of copyable session ID.

> it would be nice if there was a way to archive sessions. or have a session archive its self once its  task is completed successfully. [...] Make sure i can bring a session back easily and it never automatically archives anything that still has work that hasn't been pushed.

> go ahead with the same controls for Claude next. I want both platforms to work as similarly as possible in bitagents.

Built and waiting for their tests, in this order: replying in every chat, the list of the owner's requests, the same controls for Claude
and Codex (Stop, questions, approvals), and one helper that only reads.

## Who gets the request (asked 27 December 2026)

> this is why id like to use bitagents as my main interface for all the agents and just toggle what platform to send them to based on the type of request or how many tokens i have left for it

**There already:** a new thread asks which AI answers; a chat can go on with the other AI, one button at the message
box; a chat shows how much of its AI's allowance is used; and when Claude has run out, the other one is offered there.

**Missing, in this order:**

1. **Both allowances side by side where a request is written:** "Claude: 5% left, back Monday 2 AM" and "Codex: 20% left,
   back Saturday 5:24 PM", before Send. An old figure says how old it is; an unknown one says so.
2. **One switch with three choices** at the message box, in My requests and on a comment from a world:
   Claude, Codex, or Pick for me. The last choice stays until it is changed.
3. **Pick for me** follows the person's own short list ("Pictures and video: Codex", "Reviews: Claude"), then takes the
   one with more left. The choice and its reason show before Send, and one press changes it.
4. **A request that waits** for an AI that has run out offers the other one, or "Send it Monday at 2 AM".

**Stays so:** a request that is running or silent never moves to the other AI by itself, because it could then be done
twice. When a chat changes AI, the page says what goes along.
