// Stock Veneno 2013. This is the dynamic rig in +Z forward coordinates.
// The physical wheelbase and suspension remain independent of the Porsche render mesh.
export const profile={
  "name": "LambarGambar Veneno 2013",
  "mass": 1490,
  "centerOfMass": [
    0,
    0.4261237499999999,
    -0.03
  ],
  "inertia": [
    2443.6,
    2384,
    619.84
  ],
  "chassisColliders": [
    {
      "half": [
        1.1165166000000002,
        0.23862929999999996,
        2.2949842499999997
      ],
      "offset": [
        0,
        0.45315055,
        0.00012499999999993072
      ],
      "radius": 0.085
    },
    {
      "half": [
        0.8131153500000001,
        0.12499629999999998,
        1.0364444999999998
      ],
      "offset": [
        0,
        0.9190458499999998,
        -0.11987500000000006
      ],
      "radius": 0.058
    }
  ],
  "chassisFriction": 0.25,
  "chassisRestitution": 0.05,
  "suspension": {
    "front": {
      "travelUp": 0.07,
      "travelDown": 0.09,
      "spring": 56000,
      "bumpDamping": 3000,
      "reboundDamping": 5200,
      "bumpStop": 0.025,
      "bumpStopRate": 380000,
      "antiRoll": 15000,
      "rollCenter": 0.08
    },
    "rear": {
      "travelUp": 0.07,
      "travelDown": 0.09,
      "spring": 61000,
      "bumpDamping": 3200,
      "reboundDamping": 5500,
      "bumpStop": 0.025,
      "bumpStopRate": 380000,
      "antiRoll": 9000,
      "rollCenter": 0.12
    }
  },
  "tires": {
    "front": {
      "mu": 1.45,
      "longitudinalGrip": 1.04,
      "loadSensitivity": 0.16,
      "nominalLoad": 3800,
      "peakSlipAngle": 0.11344640137963143,
      "peakSlipRatio": 0.1,
      "lateral": {
        "stiffness": 2.6,
        "falloff": 0.84
      },
      "longitudinal": {
        "stiffness": 3,
        "falloff": 0.72
      },
      "relaxationLateral": 0.28,
      "relaxationLongitudinal": 0.12,
      "rollingResistance": 0.012,
      "inertia": 1.25
    },
    "rear": {
      "mu": 1.5,
      "longitudinalGrip": 1.04,
      "loadSensitivity": 0.16,
      "nominalLoad": 3800,
      "peakSlipAngle": 0.12217304763960307,
      "peakSlipRatio": 0.1,
      "lateral": {
        "stiffness": 2.8,
        "falloff": 0.8
      },
      "longitudinal": {
        "stiffness": 3,
        "falloff": 0.72
      },
      "relaxationLateral": 0.3,
      "relaxationLongitudinal": 0.12,
      "rollingResistance": 0.012,
      "inertia": 1.6
    }
  },
  "weatherGrip": 0.9,
  "engine": {
    "idleRpm": 1000,
    "redlineRpm": 7300,
    "limiterRpm": 7500,
    "limiterCut": 0.05,
    "inertia": 0.22,
    "torqueCurve": [
      [
        800,
        297
      ],
      [
        1500,
        403
      ],
      [
        2000,
        467
      ],
      [
        2500,
        531
      ],
      [
        3000,
        579
      ],
      [
        3500,
        621
      ],
      [
        4000,
        653
      ],
      [
        4500,
        679
      ],
      [
        5000,
        690
      ],
      [
        5500,
        690
      ],
      [
        6000,
        679
      ],
      [
        6500,
        658
      ],
      [
        7000,
        621
      ],
      [
        7500,
        563
      ]
    ],
    "frictionTorque": 40,
    "frictionPerRpm": 0.011
  },
  "gearbox": {
    "ratios": [
      2.9,
      2.1,
      1.65,
      1.36,
      1.15,
      0.98
    ],
    "reverse": 3.1,
    "finalDrive": 3.44,
    "efficiency": 0.9,
    "shiftTime": 0.07,
    "upshiftRpm": 7200,
    "upshiftRpmLight": 3600,
    "downshiftRpm": 3000,
    "coastDownshiftRpm": 3300,
    "downshiftRpmKick": 5200
  },
  "clutch": {
    "maxTorque": 1100,
    "launchRpm": 3300,
    "launchLockRpm": 5000,
    "launchTorqueRate": 1800,
    "slipReference": 12
  },
  "differential": {
    "type": "lsd",
    "preload": 70,
    "powerRamp": 0.42,
    "coastRamp": 0.22,
    "stiffness": 260
  },
  "brakes": {
    "maxTorque": 12500,
    "frontBias": 0.6,
    "handbrakeTorque": 2600
  },
  "arcade": {
    "brakeAssist": 10.5,
    "coastDrag": 1,
    "forward": {
      "accel": 5,
      "maxSpeed": 84.72222222222221
    },
    "reverse": {
      "accel": 7,
      "maxSpeed": 17
    },
    "nitro": {
      "accel": 8.571428571428571,
      "maxSpeed": 95.83333333333333,
      "drain": 0.22,
      "recharge": 0.07
    },
    "launch": {
      "armSpeed": 1,
      "minCharge": 0.999,
      "armedRpm": 3800,
      "revLow": 2600,
      "revHigh": 7400,
      "sweep": 0.75,
      "zone": [
        0.7,
        0.84
      ],
      "goodMargin": 0.08,
      "accel": 5,
      "goodScale": 0.4,
      "pushSpeed": 45,
      "launchRpm": 5200,
      "maxTime": 3.5,
      "endSpeed": 45,
      "missLockout": 1.2
    },
    "turn": {
      "lateralG": 2.55,
      "yawGain": 7.8,
      "maxYawAccel": 6,
      "grip": 4.5,
      "maxGripG": 1.3,
      "fromSpeed": 8,
      "fullSpeed": 20
    },
    "drift": {
      "minSpeed": 5,
      "exitSpeed": 3,
      "angle": 0.5235987755982988,
      "angleMax": 0.8377580409572782,
      "angleLift": 0.10471975511965978,
      "handbrakeAngle": 0.13962634015954636,
      "handbrakeDrag": 1.5,
      "exitAngle": 0.17453292519943295,
      "exitHold": 0.35,
      "grace": 1.15,
      "lateralG": 1.7,
      "lateralGLift": 0.9,
      "lateralGMax": 2.8,
      "lateralGMin": 0.4,
      "tireLateral": 0.42,
      "settleGrip": 0.5,
      "drag": 6,
      "kick": 0.55,
      "yawP": 20,
      "yawD": 9,
      "maxYawAccel": 8,
      "flipHold": 0.22,
      "regain": 0.55,
      "exitTurn": 0.35
    },
    "terminalKph": 345,
    "m3Powertrain": false
  },
  "aero": {
    "dragArea": 0.9,
    "downforceFront": 0.6,
    "downforceRear": 0.98,
    "airDensity": 1.225
  },
  "steering": {
    "maxAngle": 0.5410520681182421,
    "ackermann": 0.85,
    "assistLateralG": 0.9,
    "assistSlipAllowance": 0.09599310885968812,
    "assistSlipAllowanceFast": 0.013962634015954637,
    "assistFastFrom": 20,
    "assistFastSpeed": 45
  },
  "assists": {
    "abs": true,
    "tcs": true,
    "esc": 0.8,
    "escDeadband": 0.14,
    "escDeadbandSpeed": 20,
    "escDeadbandMin": 0.4,
    "escSlipLimit": 0.061086523819801536,
    "escSlipGain": 2.5,
    "escCharSpeed": 24,
    "escHandbrakeHold": 0.3,
    "escHandbrakeAllowance": 0.9,
    "escHandbrakeAllowanceMin": 0.4,
    "countersteer": 0.95,
    "steerLimit": true
  }
}
export const rig={
  "wheelbase": 2.62201,
  "wheels": [
    {
      "id": "FL",
      "node": "Wheel_FL",
      "front": true,
      "left": true,
      "position": [
        0.92318,
        0.32122,
        1.22359
      ],
      "radius": 0.3192,
      "width": 0.34072
    },
    {
      "id": "FR",
      "node": "Wheel_FR",
      "front": true,
      "left": false,
      "position": [
        -0.92318,
        0.32122,
        1.22359
      ],
      "radius": 0.3192,
      "width": 0.34072
    },
    {
      "id": "RL",
      "node": "Wheel_RL",
      "front": false,
      "left": true,
      "position": [
        0.93249,
        0.35559,
        -1.39842
      ],
      "radius": 0.3556,
      "width": 0.35729
    },
    {
      "id": "RR",
      "node": "Wheel_RR",
      "front": false,
      "left": false,
      "position": [
        -0.9325,
        0.35559,
        -1.39842
      ],
      "radius": 0.3556,
      "width": 0.35729
    }
  ]
}
export const surfaces={
  "asphalt": {
    "id": "asphalt",
    "grip": 1,
    "rolling": 1,
    "noise": 0
  },
  "concrete": {
    "id": "concrete",
    "grip": 0.97,
    "rolling": 1.05,
    "noise": 0.15
  },
  "sidewalk": {
    "id": "sidewalk",
    "grip": 0.92,
    "rolling": 1.1,
    "noise": 0.3
  },
  "curb": {
    "id": "curb",
    "grip": 0.88,
    "rolling": 1.2,
    "noise": 0.6
  },
  "metal": {
    "id": "metal",
    "grip": 0.75,
    "rolling": 1,
    "noise": 0.4
  },
  "puddle": {
    "id": "puddle",
    "grip": 0.7,
    "rolling": 1.3,
    "noise": 0.2
  },
  "dirt": {
    "id": "dirt",
    "grip": 0.65,
    "rolling": 1.6,
    "noise": 0.5
  },
  "grass": {
    "id": "grass",
    "grip": 0.6,
    "rolling": 1.9,
    "noise": 0.5,
    "offroadDrag": 2.2
  },
  "gravel": {
    "id": "gravel",
    "grip": 0.52,
    "rolling": 2.4,
    "noise": 0.7,
    "offroadDrag": 4
  },
  "sand": {
    "id": "sand",
    "grip": 0.45,
    "rolling": 3.2,
    "noise": 0.5,
    "offroadDrag": 7
  },
  "field": {
    "id": "field",
    "grip": 0.5,
    "rolling": 2.1,
    "noise": 0.55,
    "offroadDrag": 2.9
  },
  "wall": {
    "id": "wall",
    "grip": 0.3,
    "rolling": 1,
    "noise": 0.4
  }
}
