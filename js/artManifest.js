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
  ],
  "windowCenter": [
    0.7224,
    0.5947
  ],
  "interior": {
    "roomSrc": "assets/scene/cabin-interior.png",
    "windowFrameSrc": "assets/scene/cabin-window-frame.png",
    "fireStripSrc": "assets/scene/cabin-fire-frames.png",
    "fireStripFrames": 6,
    "anchors": {
      "hearth": { "u": 0.493, "v": 0.633, "w": 0.135, "h": 0.195 },
      "floorReflection": { "u": 0.493, "v": 0.84, "rx": 0.24, "ry": 0.10 },
      "cocoaSteam": { "u": 0.783, "v": 0.635 },
      "snowGlobe": { "u": 0.848, "v": 0.646, "r": 0.036 },
      "treeLights": [
        [0.145, 0.23], [0.195, 0.30], [0.115, 0.36], [0.225, 0.42],
        [0.160, 0.48], [0.095, 0.55], [0.235, 0.57], [0.170, 0.63],
        [0.115, 0.68], [0.215, 0.70]
      ],
      "mantelLights": [
        [0.375, 0.39], [0.425, 0.395], [0.475, 0.39],
        [0.520, 0.39], [0.568, 0.395], [0.612, 0.39]
      ]
    }
  }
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
    "carry": "assets/santa/carry.png",
    "gaze": "assets/santa/gaze.png"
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
    ],
    "gaze": [
      101,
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
  global.REINDEER_ART = {
    "walk1": "assets/reindeer/walk1.png",
    "walk2": "assets/reindeer/walk2.png",
    "gaze": "assets/reindeer/gaze.png",
    "refHeight": 320,
    "anchor": [160, 326]
  };
})(window);
