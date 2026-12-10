(function (global) {
  'use strict';
  global.SKY_ART = {
  "moon": "assets/sky/moon.png",
  "clouds": [
    "assets/sky/cloud-1.png",
    "assets/sky/cloud-2.png",
    "assets/sky/cloud-3.png"
  ],
  "sleigh": {
    "src": "assets/sky/sleigh.png",
    "trail": [
      0.04,
      0.964
    ],
    "parts": [
      {
        "x0": 0.0,
        "x1": 0.41,
        "phase": 0.0,
        "amp": 0.025
      },
      {
        "x0": 0.41,
        "x1": 0.68,
        "phase": 1.6,
        "amp": 0.045
      },
      {
        "x0": 0.68,
        "x1": 1.0,
        "phase": 3.1,
        "amp": 0.055
      }
    ]
  }
};
  global.CABIN_ART = {
  "src": "assets/scene/cabin.png",
  "chimney": [
    0.3203,
    0.025
  ]
};
  global.SANTA_ART = {
  "logBenchSrc": "assets/scene/log-bench.png",
  "refHeight": 285,
  "anchorSit": [
    89,
    223
  ],
  "anchorStand": [
    101,
    289
  ],
  "sitGroundY": 287,
  "strideCycle": 0.64,
  "carryScale": 0.86,
  "seat": {
    "x": 0.44,
    "y": 0.34,
    "ground": 0.88,
    "standOffsetX": 0.16
  },
  "frames": {
    "sit": "assets/santa/sit.png",
    "sitLook": "assets/santa/sitLook.png",
    "sitWave": "assets/santa/sitWave.png",
    "stand": "assets/santa/stand.png",
    "present": "assets/santa/present.png",
    "wave": "assets/santa/wave.png",
    "walk1": "assets/santa/walk1.png",
    "walk2": "assets/santa/walk2.png",
    "walk3": "assets/santa/walk3.png",
    "walk4": "assets/santa/walk4.png",
    "bend": "assets/santa/bend.png",
    "carry": "assets/santa/carry.png"
  },
  "blink": {
    "sit": "assets/santa/sit-blink.png",
    "sitLook": "assets/santa/sitLook-blink.png",
    "stand": "assets/santa/stand-blink.png"
  },
  "anchors": {
    "sit": [
      89,
      223
    ],
    "sitLook": [
      90,
      221
    ],
    "sitWave": [
      118,
      221
    ],
    "stand": [
      101,
      289
    ],
    "present": [
      111,
      289
    ],
    "wave": [
      116,
      287
    ],
    "walk1": [
      108,
      284
    ],
    "walk2": [
      99,
      275
    ],
    "walk3": [
      90,
      286
    ],
    "walk4": [
      107,
      286
    ],
    "bend": [
      89,
      267
    ],
    "carry": [
      88,
      289
    ]
  },
  "hands": {
    "bend": [
      153,
      196
    ],
    "carry": [
      170,
      142
    ],
    "present": [
      111,
      162
    ]
  },
  "handOverlays": {
    "carry": {
      "src": "assets/santa/carry-hands.png",
      "x": 138,
      "y": 113
    },
    "present": {
      "src": "assets/santa/present-hands.png",
      "x": 3,
      "y": 132
    }
  }
};
})(window);
