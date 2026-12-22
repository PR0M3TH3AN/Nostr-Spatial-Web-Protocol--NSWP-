# Trying sites on your own machine

```bash
npm run build && node scripts/serve-local.mjs --lan --https
```

Each built site is served at one address: `https`, at this machine's
address on the network, on a port of its own. That address is chosen
(`scripts/lan-address.mjs`): a private one (192.168, 10 or 172.16), never a
VPN's own end and never a container's or a virtual machine's network. At
start the server waits up to 30 seconds for the network to come up before
falling back to whatever address there is, and says so if it had to. Set
`LOCAL_HOST` to name the address yourself. On a machine at
`192.168.1.20`, BitPortal is at `https://192.168.1.20:4300`, the
reference worlds on 4301 to 4307, the world template on 4308, and the Godot
example on 4309 if it has been exported (`npm run build:godot`). A flat
demo of signing in by the window is on 4310 if it has been built
(`node docs/plans/signin-demo/build.mjs`, see
[its notes](plans/signin-demo/README.md)). BitLogin's own site, the
sign-in address that demo and every world ask, is on 4311 if it has been
built (`npm run build:demo` in the bitlogin checkout). It is the local copy
of `https://bitlogin.network`, so a world that is told its visitor's signer
is there asks the copy. BitPortal
and the template are served from their own repositories beside this one, if
they are built. The address is the same from this machine and from a phone
or a headset on the same network, and each device warns about the
certificate the first time (below). Run without `--lan --https`, the script
still serves plain `http://localhost` on the same ports, to this machine
only.

The addresses are printed once every site is listening, so they can be opened
at once. If something else already has one of the ports, nothing is served and
one sentence names the port. `PORT=5300` starts from another one, and `PORT=0`
takes free ports from the system.

## Links lead to the copies served here

A world is built for its real address, and stays that way: what you try is
the same build that gets deployed. But while it is being served from your
machine, the links between sites lead to the copies on your machine:

- A door in the local Gallery leads to the local BitPortal's Airlock.
- That Airlock sends you on to the local Grove.
- The way home from there leads to the local BitPortal.

A site that isn't being served locally still leads to the real one.

Once a site is deployed, every link leads to the real address. Nothing has
to be switched, because nothing in the build was changed.

## The Sessions relay, carried

The owner's Sessions relay (nswp-agents `sessions-channel/relay.mjs`; the
Sessions tab, docs/backlog/build-from-inside-a-world.md, part 3) listens on
plain `ws://` on this machine or its own network. A world's page is https,
and its browser refuses plain `ws://`. So the server can carry the relay on
every site's own address:

```
npm run serve:local -- --lan --https --sessions-relay ws://127.0.0.1:4374
```

`NSWP_SESSIONS_RELAY` says the same. The relay is then at `/sessions-relay`
on each site (`wss://` with the certificate the device has already
accepted), and `/.well-known/nswp-local.json` names it as `sessionsRelay`.
The request goes on to the relay as it came, the page's `Origin` included,
which the relay checks. Only `Host` and the path are the relay's own. The
server prints the two lists the relay needs: `NSWP_RELAY_ORIGINS`, the
sites' addresses, and `NSWP_RELAY_URLS`, the addresses a page signs in to
it with. With `--lan --https` that is each site at this machine's network
address; with `--https` alone, each at both `localhost` and `127.0.0.1`.
Over plain http it prints no lists: the Sessions tab is only on a secure
page, and it says to add `--https`.

A world served this way, to a visitor signed in with BitLogin whose sessions
relay is set to that address (BitLogin, My account), has a **Sessions** tab:
the kit signs in to the relay through BitLogin and reads and writes the
threads there (`packages/sdk/src/sessions.ts`, `sessions-tab.ts`).

Only plain `ws://` on this machine or its own network is carried. Anything
else starts nothing and says why. Without the flag, nothing is carried and
the map names no relay.

## Meter reports, taken over https

A kit world can't send its headset meter's report to the laptop's own drop
page: that page is plain `http://`, and every world's content rules allow
connections to `https:` addresses only. So this server takes the report
itself, at `/.well-known/nswp-meter` on every site's address
(`scripts/meter-drop.mjs`): `POST` a body of `NSWP-METER {...}` (or
`NSWP-METER-CHECK {...}`) lines, 64 KB at most. Each body is saved as a file
of its own in `~/.local/state/nswp/meter-inbox/` (`NSWP_METER_INBOX` says
another folder), and anything else is refused. Any page on any device on the
network may send there, so the inbox keeps only its newest 500 reports and
50 MB at most: the oldest go first, and nothing else in the folder is touched.
It answers any page (`Access-Control-Allow-Origin: *`, and
`Access-Control-Allow-Private-Network: true` for a browser that asks
before a public page reaches a home-network address). Read them with
`node scripts/quest-meter-read.mjs ~/.local/state/nswp/meter-inbox`.

Whether a headset's browser lets a world reach it by itself is the owner's
Quest check 86, with the Workshop's meter check
(`https://workshop.bitblocks.network/meter-check/?meterTo=<this machine>:4300`).

## How it works

The server publishes a map at `/.well-known/nswp-local.json`, real address to
local copy:

```json
{
  "https://portal.bitblocks.network": "https://192.168.1.20:4300",
  "https://gallery.bitblocks.network": "https://192.168.1.20:4301"
}
```

A page reads its own server's map, and follows it at one moment only: when it
sends the browser somewhere (`toLocal` in `packages/core/src/local.ts`). The
kit's doors, the way home and BitPortal's Airlock all do.
It always waits for the map: a map later than two seconds is said in the
console (`[nswp] local map late: …`) and still waited for, never given up on
for the real address. Only a server with no map, or one that doesn't answer,
leaves an address as it is.

Three limits keep this from mattering anywhere else:

- **Only a page on a local address asks for a map.** That means a page whose
  host is `localhost`, a loopback address, or a private network address,
  over `http` or `https`. A deployed site is at a name, never at one of
  those, and never asks.
- **A map can only lead to a local address.** Each entry must go from a real
  `https` origin to an `http` or `https` origin on a local host. Anything
  else in the map is ignored.
- **Only the last step is changed.** What a door says, what an Airlock checks
  and shows, and what an announcement is signed over are all still the real
  address. The Airlock says so on its card: "Development server: you will be
  taken to the copy at 192.168.1.20:4302, not to grove.bitblocks.network."

So an Airlock on a development server still checks the real site and its
real announcement. A world that hasn't been deployed yet can't be checked,
and is shown as unverified, as it would be for anyone.

## What a local address can't do

With `--lan --https`, each site's one address is a secure one, and what is
left that doesn't work is listed under "https, for a phone or a headset",
below.

Without them, the script serves `http://localhost`, which a browser counts
as a secure address on the machine itself. It is another address for the
same site, and no other device can use it.

From another device, with `--lan` and no `--https`, plain
`http://192.168…` is not a secure address, and a browser withholds three
things there: its cryptography, the microphone, and a headset session.
Without the first, nobody can sign in: BitLogin finds the account and can't
open it, and says "Account not found or credentials incorrect" for a correct
name and password.

### https, for a phone or a headset

```bash
node scripts/serve-local.mjs --lan --https
```

Each site then has **one address**, the same from every device, the machine
itself included: `https://192.168…:4300` and so on. Anything else (plain
`http`, `localhost`, `127.0.0.1`) is sent on to it.

One address, because to a browser two addresses for one site are two sites.
Signed in at `localhost` is not signed in at `192.168…`. A room joined at
one is not the room at the other, so a phone and the desk beside it never
met. And at a plain `http` address a world can't embed a signer at all. One
address behaves the way the real one will.

Links between the sites lead to the `https` copies.

- **The certificate is made on your machine,** the first time, with
  `openssl`, and kept in `~/.config/nswp/dev-https/`, outside every
  repository. It is for `localhost` and your machine's own local addresses
  and nothing else, it can't vouch for any other certificate, and it is made
  again when it is about to run out or your address changes.
- **Each device warns about it the first time,** because nobody vouches for
  it but your machine. The server prints the certificate's fingerprint:
  check the one the device shows is the same, and accept. That is you
  trusting your own computer.
- **After that the page is a secure one:** signing in, the microphone and VR
  all work.
- **Passkeys don't.** A browser refuses a passkey on a page whose
  certificate it was told to accept. Use a deployed site for those.
- **A firewall must let each port through.** Twelve of them from the first:
  the last two are the flat sign-in demo and BitLogin's own site, which
  every world asks for its visitor's signer.

Never use this certificate, or this server, for anything but your own
network.

### Your own world, on your phone and headset

A world made from the template answers `npm run dev` on `127.0.0.1` over
plain http: no other device can reach it, and none could sign in, use the
microphone or enter VR there. To try it on your own phone or headset before
it is online, build it, then serve its built folder with this server, from a
checkout of this repository:

```bash
npm run serve:local -- --lan --https --site ../my-world/dist
```

- **`--site <folder>`** is a world's built `dist/`, with its `world.json`
  beside it, as the template lays one out. Give it once for each world. It is
  named by its title, and its real address (its `url`) leads to the copy
  served here, so doors between your worlds stay here.
- **Only those are served,** from port 4300 up, and none of this repository's
  own sites. Add `--all` for both.
- **It is served under its own build's content rules** (its `dist/vercel.json`,
  as its host will send them). A folder with none, or with no page, is refused
  and nothing starts: build it again (`npm run build`). A world is never served
  under looser rules than its own.
- **Everything about https above holds:** one address a site, your machine's own
  certificate (made on the first run, in `~/.config/nswp/dev-https/`), its
  fingerprint to check on each device, and each port let through a firewall.
  Running it is yours: no agent runs it for you.
- **Each new build reaches the page by itself.** Every site says when its
  built page changes, at `/.well-known/nswp-build`, and a page served here
  listens. Build again (`npm run build`) and a page nobody is busy in loads
  the new build at once, putting them back where they stood, facing the same
  way (the template keeps that through a reload). In a headset, while signing
  in, while writing, or in a room with someone else or with their microphone
  open, it says the world has been updated and puts Reload on the bar, for
  when they choose. Alone in a room is not busy: a reload puts them back in
  it. A deployed world never listens.

### A page for a real device to try

A few pages are for a person to open on a real device, a headset's browser
say, and read out what they show. They are in `trials/pages/`, and this
server answers them under the Gallery's local copy at `/trial-pages/`, with
the Gallery's own headers: `https://192.168…:4301/trial-pages/quest-picture/`.
The server prints each one's address under the Gallery's as it starts.

No other site's local copy answers them, and they are never part of a site's
build, so they are never deployed (`trials/README.md`, "Pages for a real
device").

A pass that says who you are is made for the place it is shown at, so on a
development server it is made for the local copy. Beside a local copy of
BitLogin, a local BitPortal may have passes and grants signed: the sign-in
address decides which sites it signs those for, and its local copy signs
them for the local BitPortal.

Going to a world you are building with leave to open terminals on your
computer (BitPortal's "bring") is not changed by any of this. That grant is
for the world's real address and no other.

## Your own server

Any development server can do the same: answer
`/.well-known/nswp-local.json` with a map like the one above. A page built
with the kit, served from that server on a local address, follows it.
