/**
 * Every part of every work the Cathedral serves, its performers with no notes: the one choir is built with a place for
 * each (the kit's `o.waiting`; world.json's "musicCast": "every"), so the Messiah's band has its seats whatever is
 * sung first, and nothing more is fetched before ready for it. Made by `node trials/cathedral-cast.mjs --write` from
 * the served works' performance.json; that trial, without --write, says when it differs. Not by hand.
 */
import type { Performance } from "@nswp/core";

export const EVERY_CAST: Performance["parts"] = [
  {
    "id": "S",
    "label": "Soprano",
    "kind": "singer",
    "sound": "soprano",
    "performers": [
      {
        "id": "S1",
        "notes": [],
        "syllables": []
      },
      {
        "id": "S2",
        "notes": [],
        "syllables": []
      },
      {
        "id": "S3",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "A",
    "label": "Alto",
    "kind": "singer",
    "sound": "alto",
    "performers": [
      {
        "id": "A1",
        "notes": [],
        "syllables": []
      },
      {
        "id": "A2",
        "notes": [],
        "syllables": []
      },
      {
        "id": "A3",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "T",
    "label": "Tenor",
    "kind": "singer",
    "sound": "tenor",
    "performers": [
      {
        "id": "T1",
        "notes": [],
        "syllables": []
      },
      {
        "id": "T2",
        "notes": [],
        "syllables": []
      },
      {
        "id": "T3",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "B",
    "label": "Bass",
    "kind": "singer",
    "sound": "bass",
    "performers": [
      {
        "id": "B1",
        "notes": [],
        "syllables": []
      },
      {
        "id": "B2",
        "notes": [],
        "syllables": []
      },
      {
        "id": "B3",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "organ",
    "label": "Church organ — approved soft SATB doubling",
    "kind": "instrument",
    "sound": "church-organ",
    "performers": [
      {
        "id": "organ",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "violino1",
    "label": "Violin I",
    "kind": "instrument",
    "sound": "violin",
    "performers": [
      {
        "id": "violino1",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "violino2",
    "label": "Violin II",
    "kind": "instrument",
    "sound": "violin",
    "performers": [
      {
        "id": "violino2",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "viola",
    "label": "Viola",
    "kind": "instrument",
    "sound": "viola",
    "performers": [
      {
        "id": "viola",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "bassi",
    "label": "Bassi",
    "kind": "instrument",
    "sound": "cello",
    "performers": [
      {
        "id": "bassi",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "bassi-divisi",
    "label": "Bassi (divisi)",
    "kind": "instrument",
    "sound": "cello",
    "performers": [
      {
        "id": "bassi-divisi",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "oboe1",
    "label": "Oboe I",
    "kind": "instrument",
    "sound": "oboe",
    "performers": [
      {
        "id": "oboe1",
        "notes": [],
        "syllables": []
      }
    ]
  },
  {
    "id": "oboe2",
    "label": "Oboe II",
    "kind": "instrument",
    "sound": "oboe",
    "performers": [
      {
        "id": "oboe2",
        "notes": [],
        "syllables": []
      }
    ]
  }
];
