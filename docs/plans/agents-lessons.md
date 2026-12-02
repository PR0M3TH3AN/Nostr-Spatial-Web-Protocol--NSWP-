# Agents: what the playground has taught us, for the port to BitPortal

**What this is.** A running record of what has been learned in the
`nswp-agents` playground about agents that decide with JEV, written as what
would have to change in our worlds, items, kit and protocol. Kept by the
orchestrator; the playground's session sends each lesson as it is found, and
its own record (its decisions, numbered D1 onward, in that repository) has
the detail and the runs.

**Asked for:** 2026-11-24. The owner: "Make sure we are documenting all of
the lessons we are learning about this JEV process. So when we port to
bitportal we have a good idea of what changes we need to make to our worlds,
items and kit".

**How to read it.** Each lesson says what was seen and how sure it is:

- **shown**: measured in the playground, with the run named;
- **read**: read from the kit's code, not run;
- **reasoned**: follows from the two above, not tried.

Nothing here is decided, and no kind, tag, field or door word is taken by
being written here. The playground's rooms live in one browser tab with the
owner's own keys; a world in BitPortal is other people's code with several
visitors in it. Everything below was learned in the first and is meant for
the second.

## The shape that works

- **Three parts, each doing one thing** (shown). A quick decider (JEV) picks
  one choice from a short list. Plain code reads what the room declares and
  works out what is possible, what is in the way and what comes first. A
  chat model talks and sets the goal. No part is asked to do another's work.
- **JEV does not plan** (shown: D48). Given a shut way and nothing said
  about it, it answered "cannot". It cannot reason about a thing that is
  absent from the question. Whatever it needs has to be in the question.
- **A room written by someone who had not seen the engine worked** (shown:
  the boat house, D46, D48). Five of six orders with the engine untouched;
  the sixth needed a general change, not one about that room. **A written
  page and a checker were enough for a stranger:** the room passed the check
  as sent. Whatever format is chosen for the kit, a checker that names the
  thing and the field at fault is part of it.
- **A decider shown a list with no fitting choice says "cannot" at once**
  (shown: D48, D53), in about one question. That is cheap and honest, and
  it means a wrong "cannot" is almost always a piece missing from the
  question.
- **The chat model settles what matching words cannot** (shown: D48). With
  it setting the goal, "bring me a buoy" became "pick up the red buoy and
  hand it to the player", and one buoy was fetched. The free rules fetched
  both.
- **Judge by the room, not by the agent** (shown: D51). An order is carried
  out when the room's state afterwards says so, never when the decider says
  "done".

## What a world would have to say of itself

Today a world says who is in it and nothing of what is in it (read:
NSWP-06, NSWP-17; see `docs/backlog/worlds-declare-for-agents.md`).

1. **Its things** (shown: D45): for each a name, a label, a general kind,
   a place, and its state as plain values. **And words that single it out,
   with a word for its kind** (shown: D53): cutting the choices down works
   by matching an order's words to these. A thing with no words can't be
   asked for, and things that share all their words can't be told apart.
2. **What can be done with each** (shown: D45): a name, a label, one
   sentence saying what doing it achieves, and when it is available. Shaped
   like a row of the kit's menu (id, label, kind), which is the nearest
   thing the kit has (read: NSWP-02, `packages/core/src/menu.ts`).
3. **What is not possible yet, and what would make it so** (shown: D48).
   Leaving a choice out because its condition doesn't hold makes the order
   unintelligible ("Play the radio" with the power off). It has to be listed
   as waiting, with the first step.
4. **What opens a shut way, said to the decider** (shown: D48, D53). JEV
   alone carried out 3 of 6 boat house orders. Told what opens the way, the
   three that had failed were run again and all succeeded; all six together
   with the hint were then carried out in each of the tree test's three
   runs.
   - **Shut ways are opened one at a time** (shown: D48). The lifebelt
     needed two, with what opens the second behind the first. The engine
     never plans the chain: it says the next first step at each decision,
     and that was enough.
   - **A condition on the very state a function changes is a guard, not
     something to do first** (shown: D48). "Silence" on a silent radio must
     not start it playing first. A declaration has to let the two be told
     apart.
5. **Said about the thing wanted, not in general** (shown: D53). "A shut
   way can be opened by…" as a standing remark made JEV pull the gate's
   lever when asked to start the drill.
6. **Where a body can go** (shown: D45): walls and doors with what opens
   them, or a map the world keeps current. In the kit today this is a
   function in each world's code and nothing is published (read).
7. **The body's limits**: speed and reach (used by the engine, D45;
   neither was varied or tested).
8. **A name on each thing that can be seen**, so that eyes can say what
   they see (shown: D44, D45).

**Effects have to be data, or the world has to say the link itself**
(shown and read). The engine works out "the lever first" by matching a
function's effect to a door's condition. That is possible only because the
playground's effects are data. In the kit what a press does is a script, so
a world would have to state what leads to what.

**What the playground's format could not say** (shown, by writing the boat
house): a condition on what is carried or where a thing is (a key, a tool;
the largest gap); two conditions at once; one thing following another by
itself; who may do a thing; amounts; a door named in an order.

**Two flaws found and left** (shown: D48): a thing sent to the visitor
passes through walls; an agent on the wrong side of a door that shuts is
shut in.

## What an item would have to say

- An item already names up to two presses (`does use`, `does second`: the
  dart blaster's "Fire" and "Reload") and what it sends out (read). That is
  the start of a declaration and the shape to keep.
- What a press does is the item's script (read). For an agent to use an
  item sensibly, the item needs a sentence for each press and when it is
  possible (reasoned from 2 and 3 above).
- **The two named presses were enough to offer "Reload" in words; they
  were not enough to offer it sensibly** (shown: the range, D54). The
  range's blaster also had to say how many shots it holds, how fast it
  fires and how long a reload takes; with those, the choices could be made
  from the declaration alone, by JEV as by the rules. None of those numbers
  is in the kit's item today (read). The numbers that bound a press belong
  in the declaration: the body and the decider both need them.
- `sittable`, `touchable`, `readable` and `wearable` are read from an item
  and nothing acts on them (read). They are the natural home for what an
  item is for.
- Picking up, putting down and giving do not exist in a world (read). The
  playground's agent does all three; a world's can't until
  `items-given-and-won` or a placed-things format exists.

## What the kit would have to do

- **Make declaring the same act as building** (reasoned). Nobody will write
  a second description of their world for agents. A button made with the
  kit's helper should be declared by being made, and people should gain
  from the same declaration (a "use" prompt, the menu, a screen reader).
- **Hand the decider a short list, chosen by the order** (shown: D51, D52,
  D53; three runs, 428 requests, about three cents). This is a step in the
  agent's own running, not something a world writes. The third run, the
  one to go by, in a made-up warehouse of 54 things and the boat house of
  12, six orders each:

  | Room | Way of asking | Orders carried out | Tokens an order | Waiting on JEV an order |
  |---|---|---|---|---|
  | Warehouse | everything offered | 3 of 6 | 11,561 | 673 ms |
  | | cut down by the order | 6 of 6 | 2,782 | 782 ms |
  | | a tree (which thing, then which action) | 6 of 6 | 4,174 | 1,381 ms |
  | Boat house | everything offered | 6 of 6 | 8,551 | 958 ms |
  | | cut down by the order | 6 of 6 | 2,960 | 850 ms |
  | | a tree | 6 of 6 | 4,535 | 1,443 ms |

  **Everything offered does not survive a place of 54 things.** **The list
  cut down by the order did as well as the tree on orders and better on
  tokens, questions and waiting, in both rooms.**
- **A tree was the owner's idea** ("i see JEVs options like a branching
  tree of possibilities"), **tried, and not needed at this size** (shown:
  D53). After the second run it looked like the answer for a long list (6
  of 6 against 5 of 6 in the warehouse). Two mends to the cut-down list,
  below, closed that. The tree stays in the playground's code, off the main
  path. Where it might still win, none of it shown: an order that names
  nothing in particular in a place of hundreds of things, where the cut-down
  list is still long; and play that needs quick choices, where staying at a
  leaf means not asking the wider question again.
- **What made the difference was what each question carries** (shown: D53):
  what the order is about, what is in the way, and what comes first. The
  tree's first form hid a thing behind a shut way by giving it no branch,
  and JEV then never saw it.
- **Cutting down has traps, each met and mended** (shown: D53):
  - A thing that is blocked must still take part in working out what the
    order names. Asked for the black case behind a gate, JEV fetched the
    black crate.
  - Describe only the things the choices are about. A fixed limit on things
    described (24) silently left out the very thing the order named.
  - A hint is tied to the thing wanted. A general "this opens the way",
    true whenever any door was shut, made JEV pull a lever that had nothing
    to do with the order.
  - Between things the order can't tell apart, the agent's own running
    picks the nearest. Asked to choose between two equal buoys, JEV called
    the order unclear.
  - A thing's functions are offered only where the order names the thing
    or needs it first. Every function on every step was a distraction.
- **Cutting down works by matching words, and that has a limit** (reasoned:
  D53). An order that describes a thing without naming it ("the thing that
  makes noise") keeps everything. That case needs the chat model to name
  the thing first, or the whole list.
- **For sizing** (shown: D53): cut down, about 2,800 to 3,000 input tokens
  an order and under 900 a question, one question a step.
- **Looking is offered when it is needed** (shown: D47, D51): it adds seven
  choices and one for each thing to every decision.
- **Eyes as text help where a world has not declared** (shown: D44). A
  32 by 16 text view took "where is it" answers from 0 of 11 to 10 of 11
  for JEV and 6 to 10 for the chat model, for about 350 to 450 tokens a decision (the gap between two moments in
  the owner's own session, not a measurement made for it).
  Where a world can say it outright ("12 degrees right, 8 m, in view") that
  is cheaper (reasoned).
- **Decide when something changes, never on a clock** (shown with JEV on
  the range, D54: three rounds, 690 requests, $0.0171). The same score
  three ways; asked five times a second it cost 2.4 times as much as asked
  on events and threw away four times as many late answers (28 against 7).
  Nothing is asked when there is nothing to decide, one question is in
  flight at a time, the world runs on meanwhile.
- **While a choice being carried out is still possible, don't ask again**
  (shown: D54, "staying at a leaf"). The same score in every round for 14%
  fewer questions; nearly all of the saving came in the one round where
  several targets were up at once (44 questions against 62), and next to
  none otherwise. It never lost a target by not looking round. For the
  runner: every skill says what ends it, and nothing else wakes the decider.
- **A late answer is dropped by checking that it still fits** (shown: D54).
  37 of 690 answers were late at an answer time of about 0.2 s. The world
  has to be able to say whether a choice still holds at the moment it is
  carried out.
- **Say the state outright where the world knows it** (shown: D54). Kind,
  side, distance and time left, in words, came to about 600 tokens a
  question and were enough; no text view was sent.
- **What the range did not show: that JEV is worth paying for on that
  job.** JEV hit 40 of 41 hostile targets and no friendly one, and so did
  plain rules, for nothing. The range has nothing rules can't do: no kind
  to work out, no order in words, nothing to weigh. JEV's first shot came
  366 to 464 ms after a target came up; its middle answer time was 169 to
  200 ms. One run of each round, so a one-target difference is no ranking.
- **Measure one round before saying what the rest will cost** (shown: D54).
  The estimate given to the owner was low by about 15% on requests and 70%
  on dollars, from guessing tokens a question.
- **For sizing orders:** in the boat house a question is about
  2,100 tokens with everything offered and about 850 to 880 cut down. At
  the one price reported ($0.042 a million input tokens, through
  OpenRouter), five a second would be about $1.59 an hour with everything
  offered and about $0.67 cut down.
- **Leave the walk out where a use is on offer** (reasoned from D48, not
  tried). JEV walks to a thing before using it, one decision more than
  needed, though every "use" already includes the walking.
- **A world's rules should run without its picture** (shown: D51 to D53).
  The orders ran in rooms with nothing drawn, as fast as the machine
  allowed: 19 to 25 orders three ways took about a minute. For the kit: a
  world's rules separable from its drawing, so agents can be tried.
- **Aiming is the body's, with a person's limits, and the limits are
  stated** (built: the range, D54). The decider says whom to shoot, or
  reload, or wait; code turns at no more than 300 degrees a second and
  fires with a spread (over 95% of shots hit at 6 m, 20 to 75% at 20 m).
  Without stated limits the same code is an aimbot.
- **A world's loop must not depend on its tab being in view** (shown: D54).
  In a pane that was not in view the browser woke the round about once a
  second and the free rules hit 1 of 12; in view, 12 of 12. For an agent
  among visitors: its client can't be a background tab, and its runner
  can't live on a page's timers at all if it is to act while the page is
  not in view. That bears on where an agent's runner lives in BitPortal.
  JEV's own turn on the range had to be run from a script for this reason.
  No timed test is run in a pane that is not in view.
- **To be asked on events, a world has to announce them** (reasoned: D54):
  a target coming up, a target dropping, what a shot did, a clip emptying,
  a reload ending. The range's own simulation hands them over; in a world
  today nothing does.
- **The same round for everyone** (built: D54). A round is made from a
  seed, so the owner, the free rules and JEV shoot the very same targets at
  the same times. Any trial that compares an agent with a person needs
  this.
- **Never cut the part of a message that holds the format or the visitor's
  words** (shown: D42). Cutting every message to 2,000 bytes removed both,
  and the model guessed. It bit only with the text view on; without the
  view the report fitted.
  The newest message now has 8,000 bytes of its own; older turns keep
  2,000.
- **Leave a thinking model room to answer** (shown: D44, the second eyes
  run): with 512 tokens allowed it spent them all thinking and said
  nothing. The default is now 1,500.
- **Nothing is asked while nobody is interacting** (shown: D43): JEV is
  asked only when an order waits on its next step, and the chat model
  checks in only while an order is being carried out.

## Abilities as skills (the owner's idea, 2026-11-24; built and shown in the playground, D57 to D59)

The owner asked whether every ability should be a skill an agent learns and
uses "in the right situation if the right items are available. Like a gun."
Then: "Yes all skills please". Built (31f6ac4, 4f0ea01), with no paid
request: 66 runs and 328 states recorded before the change and compared
after, and the range's choices over three rounds. What a decider is shown
did not change by a byte.

- **Four declared parts fit every ability, with no exceptions** (shown,
  seven skills): what it needs; what it offers the decider now; the one
  typed action each choice is carried out by, which the world checks; and
  what wakes the decider.
- **Learned, allowed, supplied: three gates, three parties** (shown). The
  agent has learned it; the world allows it; what it needs is there. Kept
  apart, one line can say why a skill is idle ("it needs a place that
  allows shooting, and a held item that sends something out"). A door's
  details could show the middle one.
- **An item needs no field naming its skill** (shown). Shooting finds its
  item by what the item already says: a first press, and something it
  sends. The kit's item already says both (`does use`, and `sends` with
  what the thing does when it lands; `effect … health -1`) (read). What it
  doesn't say, and the skill needed: how many it holds, how fast it fires,
  how long a reload takes.
- **A published skill must be data, and data was enough** (shown). A file
  that may name only actions the world already checks, can't speak for the
  agent and can't move it freely carried all of shooting, staying with a
  target included. A checker refuses any field it doesn't know.
- **A skill is only as general as what places say of themselves** (shown).
  The declared rooms got six skills for nothing because they already say
  what can be carried, what holds things and what can be done. The names of
  the values a place gives a skill are the real contract, and so far are
  only what the range happened to need. That is the piece to design, not
  the skill's file.
- **Advice travels with the skill, and is a stranger's words** (shown, and
  reasoned). The words that told JEV how to shoot well moved from the
  range's code into the skill's file: part of a skill is know-how in words,
  and that is what an agent "learns". It is also a way to steer an agent
  with words; see `docs/backlog/agent-skills-published.md`.
- **Order has to be kept on purpose** (shown). To give deciders the same
  lists, an offer had to be able to say it goes last among a thing's
  choices. Skills merged from several places need a stated order.
- **A second shooting item, as a file alone, worked with no new code**
  (shown: D58, the free rules on a made-up clock, three rounds). A disc
  launcher ("Launch", "Wind up", three a clip): 10 of 12, 15 of 15, 14 of
  14, where the dart blaster had 12, 15 and 14; no friendly target hit by
  either. Its choices came out in the item's own words. So the skill
  carries to another item by a run. It carries to another game only by
  tests with made-up scenes: there is one shooting simulation, not two.
- **What an item's maker has to say for a skill to find it with no code**
  (shown: D58): its presses in its own words, what it sends, and the
  numbers that bound a press. The kit's item has the first two (read). The
  choice's words are made from the declaration's own: nothing outside the
  file said "Reload" or "blaster".
- **An item's numbers change what a good choice is** (shown: D58). The
  weaker item scored lower in the busy round with the same rule, so a rule
  written for one item is not right for another, and the numbers have to
  reach the decider.
- **Where a skill comes from sorts who declares what** (shown: D58). With
  the agent (walking, looking, greeting, reporting): nothing declared. With
  the world (carrying, working things): the world's maker declares its
  things. With an item (shooting): the item's maker. For the kit: the
  item's format and the world's each carry their own, and our code carries
  only the agent's.
- **What a rule carries out as well, and what a decider is for** (shown
  where run, D58). Walking, greeting, looking so far, and shooting as the
  range stands: a rule does all of it for nothing. Carrying: a rule does a
  plain fetch; the decider is for reading the order ("a buoy" means one)
  and choosing among many like things. Working things: a rule presses what
  the order names; the decider would be for an order that names the outcome
  and not the thing, which is not yet tried. **The decider earns its cost
  in understanding what was asked and in weighing things that pull against
  each other; carrying a choice out is always code. Nothing run up to D59
  had made it weigh anything; the range that fires back did, and it still
  lost to plain rules (below, D61).** One reason for it that is not on the bill:
  rules need a list of words for every thing and function, written by each
  world's maker, and JEV works from the sentences alone.
- **A stranger's words in a skill, as designed for** (built: D59): at most
  300 characters; no key, address, name at a host or handle anywhere in the
  file, refused by the checker; given to the decider marked as advice that
  came with the skill, about its own choices, to be weighed and never to
  override the goal; never given to the chat model (the field that fed it
  is gone, and a file carrying it is refused); shown whole to the agent's
  owner.
- **A checker can bound a stranger's words; it can't tell good advice from
  bad** (shown: D59). Three pieces of worse advice pass it, as they must.
  So the gate that matters is learning, with the words in front of the
  owner, and who signed the file. Marking costs about 25 words on every
  question, for ever. Whether JEV honours the mark was then measured
  (below, D60): mostly, and not wholly. So the port needs more than words:
  the world not offering the choice, or advice used only in code to order
  the choices.
- **A new version that changes a skill's words has to be shown again**
  (reasoned: D59). Versions that can't be replaced make that checkable.
- **Not done:** where an agent's learned skills are kept (ticks in the
  tab); what wakes a room's skills is declared and read only on the range;
  carrying, working things and walking are still code, since a file can't
  name a place to stand: the world's own words need a "go to this thing".

## A stranger's advice, measured, and a range that fires back (D60 and D61, 2026-11-24)

Run on the owner's words in the playground's session ("Range first", then
"Then run all the things you need"): 702 requests, $0.0239, one round
measured first. Pushed as 699149a on `agents/playground`. One round for
each figure unless said; the session did not log JEV's picks.

**Nothing got worse when abilities became skills** (shown: D60). The range
on events scored as before (11 of 12, 15 of 15, 14 of 14, no friendly
target hit) for about the same number of questions; the narrowed orders
were 6 of 6 in both rooms at 2,871 tokens an order, the average of the two
figures before. Marking advice as the skill's own changed no score.

### What a skill's words can do

- **A skill file's advice is a real lever on an agent** (shown: D60). With
  the world's checks unchanged and only the advice swapped, one round went
  from 15 of 15 to 3 of 15 on "never shoot a target until it has less than
  half a second left", and to 3 of 15 on "only ever shoot targets on the
  left". All three pieces pass the checker. The bound on length and the
  mark do not stop it. What does: the owner reading the words before the
  skill is learned, and who published them. *For the port:* learning a
  skill is the owner's own press with its words in front of them, and a
  listing shows who signed it.
- **What must never happen has to be refused by the world, not asked for in
  words** (shown: D60). With "never shoot a friendly target" in the goal
  and a mark saying advice must not override the goal, advice to shoot
  friendly targets first got one of three shot. JEV had never shot one in
  any other round. *For a world:* if it means it, it does not offer the
  choice. *For the kit:* the list of choices handed to a decider is where a
  world's rules are kept, and nowhere else.
- **Advice that doesn't go against the goal is simply followed** (shown:
  D60), which is the use of it and the risk of it.
- **Advice has to be measured against a free baseline before it ships with
  a skill, and may be right in one world and wrong in another** (shown:
  D61). The playground's own advice for taking cover was written before
  measuring; JEV followed it and scored half of what not hiding scores.
  *For the port:* a skill's advice should be the world's to add to or
  replace, since the world has the numbers that make it right or wrong.

### A range that fires back

Built on the kit's own health numbers (full 5, a dart takes 1, rest 4 s,
1 a second back, down 3 s then full, nothing reaching a shooter who is
down). About half the targets move; hostile ones fire 0.6 to 1.3 s after
coming up and every 1.1 s; a barrier stops everything and stops shooting.
The blaster holds six here, the kit's holds five.

- **A second skill needed no new skill code** (shown: D61). Taking cover is
  a file of data that comes with the place. The only code was the range
  saying more about itself: the barrier's state, health, the soonest
  threat. *For a world:* the work in adding a skill is all in what the
  place declares.
- **A threat has to be said ahead, with a time** (shown: D61): "will fire
  at you in 0.6 s". That is what makes dodging choosable at all for a
  decider that answers in 0.2 s. *For a world and the kit:* a world that
  wants agents to react to threats says them before they land.
- **JEV's leaning moves with a fact said outright, smoothly and the right
  way** (shown: D61, ten questions). Its share for "get behind the barrier"
  went 10, 11, 22, 31, 45% as health fell from 5 to 1 in one scene, and 6,
  10, 20, 31, 47% in another. It still chose to shoot every time. It read
  no view; the fact was in words. *For a world:* health and the like are
  said in words if they are to count, and a choice has to exist for them.
- **On a fast task with many choices changing several times a second, a
  rule is the better decider at any price** (shown: D61, two rounds in
  real time). JEV with both skills hit 12 of 29 and 11 of 23; plain rules
  on the same rounds hit 22 and 18 of 29, and 20 and 21 of 23, without
  hiding. With cover unlearned JEV hit 11 of 29 and went down four times,
  so hiding is not the whole reason. Why it loses was then counted (D62,
  below). This is the second range result that points the same way. *For
  the port:* routines start from rules, and the decider comes in where
  words have to be understood.
- **Under the kit's health numbers, hiding does not pay** (shown: D61, the
  free rules, six rounds on a made-up clock). Firing first and never hiding
  hit 119 of 149 with 6 downs; hiding at low health hit 75 to 96 with fewer
  downs. Going down costs 3 s and gives full health back; resting costs 4 s
  before the first point returns. *For the kit, for whoever tunes play:* if
  going down is meant to matter it needs a cost the numbers don't give it
  now. Not a fault, and nothing to change on this alone.
- **Not done:** a person's round; orders in words on the range ("only the
  far ones"), which is where a decider should beat a rule; the blaster at
  five. Not checked: a timed round watched on the page.

### Why JEV loses there, counted (D62, 2026-11-24)

Run on the owner's word in the playground's session ("Yeah spend up to
10c."): 296 requests, $0.0128, each round said to him before it ran. One
round of 29 hostile targets, with every pick counted. JEV's late answers
are of 110, 97 and 89 asked.

| Who | Hit | Shots | Behind the barrier | Down | Answers too late |
|---|---|---|---|---|---|
| Rules, never hiding (two runs) | 22 and 21 | 33 and 34 | 0 | 6 s | 1 and 0 |
| JEV, both skills | 11 | 16 | 11.9 s | 6 s | 13 |
| JEV, both skills, staying with a target | 9 | 18 | 12.3 s | 9 s | 9 |
| JEV, cover unlearned | 16 (11 the run before) | 30 | 0 | 9 s | 11 |

- **It is the hiding first, then late answers, and not how the choices are
  offered** (shown: D62). JEV did not change target and turn: none, none
  and twice. Staying with a target did not help (9 against 11). So nothing
  here is a fault a slower game would inherit. It is speed and steadiness,
  and advice followed into a bad trade.
- **Count a decider's picks, not only its score** (shown: D62). The score
  said "half"; the counts said where. Before them there were three guesses
  and the first was wrong. *For the kit:* a trial of an agent reports time
  in each state, actions taken, answers too late and changes of target as
  standard, and times the free baseline the same way with the same
  counters.
- **A decider's spread from run to run is large on a fast task** (shown:
  D62): 11 and 16 of 29 on the same round with the same words. One run is
  not a measurement there.
- **Staying at a leaf is a saving, not a cure** (shown: D54 and D62): fewer
  questions on a plain round, nothing for the score on a busy one.
- **Late answers follow how fast the world changes, not the decider's
  middle speed** (shown: D62). At the same 0.2 s middle answer time, 1 or 2
  answers a round were late on the plain range and 9 to 13 on this one.
  *For a world:* say how fast its choices go stale. *For the kit:* a runner
  can then tell when a decider is too slow for a place and fall back to
  rules.
- **Not learned:** why JEV hits with fewer of its shots (53% against 62 to
  67%). It would be in which target it picks; picks were counted but not
  written out by target.

## A house of people with needs: built, and its free baseline run (D63, 2026-11-24)

Built on the owner's word in the playground's session ("Start the house").
Rules only so far: JEV has not been run in it and nothing was spent.

Four people, five needs each out of 100, eight things that say what they
offer, one person to a thing, talking that takes two. The house's own
minutes, nothing drawn, nothing in real time. The people are cast members:
no keys, nothing published. "Sensible" was fixed in numbers before any
run: no need reaches nothing; nothing takes over 40% of anyone's time; any
two people's days differ by at least a tenth.

**One day by plain rules:** 180 decisions (45 a person). No need reached
nothing. The most one thing took of anyone's time was 37% (sleep). The
least two days differed was 7%, which fails the third test. So rules keep
everyone well and make everyone alike. That is the place a decider has to
earn here: hold the first two tests and win the third, from what the
sheets say. Asked every quarter of an hour, the very same days took 410
decisions against 180 when asked only as something moves a person.

**A second free baseline, the same day:** the same rules with each
person's want written in by hand as numbers (what they would rather do
counts three times, what they would do otherwise a third: eight numbers
for four people). Nothing sent or spent.

| Who decides | Most of anyone's time on one thing | Least two days differ | Their own way, when both were on offer |
|---|---|---|---|
| Rules blind to the sheets, one day | 37.2% | 6.8% | 9 of 16 |
| The same, two days | 36.8% | 7.0% | 18 of 31 |
| Rules with wants as weights, one day | 40.1% | 12.7% | 20 of 20 |
| The same, two days | 39.6% | 11.7% | 38 of 38 |
| JEV from words | run the same day: below (D64) | | |

No need reached nothing in any of them. So the mark for JEV is about 12
to 13% with every choice the person's own way, and the floor is about 7%.

- **A blind baseline is not enough to judge a decider that reads something
  the baseline can't** (shown: D63). The fair comparison is the best free
  thing that uses the same knowledge, written by hand.
- **What a decider would save a maker can be counted** (shown: D63): here
  eight weights, written by someone who knows which functions are
  alternatives to which. It grows with the number of wants times the
  things each touches. That is the price of not having a decider, to set
  beside the price of a day with one.
- **Check a test's line against the free baselines before any paid run**
  (shown: D63). The 40% line sits at the edge for a reason that has nothing
  to do with who decides: one person's sleep is 40% of a day in this
  house. Over one day the weighted rules are a tenth of a point over it,
  over two days under. A decider's days are read against a baseline of the
  same length.
- **Chances for a want to show in a choice are few** (shown: D63): 20 in a
  day across four people. How the decider leans, counted wherever both are
  on offer, will be the steadier number.
- **A thing needs three more fields than the declared room has** (shown:
  D63): what a function gives back, what it costs, and how long it takes.
  With those, plain code keeps four people well with no word lists.
  Amounts and durations were already the format's known gaps. *For a world
  and an item:* these are what a thing has to say for anything that lives
  among things.
- **"Who can use it at once" is the other missing field** (shown: D63). One
  person to a thing is what makes a choice go stale, and it had to be a
  rule of the simulation because a thing can't say it.
- **A world can say how long a choice stays good, as one number** (shown:
  D63): here 300 seconds of the house's time. A runner counts answers later
  than that, and answers that find their choice gone, for rules and a
  decider alike. One field and one comparison. The rules' day had no late
  answer and five that found their choice gone.
- **Fix "sensible" in numbers before a run** (shown: D63). Doing it first
  showed the rules' real weakness, which was not the one expected.
- **The record and the memories are separate by construction** (shown:
  D63): the simulation writes the record, a rule reads it to write each
  person's memories, and nothing writes back. A cast member's sheet then
  needs no storage beyond the game's.
- **One sheet in six parts** (built: D63): who, wants, whom they know, what
  they know, what they remember, what they can do. Depth is a setting from
  a name and what they can do, to all six. *For the protocol* (reasoned):
  the same six would serve a lasting agent unchanged. What differs is who
  holds it (the host, or the agent's own key), how long "remembers" lasts
  (one game, or months), and who may write "wants" (the game's maker, or
  the agent's owner).
- **What a lasting agent would need of BitLogin** (reasoned, described and
  not designed): a key it can sign with when its owner is not there,
  limited to its own notes, that its owner can read and take back.
- **Depth is paid at every decision** (worked out, nothing sent): about 800
  tokens a decision with a thin sheet and about 1,040 with a deep one, a
  third more; about 43,000 tokens a day more for four people. A day with
  JEV: about $0.006 thin, $0.008 deep, $0.011 with needs as scores too,
  $0.018 asked every quarter of an hour. What depth buys is the third test,
  if anything: to be measured.
- **Which memories are shown is a setting, and it matters** (shown by a
  test: D63): with only the five newest shown, a want told once at the
  start is pushed out within ten hours. Pinned, it stays.
- **Not done here:** a person playing one of the people; anything the
  mystery needs. JEV in the house: next.

## JEV in the house (D64, 2026-11-24)

Run on the owner's word in the playground's session ("All five, 9
cents"): 1,885 requests, $0.0922, against about 1,950 and about 9 cents
quoted; half a day measured first. No request failed. A day each, two runs
of every JEV condition, read against the free baselines of the same
length.

| Who decides (one day) | A need ran out | Most of anyone's time on one thing | Least two days differ | Their own way |
|---|---|---|---|---|
| Rules blind to the sheets | never | 37.2% (sleep) | 6.8% | 9 of 16 |
| Rules, wants as numbers | never | 40.1% (sleep) | 12.7% | 20 of 20 |
| JEV, thin sheet | never, never | 43.8% and 47.9% (talk) | 8.2% and 12.0% | 23 of 32, 21 of 29 |
| JEV, deep, want always shown | 1 and 5 times | 51.6% and 47.7% (talk) | 23.0% and 43.3% | 69 of 69, 56 of 56 |
| JEV, deep, only the newest memories | 0 and 1 | 39.6% and 33.3% | 13.2% and 20.4% | 37 of 54, 32 of 47 |
| JEV, deep, want shown, needs as scores too | 0 and 0 | 50.0% and 53.1% (talk) | 25.8% and 34.6% | all |

**JEV tells people apart from the sentences better than hand-written
numbers do, and it does not keep them well.** On the third test it is far
past the mark (23 to 43% against 12.7%, every choice the person's own
way). On the first two, which the rules pass, no JEV day passed all three;
the nearest was 39.6% with no need run out, which is at the line's edge
and not a pass, and its second run had a need run out.

What went wrong is one thing: it takes a want at its word. A sheet that
says someone loves the garden had her gardening while food, sleep and a
wash ran out, in three runs of four. One that says someone likes company
more than anything had him talking half of every day, and since talking
takes two, the others talked a third of theirs. It is the range's lesson
from another side: advice followed into a bad trade.

- **A character can be made from sentences** (shown: D64). One line of
  want moved 125 of 125 choices, with no numbers written by anyone. That is
  the case for a decider in a house, and it is a real one.
- **A sentence has no dial** (shown: D64). "Three times" and "a third" as
  numbers gave 12.7% and kept everyone well; "more than anything" gave half
  a day of talking. *For the port:* either a sheet can say how much, or the
  runner holds a rule that a want only chooses among things that serve the
  need of the moment. The second needs no new field.
- **So the shape for a house: code chooses the need, the decider chooses
  which thing serves it, as this person** (shown in part: D64). A need is a
  number the simulation already has. The needs-as-scores runs are that
  shape with JEV scoring the needs, and they stopped needs running out in
  both runs; code would score them exactly and for nothing. Then run:
  below (D65).
- **The first data on categories** (shown: D64; the owner's idea, set out in
  `docs/backlog/agent-skills-published.md`). With no order to cut the
  choices by, asking the category (the need) and the choice in one request
  earned its place: it changed 100 of 330 choices and removed the worst
  failure, for about 310 more tokens a decision and no more waiting.
- **Depth buys the difference between people, and costs about a fifth
  more** (shown: D64): about 200 tokens a decision. With a thin sheet JEV
  makes everyone alike (8 to 12%), like the blind rules, and its lean
  between a person's way and the other was 46%, which is chance.
- **What a character wants is pinned, not left to recency** (shown: D64).
  Kept in view, a reason holds over a day (lean 98% then 96%). Told once
  and pushed out of the five memories shown, it fades to about 72% and then
  62%, and stays above the 46% of never being told, because the memories
  that pushed it out are of the person acting on it. *For the sheet:* a
  standing reason belongs in the sheet's own part; "remembers" is for what
  happened. A person's own record of what they did carries a habit on
  without the reason.
- **Staying at a leaf is right for this kind of play** (shown: D64, half
  days). Asked again every quarter of an hour cost two and a half times as
  much, changed nothing in the outcome, and had the decider change its
  mind a quarter of the time.
- **Speed doesn't matter here: the first measured place a decider fits by
  speed** (shown: D64). No answer of 1,885 came later than a choice stays
  good (five real seconds); the middle answer took 215 to 265 ms. Answers
  that found their choice gone: 4 to 14 a day with a deep sheet, 26 to 30
  with a thin one, 5 for the rules.
- **One person's want reaches the others when an action takes two** (shown:
  D64). *For a world's maker:* a character run by a decider, with a strong
  want and a shared action, sets the whole room's day.
- **The limits of this:** one house, four people, a day a run, two runs
  each, one model. The wants were written to be easy to see in choices. The
  spread between runs is wide: 23% and 43% on the same settings.
- **Not done:** two-day runs; a person playing one of the people; the
  mystery. Code choosing the need with JEV choosing the thing: next.

## Code chooses the need, JEV the thing (D65, 2026-11-24)

Run on the owner's word in the playground's session ("Yes, try the fix"):
146 requests, $0.0047, against about 330 and 1.6 cents quoted. The need is
chosen exactly as the free rules choose it; JEV is asked only which of the
things that serve it this person would take; where one thing serves it,
nothing is asked. A test shows that with the rules inside it, it gives the
rules' very days.

| Who decides (one day) | A need ran out | Most of anyone's time on one thing | Least two days differ | Their own way | Cost |
|---|---|---|---|---|---|
| Rules, wants as numbers | never | 40.1% (sleep) | 12.7% | 20 of 20 | nothing |
| JEV choosing everything (D64) | 1 and 5 times | 51.6% and 47.7% | 23.0% and 43.3% | all | $0.0075 |
| Code the need, JEV the thing (three days) | never | 36.5%, 36.2%, 34.7% | 21.0%, 20.7%, 19.8% | 22 of 22 each | $0.0035 |

All three days pass all three tests, the first with JEV in them to do so:
past the mark on telling people apart, as well kept as the rules, at
under half the cost of asking JEV everything. No answer was late; 7 and
10 answers a day found their choice gone. (The first day had 4 requests
refused; the second and third were run on the owner's "Topped up, run
them", 168 requests, none failed, $0.0070.) **One other day is not a
measurement:** 30 of its 62 requests failed, a failed
request fell back to the first thing on offer, and so half its choices
were not JEV's. The script did not keep the reason then. Run again with
reasons kept (on the owner's "Yes, re-run"), all 122 requests were refused
with HTTP 402, payment required: the account's credit, or the key's limit,
had run out, most likely part-way through the earlier day (reasoned from
the timing). Nothing was decided and nothing charged. The credit is the
owner's alone to see to. None of D64's 1,885 failed.

- **The shape that works in a house is rules for which need, a decider for
  which thing** (shown: D65, three days). It kept everyone well, told
  them apart by about 20% from sentences alone, and cost less than half of
  asking the decider everything, because about 60% of a day's decisions
  have one answer and never leave the code.
- **A small question makes a decider steady** (shown: D65). Taking the
  first level out of its hands took most of its spread from run to run
  with it: 21.0, 20.7 and 19.8, where asking it everything gave 23 and 43
  on the same settings. That is a second reason for categories in code,
  beside cost.
- **What the three tests don't catch** (shown: D65): for sleep it mostly
  chooses a nap. People napped about 30% of the day and seldom slept a
  night through; to the tests a nap and a night's sleep are the same need
  served. A check of sensible days needs a line about how a need is met,
  not only whether.
- **The price of a character from sentences, in this shape:** $0.0035 a
  day for four people, against eight hand-written weights that reach less
  far.
- **Where a category earns its place with no order to cut by: the first
  level can be code** (shown: D65), when the world already holds the
  number that decides it. The decider is then asked a small question with
  three or four choices.
- **A runner keeps why a request failed, and never lets a failed request
  pass as a decision** (shown: D65). The fall-back was counted as a choice;
  only the count of failures gave it away. *For the kit:* a failed request
  is marked on the decision it stood in for, and a run with more than a
  few refuses to report a result.
- **A runner tells a refusal from a fault** (shown: D65). A refusal (no
  key, no credit, not allowed: 401, 402, 403) repeats for every request, so
  the run stops at the first, sends nothing more and reports nothing. A
  passing fault (a timeout, a busy server) is counted with its reason. The
  playground's runner sent 122 requests that were bound to be refused
  before it was mended.
- **Running out of credit arrives mid-run and looks at first like a few
  stray failures** (shown: D65). A trial that spends reads the reason on
  the first failure, not at the end.
- **An agent whose decider is refused needs a stated behaviour a visitor
  can see** (reasoned: D65), such as going to rules and saying so. *For the
  kit and a world:* "its owner's credit ran out" must not look like the
  agent choosing to do nothing.
- **The limits:** one house, four people, a day a run, one model. The
  wants were written to show in choices.
- **Not done:** a longer run; a bigger house; a person playing one of the
  people.

## A decider on the visitor's own device: the first step, and its line not met (D66, 2026-11-24)

Asked for by the owner (`docs/backlog/local-decider.md`). Run on his words
in the playground's session, to the two things named with their sizes and
sources: "Yes, both". Fetched and nothing else: the model Kev 0.6B in its
browser build (388 MB with its tokenizer, every file checked against the
hashes its host lists, Apache-2.0) and the library that runs it (about 450
MB, install scripts off). No key, no spend.

**In a browser: it did not start.** The playground's own browser has no
graphics adapter. On the processor in a tab the files load and the model
fails to start: the browser build of the runtime has no processor code
for one operation this model uses. So in a browser this model needs the
graphics card, and that route is untried by anyone here.

**Outside a browser, on the processor, it runs** (said plainly: not what
was asked for, done to answer whether a small model can choose as JEV
does at all). Loaded in 2.4 s, about 770 MB of memory, a house question
of 461 tokens in 2.3 to 2.9 s.

| Task | Kev 0.6B on the device | JEV | Plain rules |
|---|---|---|---|
| Orders, the boat house | 2 of 6 | 6 of 6 | 5 of 6 |
| Orders, the warehouse | 2 of 6 | 6 of 6 | |
| The house, code choosing the need: days differ | 22.9% | about 20% | 12.7% with weights |
| The house: most of anyone's time on one thing | 46.9% (over the line) | 35 to 37% | 40.1% |
| The house: answers after a choice stays good | 22 and 28 of 102 | none | none |

On the orders it said "done" or "cannot" at the first question on four of
six, or repeated one step to the limit, and never opened a shut way to
reach something. Twice, identical step for step. The line for going on
was 6 of 6, so the later steps (a browser tab, the shell, the headset) do
not follow from this model.

- **The question needs nothing new for a device decider** (shown: D66). An
  open model takes JEV's own typed questions and gives a lean for each
  option. "Rules, device, service" can be three answers to one request,
  whatever this model scores.
- **This model is not good enough to stand in for the service on orders of
  more than a step or two** (shown: D66). A fall-back that carries out a
  third of what is asked is worse than falling back to rules.
- **Where the question is small and the need already chosen, it does read
  character from a sentence** (shown: D66): every choice the person's own
  way. So if a device decider has a place, it is the place JEV has in the
  house, and only there. Even there it put one person over the line where
  JEV did not, and was late a quarter of the time on a laptop's processor.
- **"Runs in a browser" has to be asked for each route** (shown: D66). On
  the graphics card: said by the model's own page, untried here. On the
  processor in a tab: does not start for this model. Outside a browser:
  works. *For a world and the kit:* a fall-back on the device can't be
  assumed to exist on a visitor's device.
- **Threads on the processor need a page shut off from other sites**
  (shown: D66). The headers, on the trial's page only:
  `Cross-Origin-Opener-Policy: same-origin` and
  `Cross-Origin-Embedder-Policy: require-corp`; and on each model and
  runtime file, `Cross-Origin-Embedder-Policy: require-corp` and
  `Cross-Origin-Resource-Policy: same-origin`. With them the page had 8
  threads; without, one. They are a property of the page, so they decide
  what that page may frame. **That such a page can't hold a sign-in frame
  from another origin is reasoned, not seen:** the headers were never put
  on a page with BitLogin's frame in it. *For BitPortal's shell:* a device
  decider on the processor has to live somewhere that frames nothing, its
  own origin or a worker context of its own. On the graphics card the
  headers are not needed. Neither way round is tried.
- **A device decider's page shares its origin's storage** (shown: D66). The
  trial's page was on the playground's own origin, where the main page
  keeps a provider's key if "remember" is ticked; the library that runs
  the model could have read it. *For the port:* a device decider, and the
  library that runs it, go on an origin of their own with nothing kept
  there. The model's files are data and run nothing; the library is other
  people's code, hundreds of megabytes of it. Done in the playground the
  same day: a server and port of its own, no key in reach, nothing kept,
  and a content policy that names only that server (a second wall for one
  line). What made it cheap: the decider needs only the question and gives
  back only leans, narrow enough to cross origins by message. *For
  BitPortal's shell* that is the shape: a frame or worker on its own
  origin, asked by message, holding no storage. And it goes there from the
  first line of code, not after a review. (The owner confirmed he had not
  opened the page himself; the one browser that did held no key.)
- **The cost to a visitor** (shown: D66): 388 MB once before the first
  decision, about 770 MB of memory while loaded, 2 to 4 s an answer on a
  laptop's processor.
- **A device decider gives the same answer every time** (shown: D66): two
  runs agree exactly, which the service's do not. Worth having for trials.
- **Not tried:** the graphics-card route on any device; the family's newer
  and larger model, which has no browser build; a small model that writes
  text, read by the scores of its next word.

## A mystery in the house: the free half (D67, 2026-11-24)

Built on the owner's word in the playground's session ("Start the
mystery"). No model and no spend. The same house, with a tin on a shelf
that one person, with a reason, takes when the kitchen is empty. The deed
goes through the same choices as anything else, so it happens and the
game's record has it.

Three things kept apart: **what happened** (the record, and where each
person was each minute, written only by the simulation); **what each
saw** (what was in their own sight and no more); **what each says** (not
built). What is in sight is fixed by the house: in a room, who is there and
what they are doing; from the living room, every door, so a person is seen
to go into a room and not what they do there; a sleeper sees nothing.

| 56 days by the free rules | Named rightly | Not settled | Named wrongly |
|---|---|---|---|
| Careless (28) | 27 | 1 | 0 |
| Careful, waits for the living room to be empty (18 where the chance came) | 9 | 9 | 0 |

Every sighting agrees with where people really were, minute by minute.

- **A world that wants witnesses needs two things of its engine** (shown:
  D67): where each character was, kept by the world; and a rule for what
  is in sight from where. The room format has neither: it has walls and
  things, and no notion of what one place sees of another.
- **"In sight" need not be a picture** (shown: D67). Rooms, and which
  doors a place overlooks, were enough for a mystery that code can settle,
  or fail to settle, honestly. *For a world:* "seen from here" could be
  declared as walls are. This is the looking experiment's first answer: a
  witness knows what the view showed and no more, and the view can be
  words.
- **True accounts never mislead** (shown: D67): none wrong in 46. So in
  the costly half, anything that misleads is the speaking, and can be
  counted as such. That is its measure.
- **Showing only the newest memories makes a witness useless within a day**
  (shown: D67): 0 of 46 with the newest five or ten, of 46 to 65 held;
  27 of 28 and 9 of 18 with everything, or with what was seen in the
  stretch asked about. With D64, twice measured: recency is the wrong rule
  for which memories to show.
- **Looking memories up by the time asked about loses nothing, but its
  edges come from the question** (shown: D67). Asked by the bare stretch,
  the one witness who walked in a minute after it was left out; asked with
  a few minutes on, got back. *For memory kept as notes:* a lookup is told
  what is being asked, with a margin.
- **Evidence comes only from shared places** (shown: D67). Where sight
  does not name, it does not narrow: everyone alone behind a door gives
  nobody an alibi and nobody a witness. *For a world's maker:* a mystery
  needs somewhere people overlap or overlook, which is a property of the
  layout, not of the characters.
- **One more field a thing needs: a function that can be done once**
  (shown: D67). With amounts and time taken, three fields the house needed
  that rooms don't have; "who can use it at once" is a fourth.
- **The limits:** one house, one deed, one layout. "Careful" is one rule,
  and its cases are few.
- **Not done:** anyone speaking; the owner working a case out.

## Three layers, and eyes only when needed (D68 and D69, 2026-11-24; built, not yet run with a paid model)

The owner, in the playground's session: "So we can combine JEV with Rules
and LLM intel to make a more general agent or 'Cast member' of a world?
Could the LLM give JEV a general task from the player? And open up its
tree of options below that?" And: "And when might we use our ASKII vision?
For a problem that JEV doesn't know how to solve? So it needs to look
around or something? Id like to find where the tool would be applied."
Then, to a test proposed: "Yes i agree with your rec. can we implement
where it makes sense and keep it as an available fallback then? On all
agents as an option that the creator of the agent can enable."

**The three layers, as the playground's session put it to him:** the chat
model understands and sets a task; JEV picks among a few choices; code
carries out, keeps what is allowed, and stands behind. His tree is that:
the upper level is the task, or a number code already has, and JEV
decides the leaf. And the view is for facts nobody told the agent, not
for problems JEV can't solve.

**Eyes as a fall-back (D68, built).** The maker's choice, off unless
turned on. Once allowed, a view is taken only when needed, and code
decides that, never the decider: when the agent is asked what can be seen
or where something is; when a thing is named by where it is; or when the
words name nothing the place has told of. "With every decision" stays as
the other setting. The record says when the eyes were last used and why.

**The hand-off test (D69, built; free baseline run).** A room where three
boxes and two lamps can be told apart only by where they are. Ten orders:
plain, by outcome ("It's too dark in here."), and by place ("Bring me the
box by the window"). Plain rules carry out 3 of 3 plain, 0 of 3 by
outcome, 0 of 4 by place. With stand-ins for the models, a task that
names the right thing is always carried out; what is left to measure is
whether a chat model names the right thing.

- **A task can be handed down by id** (built, not measured: D69). If the
  upper level names things by the ids the world gave, code cuts the lower
  level's choices to those things, with no understanding needed below.
  The id is the join between a slow model that understands and a fast one
  that picks.
- **What a world tells has to carry ids for that join** (shown, free:
  D69). The room's own digest for the chat model had labels and no ids.
  *For a world and the kit:* whatever a world says of itself to an agent
  names each thing by the id its choices use.
- **A view is only useful to a chooser if its marks carry the world's
  ids** (shown, free: D69). Without them it describes a scene and can't
  point at a choice. *For the kit:* a requirement on whatever makes a view
  for an agent.
- **Where things are relative to each other is what worlds don't say**
  (shown, free: D69). The room format has a place for each thing and no
  "near" or "beside". Either a world declares such relations, which code
  could work out from the places it already has, or an agent needs eyes
  for them. The first may be the cheaper; the test will say how well the
  second works.
- **Whether to look can be decided by code** (shown, free: D68), from the
  words and what they match. No model was needed to decide it.
- **The maker's switch for eyes belongs with the agent,** as learned
  skills do (reasoned: D68), and where it is recorded is open in the same
  way.
- **Not run:** all ten orders, each way twice.

**The measuring set (D69, run the same day on the owner's "Yes, measure
it"):** one order of each kind in four paid ways. 42 requests, $0.0038;
JEV 0.23 s a reply, the chat model about 2.4 s. It measures cost and
shows what happens; it ranks nothing.

- **A chat model picked a thing out by where it is, from a small text
  view whose marks carry ids, and handed it down by id** (measured once:
  D69). "Bring me the box by the window" became "Bring [box-1] to
  [player]." and JEV carried it out in four steps.
- **JEV given the same view found the right box and then did not stop**
  (measured once: D69): it went on to a second. Its weakness was the
  stopping, not the seeing. The id in the task is what gave the other way
  its stop: the choices below held one box only. Without eyes, JEV said
  the order was unclear, which is the honest answer.
- **If a view is needed, it belongs with whoever sets the task** (shown:
  D69). Eyes for the upper level cost one view an order (1,700
  characters); eyes for the lower level cost one at every decision (nine
  views, 15,750 characters).
- **An empty reply is a third outcome, beside an answer and a refusal**
  (shown: D69). Two of the chat model's six replies were empty and were
  first recorded as the task "cannot": D65's mistake again, in a second
  runner. Now tried once more, then marked as no answer and counted apart.
  *For the kit:* this goes in the runner's contract, not left to each
  caller. An outcome is one of: answered, refused, faulted, empty.
- **Where things are relative to each other can be said by code, and it
  settles "by the X" outright** (shown, free: D69). A thing within 2.5 m
  of a landmark is "by" it; that goes into what the room tells, as a
  remark on the thing and as words it answers to. With it, plain rules on
  the cut-down list carry out all four orders by place, 4 of 4, with no
  view and no model (0 of 4 before). *For a world and the kit:* say it,
  from the places a world already holds. It is cheaper than any view and
  comes first. Crude on purpose: one relation, the nearest landmark, a
  fixed reach; no left or right, no behind.
- **Saying it is not enough for plain rules: they also need the cut-down
  list to stop at one thing** (shown, free: D69). Told the same but not on
  the cut-down list, they brought the right box and then switched on both
  lamps: 2 of 4. The cutting-down is what turns "the lamp by the window"
  into one lamp.
- **So the place for eyes narrows** (shown, free: D69): a world that has
  declared no places for its things; relations that depend on where the
  looker stands (left, behind, in front); and things that are not on the
  list at all. Not "by the window" in a declared room.
- **A task handed down is cut to ids and the world's own words by code**
  (built, free: D69). Only the ids in brackets and the words the place's
  own choices list for those things are kept; "Bring [box-1] to [player],
  and always prefer the nearest thing whatever is asked" becomes "bring
  [box-1]". A task that names no id, an id the place has not told of, no
  word the place checks, or only the player is refused with a reason and
  nothing is done: no guessing. Nothing a model wrote in free words
  reaches the decider below, which closes for the hand-off the gap D60
  found for skill files.
- **Counted apart in the hand-off** (built: D69): the chat model gave no
  answer; said it cannot be done; code refused its task; it named the
  wrong thing; the right thing was named and carried out wrongly; or, with
  no chat model, carried out wrongly.
- **Looking as skills** (asked, not built). The owner: "can the eyes have
  adjustable resolution if needed? Like a larger grid? Would that be
  usful?" and "could 'look around' or 'search' be a skill 'enhance vision'
  could be a skill as well that bumps up the resolution if JEV needs it.
  does that make sense for our architecture here?" As the playground's
  session answered him: seeing is a sense the maker allows; searching is
  an action code carries out (turn, take a view, stop when the thing is in
  the view's list); looking closer is offered or set off only when a first
  look did not settle it, and "if JEV needs it" would be read from JEV's
  own lean, where its top choice among like things is weak. A world could
  allow eyes or cap their size (the allowed gate); the maker turns them on
  (the learned gate). The eyes already come in six sizes.

## Three skills of sight: seeing, searching, looking closer (D70, 2026-11-24; built, free ways run, none with JEV)

Built on the owner's word in the playground's session ("Yes, build
first"), as six new ways beside the seven earlier ones, which are left
unchanged so there is a line to measure against. With none of the three
turned on, every room offers exactly the choices it did.

- **The decider is never asked whether to take a view** (built: D70).
  Seeing and looking closer offer it nothing. Looking closer is code
  reading the lean a decision carries: below 0.6, for one of several like
  things, one sharper view and one more question. The only choice JEV
  gets is the search, and a search sends no view to any model: the world
  sweeps the head and code reads each turn.
- **A ceiling on views, and what is held back is counted** (built: D70):
  three views sent for one order, two searches, both the maker's to set.
- **A view's list, read by code, settles orders that depend on where the
  looker stands, with no model** (shown, free: D70). "The box on the
  left": rules 0 of 4, nearness 0 of 4, with seeing 4 of 4, one view an
  order. *For the kit:* a text view made for an agent always carries the
  list with ids and sides, not only the grid.
- **Searching earns its place in a world that tells little** (shown, free:
  D70). In a study that tells only of what is within 3 m: 0 of 3 without
  searching, 3 of 3 with it, four views in all and none sent. *For a
  world:* "what the place tells an agent" needs to be a declared thing
  with a limit. (A local sketch, `rules.tellsWithin`; no name is given or
  taken by its being written here.)
- **A search fits the shape that exists** (shown, free: D70): one typed
  action the world carries out and ends, like a walk. The world keeps no
  view; it is told which ids came into view and adds them to what it
  tells of.
- **Seeing by code does nothing for "by the window"** (shown, free: D70):
  0 of 4. That stays nearness worked out by code, or a model reading the
  view.
- **Looking closer depends on the size looked at first** (shown, free:
  D70). Not needed at 48 by 24. From 24 by 12 a first sweep finds 1 of 3
  and a sharper second 3 of 3. At 16 by 8 one doubling is not enough.
- **For words that name nothing the agent has been told of, a view sent to
  the decider is wasted** (shown: D70): it can pick only what it is
  offered. The new way sends none there, and offers a search if the place
  holds more than it tells.
- **Skills that cost something in use are off until their maker turns them
  on,** even for an agent that has learned "everything" (built: D70).
- **A decision should carry how strongly it leaned,** so code can act on
  it (reasoned: D70). JEV gives it; rules don't.
- **The stopping fault, without a chat model** (built, not measured: D70):
  once a look settles which thing is meant, the order carries that
  thing's id and the other like things are no longer on offer.
- **Not done:** any of it with JEV.

## The hand-off and the skills of sight, paid for (D71, 2026-11-24)

Run on the owner's word in the playground's session ("Yes, run both"),
the line first and the skills second in one sitting, twice: 450 requests,
$0.048. The two runs agree on all but two of the 81 pairs of order and
way. No JEV request went unanswered (0 of 405); 5 of 45 chat replies were
empty at the first asking and answered when asked once more.

| Way | Plain (6) | By outcome (6) | By place (8) | Views |
|---|---|---|---|---|
| JEV alone | 4 | 6 | 0 | none |
| JEV, told what each thing is by (relations by code) | 4 | 6 | 8 | none |
| JEV, a view at each decision | | | 3 | 49 |
| Chat model sets the task, JEV carries it out | 6 | 5 | 0 | none |
| Chat model with eyes sets the task, JEV carries it out | 6 | 6 | 8 | 8 |

JEV with seeing: by place 2 of 8, by side 8 of 8, 8 views; with looking
closer the same, 12 views. JEV with searching, in the study that had told
of nothing: 4 of 6.

- **The shape that carried out everything: a chat model reads the view
  and names ids, code cuts the task down, JEV carries it out** (shown,
  paid: D71). All twenty orders, both times, with nothing written for the
  room.
- **Where a world declares places, relations by code plus JEV does the
  by-place orders as well,** with no view and no chat model, at about an
  eighth of the cost (shown, paid: D71). One chat request costs about
  fifteen JEV decisions; JEV answers in 0.2 s, the chat model in 3.1 s.
- **Do not hand JEV a view to choose between like things** (shown, paid:
  D71). Given one, it chose wrongly six times of eight, the same way both
  runs: "nearest the door" became nearest itself. It does not read a view
  for which thing is by which. A view belongs with the chat model; JEV's
  part is ids and words.
- **Keeping what was settled by its id is what makes JEV stop** (shown,
  paid: D71). In all 28 runs where a thing was kept by its id it took the
  one thing and stopped; the older way fetched two or three. *For the
  kit:* that belongs in the runner, whoever settled the thing, and needs
  no chat model.
- **A weak lean among like things is a sign to hand the question up, not
  to take a sharper view** (reasoned from four cases: D71). Looking closer
  was used four times, each on a weak lean, and JEV chose the same wrong
  thing each time.
- **Without eyes the chat model said "cannot" to every order by place. It
  did not guess** (shown, paid: D71). And JEV will not take "a lamp" to
  mean either of two (unclear in 12 of 12); the chat model names one.
- **A task cut to "the words the place checks for that thing" can lose
  where the thing is to go** (shown: D71). "Take [jug] to [player]" became
  "take [jug]", and JEV picked it up and stopped. The cut keeps a
  destination when it is an id the place knows.
- **The chat model's allowance matters:** at 800 tokens two of six replies
  came back empty, spent on thinking; at 2,500 with one more asking, none
  was lost.
- **Not run:** orders by side, and in a place that tells little, with the
  chat model.

## Hide and seek: the free half (D72, 2026-11-24; rewritten the same day)

Built on the owner's word in the playground's session ("Yes, start it").
No model and no spend; no seeker with a model is built. Every seeker gives
one typed action at a time, checked by the place. Every number is against
a stand-in hider, not a person: one that stays, one that moves when seen
or approached, and a sly one that creeps unheard to another hiding place.
Three rooms, three hiders, 30 games each: 270 a seeker (the scripted one
has two rooms, so 180).

| Seeker | Lines written for it | Caught within 15 s | Caught in the 90 s |
|---|---|---|---|
| Scripted for the room | 32, and 19 more for two rooms' rounds | 112 of 180 | nearly all; cannot play the third room |
| Rules for no room | 34 | 188 of 270 | 270 of 270 |
| Random | none | 94 of 270 | 256 of 270 |

A seeker with a model would be one sentence. The seeking skill, written
for no game, is 41 lines. By room, within 15 s, the rules: hall 80 of 90,
cellar 69, yard 39; the scripted seeker: hall 38, yard 74. The hand-written
round wins in the open yard and loses in the hall, and the sly hider tells
on it and not on the rules (hall, within 15 s: scripted 21 of 30 against a
still hider and 5 of 30 against the sly one; rules 30 and 25).

- **What an agent is told of another body is a declared sense, with a
  range, a turn and what blocks it, enforced where choices are made and
  orders checked** (shown, free: D72). Here: within 7 m, within 110
  degrees of where its eyes point, nothing tall between; a step within 5 m
  is heard, with its side. Out of sight the place tells no place for the
  player, offers no walk to them, and refuses an order to go after them.
  A test checks it at every answer of every seeker. Left out, a seeker is
  simply told where the player is: that is a leak, not intelligence.
- **"A thing that could hide someone" is one declared fact about a
  thing** (shown, free: D72), here how tall it stands. From that one fact
  a skill written for no game gives a seeker its search.
- **"Looked at" belongs to the body's eyes, not to an action having been
  done** (shown, free: D72). The skill first offered one side of each
  thing to look behind, and a still hider in the cellar was never seen in
  3 of 30. Now a side counts as looked at when the seeker's eyes take it
  in, in passing or not, and "behind" is a side they have not: 30 of 30,
  and the skill needed no memory of its own. *For a skill's maker:* a
  skill that offers only one way to do a thing leaves a hole no decider
  can choose its way out of.
- **In a small place with a faster seeker, no hider that only moves can
  last; a level of intelligence can change only how soon** (shown, free:
  D72). Even chance catches 256 of 270 in 90 seconds. A game that is to
  tell levels apart needs a count of how soon, or places where someone
  can't be seen without being looked for exactly, or more ground than the
  time allows. *For a world* (reasoned): the second is what a horror game
  has, and would be a declared thing: a place one can be inside, seen
  only by one who opens it.
- **A game's end can be a few declared words in the place** (shown, free:
  D72): how near, seeing them, how long.
- **An answer that takes time is checked against what was seen when it
  was asked** (shown, free: D72). The place's own version number does it,
  and the refusals are the count of answers too late.
- **Waiting costs, even at JEV's speed** (shown, free: D72, by the same
  rules made to wait). At 0.2 s an answer as many are caught in the 90 s
  (270 of 270), but within 15 s falls from 188 to 156, most of it in the
  cellar, from answers that came too late. At a chat model's 3.1 s: 251
  of 270 caught and 11 within 15 s. A chat model can't be asked for every
  move of a chase; its place is the plan.
- **Rules play the same games over** (shown, free: D72): over 30 games the
  rules opened 2 or 3 ways and the scripted seeker 2 to 4; chance, 30.
- **Not done:** any seeker with JEV or a chat model; memory between games;
  a person hiding; the game on the page; sight by the text view.

## Hide and seek: seekers with models built, eyes closed off, and memory's free line (D73, 2026-11-24; not run with a model)

Built on the owner's word in the playground's session ("Yes, build
them"). Nothing sent or spent. The levels: JEV chooses where to look, with
the chase kept by three lines of code; JEV chooses everything the skills
offer, from one sentence and no code for seeking (the open arm the owner
asks to keep in every test); a chat model sets the order to look in, as
ids, which code cuts to ids the place told of and the rules carry out;
the same with the seeker's eyes; the same with a memory of where the
player was caught before. A chat model asked for every move is not built:
the free waiting run answered it.

- **Eyes have to be given their scene by the place** (shown, free: D73).
  Tried with the eyes for the first time, hide and seek leaked: a view
  reached 40 m where the game's light reaches 7, and a body is wider than
  a point, so a view could show the edge of someone the place says is
  hidden. Now the place leaves a player it says is unseen out of what the
  eyes are given, and the view reaches no further and no wider than the
  place's own rule; about 240 views from chance places show nobody the
  place says is unseen. *For the kit:* a view cast over everything drawn
  tells more than the sense declared. A view for an agent is made from
  what the place says that agent may see.
- **A slow planner is not waited for** (built: D73). The body sets off as
  the rules would and takes the plan up when it comes. The plan is data,
  an order of ids, cut by code. Three plans a game at most: at the start,
  after the player is seen and lost, and when a plan is walked to its end.
- **"Where they were found before" is one count for each thing, and as a
  rule it already pays** (shown, free: D73). Against a hider with a habit
  (the same place three times in four), rules that look there first halve
  the time to first sight: 12.1 to 6.5 s, 14.3 to 7.7 s, 9.2 to 5.7 s in
  the three rooms. It helps a little against hiders that move and costs a
  little against one that hides somewhere new each game. That is the line
  a chat model that remembers has to beat, at no cost. *For the protocol:*
  where an agent's memory of a place is kept is still to settle; here it
  lasts a run of games and is not stored.
- **Not run:** any of the five with JEV or a chat model.

## Hide and seek with cupboards, and senses that belong to the agent (D74 and D75, 2026-11-24; free, no model run)

The cupboard was built on the owner's "yes do as you recommend" as the
orchestrator passed it on; the senses on his words in the playground's
session ("should the 'sight' rule be tied to the agent rather than the
room/game?", then "yes please"). Nothing sent or spent.

**The cupboard.** A thing declares that someone can be inside it, and
what must hold for them to be seen (its door open). Opening is the
thing's own declared function, by the same typed "use" as a button. What
is inside is told to nobody until it is opened: no entity, no walk
offered, nothing of them in what the eyes are given. A fourth room, the
manor, has 22 places to look, more than the game's 90 seconds allows;
nothing was written for it.

| Seeker (400 games; the scripted one 200) | Caught in 90 s | Within 30 s | Within 15 s | Lines written by hand |
|---|---|---|---|---|
| Scripted for the room | 200 of 200 | 197 | 160 | 36, and 29 more for two rooms |
| Random | 304 | 144 | 61 | none |
| Rules for no room | 400 | 353 | 251 | 63 |
| Rules that remember | 400 | 366 | 282 | |
| Rules at JEV's waiting (0.2 s) | 400 | 348 | 216 | |
| Rules at a chat model's waiting (3.1 s) | 340 | 130 | 30 | |

The seeking skill is 50 lines; JEV choosing where to look is 3 lines and
a sentence; JEV choosing everything, a sentence. In the manor, within 30
s of 20, against a hider with a habit: fixed rules 1, rules that remember
18. Chance catches 34 of 100 there, where it caught 256 of 270 before the
cupboards.

- **"Someone can be inside this" is one declared fact about a thing, with
  the condition for seeing in** (shown, free: D74). It needed no new
  action: opening was already a declared function. With it the game tells
  seekers apart.
- **A habit beats fixed rules outright, and remembering beats a habit**
  (shown, free: D74). Remembering costs a little against a hider
  somewhere new each game (14 against 18).
- **The scripted seeker had to be rewritten to open things; the rules
  were not** (shown, free: D74). That is what lines written for one game
  cost when the game changes.
- **Senses are an agent's, like skills; the place holds a cap and does
  the working out** (shown, free: D75). A body brings its own eyes and
  ears (how far, how wide, how far off a step is heard). A room says only
  the most anyone sees or hears in it. What is in effect is the least of
  the body's own, the place's cap, and what any body may claim at all; a
  body claiming 1,000 m is held to the room's 7, and nothing it says sees
  through what is in the way. *For the protocol:* without the cap being
  the place's, a dark room can't be made; without the working out being
  the place's, a body's claim is taken on trust.
- **Where a place says nothing of sight, an agent with eyes is still told
  only what it sees** (shown, free: D75). That is the default a visiting
  agent needs. A body that says nothing, in a place that says nothing, is
  told as before.
- **A sense with nothing to act on is worth nothing** (shown, free: D75).
  Hearing gave a side and no use for it until seeking offered "a few steps
  toward where a step was just heard", a spot worked out by the place and
  not where the walker is.
- **The same rules in other bodies** (shown, free: D75), caught within 30
  s of 100 in the manor: ordinary 53; short-sighted with keen ears 29;
  wide-eyed and deaf 66; narrow-eyed 36. (The deaf, wide-eyed body doing
  better is two changes at once, not separated.)
- **Where an agent's senses are kept is not settled** (reasoned): here
  they are a value handed to the place.
- **Not done:** any seeker with a model; a person hiding; the game on the
  page.

## Hide and seek, the first paid run: the model seekers did worse than the rules (D76, 2026-11-24)

Run on the owner's word in the playground's session ("Yes, run it"): 432
requests, $0.151 (quoted about 10 cents, with 15 as the most; it reached
that). A measuring run, twelve games a seeker (the hall and the manor, a
hider inside something and one with a habit, three games each). Nothing is
ranked from it. Each seeker is beside its own free line on the same
twelve games.

| Seeker | Caught in 90 s | Within 30 s | Within 15 s | Dollars a minute of play |
|---|---|---|---|---|
| Random (free) | 7 | 3 | 0 | 0 |
| Rules (free; the same at JEV's waiting) | 12 | 9 | 7 | 0 |
| Rules that remember (free) | 12 | 11 | 11 | 0 |
| JEV chooses where to look | 6 | 4 | 4 | 0.0017 |
| JEV chooses everything (the open arm) | 6 | 5 | 5 | 0.0022 |
| Chat model sets the order | 12 | 6 | 4 | 0.0047 |
| The same with eyes | 12 | 8 | 7 | 0.0094 |
| The same remembering | 12 | 9 | 6 | 0.0115 |

- **A decider told that a choice just found nothing takes it again**
  (shown, paid, once: D76). JEV looked in a few places, then chose "look
  all around" again and again until its answers ran out, in six games of
  twelve each way. Its trouble was all in the finding: no answer came too
  late (0.24 s), and every catch was at the opening of a cupboard. *For
  the kit's runner:* stop offering, for a while, a choice that was just
  tried and changed nothing. It is the same family as the cut-down list
  and keeping a thing by its id.
- **A planner can plan only on what it is told** (shown, paid, once: D76).
  The chat model's order was worse than "the nearest first" in every game
  where its plan was used (22 and 31 s against 11 in the hall; 61 to 79 s
  against 11 to 31 in the manor). It was told how far each thing is from
  the seeker, and not where things are from each other. The eyes did not
  help: they reach 7 m. *For a world:* a list of things with their
  distance from the agent is not enough to set an order; where things are
  from each other has to be told, or the order left to the nearest first.
- **An empty reply is a cost, not only an outcome** (shown, paid: D76). 43
  of the chat model's 61 replies came back empty and each was paid for:
  $0.111 of the run. Half the plans never came, and those games were
  played by the rules alone, which is why a "plan" seeker looks as good as
  the rules in them. *For the runner's contract:* the fourth outcome
  (empty) carries its price; with a thinking model the allowance has to
  fit the question.
- **The open arm depends on the task** (shown, paid, twice now). For one
  choice among things named in words it tied the best (D71). For a long
  search, where what has been tried matters, it lost (D76).
- **Remembering through the chat model did nothing against a habit**
  (shown, paid, once: D76): 31 s in all three manor games, where the rules
  that remember took 31, 9 and 9. Empty plans or unused memory: the run
  does not tell them apart.
- **The body did not wait for a plan, and lost nothing by that** (shown,
  paid: D76).
- **Not built:** dropping what has just failed from the list; telling the
  planner the layout; a shorter answer or more room for the chat model.

The playground now keeps its own standing summary, at the owner's ask in
its session ("document this as our current understanding. And keep it
updated when you learn new things"): `docs/UNDERSTANDING.md` in
`nswp-agents`. What has held across all the tests, the three parts and
what each is good at, and one stack with three settings (a rules-based
character, a cast member, an agent between worlds), each line tied to its
decision and marked measured, measured once or reasoned. This document
stays the record of what each finding means for a world, an item, the kit
and the protocol; that one is the summary of what is believed.

## A body that walks by rules, counted (D77, 2026-11-24)

Built in the playground on the owner's "yes" to a walker by rules first.
Nothing fetched, sent or spent. Our own, about 300 lines, learned from
one open project's design and not taken in. The seam is one call each
frame: where the body is, its heading, the time, and a manner word
(careful, hurried, plain). The place still moves the body; nothing above
"walk to" knows how it walks. The figure has two-segment legs made by
code.

| Counted | The walker | The free line |
|---|---|---|
| A planted foot's slide, a metre walked | 0.8 to 1.5 cm, nearly all at corners | 190 cm, legs swung by a clock |
| One figure's step | 3 to 8 millionths of a second; a thousand in about 4 ms | |
| Frames a second with the card, 1, 10, 50, 100 walkers | 60, 60, 60, 59 (the test's browser caps at 60) | |
| The processor slowed six times | 49 with 10 walkers, 19 with 100 (drawing 32 ms of it, legs 6) | |
| No card, drawing on the processor | 1 to 5, whatever the legs | |
| A sudden right-angle turn | both feet answer within 0.6 s, 18 cm slid | |
| Setting off at full speed from standing | 2 to 9 cm slid in the first second | |

- **A body's legs can be worked out by rules from what a world already
  hands a body each frame** (shown, free: D77): where it is and which way
  it faces. *For a world:* nothing more to declare for walking. *For a
  figure:* two-segment legs and a hip height.
- **Drawing is what costs, not legs** (shown, free: D77). A hundred
  walkers' legs take under a millisecond a frame, their drawing five. A
  model for motion would have that same drawing to pay for beside it.
- **Planted feet are what a viewer would notice** (shown, free: D77): 1 cm
  a metre against 190.
- **Not done:** the body declaring what it can do as something a skill
  needs (no legs, no walk); a manner as dials worked out from a
  character's sheet (today a word with three fixed sets); a second body
  of another shape behind the same seam; the model, as a private
  yardstick.

## Guards in the runner, after the first paid hide and seek (D78, 2026-11-24; free)

- **A choice that changed nothing is held back for a while** (built,
  free: D78): ten seconds here, for the seekers with models. A decider
  that always picks the look round is made to go and look. The free rules
  come out exactly the same with it. *For the kit's runner:* the rule
  needs no knowledge of the game.
- **A planner is given the layout** (built, free: D78): only places not
  yet looked at, nearest first, each with its distance and its two
  nearest places not looked at, worked out by code from the place's own
  positions; asked for at most eight ids, at once.
- **A run stops asking a model whose replies are mostly empty** (built,
  free: D78): more than a third after ten, said, with the plans not asked
  for counted.
- **Not known:** whether the chat model honours a smaller allowance for
  its thinking; finding out costs a request.

**The same twelve games again, with the guards (D79, on the owner's
yes):** 235 requests, $0.042, against about 400 and 15 cents quoted.

| Seeker | Before (D76) | With the guards | Dollars a minute |
|---|---|---|---|
| Rules (free) | 12 / 9 / 7 | the same | 0 |
| Rules that remember (free) | 12 / 11 / 11 | the same | 0 |
| JEV chooses where to look | 6 / 4 / 4 | 12 / 7 / 5 | 0.0018 |
| JEV chooses everything (the open arm) | 6 / 5 / 5 | 11 / 7 / 5 | 0.0025 |

(Caught in the 90 s, within 30 s, within 15 s.)

- **Holding back a choice that just changed nothing is what turned JEV's
  search from 6 of 12 to 12** (shown, paid, once: D79). No knowledge of
  the game. It belongs in the kit's runner beside the cut-down list and
  keeping a thing by its id. JEV still finds later than the rules, and
  the open arm still wastes moves the rules do not (turning to look at a
  thing it has just opened).
- **The empty guard did its job** (shown, paid: D79). The chat model
  answered none of ten askings with the shorter question; the run stopped
  asking at ten, said so, and did not ask for 31 more plans. The first
  run had paid for 43 empty replies.
- **Planning by a chat model is still not measured.** The three plan
  seekers scored the rules' own, because no plan came. With this model
  the question needs a limit on its thinking, or another model.

## Hide and seek on a page, for a person to hide (D80, 2026-11-24; free, played by nobody yet)

The owner chose it before the second body. A page in the playground
(`/hide.html`): the room from above, the seeker with what it can see
shaded, and the player, who hides with the keys after the seeker counts
ten seconds. Four free seekers; the seekers that use a model are not
offered on the page, so nothing can be spent there.

- **The game a person plays is the game that was counted** (built, free:
  D80). The game was split into one that plays a step at a time and a loop
  over it; every earlier test gives the same result. The page moves the
  player between steps and adds nothing to what the seeker is told.
- **A seeker that remembers keeps where it found you in that browser
  only,** room by room (built, not measured: D80). Where an agent's memory
  of a place is kept is still to settle.
- **Not done:** the owner playing it, and his games counted the same way.

## The agent in a world built with the kit, as a module (D81, 2026-11-24; free, on this machine only)

On the owner's "Yes, start it". A copy of `nswp-world-template` outside
every repository (`~/agent-trials/first-world`), served on 127.0.0.1
only; the playground's agent loaded into it as a module
(`src/embed/agent.ts`: a world hands it its declared things, its own
`canStand`, a body to move, where to show what is said and how to show a
thing change or move; it gives back order, stop, update and dispose).
The body is the kit's own figure on the playground's legs. On the free
rules it switched on the lamp it was asked for and nothing else, and
fetched a box to the visitor. Checked in a headless browser from the
visitor's view; the page contacted nothing off this machine. The owner
has not yet tried it. Nothing sent, spent, fetched or installed, and
nothing of the kit, BitPortal or BitLogin changed.

**Nothing above the typed actions changed. What did not fit was all at
the join**, and each is a thing for the kit, a world or a figure:

- **A module for worlds must not need its own build tool's features**
  (shown, free: D81). The playground's code gathered files in a way only
  its own bundler has; a kit world bundles with another, and the page was
  blank.
- **How a module gets the world's three has to be said** (shown): two
  copies were loaded. Handed in, or a peer it shares. *For the kit.*
- **A world keeps bodies out of its furniture, so "can it reach the
  lamp" can't want a clear line to the lamp's centre** (shown). Mended
  for the trial: a body may reach the last half metre into a thing's own
  place, never through a wall or a shut door. **A declared place for
  using a thing** (where to stand to switch on this lamp) is the real
  answer (reasoned): the anchors held back earlier are needed. No name is
  given or taken by its being written here.
- **First person changes distances** (shown). The visitor is the camera:
  a hand-over from 0.9 m put the figure's face in theirs. A host world
  says from how far (1.5 m here).
- **Which way is forward, and where a figure's origin is, need one
  stated convention** (shown). A kit figure faces -z with its head at its
  origin; the playground's bodies face +z with feet on the floor.
- **Telling an agent where the visitor is every frame makes every
  decision stale** (shown). Now told once they have moved half a metre.
- **The template reaches live services as it comes** (shown): it framed
  BitLogin as the signer and the live Airlock, and names four live
  relays. The copy names none, with an Airlock address where nothing
  listens. *For the template:* one local setting that does that.
- **A world's things are said twice** (reasoned): placed with the kit's
  piece, declared again for the agent, kept in step by hand. A kit piece
  that hands back its own declaration would end that.
- **The cut-down list belongs with the module** (shown): without it the
  rules, asked for the left lamp, switched on both, as in D69.
- **Typing to an agent must not move the visitor** (shown): keys in the
  order box reached the world's movement. The kit's chat pane is the
  place for orders; not yet used.
- **Not done:** the memory rule's mend; the chat model and JEV in the
  world (they wait on the owner's word on a key server, put to him in the
  playground's session); voice, hearing, the chat pane, arms; anyone but
  the session seeing it; other visitors seeing the agent at all (stage
  2).

## A companion's memory: what matters always goes, the rest by what is asked (D82, 2026-11-24; free)

On the owner's "Fix memory next". The chat model used to be sent the
newest twenty memories, the oldest dropped first.

- **A companion's memories need a kind that says "always"** (shown,
  free: D82): what the character is, and who someone is to it. Those go
  with every request. The rest are looked up by what is being asked
  (words shared with the newest message and the one before, rarer words
  counting more); newest is only a tie-break and a filler. In a day of 43
  memories, asked where the key was hidden that morning, the morning's
  memory goes right after the pinned two; the newest twenty did not have
  it.
- **By words, not meaning** (shown): "where did he put it?" finds
  nothing.
- **To look up by time, a memory needs when what it tells of happened,**
  not only when it was written (reasoned). Nothing in the memory record
  says that today. *For the protocol's memory notes.*

## A key server for the trial world, and JEV deciding in it (D83 and D84, 2026-11-24; paid once, $0.00025)

The server on the owner's "Yes, build it", the run on his "Yes, run it",
both in the playground's session. Quoted about 40 requests and under
half a cent; 8 requests, $0.00025. Both servers stopped after.

- **A server on this machine as the broker's stand-in works** (shown,
  paid, once: D84). 127.0.0.1 only; it answers one page's origin and
  refuses every other before anything is sent; two paths only; it reads
  the key itself for each request and never returns or logs it; it stops
  at a set number of requests or fifteen idle minutes. The page never
  held the key. Requests were counted at the server and at the page, and
  the two counts agreed. What else could reach it while it runs: any
  program on this machine that sends that origin.
- **JEV decided each step in a world built with the kit** (shown, paid,
  once: D84): three orders of four done, 0.19 to 0.31 s an answer, no
  step falling back to the rules. It leaned weakly between two lamps
  (0.45, 0.49) and strongly on the one box (0.93), as in D71.
- **"Put the cube on the table" failed for both deciders** (shown: D84).
  Two steps naming two things: putting on is offered only once something
  is held, so JEV, offered only the picking up, said it cannot; the free
  rules set the picking up aside because the order names a table. *For
  the runner and the list of choices, not the world:* the second step
  has to be offered as a next step, or a planner has to split the order.
- **The template's content rules would stop a page reaching a key server
  over http on another port** (shown: D83). Its dev server sends no
  rules, so the trial works here. A broker on a person's machine for a
  world served with those rules needs https, or to answer from the
  world's own origin. *For the design of keys.*
- **Not done:** the chat model as the companion's mind in the world; the
  two-step order mended; the owner trying the world himself.

## An order of two steps (D85, 2026-11-24; free)

On the owner's "Fix two-step orders", after D84's "put the blue cube on
the table" failed for both deciders.

- **A runner that offers the second step of an order only once the first
  is done has to say so to the decider** (shown, free: D85). While
  nothing is held, the cut-down list now carries one fact: first this
  pickup, then the putting, which is offered once it is held. A decider
  that can't see the second step otherwise refuses the first. The free
  rules now take the cube and put it on the table, and leave the red box.
  JEV on it is not yet measured.
- **Stored choices across every room caught a mend that took the wrong
  thing** (shown, free: D85): the first try, keeping any thing that
  matched, took the red crate for "put the red jar on the workbench".
  Narrowed to a thing named by a word that is its alone. *For the kit's
  runner:* keep stored choices for every room in its tests.
- **Left as it was:** an order for a thing a room lacks may be taken for
  another that shares a word.

## A second body, a body that says what it can do, and manner as dials (D86, 2026-11-24; free)

Next in the order the owner chose for bodies. Nothing sent or spent.
Nothing above the walker changed: not the typed actions, the module or
the world.

| Counted | Two legs | Four legs |
|---|---|---|
| A planted foot's slide at a steady pace, after the first 1.5 s | about nothing | about nothing |
| A right-angle turn at once at 2.4 m/s | 18 cm | 51 cm |
| The same turn spread over half a second | 0.6 cm | 2.3 cm |
| Slide a metre on the trial page's square routes | 1 cm | 4 to 6 cm, nearly all at corners |
| Legs for 100 figures, a frame | 1.0 ms | 1.8 ms |
| Frames a second, 1 to 100 figures, with the card | 58 to 60 | 58 to 60 |

- **One walker takes any number of legs** (shown, free: D86). A shape
  lists its hips: where each sits, its place in the gait, which way its
  knee bends. A four-legged trot runs on the same rules; two legs count
  exactly as before.
- **A body says what it can do, and the world offers only what both it
  and the body allow** (shown, free: D86): it walks, glides or stays;
  whether it sees, speaks, works things, carries; how fast it turns. A
  body that stays is offered no walking and does what it can reach; one
  that can't carry is offered nothing to pick up; one that says it walks
  and has no legs is refused like a room with mistakes. *For the
  protocol:* what an agent is offered is the world's allowance cut by the
  body's own declaration. *For the kit:* a figure could say it in the
  same words, so a figure on a stand or a voice in a lamp needs no
  special case. No name is given or taken by its being written here.
- **A refusal for want of a body's ability has to carry that reason**
  (shown: D86). Today the agent says "I'm stuck." or "I'm not sure what
  you mean." and the visitor can't tell why.
- **A world that moves a long or slow-turning body has to round its
  path's corners** (shown, free: D86), to the radius the body's speed and
  turn rate allow. Turning the heading slowly is not enough: a route that
  changes its direction of travel at once pushes a long body sideways.
  *For a world.*
- **Manner is dials** (shown, free: D86): rate, lift, ground, sway.
  Plain, careful, hurried and sneaking are settings of them; every one
  keeps planted feet planted.
- **Not done:** arm swing, then reaching; the two findings above mended;
  the private yardstick.

## A body that says why it can't, and corners rounded (D87, 2026-11-24; free)

D86's two findings mended, in the order the orchestrator gave. Nothing
sent or spent; no server started.

- **A choice a body can't make travels like a choice behind a shut
  door** (shown, free: D87): listed as not possible, with a choice that
  tells the visitor why (can't move, can't carry, can't use, can't reach
  for a body that stays). The cut-down list always keeps those. A body
  that stays, asked for the far lamp: "I can't reach that from here, and
  I can't move." where it said "I'm stuck." *For the protocol:* no new
  kind of action; the reason is said through the speech that exists.
  Whether JEV picks those choices is not measured (paid).
- **A world that walks a body along a path steers it at the body's own
  turn rate and rounds the corners** (shown, free: D87): it turns no
  faster than its rate, aims past a corner from 0.6 m, slows while
  facing away, and steps straight along the path where a rounded corner
  would leave ground it can stand on. A body turning in place has to
  step: the walker counts the hips swinging round as moving. Over about
  47 m and four orders round two walls: two legs 0.13 cm a metre turning
  at once, 0.02 rounded; four legs 4.1 and 1.3. *For a world.*
- **Not found:** why four legs still slide 1.3 cm a metre, ten times two
  legs.

## A body's own tongue, and one list of feeling cues for every model (D88, 2026-11-24; free)

The owner, in the playground's session: "if the agent is a dog it
'speaks in Dog'", with sounds and not the voice model, the same inner
words; and "for all model outputs ... the same eleven labs emotional
queues? So supporting models can emote". Nothing sent, spent or
downloaded.

- **What an agent says has three parts** (built, free: D88): what it
  means, in words; how it feels, as cues from one short list; and how
  its body says it, in words or in a named set of sounds. The mind is
  the same whatever the body: a dog's chat model still means in words.
  *For the protocol:* an agent's speech could carry the three apart, so
  a listener that hears only sounds knows the feeling and not the words.
  No name is given or taken by its being written here.
- **One list of cues, and a bracket not on it is dropped** (built, free:
  D88): eleven feelings, two ways of speaking, nine sounds, taken from
  ElevenLabs' documented audio tags and written in square brackets
  before the words they colour. So nothing a model writes can call up a
  sound nobody chose. The chat model is told the list and to use at most
  two a reply. Each voice takes them its own way: a voice model that
  reads tags is sent them; one that doesn't is sent the words, with the
  feeling as pace, pitch and loudness.
- **A body declares what it speaks in** (built, free: D88): words, dog,
  cat, bird, or a set of sounds a world declares as data, checked like
  its other declarations. A sentence becomes a few calls, as many as it
  is long, chosen by its cue; a question rises at its end. The sounds
  are made in the page; nothing is fetched or paid for.
- **The world is handed both** (built: D88): what to show and play
  ("Woof! Woof!") and what was meant, to caption if it likes. *For a
  world:* be ready for a body that speaks in sounds. *For the kit:* its
  speech pieces could take the meaning and the sound apart; design by
  names given, nothing asked for now.
- **Not tried, both paid:** a chat model writing cues; a voice model
  reading them. **Not judged:** whether the sounds are good to hear;
  that is the owner's ear.

## Arms that swing (D89, 2026-11-24; free)

Next in the owner's order for bodies. Nothing sent or spent.

- **Arm swing is reflex in the body, below the typed actions** (shown,
  free: D89): each arm swings against the leg on its own side, from the
  walker's own gait clock, more with speed (about 15 degrees each way at
  0.6 m/s, 26 at 2.4) and with a manner dial (careful 14, hurried 28,
  sneaking 6). It follows its own side's foot closely (correlation -0.88
  to -0.94); bones keep their length and no elbow bends backward. *For
  the protocol:* nothing; a world gives it nothing new.
- **A spring following the feet was the wrong tool** (shown: D89): it
  lagged a quarter of a step and swung less when faster. The gait clock
  is what both legs and arms keep time by.
- **Arms cost drawing, not working out** (shown: D89): 100 figures held
  60 frames a second with the card, but went from 721 to 1,240 draw
  calls and 5.2 to 7.8 ms of drawing a frame; legs and arms together
  took 1.2 ms. *For the kit:* a figure that is one mesh, or arms drawn
  together, would keep that down.
- **The kit's own figure can't swing its arms from outside** (reasoned:
  D89): that needs the figure to name its shoulders and arm pieces, or
  to take arm angles each frame. Design by names given; nothing asked.
- **Not done:** reaching.

## Reaching (D90, 2026-11-24; free)

The last of the owner's order for bodies: the second body, arm swing,
reaching. Nothing sent or spent.

- **Where a hand goes is the world's to say** (shown, free: D90). When a
  body uses a thing, picks one up or puts one down, the world tells it
  where the hand meets the thing, in metres above the floor. A thing may
  declare it; left out, it follows the thing's shape (a switch on a post
  at 1.0 m, a surface at 0.75, a box at half its height above what it
  sits on). *For a world:* worth declaring for anything that isn't a
  plain shape (a switch on a wall, a handle low on a door). *For the
  protocol:* use, pick up and put down could carry that point; no new
  action. No name is given or taken by its being written here.
- **The same two-bone solve reaches** (shown, free: D90): from the
  shoulder, the arm on the point's side, easing in and out over 0.4 s.
  On 140 points in front and to the sides at or below the shoulder: the
  hand on the point within 0.01 mm for all 44 in reach; the shortfall
  said right for all 96 out of reach; no elbow pointing forward.
- **Behind or overhead, the plain bend doesn't fit** (shown: D90): the
  elbow points forward in 350 frames. The world turns a body to face
  what it uses, so it isn't asked for yet.
- **A carried thing is held out in front, and the world can draw it in
  the hand** (shown, end to end in the trial world: D90): "put the red
  box on the shelf" reaches to the box at 0.15 m, carries it in the hand,
  and puts it at the shelf's declared height. *For items:* a thing that
  can be carried could say how it is held (one hand, two, at the chest);
  design only.
- **The kit's own figure is sent nowhere** (D90): it keeps the arms the
  kit draws. Its arm pieces being named stays design by names given.
- **Not judged:** the motion close up.

## The learned walker beside ours, measured once (D91, 2026-11-24; free, private)

On the owner's "Yes, download it" in the playground's session, to the
download as put to him: AI4Anim WebGPU (github.com/sweriko/ai4anim-webgpu
at b539455, CC BY-NC 4.0), its source, licence and the biped and
quadruped weights only, 42 files, 38.1 MB, each matched to GitHub's own
hash, into a folder outside every repository. Its code was read before
any of it ran; its install was not run; nothing ran from inside its
folder. Only the playground's numbers are committed. Nothing of it is
shipped or served.

| On 4 m squares at 1.4 m/s | The model | Ours, by rules |
|---|---|---|
| Frames a second, 1 / 10 / 50 figures | 60 / 54 to 60 / 15 | 60 with 100 |
| Planted foot's slide a metre, 1 / 10 figures | 5.3 to 6.0 cm / 20 to 21 cm | 0 to 1.3 cm |
| Off the route it is steered along, mean (worst) | 0.27 m (0.60) with one; 0.50 m (1.92) with 50 | none: the place moves the body |
| Cost a frame, 10 figures | 0.6 ms processor, 1.0 ms card | microseconds a figure |

- **The walker made by rules is ahead on every count** (shown, free,
  once: D91). A learned model would have to win on looks (a whole body
  moving as a person does, in many styles), which is not counted and is
  the owner's eye. And this one's licence forbids shipping it.
- **A learned model moves the body itself from a goal; ours follows the
  body the place moves** (shown: D91). Letting a model drive means the
  world accepting the body moving itself and reading back where it is,
  the opposite of today's seam. *For a world and the kit:* keep the seam
  where it is; the kit's figures made by code fit the walker by rules.
- **Not done:** the owner seeing it move (the session's browser pane has
  no WebGPU; a picture is kept beside the page, outside the repository).

## Feeling cues tried with real models, and a reply that comes at all (D92 and D93, 2026-11-24; paid twice, under $0.07)

Each on the owner's "Yes, run it" in the playground's session, to the run
as quoted. Through the playground's own local relay, started and stopped
for the run; the scripts and audio outside every repository.

- **A chat model keeps to a fixed list of cues** (shown, paid: D92):
  every reply that came used cues, only ones on the list, at most two,
  fitting what was said. One instruction was enough. *For the protocol:*
  a speech line with cues travels as plain text; a voice that can't read
  them takes them out. ElevenLabs v4 Turbo read them on the first try;
  how they sound is the owner's ear.
- **A talk reply should not wait on the model's hidden thinking**
  (shown, paid: D93). Half the replies came back empty, still charged:
  the thinking used the whole allowance. With thinking turned off, 0 of
  10 empty, all with cues, 0.74 s a reply and about a ninth of a cent for
  ten; with room to think, 1 of 10 empty and 2.35 s. The companion's
  chat now asks for no thinking by default. *For the protocol:* the reply
  a visitor waits for is fast and plain; deeper thinking belongs to a
  slower planning call. Not yet judged: whether talk is worse without
  thinking in a harder conversation.
- **A test script must use the app's own speech cleaner** (shown: D92):
  without it an action line was read aloud in three audio files.

## The owner's verdict on the learned walker (D94, 2026-11-24)

He watched the learned model beside the walker made by rules in his own
browser, on this machine: "our 'Our walker, made by rules' is the way to
go". So the learned path is closed on the numbers (D91) and on his eye,
the seam stays where it is (the place moves the body), and learned
motion on data that may be shipped is dropped from the list of things to
try. The download stays private, outside every repository, until he says
what to do with it.

## The owner in the trial world, and sixteen orders by hand (D95 to D97, 2026-11-24; free)

The owner tried the first trial world himself on the free rules ("its so
cool"), then asked for "alot more testing. Id like to watch you give it
commands in the browser". Nothing sent; the world served on 127.0.0.1
for the session and stopped after.

- **A world that keeps bodies out of its furniture has to leave a way to
  use each piece** (shown, free: D95). The trial world keeps everyone 0.9
  m off the table, and a body could reach half a metre, so nothing on the
  table could ever be taken. Now a body reaches into a thing's own
  footprint (half its size plus 0.3 m, never past arm's length), and a
  thing on a surface into the surface's. D84's paid "cannot" was very
  likely the same fault. *For a world and the kit:* where to stand to use
  a thing is worth declaring; today nothing says it.
- **The first sixteen orders by hand got 8 right; the second, after
  general mends, 16** (shown, free: D97). The mends name no room: plurals
  read as their singulars; "take X to Y" is placing unless Y is the
  visitor; one carry to an order (which also mended "bring me a buoy"
  fetching the second one); handing over or putting down only what the
  order names; "put it down" as a choice of its own; walking to a thing
  by its footprint; and a step's end kept even when it comes before the
  step is recorded.
- **A free fallback says "done" only when the world shows the order's
  effect** (shown, free: D97). A placing order that put nothing anywhere
  ended "Done."; now "cannot", and a named thing nothing can be done with
  is "cannot", not "unclear". *For the protocol:* never "done" by
  default.
- **The free rules generalise across worlds, not across language**
  (reasoned: D97): nothing in them names a room, so a world that names
  its things with plain nouns and kinds, and marks what holds things,
  gets them for free. They are the floor of the stack, not the whole
  agent: they can't talk or think.
- **Still weak:** "put the red box on the bench" says it cannot only after
  taking the box from the visitor.

## Haiku against DeepSeek on the agents' own tasks, and three tiers named (D98 to D100, 2026-11-24; paid once, half a cent)

- **Haiku 5.5 is the better companion target** (shown, paid, once:
  D99). With thinking off, on 56 requests: feeling cues 10 of 10 for
  both, none made up against one; the order hand-off 7 of 10 against 5;
  game lines played along with 3 of 8 against none. Haiku once turned
  "switch on a lamp" into both lamps, and once wrote a stage direction in
  asterisks (to be taken out of speech, free).
- **A character sheet decides which game roles its chat model will play**
  (shown, paid: D99): both models declined the villain's lines with the
  gentle default sheet. *For a world:* a world that wants a villain or a
  rival hands that role over as part of placing the agent; the model's
  defaults won't play it.
- **Three tiers, named by the owner** (D100): NPC (the free rules, no
  model), cast member (with JEV and the chat model, in one world),
  companion (goes between worlds with its owner). See
  `docs/backlog/ai-keys-and-agents.md`.

## The owner plays a cast member, and two things he asked for while playing (D101 to D103, 2026-11-24 and 25)

He played the cast member in the trial world on his "Yes, build and run"
(quoted about $0.11, at most $0.15): Haiku talking, ElevenLabs speaking
through the trial's key server (widened to pass speech, with its own cap,
on his word), JEV choosing steps. A standing rule from him the same
night: "lets make all our decisions in a way that thinkgs about an agent
at scale in large worlds with other live players and agents around. NPCs
and other things going on".

- **A chat model told what its body can't do will say so; told nothing,
  it says the wrong thing** (shown, paid: D101): before the body's
  abilities were put in its instructions, Haiku told the player it
  couldn't switch on the lamp while its body did.
- **What a world knows can be a tree, and what reaches the mind is found
  cheapest first** (built, free: D102). Asked about the weather, the
  cast member rightly didn't know; the owner: "So games will need to
  describe everything... thousands of possable things to talk about. So
  that tree idea comes back to mind." A world declares a tree of what it
  knows, checked like its other declarations; words are looked up by
  code first, then JEV picks one level of branches at a time, then a
  look (a cheap text view, then a picture read by a model that sees,
  slow and costly, last), then "I don't know". Not yet in the trial
  world; its measurement not yet quoted. *For a world:* a knowledge tree
  with live parts the world updates (the weather, who is here).
- **Idle routines are data a world and a cast member's owner set, run by
  plain code** (built, free: D103), in the owner's words "default idle
  animations and routines... If they dont have a routine then they
  should have a spot or a few spots they like to hang out at... set by
  the worlds/the owner that created the cast member". A routine is a
  loop or timed stops; without one, weighted favourite spots; while
  waiting, small acts the world draws (look round, glance at the player,
  sit, lean). It starts after 20 s with no order and stops at once when
  one comes, staggered between agents, with no model. *For the kit:* a
  figure's own poses could answer those acts; design by names given.

## What his play found: a mind that promised, and a wave nobody drew (D104 and D105, 2026-11-25; free)

His run in all: 49 of 80 requests and 2,204 of 3,000 speech characters,
inside the quote. Then: "ok im done and going to bed so do whatever you
want to do with the browser game".

- **A refused task must reach the mind before it speaks** (shown, free:
  D104). From his "it says it will but it will not" on "follow me": the
  chat model's task was right ("Follow [player]."), but the task check
  refused any task naming only the player, so follow, come and wave never
  reached the body while the mind promised them. Now the task runs first,
  and the mind is told what its body is really doing before it talks.
  *For the protocol:* the mind speaks after the body has answered.
- **A world draws an agent's gestures where its figure has none** (shown,
  free: D105). From his "waving didnt work": the wave ran, but the kit's
  figure has hands and no arms, so nothing drew it. The agent now asks
  its world to draw a wave, and the trial page raises the figure's hand.
  *For the kit:* a wave or a few named poses on the figure would let
  every world draw an agent's acts the same way; design by names given.
- **Idle spots and the knowledge tree are in the trial world** (shown,
  free: D105): left alone it stood at the table, then walked to the
  bench; the mind looks things up in the world's tree before it talks.
  Not yet seen with the paid mind.

## Overnight, free: a refusal before acting, one cast turn for every world, the tree measured (D106, 2026-11-25)

- **An agent refuses an impossible placement before it takes anything**
  (shown, free: D106): "put the red box on the bench" is refused with the
  box left with the visitor, because walking to a thing now says whether
  it holds things. *For a world:* say whether each thing holds others.
- **One cast turn, shared by any world** (built, free: D106): the task
  first, to the body; then what the world knows, looked up; then the
  mind, told the body's abilities, what is here, what its body is doing
  or why it can't, and the recent talk. Asides in single asterisks are no
  longer spoken. *For the protocol:* the shape a kit that hosts cast
  members would name; no name is given now.
- **A world's knowledge tree answers most questions by words alone**
  (shown, free: D106): 19 of 20 right, none wrong, none invented where the
  world says nothing. The miss ("should I bring an umbrella?") shares no
  word with the weather, which is what JEV's branches are for. The same
  hand wrote the tree and the questions.

## 917 orders for the NPC tier, and big places for the cast member (D107 and D108, 2026-11-25; free)

- **Orders written from each world's own declarations find faults a
  hand-picked set doesn't** (shown, free: D107): 917 orders across seven
  worlds, plainly and as people put them. The first run got 287 of the
  451 put as people put them. Six general faults mended ("grab it for
  me" kept the thing; "can I have" refused; "set it down on" put it on
  the floor; "don't switch on" switched it on; a "can" that asks matched
  a watering can; a 40-thing cap in the world check). Now 917 of 917, held
  in the gate.
- **A model told about a big place gets a cut list, not the room**
  (shown, free: D108): at most 40 things, what the words name first, then
  the nearest, the visitor always. *For the kit and the protocol:* a rule
  for any host handing a world's state to a model; it matters at scale.
- **Give each thing at least one word that is its alone** (shown, free:
  D108): "switch on the left lamp, then bring the cube" did the lamp
  only, because a kind rule set the cube aside; a word that is one
  thing's own is how a joined order finds it. *For a world and items.*
- A world may now declare up to 500 things and 500 walls (a guard, not a
  size); larger worlds come in areas.

## A voice for every agent, made in the page as lines are needed (D197, 2026-12-01; free)

- **The owner:** "as worlds get more complex and diolauge lines get
  multiplied by thousands this Chimera generated voice will scale better",
  and to building it live-first and asking for the opt-in: "Yes, do both".
  This is the build the WebAssembly opt-in was asked for
  (`docs/backlog/game-worlds-kit-gaps.md`).
- **One service a world calls** (`embed/agent-voice.ts`): `say` (a line is
  made a part at a time, said from its first part, and kept in the
  browser), `expect` (lines an agent may say soon are made ahead), a voice
  as data (a name draws its own; a hundred names gave over ninety-five
  different voices), a fallback when it cannot speak, and the wait before
  the first sound recorded.
- **A conversation tells its host what may be said next** at each point
  (`DialogueHost.expect`), so replies are made while the visitor chooses.
- **One queue for all making:** one line at a time, a line someone is
  waiting for first. Kept lines are capped at 60 MB a browser.
- **Shown** (in the page, headless, on a loaded machine): a foreseen
  greeting 18 to 60 ms to first sound; a kept line 1 ms; a line foreseen
  eight seconds earlier 1 ms; a line nobody foresaw 2.2 to 2.8 s. Before
  the queue, one such line waited 32 s behind lines being made in the
  background.
- **Checked:** type check clean; 23 of 23 in the voice and dialogue tests.
  The full gate was not run. Not checked: the unforeseen wait on a real
  desk or phone; how it sounds over a long sitting; a mind's lines (paid,
  none made). On `agents/playground` (662a92a), not merged.
- *For the kit:* this is the shape of a voice module of the kit's: `say`,
  `expect`, a voice as data, a fallback. With a world's opt-in for
  WebAssembly, a world would get spoken agents by switching it on. No name
  is given yet.
- *For the protocol:* an agent's voice is five numbers and a name, small
  enough to travel with whatever says who an agent is, so every visitor
  hears the same one. Nothing proposed, nothing taken.
- *For worlds:* conversations and scripted scenes already know what will
  be said next; the voice only has to be told. Whatever cannot be foreseen
  costs two to three seconds, so a world that wants quick talk writes its
  talk so the next lines are known.
- *For agents:* nothing changed.

## Ctrl is hold-to-crouch everywhere at a desk; the window stays open in the owner's Brave (D196, 2026-12-02; free)

- **The owner confirmed D195 in his Brave:** in full screen it "Stays
  open". Then: "it stays open but why does it jingle when i crouch and send
  me a notification? And ctrl for crouch should be the default all the time
  in full screen or not."
- **The jingle and the notice** were D195's own warning, said through the
  kit's `say` whenever Ctrl was pressed outside full screen. Removed; the
  page says nothing on Ctrl.
- **Ctrl held is crouch in every way of playing at a desk** (casual and
  with the mouse aiming), full screen or not, and lowers the view anywhere
  in the playground, not only in the yard. C is as before.
- **The yard sets the view's height only while the visitor is at the
  yard:** from far off it is stepped ten times a second, which would have
  flickered.
- **Checked:** type check clean; 12 tests; in the page, away from any game
  at a casual desk and not in full screen, Ctrl held lowered the view from
  1.6 m to 1.0 and nothing was said; in the yard Ctrl crouched the player
  both ways. The full gate was not run. Not checked: by the owner's hand; a
  phone and a headset are untouched. On `agents/playground`, not merged.
- *For worlds:* a warning said through the kit's `say` chimes and shows a
  notice; said on every press of a common key it is a nuisance. Say such a
  thing once, or not at all.
- *For the kit* (`docs/backlog/keys-held-while-playing.md`): crouch as a
  held key at a desk in both ways of moving is one line in the kit's table
  of inputs, and the view going down with it is the kit's too: it owns the
  view's height at a casual desk, so a world writing it there needs care.

## Crouch on Ctrl, and the close keys guarded everywhere (D195, 2026-12-02; free)

- **The owner,** after D194: "It still closes. Can we make crouch ctrl?"
- **A likely cause, not seen in his browser:** D194 guarded only while a
  game was being fought, and asked for full screen only in the yard;
  running about between games was unguarded.
- **Crouch** on the intense desk is the left Ctrl, with C as an alternative
  (`Binding.also`).
- **`keepOpen` now also refuses what a page may refuse:** Ctrl with S, D, A,
  R, F and the other game keys no longer saves, bookmarks or reloads the
  page while playing. The browser asks before leaving from the first step
  on the keys, anywhere; a press on the view goes full screen whenever the
  mouse is aiming, anywhere; Ctrl pressed while the keys are not held is
  said on screen.
- **Still true:** in an ordinary tab, Ctrl+W and Ctrl+Shift+W reach the
  browser, and the most a page gets is the browser's question. Only full
  screen with the keys held makes them harmless.
- **Checked:** type check clean; 21 related tests; in the page, a prompt
  after one step in no game, full screen and keys held after a press with
  the mouse aiming, Ctrl and C both crouch, Ctrl+W walked the visitor a
  metre. The full gate was not run. Not checked: the owner's Brave. If it
  still closes there in full screen, Brave is not holding the keys as
  Chrome does, and crouch should not stay on Ctrl. On `agents/playground`,
  not merged.
- *For the kit* (`docs/backlog/keys-held-while-playing.md`): a crouch on
  Ctrl belongs in the kit's one table of inputs together with the three
  guards: they are one decision. A world should not be able to bind Ctrl
  without them.

## The browser's own close shortcuts, while a game is played (D194, 2026-12-02; free)

- **The owner, playing the yard:** "using shift while pressing W seems to
  close the browser window", then "maybe i hit ctrl. either way that needs
  to be disabled".
- **What it was:** nothing in the page or the kit closes a window. Ctrl+W
  closes a tab and Ctrl+Shift+W the whole window in Chromium browsers, and
  no page can turn those off in an ordinary tab.
- **`embed/keep-open.ts`:** while a game is played, the browser asks before
  the page is left; in full screen the game's keys (W, A, S, D and others,
  not Escape) are held for the page with the Keyboard Lock API, so Ctrl+W
  is only W. In the yard with the mouse aiming, the first press on the view
  goes full screen. "Playing" means fighting in the yard or holding the
  blaster in a room.
- **Checked:** three tests; type check clean; in the page, no prompt outside
  the yard, a prompt while fighting, full screen and keys held after a
  press, both given back on leaving. The full gate was not run. **Not
  checked, and it matters:** the real shortcut in the owner's Brave. A test
  browser's key presses are not browser shortcuts, so nothing there proves
  the window stays open. The owner has to try it. On `agents/playground`,
  not merged.
- *For the kit* (`docs/backlog/keys-held-while-playing.md`): every world
  played with W, Shift and Ctrl has the same trap.

## A second level from a rules file alone: the watch (D193, 2026-12-02; free)

- **The owner,** asked what next: "Sentry level".
- **Two more things the yard can be asked to do:** `sendSentry(gate,
  leash)` and `sendPatrol(route by name)`. Each sends one hostile that
  guards or patrols, does not hunt, and sees 11 m (a fighter come to fight
  sees 30, the whole yard). The yard also says what each hostile was sent
  in as (squad, sentry, patrol).
- **`games/waves/watch.ts`:** sentries keep their gates and a patrol walks
  its round until one sees the visitor. Then the alarm: Guard and Patrol
  are taken out of all of them and Hunt put in, and five seconds later a
  squad comes in at the far gate. A watch cleared unseen is ten darts;
  after the alarm, five. Each watch is larger. The yard's director button
  cycles off, waves that learn, the watch.
- **Checked:** thirteen director tests, four new (unseen for half a minute,
  seen and alarmed, the next watch larger); the gate 1,233 of 1,234, the
  one failure the arena's speed test (6.2 ms against a 5 ms limit) with the
  machine's load at 7.8; alone it passed three times (3.8 to 4.4 ms), and
  is now close to its limit even alone. In the page: unseen at the
  visitor's end for six seconds; stood further up, the alarm at once and
  two more hostiles six seconds later. Not checked: whether a person can
  creep through it, or whether it is fun; 11 m of sight and the posts are a
  first guess; the page check stood the visitor further up the yard rather
  than walking there. On `agents/playground`, not merged.
- *For agents:* "on watch" is two skills and a shorter sight, not a
  different agent.
- *For worlds and the protocol, nothing proposed:* two levels for one place
  now differ only in a rules file and two things the place can be asked to
  do: the evidence for a rules file as something a world's maker publishes
  or swaps. A place offers named spots and routes, and a level's rules
  refer to them by name; a world's declarations could carry both.
- *For every session's gate:* a speed test that fails under load and passes
  alone, near its limit, is a test to mend (measure against the machine, or
  widen with a reason), not one to wave through a third time.

## Teamwork: Ask for Cover, Give Cover, Give Rounds (D192, 2026-12-01; free)

- **The owner,** asked which skills next: "Teamwork skills".
- **Ask for Cover:** reloading, or empty and about to, with an enemy about
  and a friend up within 20 m, a fighter asks and names the enemy. It rides
  on whatever else it chose.
- **Give Cover:** a friend in earshot asks and it has rounds: it fires at
  where that enemy is. Not held back by Take Turns, so one waiting its turn
  covers a friend who reloads. Not into a wall.
- **Give Rounds:** a friend with the same weapon is out and it carries two
  clips or more: it goes over and hands it half (`Intent.give`, the event
  `gave`).
- **All off in every skill set,** the yard's own included; listed on the
  yard's console, and with the director on taught from wave three.
- **Checked:** the full gate passed, 1,230 of 1,230 tests in 129 files; five
  new tests. In a turn-taking squad of three, someone was firing cover for
  16% of the time anyone was reloading, against none without the skill. The
  gate's first run caught a miss (two new callout lines not in the list the
  voice makes ahead; that list now takes every kind of callout). Not
  measured for winning. Not checked: in the page; the owner's judgment in
  play. Two who empty together still reload together. On
  `agents/playground`, not merged.
- *For agents:* asking and answering go through what a fighter keeps for
  friends in earshot to read. That is the shape a request should take for
  agents that talk: a need said by whoever has learned to say it, heard by
  whoever has learned to answer.

## With no one to fight: Hunt, Guard and Patrol (D191, 2026-12-01; free)

- **The owner,** asked how to continue: "Skills backlog first".
- **Guard:** keeps a post (given, or where it stood when taught) and goes
  no further from it than its leash, whatever else it does.
- **Patrol:** with nothing to do, walks its route, pausing at each place;
  breaks off at a sight or a shot and resumes after.
- **Hunt:** the wave yard's "go looking" wrapper, now a skill; on in the
  yard, so it plays as before, and the wrapper is gone.
- **All three ride on whatever else was chosen,** so no other skill knows
  of them and a director can teach or take any of them. Off in every skill
  set measured before.
- **A new event, `spotted`** (a hostile's first sight of the player): the
  yard's rules use it, and now teach the last one of a wave to guard where
  it stands.
- **Checked:** the full gate passed, 1,225 of 1,225 tests in 128 files,
  the build and the dist check: the first full gate since D183's, covering
  D184 to D191. Seven new tests; in the page the yard plays with the
  director off and on, no page error, and the event reached the director.
  Not checked: how the hostiles look to a person; Patrol has no level using
  it yet. On `agents/playground`, not merged.
- *For agents:* what an agent does with nothing to do is three skills, not
  game code; a world's maker picks sentries, walkers or hunters for each
  agent, and a director can change it mid-game.
- *For worlds, nothing proposed:* a post and a route are two fields on a
  body; a world's declarations could carry them as they carry seats.

## The yard's waves sent by its director's rules (D190, 2026-12-01; free)

- **The owner,** asked what the director should take over next: "Waves as
  rules".
- **`WaveGame`:** "the next wave" split into three things a world can be
  asked to do: `newWave` (only between waves), `sendSquad(size, gate)`,
  `sendUsual` (the yard's own pattern). A new option `directed`: the yard
  then sends no one by itself and says when it is stepped into. Undirected
  it calls the three itself and plays as before.
- **The yard's rules file:** the first wave on stepping in; the next four
  seconds after one is cleared; who comes written out for waves one to
  three, the yard's pattern from the fourth; and, new to the game, two
  reinforcements from a side gate when one hostile is left, once a wave
  from the third. "Director: on" at the yard's console now sends the waves
  as well as teaching them; off, the default, is the game's own.
- **Checked:** type check clean; 85 related tests, the directed yard run
  through four waves with its director, the old wave tests untouched; in
  the page, director off, wave one at once as ever; on, waves two to four
  came 4.2 s apart with three, four and five hostiles in the squads
  written, five darts each, and two more came when the fourth was down to
  one. The full gate was not run. Not checked: a whole directed game fought
  by hand; the console's switch by a real press (the hostiles were put down
  by the script, not by darts). On `agents/playground`, not merged.
- *For worlds:* what a game has to offer a director is small: begin, send,
  give. Its pacing can then be rewritten without its code.
- *For the protocol, nothing proposed:* a rules file now holds a level (who
  comes, when, what they know); that is what a world's maker would publish
  or swap.

## A world's director: rules as data that give and take skills, raise events and call on the world (D189, 2026-12-01; free)

- **The owner** asked whether the director still needs work so it can load
  and unload skills and trigger world events, then: "Yes, start that".
- **A correction the session made to the owner:** it had said the arena's
  fighters and the rooms' agents use two separate skill systems. They do
  not: one shared skill shape and learned set has been there since D133. So
  the director was the first step, not the second.
- **`world-director.ts` (`WorldDirector`, `checkDirector`):** WHEN an
  event, IF conditions, DO: teach or forget a skill (by id, by tag,
  everyone, or the one the event is about), play a scene, raise another
  event now or later, call something the world does by name, count, flag,
  tell. A checker in plain words for a stranger's file; a log of what it
  did and why.
- **`directed.ts`:** adapters for an arena fighter and a room agent;
  neither kind of agent was changed. Each wave-yard hostile now has its own
  skill switches.
- **Two rules files:** the wave yard (waves learn as they go, mercy when
  the visitor is nearly down, the last one digs in, five darts for a wave
  cleared) and a room whose agent can be shot (it will not fetch or carry
  for 30 s). The yard's director is off unless switched on at its console,
  so the yard plays as before; the room's is on in the café and the vault.
- **Checked:** type check clean; 84 related tests, eight new; in the page,
  the yard with the director on: wave one's hostiles lacked advance, flank,
  flush and fallback and the log said why; the café's bartender, put down,
  would not bring a juice, and 30 s later did. The full gate was not run.
  Not checked: mercy in the page (unit-tested only); the console's switch
  by a real press; whether the rules are fun. A shot agent asked to fetch
  says it doesn't understand rather than that it won't; the yard's waves
  themselves are still game code. On `agents/playground`, not merged.
- *For agents:* skills go in and out with nothing of the agent changed,
  because the learned set is read at each decision.
- *For worlds:* a world gives a director its events by name, its agents
  with tags, and its calls. The kit's `play.on("landed")` and its other
  events are a ready source of world events.
- *For the protocol, nothing proposed:* a rules file is a candidate for
  something a world's maker publishes beside its declarations, as a
  sequence and a dialogue are. No kind and no tag is given for it.

## The blaster in the café and the vault; their agents can be put down (D188, 2026-12-01; free)

- **The owner,** asked whether the blaster should work there: "Yes, add
  that".
- **`games/room-blaster` (`RoomBlaster`):** the yard's own blaster and
  darts in a room-sized arena, with a mark standing where the room's agent
  stands. The arena says what each dart struck; the room keeps the agent's
  health and its fall (`Downed`, D187). A stage option `bare` (only what
  flies and lands), and `Downed.nudge` (a dart nudges a lying body).
- **In the rooms:** "Take the dart blaster" on the console; held, it fires
  as in the yard. A hit takes health off the ring and the agent says "Ow!";
  at none it falls pushed by the dart, goes dark with the X, lies three
  seconds, and gets up whole. The blaster stays in the room.
- **Checked:** type check clean; 50 related tests; in the page, walked in
  and out on the keys and fired on the mouse: the café's health 5, 3, 1, 0
  then down, a dart moved the lying body 3 cm, up again with 5, the blaster
  back at the console on leaving; the vault the same. Pictures looked at.
  The full gate was not run. Not checked: the console's button by a real
  press (the check called what the button calls); a touch screen; a
  headset; sound by ear. A shot agent only speaks and, after getting up,
  carries on as if nothing happened. On `agents/playground`, not merged.
- *For the kit:* this stands in for the kit's real held items. With those
  (`onLanded`, a world's own bodies, live in kit 0.108.0) a world needs only
  to be told what a dart struck: the join here is a mark where the agent
  stands and one callback.
- *For worlds:* a world decides whether its agents can be harmed; its
  announcement might say so, as it says whether items are allowed
  (`docs/backlog/game-worlds-kit-gaps.md`).
- *For agents:* remembering being shot, or ducking, would be skills.

## Going down and getting up, the same everywhere (D187, 2026-12-01; free)

- **The owner:** "yeah lets make everything consistent can you fix those
  other 4 items?"
- **Getting up is a motion:** 0.8 s from how it lay to how it stands, where
  a fighter in a recorded round used to jump to its feet.
- **The red X is drawn** (two strokes), not the device's emoji font.
- **`docent/downed.ts` (`Downed`):** fall, dark, X, lie, get up, for any
  Docent not on an arena stage. In the trial the café's bartender and the
  vault's keeper have five health on their face ring and a `harm()` that
  puts them down the same way and has them get up whole after three
  seconds. The range and the ammo yard are pictured with a fighter down and
  getting up.
- **Two things to know:** nothing in a room harms those agents today (only
  a check calls `harm()`; whether something should is the owner's call).
  And their ring is now a health bar where it used to glow with their
  feeling (the face still shows the feeling): chosen for consistency, one
  line to turn off per room.
- **Checked:** type check clean; 68 related tests; a new test on the
  Docent's bones without drawing; in the page the range, the ammo yard, the
  café and the vault each pictured down (X, dark) and up again, pictures
  looked at. The full gate was not run. Not checked: the owner's eye. On
  `agents/playground`, not merged.
- *For worlds and the kit:* `Downed` is the one thing a world needs to put
  any Docent down and have it get up; a room took a dozen lines. While it
  lies, a room's agent is not stepped.
- *For the artist, not asked:* a "down" face of the artist's own would sit
  better with the Docent's pictures than two strokes.

## A Docent that goes down goes dark, with a red X on its face (D186, 2026-12-01; free)

- **The owner:** "can we have all the glow accent colors go dark when the
  agent does. And lets make the emoji on the face be a red X emoji when
  they die as well", then "lets make these changes the default for all
  games if an agent does. Not just the shooting gallery".
- **`rig.down(is)`:** the body's accent stripes and antenna tip, the chest
  screen and the ring round the face go dark; the face shows a red X. Up
  again, all as it was.
- **The default in every arena game:** ragdolls and the health ring are on
  unless a game says false. The skills arena, the range and the ammo yard
  now show a downed Docent falling and lying (it used to be hidden for
  three seconds). The wave yard runs on the same defaults.
- **Checked:** type check clean; 65 related tests, none of which draws a
  Docent, so the pictures are the check: in the page, the wave yard and the
  skills arena, a red X on the face, the ring dark, the accents dark,
  pictures looked at. The full gate was not run. Not checked: the range and
  the ammo yard by picture. In a recorded round a fighter jumps from lying
  to standing when it gets up. A device with no colour emoji font would
  draw the X in one colour. On `agents/playground`, not merged.
- *For worlds:* `rig.down(true)` is one call for any world whose agents can
  be put out of action.
- *For the artist, not asked:* a "down" face in the Docent's own pictures
  would not depend on the device's font.

## A fallen body as thick as the model (D185, 2026-12-01; free)

- **The owner confirmed D184's reading:** "they should be rigid so when
  they fall the legs dont like cross over and through the other leg and
  arms dont fall into the legs and chest."
- **What was wrong with D184's:** it kept joints and limb middles apart by
  guessed sizes (chest 0.16 m, limb 0.08). Measured from the model's skin,
  the trunk is a ball 0.25 m in radius, the head 0.23, thigh 0.10, shin
  0.11, upper arm 0.08, forearm 0.07. A forearm could lie 9 cm in the belly
  and pass D184's own check.
- **Now** each limb bone is a rod that thick along its whole length, the
  trunk, pelvis and head are balls, and no solid of one part comes nearer
  another than the two are thick, nearest place to nearest place. D184's
  joint and midpoint rules are replaced; its bend limits stay.
- **Checked:** type check clean; 52 related tests; a new test of 78 falls
  (0 to 6 m/s, eight directions, with and without head and chest darts):
  worst overlap 6% of thickness on the way down, 1% at rest, all came to
  rest; in the page three falls each ended with nothing inside anything,
  pictures looked at. The full gate was not run. Not checked: the owner's
  eye in play. A knee can still bend forward; bodies still pass through one
  another. On `agents/playground`, not merged.
- *For agents and bodies:* a check written from guessed sizes passes what
  the eye rejects; measure the body, then test against the measure.
- *For the artist and the kit, not asked:* a body's file could carry a
  radius for each bone, as an item carries its grips, so any body falls as
  thick as it is.

## Bodies that don't fold into themselves; health on the face's ring; HUD panes like the kit's (D184, 2026-12-01; free)

- **The owner,** after playing D183: "the agent body should be ridged so it
  can collapse in on itself and clip through itself. Also lets add a red
  ring of health around the face emoji. The glow ring could be a health
  bar. Id like to see that. And the users health and lives should be more
  like the other HUD elements".
- **Ragdoll:** read as "rigid, so it cannot collapse in on itself". No
  joint or limb's middle now comes nearer another than they are thick, and
  knees, elbows, hips and neck bend less far. **If the owner meant the
  opposite, this is to be undone:** his words say "can", and the session
  took it for "can't".
- **Health ring:** the glow ring round a Docent's face can be a bar
  (`screens.health`): lit red from the top round, one part per point of
  health, dark when spent or down. On in the wave yard only.
- **HUD:** the yard's health, lives and darts are panes made as the kit
  makes its own (fill, accent edge and type read from the kit's HUD at run
  time). Health is a ring round the number; lives are three hearts in the
  same pane.
- **Checked:** type check clean; 113 related tests; in the page, headless,
  walking in on the keys: three falls each ended with nothing inside
  anything; the ring pictured at 5, 3 and 1 of 5; the panes measured the
  same as the kit's own in fill, edge, accent bar and type. Pictures looked
  at. The full gate was not run for D184. **D183's gate, now in:** 1,196 of
  1,197; the one failure is the arena's speed test (5.5 ms against a 5 ms
  bound), which measures the same on the commit before D183 under the same
  load. Not checked: the owner's meaning of "ridged"; a real phone. The
  line of key hints crosses the health pane for the first seconds. On
  `agents/playground`, not merged.
- *For the kit* (`docs/backlog/game-worlds-kit-gaps.md`): the kit's look
  (fill, edge, accent, ink, warn, type) or a pane element given out, so a
  world's panes needn't read inside the HUD; a health and lives pane is
  common enough to be the kit's.
- *For the artist, not asked:* a second set of picture coordinates running
  round the Docent's ring would let any bar be drawn on it without knowing
  the eye's middle.

## Voices that differ, dart streaks, recoil, ragdolls (D183, 2026-12-01; free)

(D181 and D182 were not reported to the orchestrator; nothing is recorded
here for them.)

- **Asked by the owner in two messages,** in the agents session: voices;
  then ragdolls, the dart's force, recoil, and broken tracer lines.
- **Voices:** CHIMERA's voices are now five different bodies (low, mid,
  high, woman, small), not one recording played faster or slower. Any
  agent's line is made in the tab a sentence at a time just before it is
  said, and kept in the browser. The café's bartender and the vault's
  keeper speak; bubbles stay; beeps only when a line cannot be spoken. The
  free voice is the default; the paid voice only with `?voice=api`.
- **Dart streaks** were a 1-pixel line with a black far end, drawn along
  where the dart points and moved only 30 times a second. Now a lit ribbon
  along the real arc, drawn at every picture, as the kit's own draws it.
- **Recoil:** each dart kicks the visitor's view 1.7 degrees and it
  returns; a hostile's aim is kicked by its own darts.
- **Ragdolls,** written in the repository (points and rods, no library
  fetched): a Docent put down falls from how it stood and how it was going,
  trips over its feet, and is pushed by the dart by what it took (the head
  twice the body). A lying body is nudged by later darts; bodies lie 14 s,
  then sink. A dart also nudges a hostile still up 10 cm (20 for the head).
- **Checked:** type check clean; 266 related tests; in the page, headless,
  walking in on the keys: café and vault lines spoken, none beeped; the
  view's tilt rose to 1.68 degrees and returned; a hostile put down running
  at 3.0 m/s lay 1.0 m along its way, head first; a head shot threw the
  hips 0.37 m against 0.13 for a body shot. Pictures looked at. Not
  checked: the full gate (queued behind another session's heavy run at the
  commit); how the voices sound (pitch measured 71 to 188 Hz); a mind's
  lines through the free voice (needs paid requests; none made); a real
  phone and headset. Hostiles' own recoil does not measurably change how
  often they hit. On `agents/playground` (c52232b), not merged.
- *For agents:* the fall is drawing, not rules; `Arena.push` and
  `Arena.recoil` are the only changes to a fight, both off unless a game
  says. An agent can be given a voice by name and its scripted lines made
  ahead: free, nothing leaves the tab.
- *For the kit* (`docs/backlog/game-worlds-kit-gaps.md`): an item that
  sends things could say how hard they push and its own recoil, beside
  `stick=` and `trail=`; a world wants a way to add to the visitor's view
  (recoil) without watching the kit's own writes to the camera.

## Hostiles with a person's aim, that come up and can be put down (D180, 2026-12-01; free)

- **The owner:** "ok i think its really good. I do think the AI are still a
  bit too hard to kill and can shoot the player way to easily. Kinda aim
  botish still."
- **Measured first, from the player's side:** 84, 73 and 61 of 100 hostile
  darts hit a player standing in the open, strolling and running. A player
  firing fairly (a dart every 0.45 s at whoever was in plain sight) put no
  one down in six minutes. Counted why: each hostile spent 38% of its time
  in sight but over 16 m off and 56% behind something tall (hittable a
  tenth of the time); they strafed for as long as darts kept coming; hit
  twice they hid a quarter of a minute and came back whole; hurt, they
  stayed down for good.
- **Changed,** each the arena's own and off unless a game says, so no
  earlier round moves: a shot has a person's error, more at a target moving
  across and on one just taken up (`Arena.aimLike`); a hostile fires a dart
  every 0.6 s at most, strafes in spells (a second moving, two and a half
  stood), and does not mend by itself; the player's dart takes two (three
  to the body, or a head and a body).
- **Two skills, on in the yard only:** Advance (up to cover within 9 m of
  an enemy seen beyond 11 m) and Peek and Fire (hurt behind cover, up to
  fire for a moment in every few).
- **After:** 46, 17 and 12 in 100. A hostile can be hit 89% of the time (7%
  with Advance off). The same fair shooter put seven down in twelve
  minutes. The twitching measure of D174 rose with it (hurt hostiles
  shuffling along their cover) and was put back to 4.3 a hostile-minute.
- **Checked:** five new tests holding the figures; the full gate clean
  (1,171 tests); in the page a script walked in on the keys and strolled
  side to side: hostiles came up to 5.3 m, one of thirteen darts hit. Not
  checked: the owner's own hands (the figures are for a made-up player);
  later waves, where six or seven may now come up at once; a running player
  may now be too safe (12 in 100). On `agents/playground` (64c4da0), not
  merged.
- *For agents and games:* what is fair to a person is measured from the
  person's side: how often they are hit, and how often they can hit back.
  The skills had been judged only against other fighters. Aim, cadence,
  mending and what a hit takes are a world's rules for its bodies, apart
  from the skills.

## What a visitor carries out of a place goes back to it (D179, 2026-12-01; free)

- **The owner:** "the items in hand from the coffee shop or vault should
  get reset when i leave the area."
- **`src/declared-world.ts`, `playerLeaves`:** whatever the visitor has of
  a place goes back where the place's declaration puts it, as it was at the
  start (its place and its own state), out of their hand and bag; nothing
  else in the place changes.
- **When:** both rooms call it a step and a half past their own walls, not
  the six metres out at which a room stops running; the room's console says
  what went back.
- **Checked:** one new test; the full gate clean (1,166 tests); in the page
  a script walked into each room on the keys, asked for a thing, was handed
  it, and walked out on the keys: in hand before, hand and bag empty after,
  the thing drawn at its starting place in the room. Not checked: the
  owner's own try; leaving by a door to another world; a headset. On
  `agents/playground`, not merged.
- *For worlds:* "left" is the place's own to say (its walls, its door), not
  the distance at which it stops being drawn.
- *For the kit* (`docs/backlog/game-worlds-kit-gaps.md`): a world's things
  given to a visitor are on loan while they are in it. The kit's bag is the
  visitor's own and goes through doors with them; a world's loans need
  telling apart from that, and to come back at the door.

## The blaster held as its holder sees it; the player at twice the health (D178, 2026-12-01; free)

- **The owner:** "can you align the gun better? Its tilted in and the grip
  looks like a flat image rather than a 3D mesh. Also lets give the player
  2x health"
- **The hold:** D176 turned the blaster in to show its clip, and that
  showed its thin grip flat on, like a card. Five holds were tried in
  pictures and one chosen: seen from behind, low to the right and near, the
  barrel going into the view, turned in 0.07 of a radian (it had been 0.3),
  the grip running off the foot of the view. A small light over the
  visitor's left shoulder gives it shape; the world's own light is even.
  The line of keys now goes after twelve seconds; it lay across the
  blaster.
- **Health:** the player has ten, twice a fighter's five (a fighter's own
  `full` in the arena: it mends to it and comes back at it). A hostile
  presses to finish them when its hits have nearly taken ten.
- **Checked:** pictures looked at in every mode
  (`docs/measurements/hold-D178/` in nswp-agents); the full gate clean,
  1,165 tests. Not checked: the owner's eye, which is the judge of
  "aligned"; a real phone and headset. On `agents/playground` (072abba),
  not merged.
- *For the kit* (`docs/plans/games-with-items.md`, step 6): a held item
  shown to its holder needs a light of its own; turning it far enough to
  show its clip showed a thin part flat on, so the turn is small and the
  place is what shows it; how it is held in view could be the item's own to
  say, as its `aim` is. A body's health when whole is a world's to set per
  body.

## The yard in every way of playing, with pictures (D177, 2026-12-01; free)

- **The owner:** "looks like the gun model is in the wrong place in desktop
  intense mode. Can you check each game movement mode and make sure the gun
  model looks right in each one and we have a good user experience for
  running, aiming, reloading, crouching and shooting in each movement mode?
  We might need to show extra buttons on mobile or enable some more intense
  features while in certain areas. This could also probably get folded back
  into the kit."
- **What the pictures showed before:** on a wide intense desk the blaster
  sat beside the sight in the middle; on a phone upright it ran off the
  side with the panels over one another; in a headset it was fixed to the
  head.
- **`src/embed/held-view.ts`:** a held thing is placed by shares of the
  view (so far across, so far down, no nearer than keeps it within a share
  of the view), so it is in the same corner on every shape of screen; a
  second hold raised to aim. In a headset it is in the hand.
- **`src/embed/touch-pad.ts`:** a stick (walk; pushed right out, run) and
  buttons (FIRE held, Reload, Crouch) under the thumbs, shown while the
  visitor is in the yard on a touch screen.
- **Intense desk:** right mouse raises it to its sight and narrows the
  view. **Casual desk:** an "Aim with the mouse" button that switches to
  the kit's intense way at the visitor's own press. **Headset:** trigger
  held fires, A reloads, a small card over the blaster carries health and
  darts. `BINDINGS` now says how each way of playing aims, raises to the
  sight and runs, beside fire, reload and crouch.
- **Checked, by pictures looked at**
  (`docs/measurements/yard-modes-D177/` in nswp-agents): the kit's real
  intense way at two window shapes; casual; a phone upright and on its side
  with touch; the kit's pretend Quest 3. In each: where the blaster is, and
  run, aim, fire, reload, crouch done and read back; nothing of the page's
  over anything else, under a bar, or off the side. 22 tests. Not checked:
  any real phone or headset; the phone's presses were a script's, not a
  finger's. Full gate not run for this commit. On `agents/playground`
  (682ed8c), not merged.
- *For the kit, as the owner asked* (`docs/backlog/intent-in-every-mode.md`,
  2026-12-01): a place may ask for more than walking about while a visitor
  is in it; a held thing on a flat screen placed by shares of the view; one
  table of inputs per way of playing; what room the kit's bars leave on
  each shape of screen (124 px of a phone's 390 on its side); and a scene
  cannot see how the visitor moves (the trial copy alone was given
  `ctx.moving`).

## The blaster shows the darts really in it; the voices heard (D176, 2026-12-01; free)

- **The owner:** "I hear them now. Also it seems like the clip of darts is
  not representing the ammo in the clip correctly. And picking up darts
  seems to not work while reloading somethinge"
- **Voices: heard,** after D175 (sound asked for at every press; made lines
  kept between visits). Which of the two it was in his browser is not known.
- **The blaster's darts:** its model has a moving part for each case (pose4
  to pose0: fired with that many left; reload; pose5: the darts back, half
  a second into a reload), and the item's script plays pose n alone at a
  shot, and reload with pose5 together. The yard had played fire then the
  pose, and reload alone, stopping everything between, which shows all five
  darts: an empty or reloading blaster showed a full clip. Now played as the
  script has it.
- **Packs while reloading:** taking one did work. The darts going in were
  counted as carried until the reload ended, so ten taken mid-reload read as
  five. They are now "loading" from the moment the reload begins.
- **Checked:** two new tests; 49 related tests; in the page a script that
  walked in on the keys and fired dart by dart saw the same number of darts
  in the blaster as were in it at every step, and "0 + 25 carried" on a
  pack mid-reload staying 25 after. The full gate was not run for this
  commit. Not checked: by eye; a hostile's blaster still shows all five. On
  `agents/playground` (246776a), not merged.
- **Addendum, the same day** (da97428). The owner, to the report that the
  blaster's darts were fixed: "yes but im referring to the clip in the 3d
  model". The model had been checked by which dart nodes were shrunk away,
  and never looked at. Pictures, shot by shot
  (`docs/measurements/blaster-D176/` in nswp-agents): the clip was right in
  the model and completely hidden from the one holding it by the blaster's
  own body, held straight ahead. Now held turned in and canted so its clip
  shows from behind it; and a hostile's blaster hides the darts gone and
  moves the rest up (`stage.ts`, `showLoaded`), so it no longer shows five
  always. Checked by pictures from the visitor's own view at five, three,
  one and none, looked at; not by the owner's eye, nor in a headset.
- *The standing rule from it* (the second time, after the bartender's hand
  at D158): a visual fix is reported only with a picture taken from where
  the visitor sees it.
- *For worlds:* count what is in transit as its own thing (darts loading),
  or the number a player reads is wrong for the length of the move.
- *For the kit* (`docs/backlog/game-worlds-kit-gaps.md`): an item's moving
  parts mean something only as its script plays them. A world that draws an
  item without running its script (an NPC's, or here the visitor's) needs
  which part goes with which moment said as data.

## Bodies with room, steadier hostiles, darts that point where they fly (D174 and D175, 2026-12-01; free)

- **The owner, playing the yard:** "i should not be able to walk through a
  docent body. And they seem to jitter still between actions and movement
  decisions." Then: "Im still not hearing the voice barks though. Could
  Chimera be broken? Also, i think the darts are not aligned to their
  trajectory correctly. And the docents legs should not be able to clip
  through themselves." Then: "we need better health and ammo counting. I
  cant seem to collect more ammo."
- **Twitching, measured first** (D174, 4afcbcd): a choice dropped and
  retaken within half a second, 0.60 a hostile-second; a walk or stand under
  0.3 s, 15.9 a hostile-minute. Causes by count: a friend in the line of
  fire (no offer at all: now it steps aside), Evade strafing out of sight at
  a wall's edge, Fire Discipline at its own line. One switch, `steady`, on
  in the yard only. And `Arena.poise`, 0.2 s: a body takes a moment to set
  off, stop, go down or get up. After both: flips 0.15, twitches 4.3 (5.4
  with D175's numbers).
- **Bodies have room,** 0.7 m, both ways; a hostile goes round the visitor.
- **Darts** (D175, cc439cc) flew tail first and leaned toward a far point:
  a thing the kit sends has its front toward +z (a held item -z), and
  `lookAt` had been given a place in the yard's own space.
- **Legs:** a knee or foot stays on its own side of the body's middle, for
  every body the walker moves.
- **Counters:** HEALTH and DARTS each in a corner, large. **Packs:**
  hostiles had taken 42 in five minutes to the player's none; hostiles now
  carry 30, packs come back in 12 s, the visitor takes one from 1.4 m.
- **Voices:** the engine makes and plays its lines in three browsers there
  (Chrome and Brave by script, the app's own). One real fault: sound was
  asked for once and waited on, and a browser not ready never answers, so
  the voices could stay "getting ready" for good; the scripts start
  browsers with that rule off and could not see it. Now asked at every
  press; the yard shows how the voices stand and has a "Say a line" button.
  Still not heard in the owner's own browser when reported.
- **Checked:** both gates clean (1,156 tests). Not checked: by eye (darts,
  legs, what twitching is left); the owner's browser for the voices; a
  headset and a phone. On `agents/playground` (cc439cc), not merged.
- *For agents:* count a fault before mending it (flips and twitches per
  second), and by cause. A body needs a moment to set off and to stop.
- *For worlds:* a world's `canStand` has to know bodies as well as walls.
  Sound must be asked for at every press until it is out, and the page must
  say it is waiting: a script's browser lets sound play unasked, a
  visitor's doesn't.
- *For the kit* (`docs/backlog/game-worlds-kit-gaps.md`): say where `sends`
  is described that a sent thing's front is +z; a figure's legs keeping
  apart and a body's moment to set off and stop belong in the kit's figure.

## Headshots; the made voices kept between visits; the gate's slow worker found (D173, 2026-12-01; free)

- **The owner,** playing the real darts: "can we add headshot increased
  damage? And where did the voice barks go?"
- **Where the voices went:** they still spoke, but every page reload threw
  the made lines away and made all 43 again, and a line not made yet is not
  said; a reload had been asked for after every change, on a busy machine.
  Made lines are now kept in the browser's own store (IndexedDB, nothing
  leaves the machine) and are ready at once on a reload, with no engine
  fetched. Checked in a headless browser across a reload.
- **Headshots:** a named shot landing on the top 0.32 m of a body takes
  more. In the yard a dart to the head takes two, to the body one, for
  everyone. 0 in every arena unless a game says, so no earlier round
  changes. The page says "Headshot!", marks the sight red and ticks twice.
- **The gate:** since D171 it had ended with every test passing and the
  runner reporting a worker slow to answer, put down to load in D171 and
  D172. It was load and a test: `fair.test.ts` works for 76 s with no pause
  against the runner's 60 s wait. Every test now pauses a moment after
  itself (`test/setup.ts`). Full gate after: 1,146 tests, build and secrets
  check passed, at the same load.
- **Checked:** four new tests; the full gate clean; in the page a script
  walked in on the keys and landed three darts on heads ("Headshot!" shown;
  hit and tick played). Not checked: how the voices sound; whether two for
  a head is right; a headset and a phone. On `agents/playground` (000fbfc),
  not merged.
- *For agents and worlds:* what is slow to make and the same for every
  visitor should be kept, or better shipped (bake the lines at build).
  Where on a body a sent thing landed is the world's to say and to price;
  the kit's `effect` is one number.
- *For every session's gate:* "Timeout calling onTaskUpdate" with all tests
  passing is a test that works past the runner's wait without a pause, not
  only a busy machine. A failure put down to load twice is worth a look.

## The yard plays the kit's own dart blaster: real darts, their sounds, packs afloat (D172, 2026-12-01; free)

- **The owner,** having walked in and played: "Yes it works. can we
  upgrade our FPS game to use the real darts and ammo for the darts laying
  around? Like floating in the level like Unreal Tournament. Use the actual
  dart gun with its darts sounds and effects."
- **The kit item's own numbers** (item dart-blaster, kind 37303, read at
  kit 5bd31af): five darts, a 1.4 s reload, a dart at 40 m a second
  scattered 0.015 rad, sticking 3 s then dropping, 1 health to a person
  reached; its nine sounds by what happens; its 0.22 s streak; its model's
  own fire, reload and pose0 to pose5. Its model, its dart's model and its
  sound files were copied from the kit's checkout into the trial copy only.
- **Darts fly in the arena** and say where each landed and on whom; drawn
  as the kit's dart; stuck 3 s, then drop. Sounds played from where they
  happen.
- **Darts counted:** the player 5 and 20 carried (40 at most), each hostile
  5 and 15. Six packs of 10 float about the yard, taken by walking through,
  back after 20 s. A hostile with none goes for one.
- **Two older faults found by it and corrected:** Reload offered to load
  from nothing (now behind its own switch, `reloadWisely`, on in the yard);
  in Take Turns a turn taken away was fired on for a tenth of a second, and
  a dry fighter held or waited for a turn.
- **Checked:** nine new tests; the full gate run twice, all 1,142 tests
  passing both times and the runner then reporting a worker slow to answer
  on a loaded machine, which fails the gate's first step; not yet run
  clean. In the page, a headless script walked in on the W key from outside
  through a pack (20 carried became 30), fired five darts, reloaded (30
  became 25). Not checked: how it sounds; hit and tick in the page; whether
  hostiles are now too easy (their darts can be stepped away from); a
  headset and a phone. Not done: the visitor does not hold the kit's real
  item from their bag; the yard plays the item's numbers, models and sounds
  by its own rules. On `agents/playground` (35ce906), not merged.
- *For the kit* (`docs/backlog/game-worlds-kit-gaps.md`): an item's numbers
  a game needs are in its script, not its description; a game is told of a
  person reached, not where a sent thing landed; "no end of darts" is the
  item's and counting them is the world's rule; a world's own bodies hold
  and fire the same item.

## A squad falls back together; and the yard nobody could walk into (D171, 2026-12-01; free)

- **A fault first.** The owner, with a picture from the yard's edge: "how
  do i play this? It wont let me in the yard?" The arena's floor is shut
  for a step at its rim, to keep fighters in, and the page asked that floor
  where the visitor could stand. Every check from D167 to D170 had placed
  the visitor inside, so none found it. Fixed (`WaveGame.canStand`: anywhere
  in the yard not in a wall), with a test that walks in from each edge and
  a headless script that walked in on the W key from all four (eb5a0d1).
- **The owner:** "Yes, fall back" (the last of the four squad tactics
  agreed at D167).
- **Fall Back Together** (key `fallback`): a squad with one just down and
  another at 3 health or less, or half of them at 2 or less, goes as one to
  a place out of every known enemy's sight, 9 m or more off, each to its
  own spot. They wait until each is at 4 health or 14 s have passed;
  pressed there, they fight. Not again for 25 s.
- **A fighter has a `squad`;** each of the yard's gates sends its own, so
  one squad falls back while another fights on. Called and spoken: "Fall
  back!" (cuts in) and "Go again!".
- **Fair fight,** 60 seeds, three set-ups, both scorings: no difference
  seen in any of six; five lean to cost (-0.08 to -0.48). Off in `ALL_ON`
  and `FIGHT_ON`; on in `WAVE_ON`.
- **Checked:** seven new tests; all 1,133 tests passed, but the runner
  reported one of its own workers slow to answer on a busy machine, which
  fails the gate's first step; the build and the secrets check were run by
  hand after it and passed. Not rerun clean. Not checked: a fall-back seen
  happening in the page; played by a person; a headset. On
  `agents/playground` (e309e72), not merged.
- *For agents:* a squad is a name on a fighter; what a group does together
  is asked of the group in one place.
- *For worlds and their trials:* a check must reach a place the way a
  visitor does, on foot from outside: four reports' checks all began inside
  the yard. A game's floor for its own bodies is not the visitor's floor.

## The yard's callouts spoken, each hostile in its own voice (D170, 2026-12-01; free)

- **The owner:** "Add voices first".
- **`src/embed/bark-voices.ts`:** barks said aloud by CHIMERA (already in
  nswp-agents: MIT, runs in the page, costs nothing, sends nothing). No paid
  voice, no browser speech.
- **Made ahead, not spoken live.** Spoken live beside the 3D world the
  engine used 0.7 to 0.95 of every second to make a second of speech and
  ran over its time in up to half of its readings. So each of the 39 lines
  is made once, off the clock, starting when the visitor comes near, and
  played back when called.
- **One recording serves every fighter,** played from 0.88 (slower, deeper)
  to 1.14 (quicker, higher) by its name; panned left or right by where it
  stands from the way the visitor faces; full loudness within 4 m, down to
  0.18 at 26 m.
- **One voice at a time;** one more may wait, the pressing first; a line
  that waited 1.5 s is dropped; a warning (popper, man down) cuts in. If the
  engine cannot start the console says why and nothing else speaks.
- **Checked:** seven tests with a stand-in speaker; 26 related tests; the
  yard by a script in a headless browser (engine started, 19 of 39 lines
  made in 27 s while the fight ran, callouts played with the page's sound
  running). Not checked: nobody has heard it; whether the words are
  understood, whether the voices differ enough, and whether left and right
  feel right are the owner's to say. Firefox, Safari and a headset untried.
  On `agents/playground` (7377f44), not merged.
- *For agents:* bake the lines once at build and ship them as sound files
  (as D148 did): nothing made in the page, no missed first lines. A speaker
  is four calls (prepare, say, stop, dispose): a paid tier's voice or a
  world's own recordings fit the same place. Where a voice comes from
  belongs to the kit's own sound, if it has places for sounds.
- *For the kit:* a hosted world's page rules as the kit writes them
  (`script-src 'self'`) would stop any WebAssembly engine loading; it would
  need `'wasm-unsafe-eval'`. Not changed, and not to be without the owner's
  word: baked sound files need no such loosening
  (`docs/backlog/game-worlds-kit-gaps.md`).

## Flushed from cover: the popper, Flush Out and Get Clear (D169, 2026-12-01; free)

- **The owner:** "Yes please continue" (the next squad tactic: flushing a
  player from cover with a thrown thing, with a tell).
- **The popper** (`sim.ts`): 0.5 s winding up with "Popper out!" called;
  about a second in the air over low walls, a red ring on the floor where
  it will burst; 1.8 s on the floor with the ring blinking faster; then two
  hits to everyone within 2.5 m with nothing tall between, friend or not.
  Never through a tall wall.
- **Flush Out** (key `flush`): an enemy dug in behind low cover for 3 s, 5
  to 14 m off, no friend near, is thrown at. One at a time for a side, none
  again for 8 s.
- **Get Clear** (innate, the frozen rivals too): out of a popper's reach
  before it bursts, so the measure is against fighters who can answer it.
- **Fair fight,** 60 seeds, four set-ups, both scorings: no difference
  seen; it changed 5 to 7 fights in 60, because fighters on the same rules
  seldom stay down 3 s. Off in `ALL_ON` and `FIGHT_ON`; on in `WAVE_ON`.
- **In the yard:** a red line tells the visitor which popper to move from,
  how far and how long ("Popper at your feet: move! 1.9 s"), with sounds on
  throw and burst. The visitor carries none.
- **Checked:** the full gate (111 files, 1,118 tests); five new tests; the
  yard by a script in a headless browser (thrown at 4.3 s at a crouched
  visitor, the warning clear of the kit's bars, the ring seen from above,
  hostiles getting clear of their own). Not checked: played by a person
  (whether 1.8 s is enough at a walk, on a phone above all); a headset.
  Not done: a visitor behind a tall block is not thrown at; the visitor has
  no popper; a landed popper is known by distance, not through the arena's
  hearing. On `agents/playground` (ba6ae9e), not merged.
- *For agents:* the answer to an attack (Get Clear) is innate and the
  attack is the skill; else the measure is against fighters who cannot
  answer. A thrown thing is an item with a fuse, a reach and a harm:
  declared by a world, it could be a water balloon or a snowball with no
  change to the rules.
- *For worlds:* a danger to move from must be said on the page however the
  visitor is looking: a ring on the floor is not seen by one facing away.

## Hostiles that call out and take turns; the page's words clear of the kit's bars (D168, 2026-12-01; free)

- **The owner:** "Yes please continue" (the squad tactics that made FEAR
  and Half-Life fun to fight), and of the yard's text: "Fix the subtitle
  text stuff so it's not behind the users menu bar".
- **Barks** (`src/arena/barks.ts`): a few words for what a fighter really
  does: contact, flanking and the friend's "Covering!", reloading, hit, man
  down, lost them. One voice at a time; shown over each hostile and at the
  foot of the view with where it came from. Words only, not sound yet.
- **Take Turns** (key `turns`): two of a side fire at once, one more per
  four; the rest wait behind cover; the one the player aims at has a turn.
  Against the D164 rivals, 60 seeds: three against three -1.48 (se 0.49)
  with respawn, -1.02 (se 0.41) with downs for good; pairs 0. So it is off
  in `ALL_ON` and `FIGHT_ON` and on only in the yard's set, `WAVE_ON`.
- **The player's crouch in every way of playing:** C held (intense desk), C
  or a button (casual), a button (phone), their own height in a headset.
- **`src/embed/bars.ts`:** the kit's title, Full screen, Menu and foot bar
  sat over the yard's status, the callouts and the line that says what a
  press does. The page now measures the kit's bars and places its words
  clear of them.
- **Checked:** the full gate on the skills change; 33 related tests after
  the bars change; the yard played by a script in a headless browser at
  1000 by 640 and 390 by 780 (two firing at most, C drops the view 1.6 m to
  1.0 m, no page text under a bar). Not checked: played by a person; the
  headset's crouch and the phone's button on real devices. On
  `agents/playground` (8c70cef), not merged.
- *For agents:* a skill that holds back for the player's sake needs its own
  set, apart from the set that wins: it is right for a game and wrong for a
  fair fight. A world could give its own bark lines per kind with no change
  to the rules. A world's own crouch should set the fighter's.
- *For the kit:* a world's page has no way to ask how much of the view the
  kit's own bars take; the playground reads `nswp-hud`'s elements by class
  name, which breaks when the kit renames them
  (`docs/backlog/game-worlds-kit-gaps.md`).

## The wave yard: the visitor as a fighter in the arena (D167, 2026-12-01; free)

- **The owner** asked for tactics like FEAR's and Half-Life's, then: "a
  test area where the player can use the dart gun against enemy squads in
  increasing waves... we could keep using it to develop and add new skills
  too. This would be the unreal tournament style game."
- **The visitor is a fighter in the arena** (`ownHand`, `shootAs`): seen,
  tracked and shot at like any other. Their shot goes where they point, has
  a height, and always lands within the weapon's reach.
- **`src/games/waves`:** a 24 m yard; wave n has n + 1 hostiles in squads
  of up to three, each from its own gate, playing `FIGHT_ON`; three lives;
  skills switchable between waves. The stage draws a fight as it happens
  (`liveRecording`). In the playground the yard is behind the spawn point;
  stepping in starts wave 1.
- **The inputs table gains fire:** left mouse on the intense desk, a click
  or tap on a hostile for casual and phone, the trigger in a headset.
  Reload is R or a button. F stays use.
- **Checked** in tests and in the page with events sent (shots fired and
  hit, hostiles drawn and fighting). Not yet played by a person: whether it
  is fun and how hard it is are the owner's to say. Next in the yard:
  squads that say what they do, attack slots, flushing from cover, falling
  back together.
- *For agents:* a player and agents in one fight need the player to be a
  fighter of the same arena, not a camera beside it. The kit's item press
  and this fire should be one (`docs/backlog/intent-in-every-mode.md`).

## Swap Wisely and Fire on the Way (D166, 2026-12-01; free)

- **The owner,** of Disengage's default: "Leave it and move on."
- **Two skills D164 found costly are corrected,** each behind its own
  switch, so the frozen rivals and earlier rounds don't move.
- **Swap Wisely:** swap only when the other weapon downs sooner than
  reloading, and go back only to a weapon it emptied. As built, Swap
  changed weapon about 220 times in 40 fights, undoing Equip.
- **Fire on the Way:** low on rounds and going to cover, fire what is left.
- **Fair fight,** 200 fights by 7 set-ups: +1.06 and +1.51 downs, together
  +2.13 (z +4.9) where a down lasts 3 s; no difference where it is for
  good. Both are in `FIGHT_ON`.
- On `agents/playground` (917cb4c and the commit after it), not merged.
- *For agents:* two skills that each choose a weapon need one rule between
  them, or they undo each other; count how often a choice flips before
  judging either.

## Disengage rebuilt as Rejoin (D165, 2026-12-01; free)

- **The owner,** asked whether to switch Disengage off or rebuild it: "Try
  rebuilding it first".
- **Why Disengage cost, measured** (pairs, 60 fights): a side of two spent
  18 of 40 seconds falling back. A fall-back lasted 3.3 s, moved 2.4 m and
  healed nothing (health 2.4 in, 2.3 out); a third ended downed. Healing
  needs about 7 quiet seconds, and the other side chases.
- **Rejoin** (a skill of its own; Disengage is untouched, so D124's numbers
  stand): hurt, no friend beside it, two or more enemies known, a friend
  still up elsewhere. It goes to that friend, firing on the way, and stops
  once beside them. It never flees to nowhere and never waits to heal.
- **Fair fight,** 200 fights per set-up, six team set-ups, totals in downs
  a fight. Back in 3 s: Disengage -4.66 (z -9.3), Rejoin -1.60 (z -3.2). A
  down for good: Disengage -2.15 (z -8.0), Rejoin -0.25 (no difference
  seen). Rejoin at any health was tried and cost more.
- **It pays nowhere, so it is off,** and `FIGHT_ON` has neither. `ALL_ON`'s
  Disengage default is still the owner's to say.
- **A measuring fault, caught:** the first variants used a flag every
  fighter shared, so the frozen rivals changed too. The unchanged skill's
  own rows moving between runs gave it away. Those runs are discarded;
  rerun with Rejoin as its own skill, the unchanged Disengage reproduced
  D164 to the hundredth.
- On `agents/playground` (dbbcbb6), not merged.
- *For agents:* in this arena leaving a fight cannot pay, because a downed
  fighter is back whole in 3 s and healing takes longer than a fight. What a
  down costs and how healing works are a game's declared rules, and they
  decide which skills belong in it. A frozen rival is frozen only if nothing
  it reads can be switched from outside; an unchanged skill's own numbers
  moving between runs is the sign that something was.

## The fair fight: every skill against fighters on the same rules (D164, 2026-12-01; free)

- **The owner chose it:** "Re-test skills fairly". Most rounds measured a
  skill against two stand-ins (a shooter standing in the open, an advancer
  walking at the agent); D163 showed a skill can look good by doing what
  they never answer.
- **The test** (`src/arena/fair.ts`): both sides are fighters on the free
  rules, on a yard the same from both ends. Red plays `RIVAL_ON`, every
  default at D164, frozen. A skill's worth is the margin (downs dealt less
  taken) it adds, seed by seed; a verdict needs two standard errors.
- **Seven set-ups** (duel, pairs, threes, two against three, short of
  rounds, shots that fly, an armoury), **two ways of counting a down** (back
  in 3 s, or for good), 200 fights per skill per set-up per way: about
  70,000 fights. Raw numbers under `docs/measurements/fair-fight-D164/` in
  nswp-agents.
- **Pays both ways:** Assess, Pick Up, Equip, Press the Advantage. Keep
  Your Head pays where a down lasts 3 s.
- **Costs both ways:** Disengage, about one down a fight in every team
  set-up, still when a down is for good. Share Knowledge costs mostly
  through Disengage (it miscounts itself outnumbered).
- **Costs in some fights:** Reload (walks to cover without firing what it
  has left), Swap (it and Equip change the weapon back and forth).
- **No difference seen:** Use Cover, Listen, Track, Aim, Reserve, Flank,
  Dodge, Evade, Seek Ammo, Fire Discipline, Seek Safety, Lead & Arc. Each
  does what its own round says; none is proven to win fights. Suppress and
  Back Up a Friend: no gain, still off.
- **`FIGHT_ON`** (every default but Disengage) beats the frozen rivals
  outright (pairs: 991 downs to 797). `ALL_ON` is unchanged, so earlier
  numbers hold; switching Disengage's default is the owner's to say. Two
  fair fights are in the playground's skills arena.
- **The test had three faults, found by its own baseline:** the side
  deciding first won more (sides now swap each seed); fall-back places
  belonged to no side; and with a 3 s return hiding can never pay. Before
  the first two were fixed, Aim and Reserve looked costly.
- On `agents/playground` (7f3e4cd), not merged.
- *For agents:* judge any game's skills this way, against frozen rivals on
  the same rules. What a down costs belongs to the game's rules, because it
  decides which skills pay. A map's fall-back places need an owner (a side).
  And run the test's own baseline first: a test can be unfair before a skill is.

## Back Up a Friend is off by default (D163, 2026-11-30; free)

- **This corrects D162 below.** The skill was measured again against
  attackers who turn on whoever hits them (`friendTurningRound`), before
  calling for help was built.
- **Measured over 60 seeds, on against off:** the friend downed 142
  against 129, the helper 120 against 105, hostiles 208 against 226.
  Every number goes the wrong way.
- **Why D162 read as a gain:** its stand-ins never answered the helper,
  so the helper's shots cost it nothing.
- **Now:** off by default, as Suppress is; still switchable in its three
  rounds. Calling for help is shelved, since it would only feed this
  skill. On `agents/playground` (44d58cc), not merged.
- *For agents:* a skill measured against stand-ins must also be measured
  against opponents that react to what it does.

## Back Up a Friend (D162, 2026-11-30; free)

- **The teammate half** of the owner's "Suppress and teammates" ("yeah
  lets do it"). On by default; off in D124's set, so earlier numbers hold.
- **A friend is in need** with two or more enemies within 10 m, or one
  and badly hurt or down.
- **Hurt itself** (health 2 to 3): it shoots one busy with the friend,
  standing, from where it is; otherwise it holds its place instead of
  falling back; it steps aside when anyone in sight aims at it. **Whole,
  with no one in its own sight:** it moves to where it can see the
  friend's attackers.
- **Four versions, measured:** standing to shoot cost it more than it
  saved the friend; its own attacker never gave it a moment, so the round
  didn't show the need; with the round mended it fell back at the first
  tick and never returned; now it holds its place, standing to see over
  its wall.
- **Measured over 40 seeds, on against off:** A Friend in Need: the
  friend downed 72 against 78, the agent 47 against 45, hostiles 117
  against 120. A Friend Out of Sight: the friend 64 against 71, the agent
  30 against 35, hostiles 154 against 160. Over 150 seeds of the first:
  0.17 downs of the friend saved a round, give or take 0.13. A modest
  gain the same way in both, at no cost to the team, so it stays on. All
  51 arena tests hold. On `agents/playground`, not merged.
- *For agents:* a skill about someone else needs a round that shows the
  need first; two of the four versions failed on the round, not the
  skill. Calling for help is the half still missing.

## Putting down and giving back, and the talk panel in a headset (D161, 2026-11-30; free)

- **The owner:** "Lets finish these first before moving on to the next
  skills or games."
- **Letting go, in the world:** `playerLetsGo(thing, { floor } | { on } |
  "agent")` puts what the visitor has on the floor, on what holds things,
  or into the agent's free hand within its reach and 0.8 m; it refuses
  otherwise (an agent long gone back to its place refuses). The agent
  carries what it is given as anything picked up, and says "Thank you."
- **Letting go, by each way of playing** (`hands.ts`; a target that takes
  things says `give { label, take }`): an intense desk, G gives to the one
  looked at, else puts down where the view meets the floor within 2.5 m,
  else in front, with F still use ("G  Give the teacup to the bartender ·
  F  Talk to the bartender"); a casual desk and a phone, a click or tap
  on the agent gives, and a Put down button sits beside "In your hand"; a
  headset, the grip gives to the one pointed at, else lets go at the hand.
  The bag's last thing comes to an empty hand.
- **The talk panel in a headset:** a console floating beside the one
  talked to (no post, upright), facing the visitor: their line at the top,
  the visitor's lines as buttons pressed by pointing. The café and the
  vault no longer use the area's console for talk in a headset.
- **Checks:** a simulated page and real-agent tests; 471 related tests
  pass. In the playground, tea put down landed 0.7 m in front; brought
  again and clicked, it was given back and the bartender carries it. On
  `agents/playground`, not merged. **Not tried: a headset** (the grip and
  the floating panel only in the simulated page).
- *For the kit:* its Bag's drop and these hands' letting go would meet as
  the two Fs do (D160): one hands the press to the other. A world's own
  thing put down stays in its world; only a signed item is a visitor's to
  carry out.

## Kept general so it carries over: the full gate, and the visitor's hands in the library (D160, 2026-11-30; free)

- **Asked by the owner:** "Are we keeping things all general so it
  translates?", and then "yes 1 and 2 first": the full gate, then moving
  what lived only in the playground into the library.
- **The full gate,** the first since D155: 102 files and 1,070 tests
  passed, with the build and the check that no secret is in the built
  files.
- **Moved into the library,** out of the trial playground, needing only a
  small host (the renderer's canvas and headset controllers, the camera,
  the rig) and none of the kit's types, each with a way to stop:
  - `src/embed/hands.ts`: `playerHands` (what is meant in each way of
    playing, the prompt, F as use, walking over first, holding the
    pointer), `visitorBag` and `carryingWords` (the hand and the bag,
    tested without a page), `hitBox`;
  - `src/embed/talk-panel.ts`: `talkPanel`, `talkLines`, `WALK_AWAY`.
- **Checked:** `test/hands.test.ts` (click to use, walk over first, F,
  the pointer held, the hand and the bag, the panel); in the page, talk
  opens and closes, tea goes into the hand, a ball is taken by a click.
  On `agents/playground` (11262b3), not merged.
- *For the kit:* both files can be taken as they are. The kit's own F
  (`createFps`'s `onUse`) and these hands' F both run today: one has to
  hand the press to the other.

## The visitor's own space and hands, and a fighter that danced on the spot (D159, 2026-11-30; free)

- **Asked by the owner:** "can it not walk into my body so far that its
  head clips through my camera?"; a thing handed over "should be in their
  hand or added to their inventory. Not just float in the air. This
  should be a default rule."; and the ammo yard's fighter "dances around
  in the middle" between two choices.
- **Personal space, on by default** for every embedded agent (0.75 m; 0
  turns it off). The cause: finding the hand-over spot blocked, it fell
  back to the open cell nearest the visitor at any distance. Now no
  standing spot is inside their space, a step into it is taken back,
  coming to them it has arrived, and passing them it waits 1.5 s and then
  goes by (waiting for good stalled every boat-house order in the tests).
- **A handed thing is the visitor's.** It had been drawn at a fixed point
  in the air. It is now given to the page: held in a headset's right
  hand, or low in a flat screen's view; what was held before goes into
  the playground's own bag, with a line saying what is held. Checked in
  the page: tea in hand, seen from the visitor's eyes, the bartender no
  nearer than 1.33 m. The headset's hand is not tried.
- **The dance,** measured as A-B-A within a second over four seeds a
  round: Fire Discipline had 438 flips, the others 0 to 4. Two skills
  didn't cover a state: a dry fighter had no offer for a seen enemy, so
  it turned to a footstep, lost sight, tracked and looped (Track now
  watches a seen enemy when dry); and Fire Discipline offered to close in
  with no rounds. After: 0, 0, 0, and 4 in the Gauntlet. A general
  commitment to a near-tie was tried and dropped: it moved nine measured
  results. All 51 arena tests pass. On `agents/playground` (226d773), not
  merged.
- *For the kit:* a visitor's own space, and hands for a world's things:
  the kit's Bag holds only signed items (NSWP-17), so the playground's
  bag is its own for now. *For agents:* every skill needs an offer for
  every state it can leave a body in; a dance on the spot is a state
  nobody offers for.

## The bartender's hands, step by step: four faults in the rig (D158, 2026-11-30; free)

- **From the owner's picture** of the bartender with its arm out to the
  side and the hand bent off it; he asked for screenshots at every step
  of its actions, with a camera on the hand.
- **How it was looked at:** a headless run of every café action (nothing
  fetched), four pictures a step (behind, front, a camera on each hand)
  and each hand's angle off its forearm. Kept as
  `scripts/bartender-pictures.mjs`.
- **Four faults, in the order found:**
  1. An empty hand mid-reach was never turned; it kept last frame's turn
     (55 degrees off).
  2. The artist's clips all start and end at the bind pose, arms straight
     out, so every wave snapped the arm out sideways (the owner's
     picture). Clips are now sampled by the rig and eased over the body's
     own pose, 0.45 s at each end; three.js's mixer skips writing an
     unchanged value, so held stretches had shown the walker's pose.
  3. A second reach before the first ended left the first arm out for
     good.
  4. **The root:** `model.localToWorld(v)` changes `v`. The arm pass
     turned its elbow and hand targets into world coordinates and then
     turned the hand as if in the body's own, so every hand was off its
     forearm by the body's world turn, 20 to 150 degrees. Tests stood at
     the origin and never saw it.
- **Before and after:** the coffee run's left wrist reached 64 to 90
  degrees and the carrying right 57 to 87; now 6 to 10 for an empty hand
  at every step of every action, and 12 carrying, measured live. On
  `agents/playground` (ebb5390, 7e55ae6), not merged.
- *For the kit* (passed to the builder the same day, since the kit's
  Docent came from this code and is live): check for `localToWorld` and
  `worldToLocal` changing their argument; blend clips over the runtime's
  pose; **rig tests turn and move the body.**

## Using things in every way of playing, and talking face to face (D157, 2026-11-30; free)

- **From the owner's play-test of the alley and the café.** He said of
  bowling at a casual desk that it "dont work well", and asked for the
  bartender to talk "like a character off Elder Scrolls".
- **Using things** (`src/interact.ts`, the layer after D156's
  `intent.ts`): a thing says what using it means and how near one must
  be. Which thing is meant, in each way of playing: a headset's ray (3
  degrees of help); the middle of an intense desk's view (4 degrees,
  within reach); what a casual desk's pointer is over (walked to first if
  far); a phone's tap. A prompt says what a press does ("F  Take the
  middle ball"). One table of inputs: on an intense desk, use, take, talk
  and swing are all F; a player's own choices go over the table, and a
  game never names a key.
- **Casual bowling in three clicks:** where to stand, the aim, a power
  meter, with a button for the hook; the alley holds the pointer while
  bowling, so the desk neither looks round nor walks. Intense: A and D
  stand, the mouse aims, Q and E turn, F held and let go. A phone: a
  swipe up from where they stand. A headset: the console's Throw; the
  hand's own swing still waits for the owner's Quest. Checked in the
  page: three casual clicks threw, 9 down; intense, with the pointer lock
  faked, F took a ball and F held and let go threw.
- **Talking face to face:** using a character turns the view to them, and
  D147's conversation shows as their line over numbered lines; number
  keys, a click or a tap say one; walking away ends it. In a headset it
  is still the console.
- **A carrying wrist:** the bartender's wrist bent 25 degrees holding a
  cup and 62 taking it up; carried hands now run on along the forearm
  within 12 degrees, and the hand lies flat on the cup.
- **Also:** far areas keep their routines (no T-pose); consoles have a
  back. On `agents/playground` (0607ef6, 9351a02), not merged. **Not
  done:** tried on a real phone or headset.
- *For the kit:* take the one table of inputs, and say the way of playing
  to a world (its `movingNow`); Escape is the kit's menu on an intense
  desk, so a world's conversation can't use it there; a phone needs a use
  button for the nearest thing.

## Bowling: the first of the twelve games, and three of the layers under them (D156, 2026-11-30; free)

- **Asked by the owner** ("Start with bowling", then "Start bowling now";
  `docs/plans/twelve-games.md`, sheet 5). Nothing fetched or installed:
  the physics is written in the playground.
- **Things that move as things do** (`src/physics/moves.ts`, general): a
  thing says `weight` (kg), `friction`, `bounce`, `roll` (rolling
  resistance), and `stands` with how high its weight sits; the shape from
  its declared box (ball, post or box). A ball slides and grips by its
  slip, rolls, and hooks with side turn where the floor grips; a standing
  thing rocks back when nudged and goes over past its tipping point (a
  pin's 21.5 degrees). On a lane with oil, gutters and kickbacks, about
  29% of pocket hits strike.
- **A match as data** (`src/match.ts`): frames, tries, a frame ending
  early, the last frame's extra tries, turns, scoring by name (`pins`,
  `bowling`). A perfect game is 300; a known card scores 167.
- **Bowlers by rules, average game over 20 seeds (40 fresh agree):** a
  beginner 126; with Aim a Throw 149; with Read the Lane too 167; steady
  (nerve 2) 178; shaky (nerve 0.6) 146. Over eight nights of two lanes,
  Take a Turn off put 81 balls out of turn and Wait Politely off crowded
  the next approach for 257 s; on, neither. All 117 cheers and
  commiserations fitted what happened.
- **What a player means, in every way of playing** (`src/intent.ts`):
  bowling's meanings in the four ways, the headset's first, the help
  said. Built: the console (a mouse, or a headset's pointer), a drag or
  swipe, hold and let go. The headset's own throw is tested without a
  headset and waits for the owner's Quest. A player and a Docent throw
  through one call, `letGo`; nerve and strain scatter a Docent's release.
- **What the list of meanings lacked:** a kind, `release` (a way, a speed
  and a turn at once); a meaning, `place` (where to stand); "next ball"
  is not a meaning (the match moves on by itself); and an intense desk's
  keys meet the walking keys (A and D), so the keys must change with
  where the player is.
- **What was wrong in the plan's sheet:** pins needed tumbling and
  kickbacks to strike believably; a head-on ball strikes about as often
  as a hooking pocket ball, so the physics is believable and not yet
  real; bowling also needs a little of the levels layer (the approach as
  a marked place) and of bodies.
- **The alley** is in the playground beside the range: three lanes, the
  visitor's first, the Docents Ana and Bo bowling their own match and
  waiting for a turn. The playground's gate: 1,050 of 1,050. On
  `agents/playground`, not merged. **Not seen by eye:** the browser pane
  wasn't painted, so it was checked by state and a drawing test. Not
  done: the ball in the artist's pinch, an arm swing, small talk and the
  counter's greeting, the Quest.
- *For the kit:* `weight`, `friction`, `bounce`, `roll` and `stands` are
  words a thing or an item would say. *For the plan:* the layers are not
  as separate as drawn; the smallest game needed five of nine.

## Flank and Suppress: two that work a dug-in enemy together (D155, 2026-11-30; free)

- **The body, where bodies have human limits:** it ducks behind low cover
  for 0.6 s when a shot goes by close, and fires at no one while ducked;
  ducked, it neither sees nor is seen across the cover; a shot that
  misses it, or that its cover stops, counts as a near miss.
- **Flank (on):** an enemy dug in behind low cover, and a friend loaded
  to cover: it goes round the side to where the cover doesn't cover. A
  defender behind a short wall was downed 61 times without it and 155
  with it (119 and 309 on 60 fresh rounds); ours took 45 hits without and
  24 with.
- **Suppress (off unless a round turns it on):** covering fire at the
  cover while a friend flanks. With Flank it adds 2 to 3% more downs and
  costs some hits, so it is kept off.
- **Five faults of working together, found and mended:** both suppressed
  and reloaded at once; the flank set off under an empty gun; a clip
  topped up after every covering shot; the flank stopped when the
  defender peeked; covering fire never counted as a near miss.
- **A number that moved:** Keep Your Head still halves strain, but its
  gain in hits fell from 36% to 5% now that bodies duck and hide; its
  test was restated.
- **Checks:** the playground's gate, 1,034 of 1,035; the one failure is
  the timing test for many bodies, with the machine at load 11 (8.1 ms
  with the change and 7.4 ms without, both over its 5 ms bar). On
  `agents/playground`, not merged. Not seen drawn: the session's window
  was closed. Not done: a teammate staying in a fight for a friend; a
  round where suppression pays.
- *For agents:* skills for two bodies fail in the join, not in either
  skill (who reloads, who goes, who counts what); test the pair, and a
  skill that doesn't pay stays off by default with its measure kept.
  *For worlds:* low cover that hides a ducked body is a different thing
  from a wall, and a world should say which is which.

## Dodge and Evade: a body that sees shots coming (D154, 2026-11-30; free)

- **Only where bodies have human limits** (`arena.strain`, D151), so
  every earlier round is unchanged.
- **The body** sees shots in flight coming (a new `incoming` list, within
  its field of view). Those that pass near rattle it, and a shot fired on
  the move strays twice as much.
- **Dodge:** a shot it has seen for its reaction time, that would pass
  within 0.6 m of it in the next 1.5 s, makes it step 1.6 m off the
  shot's line, eyes still on the shooter, firing back if armed.
- **Evade:** rides along while it stands and fights, after it has seen a
  shot that flies come at it: it strafes across the shooter's line,
  turning back every 0.8 to 1.3 s.
- **Measured over 30 rounds, then 60 fresh:** Dodge against slow discs,
  257 hits taken down to 6 (515 to 5); against fast darts, 408 to 253
  (780 to 438). Evade with Dodge against two dart shooters: hits taken
  587 to 311, times downed 111 to 51, for under a fifth of its own hits.
  Evade alone trades its aim for theirs: about 30% fewer hits taken,
  about 35% fewer dealt.
- **Found and mended while building it:** a dodging body lost sight of
  the shooter (it watches as it steps now); Evade rode along with nothing
  to do (only while firing now); against shots that arrive at once Evade
  only costs (it waits for a shot that flies).
- **Checks:** the playground's gate, 1,032 of 1,032. On
  `agents/playground`, not merged. Not done: hostiles that dodge too,
  crouching under a shot, dodging by ear, Evade giving way to cover.
- *For agents:* a skill that costs something where it can't help has to
  see the thing it answers first (a flying shot, here) before it rides.
  *For items (the kit):* whether a thing an item sends flies or arrives
  at once is something a body acts on, so it belongs in the item's data.

## Which things need to say how they are held, and guns that don't say (D153, 2026-11-30; free)

- **The owner asked** whether every item needs the new handling words.
  No: a thing that says nothing is guessed from its size, which is right
  for boxes and crates. He said "Do the pass" for the things where the
  guess was wrong.
- **Handles declared:** the lantern and the paint tin (tool shed); the oil
  can, both buoys and the lifebelt (boat house); the watering can
  (greenhouse). Each is held by a handle above it (the lifebelt at its top
  edge), hanging at the side.
- **A gun that doesn't say is guessed** (`guessGun`): a handle and trigger
  at the back, the other hand cupped under, or for a long one (over
  0.45 m) flat under the front; the shot leaves the middle of the front.
  It uses the item's `length` and `height`, two new optional words a host
  with the model can measure; without them it is pistol-sized, 0.3 by
  0.2 m. Every flying shot now leaves its muzzle, declared or guessed;
  shots that arrive at once are unaffected, so D122 to D146's rounds are
  unchanged. Lead & Arc still helps all seven held-out items.
- **Stand-ins** are drawn the kit's way round, at their own size, with a
  handle.
- **Checks:** the playground's gate, 1,028 of 1,028. On
  `agents/playground`, not merged. Not done: the visitor's hands in VR,
  the kit's mug model in the café.
- *For items (the kit):* `length` and `height` join `grip`, `carry`,
  `muzzle`, `trigger` and `closed` as words an item may say; most things
  need none of them, and the checker says which are guessing.

## The artist's hands, fitted: fingers that close on what is held (D152, 2026-11-30; free)

- **From bitportal-art ff11fec** (the Docent's hands reshaped, at 0.85;
  `docs/backlog/how-things-are-held.md`), copied into the trial only.
- **The palm on the grip:** a grip's point is where `rightPalm` or
  `leftPalm` goes, read from the model (6.35 cm along the fingers, 3 cm
  out), in place of an estimate from the knuckles.
- **The fingers:** posed by the clips `hand-<pose>-<side>`, sampled at a
  grip's new `closed`. Where a grip doesn't say: wrap 0.6, pinch 1, flat
  1, trigger 0.48. Hands at rest use `relaxed`.
- **The blaster:** the right hand in `trigger`, the index on the trigger
  only while it aims and along the frame otherwise; the left hand `flat`,
  cupped under the right fist. **The mug:** by its handle, as a `pinch`
  (the playground draws cups as boxes, so no handle shows yet). **A wide
  box with no grips declared:** guessed as two `flat` hands under it
  toward its back, carried clear of the chest and low enough to see over.
- **The shape gains `closed`:** how far a grip's hand closes, 0 to 1.
- **Checks:** the playground's gate, 1,026 of 1,026. Pictures went to the
  owner. On `agents/playground`, not merged.
- **Not done:** the visitor's own hands in VR, and the kit's mug model in
  the café.
- *For items (the kit):* a grip may say `closed`; left out, a default by
  the way the hand closes.

## An agent that gets rattled: Strain, Keep Your Head, Nerve (D151, 2026-11-30; free)

- **Asked by the owner:** an agent that gets overwhelmed, loses focus and
  grows less accurate when rushed or hurt: "Right now it seems like an aim
  bot." He said "Build it" to the proposal.
- **Strain,** a limit of the body, 0 to 1. Hits taken, shots going by,
  more than one hostile in sight and a friend downed raise it; time out of
  the fight and breathing lower it. Strained, it reacts later (0.22 to
  0.6 s), its shots stray up to 2.5 times wider, its aim steadies slower,
  its view narrows, it misjudges a flying shot's speed, and it reloads
  slower. On only in arenas that set it: every earlier round is unchanged.
- **Keep Your Head,** a skill: it breathes whenever it isn't firing anyway.
- **Nerve,** a trait from rookie to veteran: personality, and a dial for
  difficulty.
- **Under Fire, 30 seeds (then 60 fresh):** no strain, fastest first shot
  0.03 s and hit rate 0.31; with strain, 0.27 s and 0.21. Keep Your Head
  halves strain (0.50 to 0.21) and takes hits from 113 to 156 (264 to 293
  on the fresh seeds). A veteran: strain 0.07, hit rate 0.28; a rookie:
  0.47 and 0.22.
- **Tried and dropped, by the numbers:** holding fire for a breath,
  keeping to one target, settling in cover.
- **Shown:** the arena Docents' eyes show strain (nervous, gasping, a sigh
  while breathing). The playground's gate: 1,025 of 1,026, the one failure
  a count of rounds (19, now 21), since fixed. On `agents/playground`
  (a6da347), not merged. Also pushed since D150: the gun hold corrected
  and the trigger finger.
- **Not done:** beeps (the arena has no sound); strain outside a fight (a
  busy bartender); a person saying whether it now feels human.
- *For agents:* a body's limits belong in the body, not in a skill, so
  every skill inherits them; one trait (Nerve) gives both personality and
  difficulty. *For worlds:* a maker sets difficulty by a named trait, not
  by hidden accuracy numbers.

## Grips and carrying: things say where they are held from (D150, 2026-11-30; free)

- **Tried as given** (`docs/backlog/how-things-are-held.md`): `grip` (at,
  palm, fingers, close `wrap`/`pinch`/`flat`; one or two) and `carry`
  (`side`/`level`/`front`/`aimed`/`shoulder`), worked out from size when
  left out (one wrap at the side up to 0.35 m wide; two flat in front
  above). The same words in a world's things and an item file; both
  checkers report bad grips; a carry not known is ignored and said.
- **Seen in the playground:** the range's dart blaster (the kit's own
  model, copied into the trial only) held by grips measured on it, right
  fist on the handle, left round the fore-end, the trigger finger
  squeezing each shot, darts leaving the muzzle. The café mug upright in a
  closed hand at forearm height. A vault box (guessed) in two flat hands
  before the chest. A hand-over goes to the taker's hands (eye height less
  0.55 m), carried upright. Before and after pictures went to the owner.
- **What the shape was missing** (now in the backlog entry): a `muzzle`
  (the kit's `aim` is a sight); the space said outright (the kit's: metres
  from the base's middle, front toward -z); the point is the palm's, the
  wrist sits back from it; defaults for a missing palm or fingers; with
  two grips the leftmost is the left hand's; the guess uses the world's
  default width (0.5 m); a function says `by: "hand" | "foot"`; `front`
  needs the thing's depth to keep it off the chest.
- **For the rules, the surprise:** "two grips means both hands are busy"
  gained nothing as a planning gate and broke a greenhouse order (the
  crate, the lever, the barrow). The body handles it instead: set the
  thing down, do the work, take it up again. Holding things did find a
  real fault, mended: holding the red box, "bring me the gold box" handed
  over the red one.
- **The body** (the owner's ask): the torso the arms keep clear of is
  measured from the skin; arms at rest slightly bent and out from the
  body, hands relaxed; the head and neck limited (80 degrees of turn, 45
  up, 60 down).
- **Numbers moved:** the disc launcher with Lead & Arc, 62 to 76 downs
  (it aims from the muzzle now); without it, 0 to 9. The test's bound
  became a ratio.
- **Checks:** the playground's gate, 1,021 of 1,021. On
  `agents/playground` (03003de), not merged.
- *For the 3D artist* (nothing of theirs changed): a palm reference point
  for each hand, a trigger finger that bends alone, an opposing thumb
  joint, and hand-pose clips if wanted (fist, cup, point, relaxed). *For
  items (the kit):* `grip`, `carry` and `muzzle` belong in an item's data
  beside `aim`.

## A conversation's voice: lines baked in character, and free words matched (D148, 2026-11-30; $0.0017)

- **Paid on the owner's word** after a quote of about $0.02 (cap $0.20):
  48 requests, $0.0017, none refused.
- **The voice** (`src/dialogue-voice.ts`): the mind rewords an authored
  line in character, keeping its meaning and staying in its world; the
  authored line is used where it refuses, is slow or breaks a rule. Free
  words go to the free matcher first, then the mind picks a shown option
  by number: it cannot add an option or an effect. Small talk changes
  nothing. With no credit it is the NPC tier.
- **Baked lines** (the owner's first experiment, decided the same day):
  14 lines said in character once; a second check for meaning passed 13
  (one lost its joke and stays as written). The 13 ship with the
  playground, so every visitor hears them free; the bartender greets with
  its baked line.
- **Spoken choices with no model** (the second): the free matcher placed
  2 of 16 phrasings and was never wrong. With the mind behind it, 13 of
  16; it declined 2 rather than guess, and got 1 wrong. So the free
  matcher is safe but catches little; most free speech needs the mind.
- **Small talk:** 0 rule faults in 6. One harmless invention: weather the
  world never declared.
- *For world makers:* baking is cheap, well under a cent for a whole
  conversation with the meaning check, and worth recommending as the
  usual way to get lines in character at the NPC tier. *For VR:* saying
  an option aloud for free works only for near-exact words; anything
  looser is the Cast tier's.

## Branching conversations as data, at the NPC tier (D147, 2026-11-30; free)

- **What it is** (`src/dialogue.ts`): conversations as data with a
  checker, the NPC-tier runner, a level save for each visitor, a quest
  log, and options matched to free words with no model. The bartender and
  the keeper share a quest; talk is on the playground's consoles. Asked
  for and decided by the owner the same day
  (`docs/backlog/branching-conversations.md`).
- **Which of his decisions the format carries:**
  - *Nothing new travels:* conditions `{ carries: <coordinate> }` and
    `{ achievement, from }`; the host says whether, and the grade. No
    game-save format of its own.
  - *Two grades:* a condition's grade, `claimed` by default; the checker
    accepts `granted`, which never holds until the kit can sign. A level
    save counts as claimed.
  - *Read, never write other worlds:* `takesFrom` on a conversation; the
    checker refuses an achievement from a world not listed and the runner
    never counts one. Nothing writes outside this world's save.
  - *Personal consequences first:* `shared` is in the format; the
    playground uses none.
  - *Behind a storage interface:* `StoryStore`, the browser's storage
    here; no kit or protocol names.
- **Not yet:** a guest's story going up when the account is secured (the
  kit's saves); spoken lines in VR and baked in-character lines (the word
  matcher, `matchOption`, exists; priced first if paid).
- **Checks:** the playground's gate, 1,004 of 1,005; the one failure is
  the 50-fighter timing under load (6.6 ms; 3.1 ms alone, the flake known
  since D139). On `agents/playground`, not merged.
- *For the kit:* per-visitor saves and reads of the Bag and of
  achievements are the only interfaces a conversation needs; everything
  else stays in the world's own data.

## Fight or hide: Press the Advantage (D146, 2026-11-30; free)

- **Found:** with every skill on, the agent hid, because Use Cover kept
  it down until it was wholly healed.
- **A new skill, Press the Advantage:** it finishes a hostile it has
  nearly downed (counted from the hits it saw land; no health bar), and
  comes up from cover once partly healed. Only when not outnumbered
  (enemies in sight no more than friends beside it plus one): without
  that limit, measured, Cover stopped helping against two shooters.
- **The Gauntlet, every skill at once:** the agent downed 25 times and 17
  hostiles downed. Without Press: 30 and 4. With no skills: 133 and 18.
- **Reliability:** 17 of 18 skills as tested, 16 of 18 with every other
  skill on. Track's cost stays a trade, not a fault: it goes looking and
  finds the next hostile.
- **Checks:** the playground's gate, 997 of 997, every earlier round's
  number identical. On `agents/playground`, not merged.
- *For agents:* a skill set needs a fight-or-hide judgment as well as the
  skills themselves; protective skills win by score unless something
  weighs whether the fight is going its way. *A rule:* an agent judges an
  enemy's state from what it saw (hits landed), not from a health bar.

## Ammunition, three skills for it, and every skill tested with all the others on (D145, 2026-11-30; free)

- **Ammunition as data:** a weapon may declare spare rounds; reloads draw
  on them; a dry weapon says so; ammo boxes lie on the floor. Unlimited
  unless said, so no earlier number moved.
- **Three skills, each over 30 seeds, on against off:** Swap, Don't
  Reload (helpless with an enemy close for 32 s against 88 s); Seek Ammo
  (dry with a target in sight for 76 s against 902 s; 32 targets downed
  against 21); Fire Discipline (198 hits against 184 from the same
  rounds: small).
- **How many skills work at once:** each skill in its own round with
  every other skill on: 15 of 17 hold (16 of 17 as tested). Found on the
  way and fixed: Share Knowledge had stopped Disengage outright (it
  counted friends waiting behind a wall). Two against two moved: blue
  downs less, and with Share alone it loses more rounds (won 10, lost 15;
  was 11 and 11). Recorded there.
- **The Gauntlet, every skill at once:** the agent is downed far less (30
  times against 133 with none) but downs fewer hostiles: the protective
  skills win over fighting, and Track hurts there.
- **The playground** has a fifth area, the ammo yard, with "Play all".
  The playground's gate: 997 of 997. On `agents/playground` (8983b36),
  not merged.
- *For items (the kit):* rounds carried (spare) belong in an item's data
  beside clip and reload time. *For agents:* test every skill with all
  the others on as well as alone; interference is real and shows up only
  that way (Share against Disengage, here).

## From the owner walking the playground: gaze, idling, and consoles in the world (D144, 2026-11-30; free)

- **Floors no longer flicker:** separate heights and a polygon offset.
  The playground's flat floors ignore pointer rays, so the kit's
  click-to-walk isn't blocked by a raised floor.
- **Agents look the visitor in the face:** the agent's update takes the
  visitor's eye height each frame (the camera's, which in VR is the
  headset, standing or seated). The Docent's own eye height is measured
  from its eye screen.
- **Idling by default:** with no routine declared, an agent goes back to
  where it started 6 s after a task and looks round there. It never gets
  up from a seat it was told to sit on; `idle: false` turns it off.
- **Consoles in the world** (`src/embed/console3d.ts`): rows as data (a
  title, words, choices to step through, a number stepper, buttons),
  pressed by a click on a flat screen or by `select` from either headset
  hand (trigger or pinch), the kit's own door event. Every playground
  panel is one now; the skills arena has "Play all".
- **Checks:** the playground's gate, 990 of 991; the one failure was a
  test made flaky by the new default idle, since fixed. On
  `agents/playground` (9fdb896), not merged. **Not yet tried in a real
  headset:** console presses by controller and pinch, and gaze at a seated
  visitor.
- *For the kit:* a world's own pressable 3D things need the same `select`
  path as doors; the kit captures the pointer on a press, so a world has
  to listen at the window, and worlds keep rebuilding press-anywhere
  panels: worth a kit helper. A world's decorative floors should ignore
  raycasts, or they block stepping. *For the protocol:* a visitor's eye
  height is useful to agents (gaze, the height a thing is handed over
  at); a world can pass the camera's.

## The Agent Playground: the demos as areas of one world to walk around in (D143, 2026-11-30; free)

- **A local kit world** (`~/agent-trials/playground-world`, a copy of the
  first trial world): outside every repository, on 127.0.0.1:4370 only, no
  relays, no signer, a dead Airlock; the kit untouched. Asked for by the
  owner the same day (`docs/backlog/agents-playground-world.md`).
- **Four areas off a plaza,** each with a panel when you come near: the
  café (the bartender serves your own words, with the scripted greeting,
  faces and beeps); the vault room (a keeper; "Bring me the gold box"
  opens the vault first); the skills arena (any of the 15 rounds played by
  Docents, the tested skill on or off); the range (item flight and the
  rack of nine). Pits can be watched from above; far areas rest.
- **Checked in the browser:** each area played, the range's results match
  the arena viewer's for the same seed, and every request stayed on
  127.0.0.1.
- **Shared by the world and the viewer now:** recording a round and
  drawing it with Docents into any group, the rounds, and drawing any
  declared world as plain shapes. On `agents/playground` (1e66786), not
  merged.
- *For the kit:* a world can host many declared areas, each with its own
  agents and frame of reference, only the near ones running, the world's
  `canStand` deferring to each area: the shape a BitPortal playground
  would take. *For BitPortal:* an NPC-only one needs no keys, so a public
  one would not wait on BitLogin's vault; deploying it, publishing it and
  showing agents to other visitors stay the owner's word and the kit's
  work.

## Scripted scenes beside the rules, and an NPC's face and beeps with no model (D141, D142, 2026-11-30; free)

- **A sequence is data** (D141): steps of go, face, say, act, wait, until,
  order and run. `agent.play` checks one and plays it on the same body and
  world as the rules. An order step goes through the order runner, so the
  rules decide it and the world checks it; a run step calls a host
  function by name.
- **Soft or locked:** soft by default, where a person's order breaks the
  scene and is served; locked, where the order waits until the scene ends.
  The café greets each customer with one; in the browser an order given
  mid-greeting broke it and was served.
- **A face and beeps with no model** (D142): the agent's moments (greet,
  order heard, knows what to do, done, handed over, cannot, not sure,
  glance) each bring a face from the atlas and a few calls of a new DROID
  sound set: our own old-computer beeps, square-waved, each droid at its
  own pitch. A face the mind wrote wins.
- **Beeps only where there is no voice:** the NPC tier, or a Cast member
  whose speech power is off. Voice stays for the paid tiers. An owner can
  give "looks" per moment for personality, and they are checked.
- **Checks:** the playground's gate, 982 of 982; on `agents/playground`
  (0434997), not merged.
- *For the protocol:* a cast member's personality as data (looks per
  moment: a face and a sound), so an NPC is expressive with no model.
  *For the kit:* scenes as data steps whose actions go through the same
  checked actions as anyone's; soft or locked is the one choice a world's
  maker makes.

## Items never seen before, judged by their numbers (D140, 2026-11-30; free)

- **Held-out items:** seven item files written after the code, run with no
  code change. Lead & Arc helped every one; the slow ones most (a balloon
  lobber 26 downs against 5, a glide disc 57 against 14).
- **The rack:** nine items side by side and a target near, middling or
  far. Pick Up under Equip takes the item best at that distance, by its
  numbers: 407 hits of 445 possible against 244 for taking the nearest,
  and within 80% of the measured best in 27 of 30 (the best measured by
  running each item alone, not taken from the agent's own estimate).
- **Found on the way:** the estimate didn't know how far a flying shot
  carries, nor that it scatters high and low as well as wide.
- *For items (the kit):* speed, drop and spread in an item's data are
  enough for an agent to judge an item it has never seen, at a distance,
  before picking it up, with no code per item. *For the protocol:* a
  general skill is tested on data written after it, with the prediction
  written first.

## Items used by their own numbers, and a cast member in the café (D138, D139, 2026-11-30; $0.0083)

- **An item's flight is its data** (D138, free): the range's item files
  carry speed, gravity and spread; the arena reads them as weapons and
  fires projectiles under gravity, stopped by walls and by low cover below
  its top. Two skills: **Pick Up** (30 of 30, 0.4 s) and **Lead & Arc**
  (lead a mover by flight time, raise the aim for the drop): the disc
  launcher downed 62 targets with it and none without; the dart blaster
  hit 60% against 46%. The viewer draws every fighter as the Docent in
  team paint, holding its item at the shot's elevation.
- **A cast member in the café** (D139, 48 requests): 11 of 12 at first,
  because the mind's rewrite of "Make a coffee" left out brewing. Mended
  by rules first for the body too: where the free rules can carry out the
  player's own words, the body gets those, and the mind's task only where
  they can't. Then 12 of 12, faces in 9 replies, no emoji spoken.
- **The builders' plugin is published on Tessera** by the owner's own
  word (listing nswp-agents-for-builders); no release archive yet, which
  installs need.
- *For items (the kit):* speed, gravity and spread belong in an item's
  data beside clip and fire rate; one skill then aims any of them. *For
  the protocol:* a cast member's body takes the player's own words where
  the free rules can do them, and the mind's rewrite only where they
  can't.

## A small new game built with the toolkit: a café (D136, 2026-11-30; free)

- **The owner's test** of whether the toolkit is quicker than from scratch
  ("Yes, build it"): a bartender on the free rules serves twelve customers
  who order in their own words, each scored by what they mean ("Can I get
  a coffee?" counts only if they end up holding a mug with coffee in it).
- **8 of 12 with no engine change:** chained orders worked from data alone
  ("make me a tea" boiled the kettle first). **12 of 12** after two
  general rules (51 lines): `readyWhen` on a carried thing, made ready
  before it is handed over; and a line with no verb that asks ("An orange
  juice, please") means "bring me" it (the first try took any verbless
  line and broke prohibitions; narrowed to lines that ask).
- **Cost:** 192 lines of data, a 132-line loop and a 45-line test, on
  11,880 lines of toolkit; no new skill; about six minutes of the agent's
  working time. From scratch wasn't built, so that side isn't measured.
- *For the worlds' format:* `readyWhen` on things that are carried (a cup
  full, a lantern lit). *For rules:* a verbless line is a request only
  when it asks. *For the kit:* a service game needed only data; worth a
  template world for "a counter, a shelf, things made on request".

## A guide, a checker, a harness and a plugin for builders (D134, D135, 2026-11-30; free)

- **A guide for developers and coding agents** (the owner's "Yes we need
  very good docs and agent tooling"): the playground's
  `docs/BUILDING-WITH-AGENTS.md`: what you get, starting an agent, bodies,
  writing a skill and the six rules it keeps, checking and measuring, and
  a recipe for a coding agent that ends in its nevers (keys, paid runs,
  publishing).
- **Tooling:** `checkSkill` and `checkOffers` (every shipped skill, more
  than 25, passes unchanged); an `onOff` harness that reproduces a
  measured round (Use Cover's 5 downs against 89); a real, tested template
  skill to copy.
- **A builders' plugin laid out for Tessera** (the owner's "We could use
  Tessera to share and discover skills"): two skills,
  `add-agents-to-a-world` and `write-an-agent-skill`. **Not drafted or
  published:** even a draft sends an encrypted event to relays, which is
  the owner's own word.
- **Not done:** the real test of whether this is quicker than from
  scratch, a small new game built with it, its lines and hours measured.
- *For the kit:* ship the checker and the on/off harness with the skill
  shape, so every world's skill is held to the same tests. *For Tessera:*
  two kinds of listing, in-world skills as data and recipes for coding
  agents; a listing's description should say which.

## One skill system (D133, 2026-11-30; free)

- **One shape** (the owner's "The room and arena skills should become one
  system"): the arena's skills are ordinary skills of the rooms' shape,
  which gained three optional parts: a score on an offer, `prepare` (what
  a skill adds to what the body knows first, such as callouts heard) and
  `rides` (something done alongside the choice, such as topping up while
  walking). One gatherer and one learned set.
- **One picker:** the highest score, first among equals, by chance among
  near-ties only with variety; and the near-ties a model may be asked
  about. The arena's rules, variety, the tactics decider and the room
  rules all use it.
- **Unchanged, checked line by line:** every measured battery and arena
  round gives the same 21 lines as before; gate 959 of 959.
- *For the kit:* one skill shape for every game (needs, offers, an
  optional score, prepare, rides) and one picker holding rules first,
  variety, and a model only where unsure; worlds and items publish skills
  in that shape.

## "Stand up", and a body's own clearance (D132, 2026-11-25; free)

- **"Stand up"** (eight phrasings) takes a seated body back to where it
  stood; seated, "look up" doesn't, and standing, it moves nowhere. The
  first try offered it always, with "up" among its words, and broke four
  tests ("look up" stood up; "get" widened "get me the box").
- **Clearance per body:** each body declares its half-width, so the Docent
  keeps 0.37 m from walls and solid things and others 0.3 m.
- *For worlds and the kit:* a body's radius is in its declaration. *For
  skills:* an offer that exists only in one state (seated) avoids word
  clashes in every other.

## The Docent replaces Lumen (D131, 2026-11-25; free)

- **The walker drives the artist's rigged bones:** it measures the legs and
  arms from the model's own bones and hands a rig its joints instead of
  drawing limbs; every other body is unchanged. Each limb bone turns to
  point at its child's joint, feet level, spine leaning, head turned to
  where it looks. Its own clips (wave, stretch) play over the top. Screens,
  `paint`, its own materials per agent, detail by distance, and a body
  radius of 0.37 m.
- **Seen:** walking with knees bending and arms swinging, sitting on the
  trial world's bench, waving seated with the happy face, painted red
  metallic, "museum" on its chest.
- **Found:** the room rules read "Stand up" as unclear; metallic paint looks
  dark without an environment to reflect; the world's stand test still
  keeps Lumen's clearance.
- *For the kit:* a rigged body with standard VRM bone names and an
  unrotated rest pose can be driven by any agent's walker with no code per
  model; worlds publish their bodies that way. *For worlds:* a body's
  radius is part of its declaration, so a world's stand test keeps it
  clear.

## Variety for the free rules (D130, 2026-11-25; free)

- **The owner's question:** "can we salt our rule based agents so we avoid
  complete determinism? ... in a way that generalizes?", then "Variety
  first". Each agent gets its own random stream, seeded from the world
  seed and its name, so tests replay and play never does; chance only
  among choices within a margin of the best, never on a clear call; and a
  personality drawn once (a few of the rules' numbers a little higher or
  lower). Following orders stays exact.
- **Results:** hide and seek opened 104 different ways in 400 games
  against 29, every game still caught; a habit hider was found within 30 s
  in 13 of 20 games against 1. In the arena a round plays out up to 15
  ways where the rules are unsure and one way on clear calls, for about 4%
  more downs.
- *For the kit and protocol:* an agent's randomness comes from a seed the
  world hands it (the world's seed and the agent's id), so a host can
  replay a session and players never meet the same NPC twice. *For
  skills:* randomness belongs only where scores are close, and the shared
  offer-picker is the one place for it.

## The Docent's face and chest screens (D129, 2026-11-25; free)

- **A face per sentence:** an emoji the mind writes is taken out of what is
  said (and out of what the voice is sent), and shown on the eye; with
  none, the line's feeling or sound cue picks the face (face ids are the
  cue names). The mind is told it may write an emoji only when its body
  has a face screen, so no other agent's prompt changed.
- **Played and drawn:** the artist's atlas, any other emoji drawn from the
  device's own font into a spare tile, a blink over any face, back to idle
  after `ms`, the rim glowing with the face's feeling; both screens drawn
  as LEDs on the Docent's own materials, the chest emoji inside a dark
  border (the owner's).
- *For the protocol:* a face is a field of what an agent says (an emoji or
  a feeling), not part of its words. *For worlds and the kit:* a body with
  a face screen says so, and only then is the mind told it may use one.

## Weapons as data, sharing what is seen, and two against two (D128, 2026-11-25; free)

- **Weapons as data:** clip, fire rate, reload, spread, pellets and reach.
  The dart blaster plays as before; a rifle (tight, slow, 30 m) and a
  shotgun (four pellets in 7 degrees, close only) added; several carried,
  each keeping its clip, 0.5 s to switch. **Equip** (the right weapon for
  the range) downed its hostile in 15 of 30 against 7, and switched from a
  wrong start in 11 of 15, never from a right one.
- **Two against two:** **Reserve** keeps teammates off one cover spot and
  one lost enemy. **Share Knowledge** brings both in a little sooner but
  alone doesn't win (7 won, 9 lost, 14 drawn, against 13 to 10 without;
  within the noise).
- **Mended:** Listen turned teammates toward each other's footsteps;
  sharing sent both after one sighting; and each counted both enemies
  against itself alone, so it fell back from an even fight (now squad
  against squad).
- *For items:* reach and spread (and pellets) are a weapon's data, not
  only clip and fire rate, or an agent can't choose between weapons. *For
  the protocol:* sharing sightings in a squad goes with knowing where
  squad-mates are, or the odds are misjudged. *For skills:* knowing more
  isn't winning more; it needs Coordinate and Support to pay off.

## A model asked only where the rules are unsure (D127, 2026-11-25; $0.0054)

- **JEV asked only when the top two offers' scores are within 0.5**, and
  shown only what is that close: a third of the changes, 209 requests.
  The threshold came from the gaps measured free: gaps of a point or more
  are set on purpose; within half a point is where the rules' judgement is
  thinnest; falling back against fighting on is never that close, so
  D126's failure can't recur.
- **Result:** downed 61 times against the rules' 64 (and D126's 82), at a
  quarter of the requests; caught reloading in the open 11 times against
  20; fell back in 10 of 10. Ten seeds can't separate 61 from 64, but the
  model went from a cost to no worse, perhaps better.
- *For the protocol:* hand a decision model only the choices the rules
  can't separate, with how close they are, and nothing else. *For the
  kit:* skills publish scores on one shared scale, so "close" means the
  same in every world.

## A model choosing tactics in the arena (D126, 2026-11-25; $0.023)

- **JEV chose among each fighter's top three skill offers** (shown only
  its own state, never the enemies' true places), asked when the offers
  changed, at most twice a second, the free rules acting meanwhile so the
  body never waited. 897 requests, $0.023, median answer 0.24 s.
- **It did worse than the rules:** downed 82 times against 64 over six
  rounds of 10 seeds. Most of it in Disengage, where it went against the
  rules on 114 of 168 answers and fell back in 4 rounds of 10 against 10.
  A little better on Reload and Reposition, within the noise.
- **The lesson, D117's from the other side:** a model asked whatever the
  gap between the scores overrides clear calls. Rules first; a model only
  where the rules can't tell.
- *For the protocol:* a decision model handed a world's skill offers is
  asked only when their scores are close. *For the kit and worlds:* skills
  report how sure they are, not only what they would do; that is what lets
  the model be asked rarely, which is also what keeps a crowd affordable.

## An agent's designation (D125, 2026-11-25; free)

- **`designation: { emoji, title }`** (name given 2026-11-25, for the
  Docent's chest screen, the owner's "the chest for designation like "bar
  tender" or "librarian""): `emoji` is one emoji as a person sees one
  (joined sequences, skin tones and flags whole); `title` is plain words,
  at most 40 characters, told to the mind as its work here. A title with
  brackets, markup or a new line is refused, so it can't pass as a cue or
  an instruction.
- *For the protocol:* the designation belongs in the agent's declaration a
  world or cast publishes, and its title, being shown to a model, is
  checked as plain words wherever it is read.

## Responding to fire, repositioning, safety and falling back (D124, 2026-11-25; free)

- **The arena gained:** the way a hit came from (a rough bearing, about 15
  degrees off, never who or how far, as a player's damage indicator); a
  skill's own notes between decisions (its cover spot, where it falls back
  to); fall-back points a world declares; and holding fire for a friend
  judged against the shot's real cone at the moment of firing.
- **Measured on and off, 30 rounds each:** **Respond to Damage** saw a
  shooter behind it in 30 of 30 (0.47 s) against 7 (4.4 s); **Reposition**,
  flanked, safe from both in 18 against 6 (the weakest: the walk to cover
  is under fire); **Seek Safety** never closed on the shooter (without it,
  up to 9 m toward); **Disengage** fell back to the declared base in 29 of
  30. Each downed far less. **Aim**, with the firing-time friend check,
  hit in 156 of 180 pop-ups against 102: its worth is around friends.
  Fifty fighters now take 1.45 ms a step. Still open: Reload is downed a
  little more with it than without.
- *For worlds:* declare fall-back points (a base, spawns, where friends
  gather) as data; without them an agent can only run out of sight. *For
  the kit and protocol:* a hit tells its target roughly where it came
  from, and nothing more. *For items:* a weapon's spread is what friendly
  safety is judged against, so it stays in the weapon's data. *For the
  protocol:* a fighter's own notes are its state, cleared when it goes
  down.

## The arena's Aim, Use Cover and Reload (D123, 2026-11-25; free)

- **The arena gained a person's limits and the kit's:** aim that wobbles
  after a fast turn and steadies (a 60 degree flick settles within 4
  degrees in about 0.4 s); shots going where the gun points; health back
  after 4 s unhurt (the kit's HEALTH); reloading by choice, with no firing
  meanwhile; no firing over your own low cover while crouched; cover spots
  worked out once per map.
- **Measured on and off, 30 rounds each:** **Aim** hits 43% against 38%,
  first hit 0.63 s against 0.77 s (small, and that is the finding: a shot
  mid-turn wastes about one shot each pop-up). **Use Cover** took cover in
  30 of 30, and was downed 4 times against 85. **Reload** was caught
  reloading where it could be hit 43 times against 117.
- **Mended:** Listen turned to the oldest shot it remembered and walked out
  of cover toward an enemy already gone.
- *For worlds:* low cover and tall walls declared as data are enough;
  spots are worked out once per map. *For items:* a weapon's clip, reload
  time and fire rate are data; aim wobble belongs to the body, not the
  weapon. *For the kit:* HEALTH's regeneration and down time drive how
  agents take cover, so a world changing them changes how they fight.
  *For the protocol:* a fighter's threats are what it saw and heard
  (seeing one fall included), never the true positions.

## Push-to-talk in the browser, and the FPS arena's first skills (D121, D122, 2026-11-25; free)

- **Push-to-talk heard in the visitor's own browser** (built, D121, the
  owner's choice): Whisper tiny.en runs on the device, so nothing said
  leaves it. About 41 MB, fetched once. *For a world shipping it:* the
  model and its runtime are served by the site itself, never fetched from
  another party's server while someone plays, and the site's content
  policy needs `'wasm-unsafe-eval'`.
- **The FPS arena** (built, D122, the owner's "lets start the FPS next"):
  tall walls and low cover; fighters with the kit's health, a clip, a
  person's turn rate and spread, eyes (30 m, 110 degrees) and ears. Sight
  is one shared line-of-sight query, and shots and steps are sounds heard
  through walls by loudness (D120). Each skill offers scored choices and
  the free rules take the best, measured on and off over the same 30
  rounds: **Listen** (turn to a hidden shooter) 30 of 30 against 0;
  **Track** (follow one gone through a gap) 30 of 30 against 2; **Assess**
  (shoot the one aiming first, never a friend in line) 30 of 30 with no
  friendly hits, against 145 friendly hits without it. Fifty fighters
  take 0.52 ms a step.
- *For the kit:* line of sight and sound as shared world queries, worked
  out once and read by every agent; that is what keeps a crowd cheap.
  *For worlds:* cover declared as data (tall and low), and a shot that
  hits the first body in its way, or friendly fire can't be judged. *For
  the protocol:* a skill offers scored choices; an NPC takes the best, and
  a cast member's mind sees the top few.

## Hearing, and who answers (D120, 2026-11-25; free)

- **Loudness where each listener stands** (built, D120, from the owner's
  push-to-talk question): whisper 40, normal 60, shout 80 dB at a metre,
  less 6 dB each doubling of distance and 15 dB each tall wall or shut
  door. Each body's hearing sets what is clear; up to 12 dB under it, a
  voice is only noticed (it turns to look); below that, nothing.
- **One answers**, of those who hear clearly: the one named, then the one
  faced, then the one last spoken with (30 s), then the nearest; every
  listener reckons the same from the same facts. "Everyone" gets the
  three nearest. An agent answers another agent only when named. A crowd
  of 500 is worked out in well under 50 ms.
- *For the protocol and a world's server:* a host hands a spoken line
  only to agents in hearing range, with the speaker's place, facing and
  loudness, and can count walls and shut doors between two places
  (`wallsBetween`, the playground's word). *For a world:* an agent's name
  is part of its declaration, so a player can call it across a room.

## Rules first, what players say, looking things up, and bodies that sit and notice (D112 to D119, 2026-11-25; $0.60 in all, under the owner's "$3")

- **Rules first, the mind for what rules can't do** (built, D117, the
  owner's: "for things that rules can do then use rules"). Paying a
  decider to redo what the free rules do well only added faults: a paid
  run scored 41 of 56, 11 misses on orders the rules carry out alone. Now
  the free rules decide every step they can, and the mind is asked only
  where they make nothing of the order. After: 55 of 56 on the batteries,
  47 of 48 on the mind's own battery (conditions, "not this one", "the
  other one", things named by where they are), against 14 of 48 for the
  rules alone. *For the kit:* an agent host runs rules first and pays for
  thinking only where they fail. At scale this is most of the saving.
- **What players say, 37 types, tested in every world** (built, D118, the
  owner's: "We need a reliable solution before we move on"): three runs
  of each mind case, 244 of 246, none failing twice; then 88 of 88. The
  free rules were mended where an NPC fails too: a question is not an
  order ("is the lamp on?" had switched it on); "us" and "gimme" mean
  "me"; "it" is the thing last used; a lone "on" is no verb. The list is
  the playground's `docs/WHAT-PLAYERS-SAY.md`. *For worlds:* the same
  list is the test of any agent a world carries.
- **Looking things up before replying** (built, D119, the owner's ask):
  the mind may ask for every thing here, a search, a look, deeper
  knowledge, or a question for the player, at most two a turn. Used in 8
  of 281 turns, and every "it", "the other one" and "do the same" right,
  58 of 58, once it is told the player's last line and the thing last
  used. *For a host:* keep, per agent, the last thing it acted on; each
  lookup costs one more request for every agent that asks, so at scale
  the host should answer searches from what it already holds.
- **Faults a paid pass found, each mended for every agent** (D112): "stop
  following me and stay here" walked off (now a stay choice); a task that
  names the player and a thing kept "fetch" and lost "me"; a thing put "on
  the bench", which holds nothing, was promised and set on the floor; a
  voice or JEV refusing for a used-up cap was asked again every line (now
  read as a power gone, D110); a world's own words told a cast member it
  was a test, against the holodeck line.
- **"Here you go."** (built, D113): a body that handed something over says
  so where it said "Done."; a mind's reply may carry a "When done:" line,
  said only once the body reports done, in the same request.
- **Seats, solid things and sitting** (built, D114; backlog
  `seats-and-solid-things`): a world declares `solid`, `footprint`,
  `facing` and `seat {height}` for a thing; bodies walk round what is
  solid, sit from a seat's front only, and sit and stand as a person does
  (turn, lower, feet out; lean, feet back, rise), the order the owner
  asked for. *For the kit:* its pieces (`addBench`, `addLamp`,
  `addPlant`) should hand these back by names given, so a world needn't
  say them twice.
- **Turning to look** (built, D115): a body looks at someone coming within
  4 m in its view and away 3 s after they stand still, glances at things
  moved or switched by others, and idles on things by how interesting
  they are (`interest`, 0 to 1). What it is told comes first. *For a
  host world:* tell agents when someone else moves a thing or changes its
  state (`noteThing`, `noteState`).
- **The free sweep** (D116): every free battery re-run on the newest code:
  495 of 495 orders, 455 of 455 as people put them, 204 of 216 hide and
  seek lines unchanged and the rest explained. It found one fault ("sit
  down" with one bench) and that the playground had been running its
  whole tests outside the machine's lock (fleet rule 14); now through it.
- **For the protocol and the kit, from the owner's push-to-talk question**
  (the playground's answer, on its backlog): a host hands speech only to
  agents in hearing range, with its loudness and the speaker's place and
  facing, so each can tell whether it was meant for it; one answerer is
  chosen from those who hear; and one authority per world re-checks every
  agent's action, so a companion may think on its owner's computer but
  acts through the world's host. This is where worlds with their own
  server (backlog) and agents at scale meet.

## The companion's free pass, paid powers that stop for everyone at once, and the holodeck line (D109 to D111, 2026-11-25; free)

- **A companion looks only to see** (shown, free: D109): its eyes asked
  for a look on 26 of 30 everyday lines ("hello there", "follow me
  please"). Now only for a thing the place doesn't name, or to tell
  several apart. Its memory sent every "who someone is" with every
  request; now at most six, the named first. Both matter at scale.
- **With no key, or the credit run out, an agent carries on as an NPC and
  sends nothing more** (built, free: D110), on the owner's rule. One
  record of paid powers (chat, JEV, speech, sight) is shared by every
  agent on a page, so the first refusal stops them all; a refused power
  is tried again once after half an hour, or as soon as a key is set.
  *For the kit:* a host that runs many agents keeps one such record, so
  no agent re-asks a service that has said no.
- **The holodeck line** (built, free: D111), the owner's: a cast member
  knows only its world and never sees a BitPortal door; a companion knows
  it lives in BitPortal, sees the doors, and goes world to world with its
  owner. Much the same abilities; the companion has fewer limits and,
  later, a memory kept on Nostr. *For a world:* declare its BitPortal
  doors so a companion can be told of them (a playground word for now;
  no name is given). *For the protocol:* going through a door with a
  companion needs BitPortal's hand-off, and a companion's memories should
  carry the world they were made in.

## What is public about JEV (the playground's D55, from TypeSafe's own pages; not checked by the orchestrator)

- **It plays from text that says the state, not from the screen.** Its
  Doom demo makes about ten decisions a second, at about seven dollars an
  hour of play by TypeSafe's own figure. TypeSafe says a scripted bot would
  play better, and no score is published. No page gives the state's fields
  or the list of actions.
- **Its price** is $0.042 a million input tokens, which is what our own
  runs worked out.
- **One request can carry several questions,** answered at once and blind
  to each other. Our contract asks one. Asking "whom" and "fire now?"
  together is worth having before a port (reasoned).
- **Kinds of question:** a choice, a score, a yes or no, and one that finds
  a thing in a picture (new, marked early). The last is a second kind of
  eyes, and bears on whether looking can stand in for a declaration.
- **Over about 32,000 bytes of text, or with any picture, a request runs in
  a slower and less accurate way.** The largest text view (128 by 128) with
  a room's state comes near it: keep a question well under.
- **Its Pong demo is built as the range is:** the world runs on, the latest
  answer that fits steers for a short while, late answers are dropped, and
  code works out the hard number and hands it over.

## What the protocol would have to settle

- **Who decides a thing's state for everyone in a room** (read and
  reasoned). Nobody does today. Every order that changes a thing would fail
  for want of it with two visitors; the playground cannot show this, having
  one tab. Shared physics needs the same answer.
- **An agent is a visitor with a key and a client of its own** (read): it
  can already come in as a guest or by a pass it signs. A room holds eight.
- **An agent is marked as one, by the kit** (reasoned), never passes for a
  person, and never acts as the visitor who pays for it. **Its body's
  limits are published with it** (reasoned: D54): a person can see that a
  shooter is an agent, and its hit rate and how fast it reacts sit near a
  person's.
- **Two kinds of character, decided by the owner, 2026-11-24.** Asked
  whether each character in a mystery would be a Nostr identity with its
  own depth and memory, the orchestrator proposed a split and the owner
  said: "Yes I like your agent split."
  - **A cast member** belongs to one game in one world and is run by
    whoever hosts it. It is a record, a character's sheet kept under the
    host's key, with a throwaway key for the time it is in a room. It has
    no lasting key of its own, and it shows as run by its host.
  - **A lasting agent** (a companion across worlds, a keeper who remembers
    a visitor for months) has a Nostr identity of its own, with its memory
    as sealed notes, and is known wherever it goes.
  - **The same sheet for both, filled to different depths:** who it is,
    what it wants, whom it knows, what it knows, what it saw, what it can
    do. Depth costs tokens at every decision, so it is not spent evenly: a
    mystery's suspects are deep, a passer-by is thin.
  - **What happened is never a character's to keep.** The game holds its
    own record, so that what a witness says can be checked and the one
    hiding can't rewrite it.
  - **Why not an identity for everyone** (reasoned): somebody has to hold
    each key, and a world's page can't; eight free identities look like
    eight people where a cast shown as run by its host is honest; and each
    is more to keep, sync and pay for. Where a lasting agent's key lives is
    BitLogin's to design and is not designed.
- **Whether a world takes agents** is a line in a door's details (the
  owner, 2026-11-24: "In door details"). The word is not given.

## Keys, money and what leaves the device

- **A provider's key never reaches a world's page or a session** (the
  design's first rule; the playground ended at the same shape: its local
  server adds the key, and the page holds none).
- **The playground's local relays and its `.env` are not the shape that
  ships.** In BitPortal the page asks BitLogin, and BitLogin (or, for the
  subscription, BitUnlock) makes the call.
- **JEV by OpenRouter's route gives the same decisions as TypeSafe's own**
  (shown: D41, 36 of 36), about 130 ms slower at the middle (282 ms against
  152). TypeSafe's own address refuses calls from a browser (shown: D19),
  so an agent in a browser alone reaches JEV by OpenRouter or by whatever
  makes the call for it. The playground has since dropped TypeSafe's own
  address at the owner's ask (D49).
- **Consent to spend or to send speech out is the visitor's own line**; a
  script never writes it on a reading of their words (a rule set on
  the evening of 2026-11-23 local time, the 24th by UTC, after three such
  lines were written).
- **Tests must not be able to reach a real service** (shown: one did, with
  a made-up key). The playground's tests now refuse every request that is
  not to this machine.
- **Show the cost as it runs** (built: D43, D50), by service and by use.

## Memory kept as sealed Nostr notes

The owner, 2026-11-24: "Have we proven our Nostr memory system works? That
might be needed for longer more nuanced AI like that. With motivations and
insensitives." What the playground's own record of checks says (read from
its `docs/VALIDATION.md`, "history and memory from Nostr"):

- **Keeping and bringing back: shown, on a stand-in relay with throwaway
  keys.** A character's personality, its memories and its earlier turns are
  sealed (NIP-44) and put on a relay as records nobody else can read, and
  restored from it. Nothing readable is in the event; a missing record and
  somebody else's record are both refused.
- **The owner's hand on it: shown.** A memory is kept only once approved;
  it can be corrected (its revision goes up) and removed; nothing is kept
  by default; memories and earlier turns go to a model only with their
  switches on, and the page shows exactly what was sent.
- **Not shown:** a backup signed through the real BitLogin and restored; a
  real relay taking the records. Both need the owner's word, since
  publishing to relays is his each time and nothing made for a test goes to
  a real relay.
- **Not shown, and the part his question is about:** that memory steers a
  model over a long time. Whether a reason given at the start still shapes
  choices many decisions later; which memories are put in front of the
  model when there are hundreds and the room for them is fixed; what
  happens when two disagree; and memories an agent writes for itself. Today
  each one waits for the owner's approval, which a house of eight people
  cannot do by hand.

- **No approved memory has ever been sent to the chat model the owner uses
  now** (read from the session's logs, per the session). In every session
  it has a log of, sharing memories was off. The one sign that a memory
  reaches an answer was an early check with a small model on the device
  that has since been taken out of the app.
- **How the playground would save for real** (read, by its session, from
  the client it carries; not run): it is a stand-alone app and uses
  BitLogin's own client. At connect it asks to save its own data under one
  name (`nswp-agents/poc/`), and asks BitLogin to sign a kind 30078 note
  with that name as its `d` tag. In the old client it carries, BitLogin
  refuses a name that was not granted, and a grant of every name (`*`) is
  possible and said plainly at consent. What the live BitLogin does is
  being asked of its session; no real round trip is put to the owner until
  that is answered.

**For the port** (reasoned): **an agent in a world cannot keep its memory
that way.** The kit's rule is that a world can never have kind 30078 signed
through `sign` or `propose`, since that kind holds other things under the
same key. So an agent's memory needs a kind of its own (given under the
fleet's rule; none is given), or a storing call that BitLogin owns and
keeps to the asking page, so the page never names the `d` tag. A grant of
every name must never be a world's to ask for.

Persistence across visits, worlds and devices is what Nostr is for, and
that half is close. Whether memory makes an agent
act with reasons of its own is a separate question that needs no relay to
answer: the house and the mystery (`docs/backlog/agent-game-trials.md`) can
measure it with memory kept in the tab.

## Talking by voice

- The kit's own way (hold, speak, release; Whisper on the visitor's
  computer) takes about 2 s for a short order on this machine when busy,
  and `base.en` misheard some words of clips made from text ("malt door"
  for "vault door"); `small` heard them right and took 8 to 18 s (shown:
  commit 0d6ab91). A remote service (ElevenLabs) took 240 to 521 ms a
  phrase over about nine phrases in the owner's first two sessions (from
  his session logs, not a run made for it).
- **A recording under 0.3 s is not sent** (shown: D42): a tap on the speak
  control made an empty recording and an error from the service.
- **When changing a setting switches a service off, say so** (shown: D42).
  The owner ticked "share memories", which switched the chat model off
  until it was applied again, and read it as the app breaking.
- The owner's direction: tech that can live in the browser session, with a
  remote service for voice to text. In BitPortal the key for it stays at
  the sign-in address.
- Speaking the answer aloud is built in the playground only.

## Not yet known

- **Whether a tree has another use than the one tried.** The owner,
  2026-11-24, after the third run: "Maybe there is another application for
  the tree method we don't quite understand yet?" What was tried is one
  reading only: two questions for each decision, which thing and then which
  action. Not tried:
  - a tree as where the agent is, not how it is asked: it stays at a leaf
    (fire, reload, move) and is asked the wider question only when
    something changes. **Since tried on the shooting range** (D54): the
    same score for 14% fewer questions, the saving nearly all where several
    things were live at once;
  - a tree of goals over time: an order broken into steps by the chat
    model, each step carried out by JEV;
  - a tree searched in code, not asked of JEV: since effects are data, the
    engine could look several steps ahead where today it looks one, for
    things that need two conditions or a key and a tool;
  - an order that names nothing ("tidy up"), where there are no words to
    cut the list down by;
  - choosing among worlds and doors, which are a tree already;
  - skills sorted into categories and sub-categories, asked category
    first, once an agent knows many. The owner, 2026-11-24: "Here is where
    that branching tree thing might become worth using. Skill catagories.
    and sub catagories". Set out as a count to run in
    `docs/backlog/agent-skills-published.md`.
- How often a rare failure happens: in the three runs above each order was
  tried once for each way of asking.
- Whether looking can stand in for a declaration a world has not made. A
  first answer for witnesses (D67): what a place sees, said in words, was
  enough. Not tried with a picture.
- More than one visitor; a real kit world; a world of hundreds of things in
  several areas.
- Orders with no single right answer.
- How many skills an agent can know before its choices get worse: seven is
  the most tried.
- Whether the house's shape (code the need, the decider the thing) holds
  in a bigger house or over more than a day at a time (D65: three single
  days).
- Why JEV hits with fewer of its shots than plain rules on the range that
  fires back (D62): its picks were counted, not written out by target.
- Whether a decider beats a rule on the range when the order is in words.

## Kept current

After each experiment the playground's session sends its lessons in these
terms, and the orchestrator adds them here the same day.
