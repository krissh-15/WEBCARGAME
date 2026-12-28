// Stock UltraDrive drivetrain, tyre, suspension, launch and yaw controllers.
// Generated from the local release by Work/fidelity/driving/extract.cjs.
// Only the garage tuning subscription and Riverbend refill points are omitted.
function K4({ stiffness: i, falloff: e }) {
  const t = Math.min(Math.max(e, 0.3), 0.99), n = 2 - 2 / Math.PI * Math.asin(t), s = i / n, o = Math.tan(Math.PI / (2 * n));
  let r = (s - o) / (s - Math.atan(s));
  return r = Math.min(r, 0.97), { B: s, C: n, E: r };
}
function j4(i, e) {
  const t = i.B * e;
  return Math.sin(i.C * Math.atan(t - i.E * (t - Math.atan(t))));
}
function qwe(i) {
  return { ...i, peakTanSlipAngle: Math.tan(i.peakSlipAngle), latCurve: K4(i.lateral), longCurve: K4(i.longitudinal) };
}
function kE(i, e, t, n, s, o) {
  if (e <= 0) return o.fx = 0, o.fy = 0, o.s = 0, o.mu = 0, o;
  const r = (e - i.nominalLoad) / i.nominalLoad, a = Math.min(Math.max(1 - i.loadSensitivity * r, 0.65), 1.25), l = i.mu * s * a, c = l * i.longitudinalGrip * e, u = l * e, d = t / i.peakSlipRatio, h = n / i.peakTanSlipAngle, f = Math.sqrt(d * d + h * h);
  if (f < 1e-7) return o.fx = 0, o.fy = 0, o.s = 0, o.mu = l, o;
  const p = d / f, m = h / f, A = j4(i.longCurve, f), g = j4(i.latCurve, f), x = A * p * p + g * m * m;
  return o.fx = c * x * p, o.fy = u * x * m, o.s = f, o.mu = l, o;
}
const NE = Math.PI * 2 / 60, Cf = 60 / (Math.PI * 2);
function Oa(i, e, t) {
  return i < e ? e : i > t ? t : i;
}
function Qwe(i, e) {
  if (e <= i[0][0]) return i[0][1];
  const t = i[i.length - 1];
  if (e >= t[0]) return t[1];
  for (let n = 1; n < i.length; n++) if (e <= i[n][0]) {
    const [s, o] = i[n - 1], [r, a] = i[n];
    return o + (a - o) * (e - s) / (r - s);
  }
  return t[1];
}
function Hwe(i) {
  const { engine: e, gearbox: t, clutch: n, differential: s } = i, o = e.idleRpm * NE, r = t.ratios.length, a = { gear: 1, engineOmega: o, clutch: 0, clutchTarget: 0, locked: false, shifting: false, shiftTimer: 0, shiftTarget: 1, limiterTimer: 0, throttle: 0, throttleEffective: 0, torqueLimit: 1 / 0, launching: false, launchTorque: 0, revTarget: 0, launchRpm: 0, engineTorque: 0, load: 0, soundLoad: 0, automatic: true, stalled: false, reverseTimer: 0 };
  function l(b) {
    return b === 0 ? 0 : b < 0 ? -t.reverse * t.finalDrive : t.ratios[b - 1] * t.finalDrive;
  }
  function c() {
    return a.engineOmega * Cf;
  }
  function u(b) {
    return Qwe(e.torqueCurve, b);
  }
  function d(b) {
    return e.frictionTorque + e.frictionPerRpm * Math.max(b, 0);
  }
  function h(b) {
    const T = c(), v = b * u(T), _ = (1 - b) * d(T);
    return v - _;
  }
  function f(b, T) {
    if (s.type === "open") return 0;
    const v = s.stiffness;
    if (s.type === "locked") return v * b;
    const _ = T >= 0 ? s.powerRamp : s.coastRamp, S = s.preload + _ * Math.abs(T);
    return Oa(v * b, -S, S);
  }
  function p(b) {
    return b = Oa(b, -1, r), b === a.gear || a.shifting ? false : (a.shifting = true, a.shiftTimer = t.shiftTime, a.shiftTarget = b, a.locked = false, true);
  }
  function m() {
    a.gear < r && p(a.gear + 1);
  }
  function A() {
    a.gear > -1 && p(a.gear - 1);
  }
  function g(b, T) {
    const v = T.forwardSpeed;
    let _ = T.throttle, S = T.brake;
    if (a.automatic && !a.shifting && (a.gear >= 1 && v < 0.35 && S > 0.1 && _ < 0.05 ? (a.reverseTimer += b, a.reverseTimer > 0.3 && (p(-1), a.reverseTimer = 0)) : a.gear === -1 && v > -0.6 && _ > 0.1 && S < 0.05 ? (a.reverseTimer += b, a.reverseTimer > 0.18 && (p(1), a.reverseTimer = 0)) : a.reverseTimer = 0), a.gear === -1 || a.shifting && a.shiftTarget === -1) {
      const E = _;
      _ = S, S = E;
    }
    a.shifting && (a.shiftTimer -= b, a.shiftTimer <= t.shiftTime * 0.5 && a.gear !== a.shiftTarget && (a.gear = a.shiftTarget), a.shiftTimer <= 0 && (a.shifting = false));
    const M = l(a.gear);
    if (a.automatic && !a.shifting && a.gear >= 1) {
      const E = Math.abs(v) / T.wheelRadius * Math.abs(M) * Cf, R = Math.min(c(), E * 1.06 + 200), I = _ < 0.05, B = I ? t.upshiftRpm : t.upshiftRpmLight + (t.upshiftRpm - t.upshiftRpmLight) * Oa(_ * 1.25, 0, 1), k = I ? t.coastDownshiftRpm ?? t.downshiftRpm : t.downshiftRpm + (t.downshiftRpmKick - t.downshiftRpm) * Oa((_ - 0.6) / 0.4, 0, 1);
      if (R > B && a.gear < r && v > 1) p(a.gear + 1);
      else if (a.gear > 1) {
        const N = E * (l(a.gear - 1) / M);
        c() < k && N < t.upshiftRpm * 0.93 && p(a.gear - 1);
      }
    }
    const C = l(a.gear);
    if (a.launching = false, a.shifting) {
      const E = 1 - a.shiftTimer / t.shiftTime;
      a.clutchTarget = E < 0.5 ? 0 : Oa((E - 0.5) * 2.4, 0, 1);
    } else if (C === 0) a.clutchTarget = 0;
    else if (a.locked) {
      const E = Math.abs(C * T.drivenOmega) * Cf;
      _ < 0.05 && E < e.idleRpm * 1.3 ? (a.locked = false, a.clutchTarget = 0) : a.clutchTarget = 1;
    } else {
      const E = Math.abs(C * T.drivenOmega) * Cf;
      if (_ > 0.02) {
        const R = c(), I = Oa((R - e.idleRpm) / ((a.launchRpm || n.launchRpm) - e.idleRpm), 0, 1);
        a.clutchTarget = Math.max(I * I, a.clutchTarget, 0.06), a.launching = true;
      } else a.clutchTarget = E > e.idleRpm * 1.15 ? 1 : 0;
    }
    return a.throttle = _, { throttle: _, brake: S };
  }
  function x(b, T, v, _, S) {
    const M = a.clutchTarget > a.clutch ? 9 : 30;
    a.clutch += Oa(a.clutchTarget - a.clutch, -M * b, M * b);
    const C = c();
    let E = a.throttle;
    if (a.revTarget > 0) E = Math.min(E, Oa((a.revTarget + 150 - C) / 400, 0, 1));
    else if (a.launching && !a.locked) {
      const ne = Math.abs(l(a.gear) * (T.omega + v.omega) * 0.5) * Cf, F = n.launchLockRpm ?? n.launchRpm + 900, $ = a.launchRpm || n.launchRpm, re = ne + $ * Math.max(0, 1 - ne / F);
      E = Math.min(E, Oa((re + 200 - C) / 600, 0, 1));
    }
    let R = -1;
    if (a.shifting && a.clutch < 0.05) {
      const ne = l(a.shiftTarget) * (T.omega + v.omega) * 0.5;
      a.shiftTarget > 0 && Math.abs(ne) * Cf > C ? R = Math.abs(ne) : E = 0;
    }
    C > e.limiterRpm && (a.limiterTimer = e.limiterCut), a.limiterTimer > 0 && (a.limiterTimer -= b, E = 0), C < e.idleRpm && !a.locked && (E = Math.max(E, Oa((e.idleRpm - C) / 250, 0, 0.45))), a.throttleEffective = E;
    let I = h(E);
    const B = Oa(I / Math.max(u(C), 1), -1, 1);
    a.locked && I > a.torqueLimit && (I = Math.max(a.torqueLimit, 0), a.throttleEffective = I / Math.max(u(C), 1)), a.engineTorque = I, a.load = Oa(I / Math.max(u(C), 1), -1, 1), a.soundLoad = a.load + (B - a.load) * 0.75;
    const k = l(a.gear), N = e.inertia, L = t.efficiency, z = T.effInertia ?? T.inertia, U = v.effInertia ?? v.inertia;
    if (k === 0 || a.clutch <= 1e-3) {
      a.locked = false;
      let ne = I / N;
      R > 0 && (ne += (R - a.engineOmega) * 40), a.revTarget > 0 && a.engineOmega > a.revTarget * NE && (ne += (a.revTarget * NE - a.engineOmega) * 10), a.engineOmega = Math.max(a.engineOmega + ne * b, o * 0.6);
      const F = f(T.omega - v.omega, 0);
      T.omega += (_ - F * 0.5) / z * b, v.omega += (S + F * 0.5) / U * b;
      return;
    }
    const Q = (T.omega + v.omega) * 0.5, G = a.engineOmega - k * Q;
    if (a.locked && (a.clutchTarget < 0.999 || a.engineOmega < o * 0.92) && (a.locked = false), a.locked) {
      const ne = N * k * k, F = I * k * L, $ = f(T.omega - v.omega, F), re = F * 0.5 - $ * 0.5 + _, Z = F * 0.5 + $ * 0.5 + S, q = z + ne * 0.25, X = U + ne * 0.25, oe = ne * 0.25, se = q * X - oe * oe;
      T.omega += (X * re - oe * Z) / se * b, v.omega += (q * Z - oe * re) / se * b, a.engineOmega = k * (T.omega + v.omega) * 0.5, a.engineOmega < 0 && (a.engineOmega = 0);
      return;
    }
    let j = n.maxTorque * a.clutch * Math.tanh(G / n.slipReference);
    j > a.torqueLimit && (j = Math.max(a.torqueLimit, 0)), a.launching ? (j = Math.min(j, a.launchTorque + n.launchTorqueRate * b), a.launchTorque = Math.max(j, 0)) : a.launchTorque = 0;
    let O = (I - j) / N;
    R > 0 && (O += (R - a.engineOmega) * 40), a.engineOmega = Math.max(a.engineOmega + O * b, o * 0.6);
    const P = j * k * L, D = f(T.omega - v.omega, P);
    T.omega += (P * 0.5 - D * 0.5 + _) / z * b, v.omega += (P * 0.5 + D * 0.5 + S) / U * b;
    const V = a.engineOmega - k * (T.omega + v.omega) * 0.5, H = a.launching ? 8 : 2;
    a.clutch >= 0.999 && a.clutchTarget >= 0.999 && (Math.sign(V) !== Math.sign(G) || Math.abs(V) < H) && (a.locked = true, a.engineOmega = Math.max(k * (T.omega + v.omega) * 0.5, 0));
  }
  function w(b) {
    if (!a.locked) return b;
    const T = l(a.gear);
    return b + e.inertia * T * T * 0.25;
  }
  function y() {
    a.gear = 1, a.engineOmega = o, a.clutch = 0, a.clutchTarget = 0, a.locked = false, a.shifting = false, a.shiftTimer = 0, a.limiterTimer = 0, a.torqueLimit = 1 / 0, a.launching = false, a.launchTorque = 0, a.revTarget = 0, a.launchRpm = 0, a.reverseTimer = 0;
  }
  return { state: a, gearRatio: l, engineRpm: c, fullTorque: u, update: g, step: x, shiftUp: m, shiftDown: A, requestShift: p, drivenInertia: w, reset: y, maxGear: r };
}
const Wwe = 100 / 3.6;
function $we(i, e, t) {
  return i < e ? e : i > t ? t : i;
}
function Kwe(i) {
  const e = { phase: "off", needle: 0, grade: "", count: 0, time: 0, t100: NaN, revTarget: 0, launchRpm: 0, push: 0, forceNitro: false, blockNitro: false, muteHandbrake: false };
  let t = 1, n = -1;
  function s(l) {
    const [c, u] = i.zone;
    return l >= c && l <= u ? "rocket" : l >= c - i.goodMargin && l <= u + i.goodMargin ? "good" : l < c ? "bog" : "spin";
  }
  function o(l) {
    e.grade = s(e.needle), e.phase = "launch", e.time = 0, e.t100 = NaN, e.count += 1, e.muteHandbrake = l.handbrake > 0.1, n = 0;
  }
  function r(l, c) {
    e.muteHandbrake && c.handbrake < 0.1 && (e.muteHandbrake = false);
    const u = Math.abs(c.speed) < i.armSpeed && c.gear >= 1 && c.wheelsOnGround >= 3 && c.brake < 0.1, d = c.throttle > 0.5 && c.handbrake > 0.5 && !e.muteHandbrake;
    switch (e.phase) {
      case "off":
      case "blocked":
        e.phase = u && d ? c.nitroCharge >= i.minCharge ? "armed" : "blocked" : "off";
        break;
      case "armed":
        !u || !d ? e.phase = "off" : c.nitro > 0.5 && (e.phase = "timing", e.needle = 0, t = 1);
        break;
      case "timing":
        c.throttle <= 0.5 || c.brake > 0.1 || c.gear < 1 || c.wheelsOnGround < 3 ? e.phase = "off" : c.nitro < 0.5 || c.handbrake < 0.5 ? o(c) : (e.needle += t * l / i.sweep, e.needle >= 1 ? (e.needle = 2 - e.needle, t = -1) : e.needle <= 0 && (e.needle = -e.needle, t = 1));
        break;
      case "launch": {
        e.time += l;
        const p = e.grade === "bog" || e.grade === "spin";
        (e.time > (p ? i.missLockout : i.maxTime) || c.speed > i.endSpeed || c.brake > 0.1 || c.throttle < 0.3) && (e.phase = "off");
        break;
      }
    }
    n >= 0 && (n += l, c.speed >= Wwe ? (e.t100 = n, n = -1) : (c.brake > 0.1 || n > 12) && (n = -1));
    const h = e.phase, f = h === "launch" && (e.grade === "rocket" || e.grade === "good");
    e.revTarget = h === "armed" ? i.armedRpm : h === "timing" ? i.revLow + (i.revHigh - i.revLow) * e.needle : 0, e.launchRpm = f ? i.launchRpm : h === "launch" && e.grade === "spin" ? i.revHigh : 0, e.forceNitro = f, e.blockNitro = h === "blocked" || h === "armed" || h === "timing" || h === "launch" && !f, e.push = f ? i.accel * (e.grade === "rocket" ? 1 : i.goodScale) * $we((i.pushSpeed - c.speed) / 10, 0, 1) : 0;
  }
  function a() {
    e.phase = "off", e.needle = 0, e.revTarget = 0, e.launchRpm = 0, e.push = 0, e.forceNitro = false, e.blockNitro = false, e.muteHandbrake = false, n = -1;
  }
  return { state: e, update: r, reset: a };
}
const pw = 4, jwe = 1, mw = 2.5, Y4 = 6, tu = 9.81, Ywe = 0.4, Xwe = 1, Jwe = 120, Zwe = 1.5;
function as(i, e, t) {
  return i < e ? e : i > t ? t : i;
}
function gw(i, e, t, n, s) {
  const o = i.w * e + i.y * n - i.z * t, r = i.w * t + i.z * e - i.x * n, a = i.w * n + i.x * t - i.y * e, l = -i.x * e - i.y * t - i.z * n;
  return s.x = o * i.w + l * -i.x + r * -i.z - a * -i.y, s.y = r * i.w + l * -i.y + a * -i.x - o * -i.z, s.z = a * i.w + l * -i.z + o * -i.y - r * -i.x, s;
}
const Xs = (i, e) => i.x * e.x + i.y * e.y + i.z * e.z;
function e_e(i, e, t) {
  const n = i.y * e.z - i.z * e.y, s = i.z * e.x - i.x * e.z, o = i.x * e.y - i.y * e.x;
  return t.x = n, t.y = s, t.z = o, t;
}
function t_e(i) {
  const e = Math.hypot(i.x, i.y, i.z) || 1;
  return i.x /= e, i.y /= e, i.z /= e, i;
}
const Ro = (i = 0, e = 0, t = 0) => ({ x: i, y: e, z: t });
function terminalDrive(config, forward, throttle, dragAcceleration) {
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const max = config.terminalKph / 3.6;
  if (!config.m3Powertrain || forward < 45 || throttle <= 0) return 0;
  const fraction = clamp((forward - 45) / 12);
  return fraction * fraction * (3 - 2 * fraction) * throttle * (dragAcceleration + 0.24 + Math.min(2.1, Math.max(0, max - forward) * 0.21));
}
export function createVehicle({ RAPIER: i, physics: e, config: t, rig: n, spawn: s }) {
  var xe;
  const o = e.world, r = t.mass, a = t.centerOfMass, l = i.RigidBodyDesc.dynamic().setTranslation(s.position[0], s.position[1], s.position[2]).setRotation($(s.yaw)).setAdditionalMassProperties(r, { x: a[0], y: a[1], z: a[2] }, { x: t.inertia[0], y: t.inertia[1], z: t.inertia[2] }, { x: 0, y: 0, z: 0, w: 1 }).setCanSleep(false).setAngularDamping(0.02).setCcdEnabled(true), c = o.createRigidBody(l), u = [];
  for (const ye of t.chassisColliders) {
    const Te = i.ColliderDesc.roundCuboid(ye.half[0] - ye.radius, ye.half[1] - ye.radius, ye.half[2] - ye.radius, ye.radius).setTranslation(ye.offset[0], ye.offset[1], ye.offset[2]).setDensity(0).setFriction(t.chassisFriction).setRestitution(t.chassisRestitution).setActiveEvents(i.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(1500);
    u.push(o.createCollider(Te, c));
  }
  const d = n.wheelbase, h = n.wheels.find((ye) => ye.front).position[2], f = n.wheels.find((ye) => !ye.front).position[2], p = (a[2] - f) / (h - f), m = n.wheels.map((ye, Te) => {
    const ue = ye.front ? "front" : "rear", ce = t.suspension[ue], pe = t.tires[ue], De = ye.front ? p : 1 - p, Qe = r * tu * De / 2;
    return { id: ye.id, index: Te, front: ye.front, left: ye.left, driven: !ye.front, radius: ye.radius, width: ye.width, hub: ye.position, hardpoint: [ye.position[0], ye.position[1] + ce.travelUp, ye.position[2]], travel: ce.travelUp + ce.travelDown, susp: ce, tire: qwe(pe), inertia: pe.inertia, staticLoad: Qe, omega: 0, spin: 0, steer: 0, contact: false, suspensionLength: ce.travelUp, compression: ce.travelDown, compressionVelocity: 0, Fz: Qe, fx: 0, fy: 0, kappa: 0, tanAlpha: 0, gainX: 0, kOmega: 0, effInertia: pe.inertia, omegaBefore: 0, tau: 0, slipRatio: 0, slipAngle: 0, slipCombined: 0, vLong: 0, vLat: 0, grip: 1, surface: null, absFactor: 1, brakeTorque: 0, skid: 0, contactPoint: Ro(), contactNormal: Ro(0, 1, 0), hubWorld: Ro(), fwd: Ro(), lat: Ro(), fxAcc: 0, fyAcc: 0, subFx: 0, subFy: 0 };
  }), A = m.filter((ye) => ye.driven), g = A.find((ye) => ye.left), x = A.find((ye) => !ye.left), w = Hwe(t), y = Ro(), b = { x: 0, y: 0, z: 0, w: 1 }, T = Ro(), v = Ro(), _ = Ro(), S = Ro(), M = Ro(), C = Ro(), E = Ro(), R = Ro(), I = Ro(), B = { fx: 0, fy: 0, s: 0, mu: 0 }, k = { fx: 0, fy: 0, s: 0, mu: 0 }, N = new i.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }), L = { speed: 0, speedKmh: 0, travelKmh: 0, rpm: 0, gear: 1, throttle: 0, brake: 0, steer: 0, lateralG: 0, longitudinalG: 0, yawRate: 0, slipAngleBody: 0, wheelsOnGround: 0, load: 0, soundLoad: 0, shifting: false, tcsActive: false, absActive: false, escActive: false, nitro: 0, nitroCharge: 1, launch: "off", launchNeedle: 0, launchGrade: "", launchCount: 0, launchT100: NaN, drifting: false, driftAngle: 0, driftDir: 0, turnTarget: 0 };
  let z = Ro(), U = 0, Q = 0, G = 0;
  const j = 0.55, O = 1.5, P = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, assistLevel: 1 };
  let D = 0, V = 1, H = false;
  const chargeTank = /* @__PURE__ */ (function createNitroTank(stations) {
    let occupied = -1;
    return function update(reserve, dt, config, burning, input, telemetry, forwardMps, position) {
      const grounded = telemetry.wheelsOnGround >= 2;
      let inside = -1;
      for (let i2 = 0; i2 < stations.length; i2++) {
        const point = stations[i2], dx = position.x - point.x, dz = position.z - point.z;
        if (dx * dx + dz * dz <= point.radius * point.radius && Math.abs(position.y - point.y) <= 3) {
          inside = i2;
          break;
        }
      }
      if (inside !== occupied && (inside === -1 || grounded)) {
        occupied = inside;
        if (inside !== -1) return 1;
      }
      if (burning) return Math.max(0, reserve - config.drain * dt);
      if (!grounded || input.nitro > 0.5 || input.brake > 0.1 || dt <= 0) return reserve;
      const speedKmh = forwardMps * 3.6;
      const acceleration = (forwardMps - telemetry.speed) / dt;
      const throttle = input.throttle;
      const driftAngle = Math.abs(telemetry.driftAngle);
      const drift = telemetry.drifting && driftAngle >= 0.1 && driftAngle <= 0.95 && speedKmh >= 30;
      const accelerating = throttle > 0.2 && acceleration > 0.35 && forwardMps > 0;
      const cruising = Math.min(1, Math.max(0, (speedKmh - 90) / 75));
      const rate = Math.max(drift ? 1.4 : 0, accelerating ? throttle * 0.85 : 0, cruising * 0.7);
      return Math.min(1, reserve + config.recharge * rate * dt);
    };
  })([]);
  const ne = (xe = t.arcade) != null && xe.launch ? Kwe(t.arcade.launch) : null, F = { active: false, dir: 0, time: 0, closed: 0, flipTimer: 0, tireScale: 1 };
  function $(ye) {
    return { x: 0, y: Math.sin(ye / 2), z: 0, w: Math.cos(ye / 2) };
  }
  function re() {
    const ye = c.translation();
    y.x = ye.x, y.y = ye.y, y.z = ye.z;
    const Te = c.rotation();
    b.x = Te.x, b.y = Te.y, b.z = Te.z, b.w = Te.w;
    const ue = c.linvel();
    T.x = ue.x, T.y = ue.y, T.z = ue.z, gw(b, 1, 0, 0, v), gw(b, 0, 1, 0, _), gw(b, 0, 0, 1, S);
  }
  function Z(ye, Te, ue, ce) {
    return gw(b, ye, Te, ue, ce), ce.x += y.x, ce.y += y.y, ce.z += y.z, ce;
  }
  function q(ye) {
    const Te = t.steering, ue = Xs(T, S), ce = Math.abs(ue);
    let pe = Te.maxAngle;
    if (P.assistLevel > 0 && t.assists.steerLimit && ce > 1) {
      const Re = Te.assistUndersteerSpeed ?? 1 / 0, ke = Te.assistLateralG * tu * d / (ce * ce) * (1 + (ce / Re) ** 2), Ze = Te.assistFastFrom ?? 20, lt = as((ce - Ze) / ((Te.assistFastSpeed ?? 55) - Ze), 0, 1), ft = Te.assistSlipAllowance + ((Te.assistSlipAllowanceFast ?? Te.assistSlipAllowance) - Te.assistSlipAllowance) * lt;
      pe = Math.min(pe, ke + ft);
    }
    let De = P.steer * pe;
    if (F.active) De = as(-L.driftAngle * 0.85 + P.steer * Te.maxAngle * 0.2, -Te.maxAngle, Te.maxAngle);
    else if (P.assistLevel > 0 && t.assists.countersteer > 0 && ce > 2) {
      const Re = c.velocityAtPoint(Z(0, 0.3, h, R)), ke = Xs(Re, S), Ze = Xs(Re, v), lt = Math.atan2(Ze, Math.max(Math.abs(ke), 0.5)), ft = c.velocityAtPoint(Z(0, 0.3, f, R)), Xe = Math.atan2(Xs(ft, v), Math.max(Math.abs(Xs(ft, S)), 0.5)), He = as((Math.abs(Xe) - 0.06) / 0.18, 0, 1);
      De += lt * t.assists.countersteer * He * P.assistLevel;
    }
    De = as(De, -Te.maxAngle, Te.maxAngle);
    const Qe = Math.abs(m[0].hub[0]);
    for (const Re of m) {
      if (!Re.front) {
        Re.steer = 0;
        continue;
      }
      if (Math.abs(De) < 1e-4) {
        Re.steer = De;
        continue;
      }
      const ke = d / Math.tan(Math.abs(De)), Ze = De > 0 === Re.left, lt = Math.atan(d / (ke + (Ze ? -Qe : Qe))), ft = Math.abs(De) + (lt - Math.abs(De)) * Te.ackermann;
      Re.steer = Math.sign(De) * ft;
    }
    L.steer = De;
  }
  function X() {
    let ye = 0;
    for (const Te of m) {
      const ue = Z(Te.hardpoint[0], Te.hardpoint[1], Te.hardpoint[2], M);
      N.origin.x = ue.x, N.origin.y = ue.y, N.origin.z = ue.z, N.dir.x = -_.x, N.dir.y = -_.y, N.dir.z = -_.z;
      const ce = Te.travel + Te.radius, pe = o.castRayAndGetNormal(N, ce, true, i.QueryFilterFlags.EXCLUDE_DYNAMIC, e.suspensionRayGroups, void 0, c), De = Te.compression;
      if (pe) {
        const Qe = pe.timeOfImpact;
        Te.contact = true, Te.suspensionLength = as(Qe - Te.radius, 0, Te.travel), Te.compression = Te.travel - Te.suspensionLength, Te.contactPoint.x = ue.x + N.dir.x * Qe, Te.contactPoint.y = ue.y + N.dir.y * Qe, Te.contactPoint.z = ue.z + N.dir.z * Qe, Te.contactNormal.x = pe.normal.x, Te.contactNormal.y = pe.normal.y, Te.contactNormal.z = pe.normal.z;
        const Re = e.getSurface(pe.collider);
        Te.surface = Re, Te.grip = Re.grip * t.weatherGrip;
        const ke = c.velocityAtPoint(Te.contactPoint);
        Te.compressionVelocity = -(ke.x * pe.normal.x + ke.y * pe.normal.y + ke.z * pe.normal.z), ye += 1;
      } else Te.contact = false, Te.suspensionLength = Te.travel, Te.compression = 0, Te.compressionVelocity = 0, Te.surface = null, Te.grip = 0;
      Te.hubWorld.x = ue.x + N.dir.x * Te.suspensionLength, Te.hubWorld.y = ue.y + N.dir.y * Te.suspensionLength, Te.hubWorld.z = ue.z + N.dir.z * Te.suspensionLength, Te.prevCompression = De;
    }
    return ye;
  }
  function oe() {
    for (const ye of m) {
      if (!ye.contact) {
        ye.Fz = 0;
        continue;
      }
      const Te = ye.susp, ue = Te.travelDown;
      let ce = ye.staticLoad + Te.spring * (ye.compression - ue);
      ce = Math.max(ce, 0);
      const pe = ye.compressionVelocity;
      ce += pe > 0 ? Te.bumpDamping * pe : Te.reboundDamping * pe;
      const De = ye.travel - Te.bumpStop;
      ye.compression > De && (ce += Te.bumpStopRate * (ye.compression - De)), ye.Fz = ce;
    }
    for (const ye of ["front", "rear"]) {
      const Te = m.filter((Qe) => ye === "front" === Qe.front), [ue, ce] = Te;
      if (!ue.contact || !ce.contact) continue;
      const De = t.suspension[ye].antiRoll * (ue.compression - ce.compression);
      ue.Fz += De, ce.Fz -= De;
    }
    for (const ye of m) ye.Fz < 0 && (ye.Fz = 0);
  }
  function se() {
    for (const ye of m) {
      if (!ye.contact) continue;
      const Te = Math.cos(ye.steer), ue = Math.sin(ye.steer);
      ye.fwd.x = S.x * Te + v.x * ue, ye.fwd.y = S.y * Te + v.y * ue, ye.fwd.z = S.z * Te + v.z * ue;
      const ce = ye.contactNormal, pe = Xs(ye.fwd, ce);
      ye.fwd.x -= ce.x * pe, ye.fwd.y -= ce.y * pe, ye.fwd.z -= ce.z * pe, t_e(ye.fwd), e_e(ce, ye.fwd, ye.lat);
      const De = c.velocityAtPoint(ye.contactPoint);
      ye.vLong = Xs(De, ye.fwd), ye.vLat = Xs(De, ye.lat);
    }
  }
  function ie(ye, Te) {
    var Qe;
    const ue = ye / pw, ce = t.brakes, pe = t.assists.abs;
    let De = false;
    for (const Re of m) {
      Re.fxAcc = 0, Re.fyAcc = 0;
      const ke = Re.front ? ce.frontBias : 1 - ce.frontBias, Ze = Re.front ? 1 : he;
      Re.brakeTorque = Te.brake * ce.maxTorque * ke * 0.5 * Ze + (Re.escTorque ?? 0), Re.handbrakeTorque = !Re.front && !F.active ? P.handbrake * ce.handbrakeTorque * J : 0;
    }
    for (let Re = 0; Re < pw; Re++) {
      for (const ke of m) {
        const Ze = ke.tire;
        if (!ke.contact || ke.Fz <= 0) {
          const Ke = Math.exp(-30 * ue);
          ke.kappa *= Ke, ke.tanAlpha *= Ke, ke.subFx = 0, ke.subFy = 0, ke.kOmega = 0, ke.tau = 0;
          continue;
        }
        const lt = Math.max(Math.abs(ke.vLong), jwe), ft = as(1 - ke.slipCombined * ke.slipCombined, 0.06, 1), Xe = lt / (Ze.relaxationLongitudinal * ft), He = lt / (Ze.relaxationLateral * ft), Ct = Math.exp(-Xe * ue), dt = Math.exp(-He * ue);
        ke.gainX = (1 - Ct) / lt;
        const gt = (ke.omega * ke.radius - ke.vLong) / lt, _t = -ke.vLat / lt;
        ke.kappa = as(gt + (ke.kappa - gt) * Ct, -mw, mw), ke.tanAlpha = as(_t + (ke.tanAlpha - _t) * dt, -Y4, Y4);
        const Nt = ke.tanAlpha * F.tireScale;
        kE(Ze, ke.Fz, ke.kappa, Nt, ke.grip, B);
        const Ut = B.fx, Fe = 4e-3;
        kE(Ze, ke.Fz, ke.kappa + Fe, Nt, ke.grip, k);
        const Ie = Math.max((k.fx - Ut) / Fe, 0);
        ke.kOmega = Ie * ke.gainX * ke.radius;
        const Je = Ze.rollingResistance * (((Qe = ke.surface) == null ? void 0 : Qe.offroadDrag) ?? 1) * ke.Fz * ke.radius * Math.tanh(ke.omega * 2);
        ke.tau = -Ut * ke.radius - Je, ke.effInertia = ke.inertia + ue * ke.radius * ke.kOmega;
      }
      for (const ke of m) ke.omegaBefore = ke.omega;
      w.step(ue, g, x, g.tau, x.tau);
      for (const ke of m) ke.driven || (ke.omega += ke.tau / (ke.effInertia ?? ke.inertia) * ue);
      for (const ke of m) {
        let Ze = ke.brakeTorque;
        if (pe && Ze > 0 && ke.contact) {
          const He = -ke.tire.peakSlipRatio * 1.1;
          ke.kappa < He && Math.abs(ke.vLong) > 2 ? (ke.absFactor = Math.max(0.15, ke.absFactor - 22 * ue), De = true) : ke.absFactor = Math.min(1, ke.absFactor + 9 * ue), Ze *= ke.absFactor;
        } else ke.absFactor = 1;
        if (Ze += ke.handbrakeTorque, Ze <= 0) continue;
        const lt = ke.effInertia ?? ke.inertia, ft = ke.driven ? w.drivenInertia(lt) : lt, Xe = Ze * ue / ft;
        Math.abs(ke.omega) <= Xe ? ke.omega = 0 : ke.omega -= Math.sign(ke.omega) * Xe;
      }
      for (const ke of m) {
        if (!ke.contact || ke.Fz <= 0) continue;
        ke.kappa = as(ke.kappa + (ke.omega - ke.omegaBefore) * ke.radius * ke.gainX, -mw, mw), kE(ke.tire, ke.Fz, ke.kappa, ke.tanAlpha * F.tireScale, ke.grip, B);
        let Ze = B.fx, lt = B.fy * F.tireScale;
        ke.slipCombined = B.s;
        const ft = as(1 - Math.abs(ke.vLong) / 5, 0, 1);
        ft > 0 && (lt -= 2.2 * ke.Fz * ke.vLat * ft, ke.omega === 0 && (Ze -= 1.5 * ke.Fz * ke.vLong * ft));
        const Xe = B.mu * ke.Fz * 1.05, He = Math.hypot(Ze, lt);
        He > Xe && He > 0 && (Ze *= Xe / He, lt *= Xe / He), ke.subFx = Ze, ke.subFy = lt;
      }
      for (const ke of m) ke.fxAcc += ke.subFx, ke.fyAcc += ke.subFy;
    }
    for (const Re of m) {
      Re.fx = Re.fxAcc / pw, Re.fy = Re.fyAcc / pw, Re.slipRatio = Re.kappa, Re.slipAngle = Math.atan(Re.tanAlpha), Re.spin += Re.omega * ye;
      const ke = Math.hypot(Re.omega * Re.radius - Re.vLong, Re.vLat);
      Re.skid = Re.contact ? as((ke - 1.5) / 6, 0, 1) * as(Re.Fz / Re.staticLoad, 0, 1.5) : 0;
    }
    L.absActive = De;
  }
  let ee = 1, le = 0, J = 1, he = 1;
  function te(ye) {
    var _t;
    for (const Nt of m) Nt.escTorque = 0;
    L.escActive = false, J = 1, he = 1;
    const Te = t.assists.esc;
    if (!Te || P.assistLevel <= 0 || F.active || F.tireScale < 0.95) return;
    let ue = t.assists.escDeadband ?? 0.14;
    P.handbrake > 0.1 && (le = t.assists.escHandbrakeHold ?? 0.3);
    const ce = le > 0 || P.handbrake > 0.1;
    ce && (ue = t.assists.escHandbrakeAllowance ?? 0.9, le -= ye);
    const pe = Math.abs(Xs(T, S));
    if (pe < 5) return;
    const De = (t.assists.escDeadbandSpeed ?? 20) / pe;
    ue *= ce ? as(De, t.assists.escHandbrakeAllowanceMin ?? 1, 1) : as(De, t.assists.escDeadbandMin ?? 1, 1);
    const Qe = c.angvel(), Re = Qe.x * _.x + Qe.y * _.y + Qe.z * _.z, ke = L.steer, Ze = t.assists.escCharSpeed ?? 24;
    let lt = pe * Math.tan(ke) / d / (1 + (pe / Ze) ** 2);
    const ft = 0.9 * t.tires.rear.mu * (t.weatherGrip ?? 1) * tu / pe;
    lt = as(lt, -ft, ft), (_t = t.arcade) != null && _t.turn && Math.abs(L.turnTarget) > Math.abs(lt) && (lt = L.turnTarget);
    let He = Math.sign(Re) === Math.sign(lt) && Math.abs(lt) > 0.02 ? Math.abs(Re) - Math.abs(lt) : Math.abs(Re);
    const Ct = t.assists.escSlipLimit ?? 0;
    if (Ct > 0 && !ce && pe > 12) {
      const Nt = Math.atan2(Xs(T, v), pe);
      Nt * Re < 0 && (He += Math.max(0, Math.abs(Nt) - Ct) * (t.assists.escSlipGain ?? 2.5));
    }
    if (P.brake > 0.05 && !ce && (he = 1 - as((He - ue * 0.5) / 0.3, 0, 0.75) * Te), P.handbrake > 0.1 && (J = 1 - as((He - ue * 0.35) / 0.45, 0, 0.9) * Te), He <= ue) return;
    const dt = Math.min(t.brakes.escMaxTorque ?? 2400, (He - ue) * 4500 * Te), gt = Re < 0;
    for (const Nt of m) Nt.front && Nt.left === gt && (Nt.escTorque = dt);
    L.escActive = true;
  }
  function Ae(ye) {
    const Te = w.state, ue = Math.abs(w.gearRatio(Te.gear));
    if (!t.assists.tcs || ue === 0 || F.active) {
      Te.torqueLimit = 1 / 0, L.tcsActive = false;
      return;
    }
    let ce = 0, pe = 0;
    for (const Ze of A) {
      if (!Ze.contact) continue;
      const lt = Ze.tire, ft = as(1 - lt.loadSensitivity * (Ze.Fz - lt.nominalLoad) / lt.nominalLoad, 0.65, 1.25), Xe = lt.mu * Ze.grip * ft * Ze.Fz, He = as(Math.abs(Ze.fy) / Math.max(Xe, 1), 0, 0.98);
      ce += Xe * Math.sqrt(1 - He * He) * lt.longitudinalGrip * Ze.radius;
      const Ct = (Ze.omega * Ze.radius - Ze.vLong) / Math.max(Math.abs(Ze.vLong), 4);
      pe = Math.max(pe, Ct * Math.sign(Ze.omega || 1));
    }
    const De = g.tire.peakSlipRatio * 1.15, Qe = Te.throttle * w.fullTorque(w.engineRpm()), Re = Qe >= Te.torqueLimit * 0.98;
    pe > De ? ee = Math.max(0.5, ee - (pe - De) * 10 * ye) : pe < De * 0.7 && Re ? ee = Math.min(1.03, ee + 1.2 * ye) : Re || (ee += (1 - ee) * Math.min(1, 2 * ye));
    const ke = ce * 0.96 * ee / (ue * t.gearbox.efficiency);
    Te.torqueLimit = ke, L.tcsActive = Qe > ke * 1.02 || ee < 0.97;
  }
  function Me(ye, Te) {
    c.resetForces(false), c.resetTorques(false);
    for (const Re of m) {
      if (!Re.contact) continue;
      E.x = _.x * Re.Fz, E.y = _.y * Re.Fz, E.z = _.z * Re.Fz, c.addForceAtPoint(E, Re.contactPoint, false);
      const ke = Re.susp.rollCenter;
      R.x = Re.contactPoint.x + _.x * ke, R.y = Re.contactPoint.y + _.y * ke, R.z = Re.contactPoint.z + _.z * ke, E.x = Re.fwd.x * Re.fx + Re.lat.x * Re.fy, E.y = Re.fwd.y * Re.fx + Re.lat.y * Re.fy, E.z = Re.fwd.z * Re.fx + Re.lat.z * Re.fy, c.addForceAtPoint(E, R, false);
    }
    const ue = t.aero, ce = Math.hypot(T.x, T.y, T.z);
    if (ce > 0.1) {
      const Re = 0.5 * ue.airDensity, ke = Re * ue.dragArea * (1 - j * G) * ce;
      E.x = -T.x * ke, E.y = -T.y * ke, E.z = -T.z * ke, Z(a[0], a[1], a[2], R), c.addForceAtPoint(E, R, false);
      const Ze = Xs(T, S), lt = Re * Ze * Ze;
      for (const [ft, Xe] of [[ue.downforceFront, h], [ue.downforceRear, f]]) {
        const He = lt * ft;
        E.x = -_.x * He, E.y = -_.y * He, E.z = -_.z * He, Z(0, a[1], Xe, R), c.addForceAtPoint(E, R, false);
      }
    }
    const pe = t.arcade, De = Math.hypot(T.x, T.z);
    let Qe = Te >= 2 ? (ne == null ? void 0 : ne.state.push) ?? 0 : 0;
    if (H && (pe != null && pe.nitro)) {
      const Re = pe.nitro;
      Qe += Re.accel * as((Re.maxSpeed - Math.max(0, Xs(T, S))) / 15, 0, 1);
    }
    if (pe != null && pe.forward && w.state.gear >= 1 && Te >= 2) {
      const Re = pe.forward;
      Qe += Re.accel * ye.throttle * as(1 - Xs(T, S) / Re.maxSpeed, 0, 1);
    }
    if (pe != null && pe.reverse && w.state.gear === -1 && Te >= 2) {
      const Re = pe.reverse;
      Qe -= Re.accel * ye.throttle * as((Re.maxSpeed + Xs(T, S)) / 5, 0, 1);
    }
    if (pe?.terminalKph && Te >= 2 && w.state.gear > 0) {
      const speed = Xs(T, S), limit = pe.m3Powertrain ? pe.terminalKph / 3.6 : Math.min(345, Math.max(pe.terminalKph, pe.forward.maxSpeed * 3.6 + 40)) / 3.6;
      const drag = 0.5 * ue.airDensity * ue.dragArea * speed * speed / r;
      Qe += terminalDrive(pe, speed, ye.throttle, drag);
      if (speed > limit && ye.throttle > 0.05) {
        const norm = Math.hypot(S.x, S.z) || 1, excess = r * (speed - limit);
        c.applyImpulse({ x: -S.x * excess / norm, y: 0, z: -S.z * excess / norm }, true);
      }
    }
    if (G > 0.01 && Te >= 2 && De > 8 && (Qe += O * G * ye.throttle), Qe !== 0) {
      const Re = Math.hypot(S.x, S.z) || 1, ke = r * Qe;
      E.x = S.x / Re * ke, E.y = 0, E.z = S.z / Re * ke, Z(a[0], a[1], a[2], R), c.addForceAtPoint(E, R, false);
    }
    if (pe && Te >= 2 && De > 0.3) {
      let Re = ye.brake * (pe.brakeAssist ?? 0);
      if (ye.throttle < 0.05 && ye.brake < 0.05 && (Re += pe.coastDrag ?? 0), Re > 0) {
        const ke = r * Re * as(De / 4, 0, 1) / De;
        E.x = -T.x * ke, E.y = 0, E.z = -T.z * ke, Z(a[0], a[1], a[2], R), c.addForceAtPoint(E, R, false);
      }
    }
    we(Te);
  }
  function ge() {
    return Math.atan2(-Xs(T, v), Math.max(Xs(T, S), 0.5));
  }
  function fe(ye, Te) {
    var Ze;
    const ue = (Ze = t.arcade) == null ? void 0 : Ze.drift;
    if (!ue) return;
    const ce = Xs(T, S), pe = Math.hypot(T.x, T.z), De = ge(), Qe = P.handbrake > 0.5;
    if (F.active) {
      F.time += ye, -P.steer * F.dir > 0.85 && P.throttle > 0.5 ? (F.flipTimer += ye, F.flipTimer >= ue.flipHold && (F.dir = -F.dir, F.flipTimer = 0, F.closed = 0, F.time = 0)) : F.flipTimer = 0;
      const lt = !Qe && F.time > ue.grace && Math.abs(De) < ue.exitAngle;
      F.closed = lt ? F.closed + ye : 0, (pe < ue.exitSpeed || ce <= 0 || Te < 2 || F.closed >= ue.exitHold) && (F.active = false, F.dir = 0);
    } else if (Qe && pe > ue.minSpeed && ce > 0 && Te >= 3 && (Math.abs(P.steer) > 0.15 || Math.abs(De) > 0.1)) {
      F.active = true, F.dir = Math.sign(Math.abs(P.steer) > 0.15 ? P.steer : De), F.time = 0, F.closed = 0, F.flipTimer = 0;
      const lt = c.angvel(), ft = F.dir * ue.kick;
      c.setAngvel({ x: lt.x + _.x * ft, y: lt.y + _.y * ft, z: lt.z + _.z * ft }, true);
    }
    const Re = F.active ? Math.max(Qe ? 1 : 0, Math.max(0, P.steer * F.dir)) : 0, ke = F.active ? ue.tireLateral + (1 - ue.tireLateral) * ue.settleGrip * (1 - Re) : 1;
    F.tireScale += (ke - F.tireScale) * Math.min(1, ye * (F.active ? 25 : 3 / ue.regain)), L.drifting = F.active, L.driftDir = F.dir, L.driftAngle = pe > 2 ? De : 0;
  }
  function we(ye) {
    const Te = t.arcade;
    if (L.turnTarget = 0, !Te || ye < 3) return;
    const ue = Xs(T, S), ce = Math.hypot(T.x, T.z), pe = t.inertia[1], De = Xs(c.angvel(), _);
    if (Z(a[0], a[1], a[2], R), F.active && Te.drift) {
      const He = Te.drift;
      if (ce < 1) return;
      const Ct = T.x / ce, dt = T.z / ce, gt = dt, _t = -Ct, Nt = Math.max(0, P.steer * F.dir), Ut = Math.max(0, -P.steer * F.dir), Fe = as(P.throttle, 0, 1), Ie = P.handbrake > 0.5, Je = Ie ? 1 : Nt, Ke = Ie ? 1 : Fe * Nt, nt = ((He.angleLift + (He.angle - He.angleLift) * Ke) * Je + (He.angleMax - He.angle) * Nt) * (1 - Ut) + (Ie ? He.handbrakeAngle : 0), Lt = He.lateralGLift + (He.lateralG - He.lateralGLift) * Fe, Ee = Lt + (He.lateralGMax - Lt) * Nt, Ve = He.lateralGMin + (Ee - He.lateralGMin) * Je * (1 - Ut), vt = F.dir * Ve * tu * as(ce / 10, 0, 1), wt = ge(), $t = He.drag * Math.abs(Math.sin(wt)) + (Ie ? He.handbrakeDrag : 0);
      E.x = (gt * vt - Ct * $t) * r, E.y = 0, E.z = (_t * vt - dt * $t) * r, c.addForceAtPoint(E, R, false);
      const At = as(He.yawP * (F.dir * nt - wt) + He.yawD * (vt / ce - De), -He.maxYawAccel, He.maxYawAccel);
      I.x = _.x * pe * At, I.y = _.y * pe * At, I.z = _.z * pe * At, c.addTorque(I, false);
      return;
    }
    const Qe = Te.drift ? as((F.tireScale - Te.drift.tireLateral) / (1 - Te.drift.tireLateral), 0, 1) : 1;
    if (Qe < 0.999 && ce > 2 && ue > 0) {
      const He = T.x / ce, Ct = T.z / ce;
      let dt = S.x - He * (S.x * He + S.z * Ct), gt = S.z - Ct * (S.x * He + S.z * Ct);
      const _t = Math.hypot(dt, gt);
      if (_t > 1e-4) {
        dt /= _t, gt /= _t;
        const Nt = Math.abs(ge()) / Te.drift.exitTurn * (1 - Qe);
        E.x = dt * Nt * ce * r, E.y = 0, E.z = gt * Nt * ce * r, c.addForceAtPoint(E, R, false);
      }
    }
    const Re = Te.turn;
    if (!Re || P.assistLevel <= 0 || ue <= 0) return;
    const ke = as((ue - Re.fromSpeed) / (Re.fullSpeed - Re.fromSpeed), 0, 1) * Qe * P.assistLevel;
    if (ke <= 0) return;
    const Ze = Math.min(ue * Math.tan(t.steering.maxAngle) / d, Re.lateralG * tu / ue), lt = P.steer * Ze;
    L.turnTarget = lt;
    const ft = as((lt - De) * Re.yawGain, -Re.maxYawAccel, Re.maxYawAccel) * ke;
    I.x = _.x * pe * ft, I.y = _.y * pe * ft, I.z = _.z * pe * ft, c.addTorque(I, false);
    const Xe = as(-Xs(T, v) * Re.grip, -Re.maxGripG * tu, Re.maxGripG * tu) * ke;
    E.x = v.x * Xe * r, E.y = 0, E.z = v.z * Xe * r, c.addForceAtPoint(E, R, false);
  }
  function ae(ye) {
    var dt, gt, _t, Nt;
    re();
    const Te = Xs(T, S), ue = ne != null && ne.state.forceNitro ? 1 : P.throttle;
    if (ne) {
      ne.update(ye, { speed: Te, throttle: ue, brake: P.brake, handbrake: D, nitro: P.nitro, nitroCharge: V, gear: w.state.gear, wheelsOnGround: L.wheelsOnGround });
      const Ut = ne.state;
      P.handbrake = Ut.muteHandbrake ? 0 : D, w.state.revTarget = Ut.revTarget, w.state.launchRpm = Ut.launchRpm, L.launch = Ut.phase, L.launchNeedle = Ut.needle, L.launchGrade = Ut.grade, L.launchCount = Ut.count, L.launchT100 = Ut.t100;
    }
    const ce = (g.omega + x.omega) * 0.5, pe = w.update(ye, { throttle: ue, brake: P.brake, forwardSpeed: Te, drivenOmega: ce, wheelRadius: g.radius }), De = ((dt = t.arcade) == null ? void 0 : dt.drift) && Math.hypot(T.x, T.z) > t.arcade.drift.minSpeed;
    P.handbrake > 0.1 && !F.active && !De && (w.state.clutchTarget = 0);
    const Qe = (gt = t.arcade) == null ? void 0 : gt.nitro, Re = ne == null ? void 0 : ne.state, ke = P.handbrake > 0.5 && Math.abs(Te) < (((Nt = (_t = t.arcade) == null ? void 0 : _t.launch) == null ? void 0 : Nt.armSpeed) ?? 1);
    H = !!(Qe && (P.nitro > 0.5 || Re != null && Re.forceNitro) && !(Re != null && Re.blockNitro) && V > 0 && pe.brake < 0.1 && w.state.gear >= 0 && L.wheelsOnGround >= 2 && !ke), Qe && (V = chargeTank(V, ye, Qe, H, P, L, Te, y)), L.nitro = H ? 1 : 0, L.nitroCharge = V, q();
    const Ze = X();
    fe(ye, Ze), oe(), se(), Ae(ye), te(ye), ie(ye, pe), Me(pe, Ze);
    const lt = c.angvel();
    L.speed = Te, L.speedKmh = Te * 3.6, L.travelKmh = Math.hypot(T.x, T.z) * 3.6 * (Te < 0 ? -1 : 1), L.rpm = w.engineRpm(), L.gear = w.state.gear, L.throttle = pe.throttle, L.brake = pe.brake, L.yawRate = Xs(lt, _), L.wheelsOnGround = Ze, L.load = w.state.load, L.soundLoad = w.state.soundLoad, L.shifting = w.state.shifting;
    L.topGear = t.gearbox.ratios.length;
    L.redlineRpm = t.engine.redlineRpm;
    const ft = Xs(T, v);
    L.slipAngleBody = Math.abs(Te) > 1 ? Math.atan2(ft, Math.abs(Te)) : 0;
    const Xe = (T.x - z.x) / ye, He = (T.y - z.y) / ye, Ct = (T.z - z.z) / ye;
    C.x = Xe, C.y = He, C.z = Ct, L.lateralG = Xs(C, v) / tu, L.longitudinalG = Xs(C, S) / tu, z.x = T.x, z.y = T.y, z.z = T.z, U = Ze === 0 ? U + ye : 0, Q = _.y < 0.2 && Math.hypot(T.x, T.z) < 3 ? Q + ye : 0;
  }
  function ve(ye = s.position, Te = s.yaw) {
    c.setTranslation({ x: ye[0], y: ye[1], z: ye[2] }, true), c.setRotation($(Te), true), c.setLinvel({ x: 0, y: 0, z: 0 }, true), c.setAngvel({ x: 0, y: 0, z: 0 }, true), c.resetForces(true), c.resetTorques(true);
    for (const ue of m) ue.omega = 0, ue.kappa = 0, ue.tanAlpha = 0, ue.slipCombined = 0, ue.absFactor = 1;
    w.reset(), ne == null || ne.reset(), z = Ro(), U = 0, Q = 0;
  }
  function ze() {
    re();
    const ye = Math.atan2(S.x, S.z);
    N.origin.x = y.x, N.origin.y = y.y + Xwe, N.origin.z = y.z, N.dir.x = 0, N.dir.y = -1, N.dir.z = 0;
    const Te = o.castRay(N, Jwe, true, i.QueryFilterFlags.EXCLUDE_DYNAMIC, void 0, void 0, c), ue = Te ? N.origin.y - Te.timeOfImpact + Ywe : y.y + Zwe;
    ve([y.x, ue, y.z], ye);
  }
  function Ge(ye) {
    P.throttle = as(ye.throttle ?? P.throttle, 0, 1), P.brake = as(ye.brake ?? P.brake, 0, 1), P.steer = as(ye.steer ?? P.steer, -1, 1), D = as(ye.handbrake ?? D, 0, 1), P.handbrake = ne != null && ne.state.muteHandbrake ? 0 : D, P.nitro = as(ye.nitro ?? P.nitro, 0, 1), ye.assistLevel !== void 0 && (P.assistLevel = ye.assistLevel);
  }
  return e.addStepListener({ preStep: ae }), { body: c, chassisColliders: u, wheels: m, drivetrain: w, config: t, telemetry: L, input: P, setInput: Ge, reset: ve, recover: ze, addNitro: (ye) => {
    V = Math.min(1, V + ye), L.nitroCharge = V;
  }, shiftUp: () => {
    w.state.automatic = false, w.shiftUp();
  }, shiftDown: () => {
    w.state.automatic = false, w.shiftDown();
  }, setAutomatic: (ye) => {
    w.state.automatic = !!ye;
  }, setDraft(ye) {
    G = as(ye, 0, 1);
  }, get draft() {
    return G;
  }, get airborneTime() {
    return U;
  }, get upsideDownTime() {
    return Q;
  }, engineRpmToOmega: (ye) => ye / Cf, dispose() {
    e.removeStepListener({ preStep: ae }), o.removeRigidBody(c);
  } };
}
