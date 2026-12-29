# Drawing the terrain editor without a browser

Made on 28 December 2026 on a machine that had neither a browser nor a graphics chip. It draws the ground with the real shader in software and lays the panel's real page and styles out with a print renderer. It isn't a browser: `sh trials/forge-terrain-materials.sh` is the check for that.

Needs Linux with Bun, Xvfb, Mesa, and WeasyPrint and pypdfium2 for Python. Copy this folder outside the repository first, so that nothing is added to its packages. In the copy:

```sh
bun add happy-dom
cc -shared -fPIC -o ctx.so ctx.c -lX11 -l:libGL.so.1
export ROOT=/path/to/this/repository/      # with the last slash, and its packages installed
xvfb-run -a bun panel-checks.ts            # the panel worked by a made-up pointer, "ok" or "BAD" for each
xvfb-run -a bun panel-pictures.ts          # 1.png to 6.png; PHONE=1 VW=390 VH=844 SCALE=2 for a phone
xvfb-run -a bun look.ts                    # the four sets to start from
xvfb-run -a bun same.ts                    # one hash for each picture of the older rules: compare two checkouts by ROOT
xvfb-run -a bun cost.ts                    # arithmetic only, says nothing about a graphics chip
```

The pictures it made are in `docs/plans/pictures/forge-terrain-editor-*.webp`.
