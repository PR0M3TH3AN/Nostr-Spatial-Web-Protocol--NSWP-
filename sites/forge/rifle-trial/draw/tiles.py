import base64, json, sys
import numpy as np
# Turns the tiles that dump.mjs wrote (rifle.txt.tiles.json) into the plain numbers trace.cpp reads.
d = json.load(open(sys.argv[1])); n = d["side"]
for name, t in d["tiles"].items():
    raw = np.frombuffer(base64.b64decode(t["raw"]), np.uint8).reshape(2, n, n, 4).astype(np.float32) / 255
    s = np.array([(t["base"] >> k) & 255 for k in (16, 8, 0)]) / 255
    base = np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4)
    color = raw[0, :, :, :3] + (1 - raw[0, :, :, 3:]) * base
    np.concatenate([color, raw[1, :, :, 1:2], raw[1, :, :, 3:4], raw[1, :, :, 0:1]], 2).astype(np.float32).tofile(name.replace(" ", "_") + ".tile")
