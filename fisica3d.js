/*
 * fisica3d.js - la fisica dell'auto di Dust & Motors dalla 0.390 (prima era il modo 3 del prototipo ?fisica).
 * Corpo rigido con quattro ruote a raggi, scritto seguendo la guida "Vehicle Fundamentals"
 * (vehicle-fundamentals.prototypeeverything.com, codice MIT-0). Script classico: definisce window.VFAuto e usa
 * window.THREE solo quando crea un'auto. Il collegamento con il gioco (unità, terreno, comandi, motore, urti) è in
 * index.html, sezione «FISICA 3D». Note sulla guida e scostamenti: riferimenti/fisica/LEGGIMI.md.
 *
 * Body frame: +X forward, +Y up, +Z right (right-handed). World: Y up.
 * The guide's frame is x right / y up / z forward; every formula below is written in this
 * module's frame (guide "z" = our X, guide "x" = our Z). Yaw rate "positive to the right"
 * of the guide is -omegaLocal.y here.
 *
 * Origin of the body (car.pos) = point on the ground under the standing car, midway between
 * the axles (guide: "origin on the ground under the standing vehicle"). The rigid body itself
 * is integrated at its centre of mass (car.com).
 */
(function () {
  'use strict';

  // ------------------------------------------------------------------ Math toolbox (guide)
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function lerp(a, b, t) { return a + (b - a) * clamp01(t); }
  function inverseLerp(a, b, v) { return a !== b ? clamp01((v - a) / (b - a)) : 0; }
  function moveTowards(c, t, d) { if (Math.abs(t - c) <= d) return t; return c + Math.sign(t - c) * d; }
  function signPos(v) { return v >= 0 ? 1 : -1; }
  function fade(without, withAssist, s) { return s >= 1 ? withAssist : lerp(without, withAssist, s); }
  var RAD_TO_DEG = 180 / Math.PI, DEG_TO_RAD = Math.PI / 180, RAD_PER_SEC_TO_RPM = 60 / (2 * Math.PI);

  // ------------------------------------------------------------------ Curves (cubic Hermite)
  function Curve(keys) {
    this.keys = keys.map(function (k) { var s = k[2] || 0; return { time: k[0], value: k[1], inT: s, outT: s }; });
    var best = this.keys[0];
    for (var i = 1; i < this.keys.length; i++) if (this.keys[i].value > best.value) best = this.keys[i];
    this._peakValue = best.value; this._peakTime = best.time;
  }
  Curve.prototype.evaluate = function (t) {
    var k = this.keys, n = k.length;
    if (t <= k[0].time) return k[0].value;
    if (t >= k[n - 1].time) return k[n - 1].value;
    var i = 0; while (t > k[i + 1].time) i++;
    var a = k[i], b = k[i + 1], dt = b.time - a.time, s = (t - a.time) / dt, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * a.value + (s3 - 2 * s2 + s) * dt * a.outT
      + (-2 * s3 + 3 * s2) * b.value + (s3 - s2) * dt * b.inT;
  };
  Curve.prototype.peakValue = function () { return this._peakValue; };
  Curve.prototype.peakTime = function () { return this._peakTime; };
  Curve.prototype.scaled = function (f) {
    return new Curve(this.keys.map(function (k) { return [k.time, k.value * f, k.inT * f]; }));
  };

  // Guide defaults ("All settings"): sport tire and the default torque curve shape.
  var SPORT_LONGITUDINAL = new Curve([[0, 0, 6.6666665], [0.15, 1], [1, 0.7, 0.005827481]]);
  var SPORT_LATERAL = new Curve([[0, 0, 15.75], [0.0667, 1.05], [0.2, 1], [1, 0.75]]);
  var TORQUE_CURVE = new Curve([[0, 0.6, 1.5], [0.42, 1], [0.81, 0.95, -0.3], [0.97, 0.9, -0.5], [1, 0, -30]]);

  // ------------------------------------------------------------------ Slip search (Parked car jitter)
  function SlipSearch(curve) {
    this.STEPS = 10;
    this.peakSlip = curve.peakTime();
    this.grips = new Float32Array((1 << this.STEPS) - 1);
    this._fill(curve, 0, 0, this.peakSlip);
  }
  SlipSearch.prototype._fill = function (curve, node, low, high) {
    if (node >= this.grips.length) return;
    var mid = (low + high) * 0.5;
    this.grips[node] = curve.evaluate(mid);
    this._fill(curve, 2 * node + 1, low, mid);
    this._fill(curve, 2 * node + 2, mid, high);
  };
  SlipSearch.prototype.slipAtGrip = function (grip) {
    var low = 0, high = this.peakSlip, node = 0;
    for (var i = 0; i < this.STEPS; i++) {
      var mid = (low + high) * 0.5;
      if (this.grips[node] < grip) { low = mid; node = 2 * node + 2; } else { high = mid; node = 2 * node + 1; }
    }
    return high;
  };

  // ------------------------------------------------------------------ Constants (guide)
  var HOLD_SPEED = 0.4;
  var SPIN_OVERLOAD = 1.25, MIN_SPIN_SPEED = 1;
  var AIRBORNE_DRAG_TORQUE = 5;
  var ROLLING_RESISTANCE_SPEED = 0.1;
  var MAX_COMBINED_SLIP_ANGLE = 1.5;
  var MIN_STRUT_ALIGNMENT = 0.25, LEVEL_GROUND_NORMAL = 0.9986, TILTED_GROUND_NORMAL = 0.985;
  var STEEP_GROUND_NORMAL = 0.5;
  var AIR_DENSITY = 1.225, SPEED_LIMIT_BAND = 2;
  var CLUTCH_CLOSED_THROTTLE = 0.25, REV_UP_RATE = 11, CLUTCH_PULL_RATE = 900, COAST_RATE = 2600;
  var IDLE_RETURN_RATE = 1800, CLUTCH_RELEASE_FACTOR = 1.25, LIMITER_BAND = 250, FULL_ENGINE_BRAKE_SHARE = 0.9;
  var SHIFT_DELAY = 0.4, DIRECTION_CHANGE_SPEED = 1;
  var LIMITED_SLIP_FULL_DIFFERENCE = 2;
  var TRACTION_SLIP_START = 0.2, TRACTION_SLIP_FULL = 0.6, TRACTION_CUT_RATE = 8, TRACTION_RECOVER_RATE = 3;
  var TRACTION_BRAKE_BUILD_RATE = 5, TRACTION_BRAKE_RELEASE_RATE = 3, TRACTION_BRAKE_READY_SHARE = 0.9, SPIN_STOP_TIME = 0.2;
  var MIN_CORNERING_BRAKE_SHARE = 0.2;
  var BASE_REACH = 0.7, MAX_REACH = 1.2, REACH_GROWTH = 1.5, REACH_DECAY = 0.5, REACH_BACK = 1.5, REAR_GRIP = 0.5, REAR_SLIDING = 1.1;
  var LEAD = 2, MIN_SPEED_SQUARED = 1, MIN_LEAD_SPEED = 3, ROLL_MARGIN = 0.8;
  var STEER_LIMIT_START_SPEED = 1, STEER_LIMIT_FULL_SPEED = 3, SIDEWAYS_START_ANGLE = 75, SIDEWAYS_ANGLE = 90;
  var REVERSE_STEERING_HELP = 0, REVERSE_FADE_START = 1, REVERSE_FADE_END = 3;
  var COUNTER_STEER_LEAD = 0.1, COUNTER_STEER_FADE_ANGLE = 1, COUNTER_STEER_MEMORY = 1.5, SPINNING_ANGLE = 75, BACKWARDS_ANGLE = 90;
  var DRIFT_INTENT_RISE = 3.3, DRIFT_INTENT_FALL = 1, MIN_SLIDE_SPEED_SQUARED = 1;
  var SLIDE_SPEED = 2, BACKWARDS_TOLERANCE = 0.577;
  var CATCH_UP_RATE = 5, PULLING_ACCELERATION = 0.2, BUILD_UP_TIME = 0.6, BUILD_UP_TIME_FAST = 1.6, BRAKE_BUILD_UP_TIME = 0.3;
  var THROTTLE_LIMIT_FLOOR = 0.15, THROTTLE_LIMIT_GROWTH = 0.1, GUIDE_STEP = 0.02;
  var VISUAL_STEER_SPEED = 200 * DEG_TO_RAD;
  // Module-own (not from the guide): see LEGGIMI.md
  var AUTO_HOLD_SPEED = 1;      // m/s: no pedal below this -> brake holds (parking)
  var MARCH_STEP = 0.1;         // m along the ray between heightfield samples
  var BISECT_STEPS = 7;
  var NORMAL_EPS = 0.05;        // m for finite-difference ground normals (body points)

  // ------------------------------------------------------------------ Defaults: AWD hatch (Vehicle types and tuning)
  var DEFAULTS = {
    mass: 1230,                 // kg (requested); guide AWD hatch is 1625 kg, springs scaled by axle load
    wheelbase: 2.63, track: 1.48, cgHeight: 0.50, wheelRadius: 0.35, frontWeight: 0.61, driveRear: 0.5,
    gripScale: 1, gravity: 9.81,
    turningCircle: 10.9,
    wheelMass: 20, suspensionTravel: 0.4,
    springRateFront: 0, springRateRear: 0,   // 0 = AWD hatch 52000/35000 N/m scaled by axle load
    damperRateFront: 0, damperRateRear: 0,   // 0 = spring / 10 (default coupe ratio)
    antiRollFront: 0, antiRollRear: 0,
    limitedSlipFront: 0, limitedSlipRear: 0.5,
    maxBrakeTorque: 4000, maxHandbrakeTorque: 8000,
    brakeShareFront: 1, brakeShareRear: 0.5, handbrakeShareFront: 0, handbrakeShareRear: 1,
    dragArea: 0.64, speedLimit: 250,
    tireLongitudinalPeak: 1.10, tireLateralPeak: 1.16,     // ultra-high-performance tire
    rollingResistance: 0.012, longitudinalRelaxation: 0.01, lateralRelaxation: 0.007,
    engine: { maxTorque: 420, idleRpm: 750, maxRpm: 6700, engineBrakeTorque: 50, inertia: 0.15 }, // turbo four 235 kW
    gearbox: { ratios: [3.77, 2.09, 1.39, 1.03, 0.84, 0.69], reverseRatio: 3.8, finalDrive: 4.0, shiftUpRpm: 6500, shiftDownRpm: 3000 },
    assists: { abs: true, tc: true, steer: true },
    pedalRamps: true, autoHold: true,
    bodyLength: 0, bodyWidth: 0, bodyHeight: 1.3,   // inertia box (0 = from wheelbase / track)
    groundClearance: 0.2, roofHeight: 1.35,
    bodyFriction: 0.6, bodyRestitution: 0.1,
    fixedDt: 1 / 240,
    normalSpan: 0.25,           // m, half-baseline of the ground normal under a wheel (filters micro-roughness)
    sinkFilterTime: 0.03,       // s, tyre filter on env.surface sink (0 = none)
    sinkRateMax: 1.5,           // m/s, cap on the sink rate seen by the damper
    // Bump stop (module-own): beyond bumpStop metres of compression above the static ride height a progressive rubber /
    // hydraulic stop takes over (bumpStopRate N/m², extra damping bumpStopDamp × the damper while compressing). 0 = none.
    bumpStop: 0, bumpStopRate: 3.5e7, bumpStopDamp: 3,
  };

  function merge(base, over) {
    var out = {};
    for (var k in base) {
      var b = base[k], o = over ? over[k] : undefined;
      if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = merge(b, o && typeof o === 'object' ? o : null);
      else out[k] = (o !== undefined && o !== null) ? o : b;
    }
    if (over) for (var j in over) if (!(j in out)) out[j] = over[j];
    return out;
  }
  function assistValue(v) { return v === true ? 1 : (v === false || v == null ? 0 : clamp01(+v)); }

  // ------------------------------------------------------------------ The car
  function VFCar(params) {
    var THREE = window.THREE;
    if (!THREE) throw new Error('VFAuto: window.THREE missing');
    var s = this.s = merge(DEFAULTS, params || {});
    this.fixedDt = s.fixedDt;
    var m = s.mass, g = s.gravity, L = s.wheelbase, r = s.wheelRadius, fw = clamp(s.frontWeight, 0.05, 0.95);
    var travel = s.suspensionTravel;

    // Tire: default shapes scaled to the chosen tire's peaks (Tire grip curves table)
    this.longCurve = SPORT_LONGITUDINAL.scaled(s.tireLongitudinalPeak / SPORT_LONGITUDINAL.peakValue());
    this.latCurve = SPORT_LATERAL.scaled(s.tireLateralPeak / SPORT_LATERAL.peakValue());
    this.longitudinalPeakSlip = Math.max(this.longCurve.peakTime(), 0.01);
    this.lateralPeakSlip = Math.tan(Math.max(this.latCurve.peakTime() * 90, 0.5) * DEG_TO_RAD);
    this.peakSlipAngle = this.latCurve.peakTime() * 90;   // deg
    this.slipSearch = new SlipSearch(this.longCurve);
    this.torqueCurve = TORQUE_CURVE;

    // Geometry: front axle +L/2, rear -L/2, CoM from the weight split
    var xf = L / 2, xr = -L / 2;
    this.comLocal = new THREE.Vector3(xr + fw * L, s.cgHeight, 0);
    var loadF = m * g * fw / 2, loadR = m * g * (1 - fw) / 2;
    var kF = s.springRateFront || 52000 * (m * fw) / (1625 * 0.61);
    var kR = s.springRateRear || 35000 * (m * (1 - fw)) / (1625 * 0.39);
    var cF = s.damperRateFront || kF / 10, cR = s.damperRateRear || kR / 10;
    var driveRear = clamp01(s.driveRear);
    this.turnCenter = xr;
    this.minTurnRadius = s.turningCircle * 0.5;
    this.drivenPeakSlip = this.longCurve.peakTime();
    this.axles = [
      this._makeAxle(THREE, false, xf, s.track, r + travel - loadF / kF, kF, cF, s.antiRollFront, 1 - driveRear,
        s.limitedSlipFront, s.brakeShareFront, s.handbrakeShareFront),
      this._makeAxle(THREE, true, xr, s.track, r + travel - loadR / kR, kR, cR, s.antiRollRear, driveRear,
        s.limitedSlipRear, s.brakeShareRear, s.handbrakeShareRear),
    ];
    // bump stop: from the static compression (load / spring rate) plus the free travel above it
    this.axles[0].bumpStart = s.bumpStop > 0 ? loadF / kF + s.bumpStop : 0;
    var bsR = s.bumpStopRear > 0 ? s.bumpStopRear : s.bumpStop;   // (optional own value for the rear axle)
    this.axles[1].bumpStart = bsR > 0 ? loadR / kR + bsR : 0;
    this.driveShareTotal = this.axles[0].driveShare + this.axles[1].driveShare;
    this.wheels = [this.axles[0].left, this.axles[0].right, this.axles[1].left, this.axles[1].right];
    for (var wi = 0; wi < 4; wi++) this.wheels[wi].index = wi;
    this.vehiclePeakSlipAngle = this.peakSlipAngle;
    this.hasDrivenFrontAxle = this.axles[0].driveShare > 0;
    this.hasDrivenRearAxle = this.axles[1].driveShare > 0;

    this._updateRollGrip();

    // Inertia tensor: box diagonal in body frame
    var bl = s.bodyLength || (L + 1.45), bw = s.bodyWidth || (s.track + 0.3), bh = s.bodyHeight;
    this.inertia = new THREE.Vector3(m / 12 * (bw * bw + bh * bh), m / 12 * (bl * bl + bw * bw), m / 12 * (bl * bl + bh * bh));
    this.invI = new THREE.Vector3(1 / this.inertia.x, 1 / this.inertia.y, 1 / this.inertia.z);
    this.invMass = 1 / m;

    // Body contact points vs ground (the "physics engine" part: the body collider)
    var hl = bl / 2, hw = bw / 2, gc = s.groundClearance, over = Math.max(0, hl - L / 2);
    var cornerY = gc + Math.min(0.25, over * 0.45);   // overhang corners sit higher: approach angle
    var pts = [];
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        pts.push([sx * hl, cornerY, sz * hw]);
        pts.push([sx * L * 0.3, gc, sz * hw * 0.8]);
        pts.push([sx * hl * 0.7, s.roofHeight, sz * hw * 0.9]);
      });
    });
    this.bodyPoints = new Float64Array(pts.length * 3);
    for (var i = 0; i < pts.length; i++) { this.bodyPoints[i * 3] = pts[i][0]; this.bodyPoints[i * 3 + 1] = pts[i][1]; this.bodyPoints[i * 3 + 2] = pts[i][2]; }

    // Assists 0..1
    var a = s.assists || {};
    this.assistAbs = assistValue(a.abs); this.assistTc = assistValue(a.tc); this.assistSteer = assistValue(a.steer);
    this.frontAssists = { driftIntent: 0, tractionBrakeRelease: 0, traction: 0, antiLock: 0, corneringBrakes: 0, driftDrive: 1, driftGrip: 0 };
    this.rearAssists = { driftIntent: 0, tractionBrakeRelease: 0, traction: 0, antiLock: 0, corneringBrakes: 0, driftDrive: 1, driftGrip: 0 };

    // State (public)
    this.com = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.speedKmh = 0; this.speedForward = 0; this.travelSpeed = 0;
    this.rpm = s.engine.idleRpm; this.gear = 1; this.throttleOut = 0; this.brakeOut = 0;
    this.airborne = true;
    this.launchRpm = lerp(s.engine.idleRpm, s.engine.maxRpm, this.torqueCurve.peakTime());
    this._m = new Float64Array(9);   // rotation matrix, row-major
    this._in = { steer: 0, throttle: 0, brake: 0, handbrake: 0 };
    this._lastGood = { x: 0, y: 0, z: 0, yaw: 0 };
    this.nanCount = 0; this.steerOut = 0;
    this._resetState();
    this.reset({ x: 0, y: 0, z: 0, yaw: 0 });
  }

  VFCar.prototype._makeAxle = function (THREE, isRear, x, track, mountHeight, k, c, antiRoll, driveShare, lsd, brakeShare, hbShare) {
    var ax = {
      isRear: isRear, position: x, track: track, mountHeight: mountHeight, springRate: k, damperRate: c,
      antiRollRate: antiRoll, driveShare: driveShare, limitedSlip: lsd, brakeShare: brakeShare, handbrakeShare: hbShare,
      tractionScale: 1, tractionBrakeLevel: 0, tractionBrakeTorque: 0,
    };
    ax.left = this._makeWheel(THREE, ax, -1);
    ax.right = this._makeWheel(THREE, ax, 1);
    return ax;
  };

  VFCar.prototype._makeWheel = function (THREE, ax, side) {
    var s = this.s, r = s.wheelRadius;
    return {
      axle: ax, side: side, radius: r, inertia: 0.5 * s.wheelMass * r * r,
      mountLocal: new THREE.Vector3(ax.position, ax.mountHeight, side * ax.track / 2),
      // public
      contact: false, compression: 0, load: 0, slipAngle: 0, slipRatio: 0, sr: 0, isHolding: false, omega: 0, steer: 0, steerVisual: 0,
      spinAngle: 0, point: null, springLength: s.suspensionTravel, normal: new THREE.Vector3(0, 1, 0),
      // internal
      _point: new THREE.Vector3(), isGrounded: false, suspensionForce: 0,
      px: 0, py: 0, pz: 0, nx: 0, ny: 1, nz: 0, fx: 1, fy: 0, fz: 0, rx: 0, ry: 0, rz: 1,
      forwardSpeed: 0, sideSpeed: 0, steerAngle: 0,
      angularVelocity: 0, shownAngularVelocity: 0, turningAngularVelocity: 0,
      hasOwnSpin: false, isSpinning: false, isRolling: false, isAntiLocked: false, isAntiLockActive: false,
      longitudinalGrip: 0, lateralGrip: 0, corneringGrip: 0, slipAngleDeg: 0,
      driveTorque: 0, drivelineInertia: 0, brakeTorque: 0,
      surfaceGrip: 1, roll: s.rollingResistance, longitudinalPeakGrip: 0, lateralPeakGrip: 0,
      // per-wheel surface (env.surface): sink and tire character, 1 = the guide's tire
      index: 0, sink: 0, sinkValid: false, slipSpeed: 0,
      surf: { mu: 1, roll: s.rollingResistance, sink: 0, latPeak: 1, latSlide: 1, lonPeak: 1, lonSlide: 1 },
      lonPeak: 1, latPeak: 1, lonSlide: 1, latSlide: 1,
      lonPeakSlip: this.longitudinalPeakSlip, latPeakTan: this.lateralPeakSlip, peakSlipAngle: this.peakSlipAngle,
    };
  };

  // Tire character of the surface under a wheel: peak scales stretch the curve's time axis,
  // slide factors scale what is left after the peak. All 1 = exactly the guide's curves.
  VFCar.prototype._setTireCharacter = function (w, lonPeak, lonSlide, latPeak, latSlide) {
    w.lonPeak = isFinite(lonPeak) ? clamp(+lonPeak, 0.1, 6) : 1;
    w.latPeak = isFinite(latPeak) ? clamp(+latPeak, 0.1, 6) : 1;
    w.lonSlide = isFinite(lonSlide) ? clamp(+lonSlide, 0, 3) : 1;
    w.latSlide = isFinite(latSlide) ? clamp(+latSlide, 0, 3) : 1;
    w.lonPeakSlip = Math.max(this.longCurve.peakTime() * w.lonPeak, 0.01);
    w.peakSlipAngle = this.latCurve.peakTime() * 90 * w.latPeak;
    w.latPeakTan = Math.tan(clamp(w.peakSlipAngle, 0.5, 80) * DEG_TO_RAD);
  };
  // v(t) = peak - (peak - guide(t / peakScale)) * (2 - slide) after the peak, clamped to 0..peak
  function shapedEval(curve, t, peakScale, slide) {
    if (peakScale !== 1) t /= peakScale;
    var v = curve.evaluate(t);
    if (slide === 1 || t <= curve._peakTime) return v;
    var pk = curve._peakValue;
    v = pk - (pk - v) * (2 - slide);
    return v < 0 ? 0 : (v > pk ? pk : v);
  }
  VFCar.prototype._evalLong = function (w, slip) { return shapedEval(this.longCurve, slip, w.lonPeak, w.lonSlide); };
  VFCar.prototype._evalLat = function (w, slipAngle) { return shapedEval(this.latCurve, slipAngle / (0.5 * Math.PI), w.latPeak, w.latSlide); };

  // Rollover limit (Weight transfer, Steering assist); depends on cgHeight and gripScale
  VFCar.prototype._updateRollGrip = function () {
    var s = this.s, rollover = s.track / (2 * Math.max(s.cgHeight, 0.01));
    var latPeak = this.latCurve.peakValue() * s.gripScale;
    this.rollGrip = rollover < latPeak ? ROLL_MARGIN * rollover : Infinity;
  };
  /** Runtime settings without recreating the car. */
  VFCar.prototype.setGravity = function (g) { if (isFinite(g) && g >= 0) this.s.gravity = +g; };
  VFCar.prototype.setGripScale = function (k) {
    if (!(isFinite(k) && k > 0)) return;
    var old = this.s.gripScale; this.s.gripScale = +k;
    this.minSurfaceGrip *= k / old;
    for (var i = 0; i < 4; i++) {
      var w = this.wheels[i];
      w.surfaceGrip *= k / old; w.longitudinalPeakGrip *= k / old; w.lateralPeakGrip *= k / old;
    }
    this._updateRollGrip();
  };
  VFCar.prototype.setCgHeight = function (h) {
    if (!(isFinite(h) && h > 0)) return;
    this._updateRotation(); this._syncOrigin();          // keep the ground origin where it is
    this.s.cgHeight = +h; this.comLocal.y = +h;
    var M = this._m, c = this.comLocal, o = this.pos, om = this.angVel;
    var ox = this.com.x, oy = this.com.y, oz = this.com.z;
    this.com.set(o.x + M[0] * c.x + M[1] * c.y + M[2] * c.z, o.y + M[3] * c.x + M[4] * c.y + M[5] * c.z, o.z + M[6] * c.x + M[7] * c.y + M[8] * c.z);
    var dx = this.com.x - ox, dy = this.com.y - oy, dz = this.com.z - oz;   // velocity of the new CoM point
    this.vel.x += om.y * dz - om.z * dy; this.vel.y += om.z * dx - om.x * dz; this.vel.z += om.x * dy - om.y * dx;
    this._updateRollGrip();
  };

  VFCar.prototype._resetState = function () {
    this.driftIntent = 0; this.slideAngle = 0; this.previousSlideAngle = 0;
    this.counterSteerSide = 1; this.rearCounterSteered = 0; this.reach = BASE_REACH;
    this.speedForward = 0; this.travelSpeed = 0; this.prevSpeedForward = 0; this.forwardAccel = 0;
    this.gear = 1; this.rpm = this.s.engine.idleRpm; this.shiftTimer = 0; this.isAtLimiter = false;
    this.drivelineInertia = 0;
    this.drivenPeakSlipNow = this.drivenPeakSlip;
    this.drivenWheelSpeed = 0; this.drivenTurningSpeed = 0; this.drivenRollingSpeed = 0; this.hasDrivenGroundContact = false;
    this.rampThrottle = 0; this.pullingThrottle = -1; this.onTopHeld = 0; this.rampSign = 1;
    this.throttleLimit = 1; this.brakeHeld = 0; this.driveOverload = 0; this.minSurfaceGrip = this.s.gripScale;
    this.throttleOut = 0; this.brakeOut = 0;
    for (var a = 0; a < 2; a++) { var ax = this.axles[a]; ax.tractionScale = 1; ax.tractionBrakeLevel = 0; ax.tractionBrakeTorque = 0; }
    for (var i = 0; i < 4; i++) {
      var w = this.wheels[i];
      w.angularVelocity = 0; w.shownAngularVelocity = 0; w.turningAngularVelocity = 0;
      w.hasOwnSpin = false; w.isSpinning = false; w.isRolling = false; w.isAntiLocked = false; w.isAntiLockActive = false;
      w.longitudinalGrip = 0; w.lateralGrip = 0; w.corneringGrip = 0; w.sr = 0; w.slipRatio = 0; w.slipAngleDeg = 0; w.slipAngle = 0;
      w.driveTorque = 0; w.brakeTorque = 0; w.steerAngle = 0; w.steer = 0; w.steerVisual = 0; w.omega = 0;
      w.load = 0; w.suspensionForce = 0;
      w.sink = 0; w.sinkValid = false;
    }
  };

  // ------------------------------------------------------------------ Pose helpers
  VFCar.prototype._updateRotation = function () {
    var q = this.quat, x = q.x, y = q.y, z = q.z, w = q.w, M = this._m;
    M[0] = 1 - 2 * (y * y + z * z); M[1] = 2 * (x * y - w * z);     M[2] = 2 * (x * z + w * y);
    M[3] = 2 * (x * y + w * z);     M[4] = 1 - 2 * (x * x + z * z); M[5] = 2 * (y * z - w * x);
    M[6] = 2 * (x * z - w * y);     M[7] = 2 * (y * z + w * x);     M[8] = 1 - 2 * (x * x + y * y);
  };
  VFCar.prototype._syncOrigin = function () {
    var M = this._m, c = this.comLocal;
    this.pos.set(this.com.x - (M[0] * c.x + M[1] * c.y + M[2] * c.z),
                 this.com.y - (M[3] * c.x + M[4] * c.y + M[5] * c.z),
                 this.com.z - (M[6] * c.x + M[7] * c.y + M[8] * c.z));
  };

  /** Put the car at rest. pose = {x, y, z, yaw}; y = ground height under the car. With env, y comes from env.ground. */
  VFCar.prototype.reset = function (pose, env) {
    pose = pose || {};
    var x = +pose.x || 0, z = +pose.z || 0, yaw = +pose.yaw || 0, y = +pose.y || 0;
    this.quat.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
    this._updateRotation();
    if (env && env.ground) {
      var M = this._m, sum = 0;
      for (var i = 0; i < 4; i++) {
        var ml = this.wheels[i].mountLocal;
        sum += env.ground(x + M[0] * ml.x + M[2] * ml.z, z + M[6] * ml.x + M[8] * ml.z).y;
      }
      y = sum / 4;
    }
    var Mm = this._m, c = this.comLocal;
    this.com.set(x + Mm[0] * c.x + Mm[1] * c.y + Mm[2] * c.z, y + Mm[3] * c.x + Mm[4] * c.y + Mm[5] * c.z, z + Mm[6] * c.x + Mm[7] * c.y + Mm[8] * c.z);
    this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0);
    this._resetState();
    this._syncOrigin();
    for (var k = 0; k < 4; k++) {
      var w = this.wheels[k];
      w.springLength = w.axle.mountHeight - w.radius; w.compression = this.s.suspensionTravel - w.springLength;
      w.contact = true; w.isGrounded = true; w.point = null;
    }
    this.airborne = false; this.speedKmh = 0;
  };

  /** Overwrite the horizontal world velocity (after a 2D wall collision in the game). */
  VFCar.prototype.setPlanarVelocity = function (vx, vz) { this.vel.x = vx; this.vel.z = vz; };
  /** Overwrite the world yaw rate (rad/s about world +Y, three.js sign: positive = turning left). */
  VFCar.prototype.setYawRate = function (r) { this.angVel.y = r; };

  // ------------------------------------------------------------------ Forces
  VFCar.prototype._addForceAt = function (fx, fy, fz, px, py, pz) {
    this.Fx += fx; this.Fy += fy; this.Fz += fz;
    var rx = px - this.com.x, ry = py - this.com.y, rz = pz - this.com.z;
    this.Tx += ry * fz - rz * fy; this.Ty += rz * fx - rx * fz; this.Tz += rx * fy - ry * fx;
  };

  // ------------------------------------------------------------------ Ray vs heightfield
  // Ray from (ox,oy,oz) along (dx,dy,dz) (unit), length len. Returns distance or -1. Marches then bisects.
  function rayHeightfield(ground, ox, oy, oz, dx, dy, dz, len) {
    var f0 = oy - ground(ox, oz).y;
    if (f0 <= 0) return 0;                      // mount already under the ground: fully compressed
    var n = Math.max(2, Math.ceil(len / MARCH_STEP)), tPrev = 0;
    for (var i = 1; i <= n; i++) {
      var t = len * i / n;
      var f = (oy + dy * t) - ground(ox + dx * t, oz + dz * t).y;
      if (f <= 0) {
        var lo = tPrev, hi = t;
        for (var k = 0; k < BISECT_STEPS; k++) {
          var mid = (lo + hi) * 0.5;
          if ((oy + dy * mid) - ground(ox + dx * mid, oz + dz * mid).y <= 0) hi = mid; else lo = mid;
        }
        return hi;
      }
      tPrev = t;
    }
    return -1;
  }

  // ------------------------------------------------------------------ Wheel contact (Raycast, Spring and damper)
  VFCar.prototype._updateContact = function (w, ground, surface) {
    var M = this._m, s = this.s, ml = w.mountLocal, o = this.pos;
    var ux = M[1], uy = M[4], uz = M[7];
    var mx = o.x + M[0] * ml.x + M[1] * ml.y + M[2] * ml.z;
    var my = o.y + M[3] * ml.x + M[4] * ml.y + M[5] * ml.z;
    var mz = o.z + M[6] * ml.x + M[7] * ml.y + M[8] * ml.z;
    var travel = s.suspensionTravel, rayLength = travel + w.radius;
    var d = rayHeightfield(ground, mx, my, mz, -ux, -uy, -uz, rayLength);
    w.isGrounded = d >= 0;
    if (!w.isGrounded) {
      w.springLength = travel; w.suspensionForce = 0; w.forwardSpeed = 0; w.sideSpeed = 0;
      w.compression = 0; w.point = null; w.load = 0; w.sinkValid = false;
      return;
    }
    var px = mx - ux * d, py = my - uy * d, pz = mz - uz * d;
    var gh = ground(px, pz);
    var mu = gh.mu == null ? 1 : +gh.mu, roll = gh.roll == null ? s.rollingResistance : +gh.roll;

    // Per-wheel surface (module extension, optional): friction, rolling resistance, sink, tire character
    var sink = 0, sf = w.surf;
    if (surface) {
      sf.mu = mu; sf.roll = roll; sf.sink = 0; sf.latPeak = 1; sf.latSlide = 1; sf.lonPeak = 1; sf.lonSlide = 1;
      surface(w.index, px, pz, sf);
      if (isFinite(sf.mu)) mu = +sf.mu;
      if (isFinite(sf.roll)) roll = +sf.roll;
      sink = isFinite(sf.sink) ? clamp(+sf.sink, -0.5 * travel, travel) : 0;
      this._setTireCharacter(w, sf.lonPeak, sf.lonSlide, sf.latPeak, sf.latSlide);
    } else if (w.lonPeak !== 1 || w.latPeak !== 1 || w.lonSlide !== 1 || w.latSlide !== 1) {
      this._setTireCharacter(w, 1, 1, 1, 1);
    }
    // sink > 0: the contact is lower (soft ground), < 0: higher (micro-bumps). Its rate of change is ground motion.
    // The tyre is a spring in series with the damper: the sink reaches the suspension through a first-order
    // filter (s.sinkFilterTime) and its rate is capped (s.sinkRateMax).
    var groundUp = 0;
    if (sink !== 0 || w.sink !== 0) {
      if (w.sinkValid) {
        sink = w.sink + (sink - w.sink) * Math.min(1, this._dt / Math.max(s.sinkFilterTime, 1e-6));
        groundUp = clamp(-(sink - w.sink) / this._dt, -s.sinkRateMax, s.sinkRateMax);
      }
      d += sink / Math.max(uy, 0.5);
      px = mx - ux * d; py = my - uy * d; pz = mz - uz * d;
    }
    w.sink = sink; w.sinkValid = true;
    w.springLength = Math.min(d - w.radius, travel);
    w.px = px; w.py = py; w.pz = pz;

    var e = s.normalSpan;
    var dhdx = (ground(px + e, pz).y - ground(px - e, pz).y) / (2 * e);
    var dhdz = (ground(px, pz + e).y - ground(px, pz - e).y) / (2 * e);
    var inv = 1 / Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
    var nx = -dhdx * inv, ny = inv, nz = -dhdz * inv;
    w.nx = nx; w.ny = ny; w.nz = nz;
    w.surfaceGrip = Math.max(0.01, mu * s.gripScale);
    w.roll = roll;
    w.longitudinalPeakGrip = this.longCurve.peakValue() * w.surfaceGrip;
    w.lateralPeakGrip = this.latCurve.peakValue() * w.surfaceGrip;

    // Velocity of the body at the contact, relative to the (static) ground
    var v = this.vel, om = this.angVel, rx = px - this.com.x, ry = py - this.com.y, rz = pz - this.com.z;
    var vx = v.x + om.y * rz - om.z * ry, vy = v.y + om.z * rx - om.x * rz, vz = v.z + om.x * ry - om.y * rx;

    // Spring and damper (the sink's vertical motion counts as ground velocity for the damper only)
    var vys = vy - groundUp;
    var compressionSpeed = -(vx * ux + vys * uy + vz * uz);
    if (ny < LEVEL_GROUND_NORMAL) {
      var exact = -(vx * nx + vys * ny + vz * nz) / Math.max(ux * nx + uy * ny + uz * nz, MIN_STRUT_ALIGNMENT);
      compressionSpeed = lerp(exact, compressionSpeed, inverseLerp(TILTED_GROUND_NORMAL, LEVEL_GROUND_NORMAL, ny));
    }
    var compression = travel - w.springLength;
    w.compression = compression;
    var susF = w.axle.springRate * compression + w.axle.damperRate * compressionSpeed;
    var xb = w.axle.bumpStart > 0 ? compression - w.axle.bumpStart : 0;
    // (hydraulic / rubber stop: it absorbs the landing instead of giving it back — while extending only a fifth of its force)
    if (xb > 0) susF += s.bumpStopRate * xb * xb * (compressionSpeed > 0 ? 1 : 0.2) + s.bumpStopDamp * w.axle.damperRate * Math.max(0, compressionSpeed) * Math.min(1, xb / 0.02);
    w.suspensionForce = Math.max(0, susF);

    // Wheel frame in the ground plane: heading = body forward turned by the steer angle about body up (+ = right)
    var sa = w.steerAngle * DEG_TO_RAD, cs = Math.cos(sa), sn = Math.sin(sa);
    var hx = M[0] * cs + M[2] * sn, hy = M[3] * cs + M[5] * sn, hz = M[6] * cs + M[8] * sn;
    var hn = hx * nx + hy * ny + hz * nz;
    var fx = hx - nx * hn, fy = hy - ny * hn, fz = hz - nz * hn;
    var fl = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;
    // right = forward x normal (right-handed frame)
    var rrx = fy * nz - fz * ny, rry = fz * nx - fx * nz, rrz = fx * ny - fy * nx;
    w.fx = fx; w.fy = fy; w.fz = fz; w.rx = rrx; w.ry = rry; w.rz = rrz;
    w.forwardSpeed = vx * fx + vy * fy + vz * fz;
    w.sideSpeed = vx * rrx + vy * rry + vz * rrz;
  };

  VFCar.prototype._updateAxleContacts = function (ax, ground, surface) {
    this._updateContact(ax.left, ground, surface);
    this._updateContact(ax.right, ground, surface);
    if (ax.antiRollRate > 0) {   // Anti-roll bar
      var cl = ax.left.isGrounded ? ax.left.compression : 0, cr = ax.right.isGrounded ? ax.right.compression : 0;
      var f = (cl - cr) * ax.antiRollRate;
      if (ax.left.isGrounded) ax.left.suspensionForce = Math.max(0, ax.left.suspensionForce + f);
      if (ax.right.isGrounded) ax.right.suspensionForce = Math.max(0, ax.right.suspensionForce - f);
    }
    ax.left.load = ax.left.isGrounded ? ax.left.suspensionForce : 0;
    ax.right.load = ax.right.isGrounded ? ax.right.suspensionForce : 0;
  };

  // ------------------------------------------------------------------ Steering (Ackermann, Steering assist)
  VFCar.prototype._axleSteer = function (ax, steer) {
    var offset = ax.position - this.turnCenter;
    if (Math.abs(offset) < 1e-6 || steer === 0) { ax.left.steerAngle = 0; ax.right.steerAngle = 0; return; }
    var turnRadius = this.minTurnRadius / Math.abs(steer), half = ax.track * 0.5;
    var inner = Math.atan2(offset, turnRadius - half) * RAD_TO_DEG;
    var outer = Math.atan2(offset, turnRadius + half) * RAD_TO_DEG;
    if (steer > 0) { ax.left.steerAngle = outer; ax.right.steerAngle = inner; }
    else { ax.left.steerAngle = -inner; ax.right.steerAngle = -outer; }
  };

  // lv = local velocity (fwd, up, right), lw = local angular velocity
  VFCar.prototype._limitedSteerAngle = function (w, lv, lw, strength, counterStrength, closingDeg) {
    var steerAngle = w.steerAngle;
    if (steerAngle === 0) return steerAngle;
    var c = this.comLocal, ml = w.mountLocal;
    var rx = ml.x - c.x, ry = ml.y - c.y, rz = ml.z - c.z;
    var mvF = lv[0] + lw[1] * rz - lw[2] * ry;   // forward
    var mvR = lv[2] + lw[0] * ry - lw[1] * rx;   // right
    var speed = Math.sqrt(mvF * mvF + mvR * mvR);
    var travelAngle = Math.atan2(mvR * signPos(mvF), Math.abs(mvF)) * RAD_TO_DEG;
    var f = Math.max(strength, counterStrength);
    f *= inverseLerp(STEER_LIMIT_START_SPEED, STEER_LIMIT_FULL_SPEED, speed) * inverseLerp(SIDEWAYS_ANGLE, SIDEWAYS_START_ANGLE, Math.abs(travelAngle));
    if (f === 0) return steerAngle;
    var closing = closingDeg * signPos(steerAngle), maxSlip = w.peakSlipAngle;
    var limited = clamp(steerAngle, travelAngle - maxSlip - closing, travelAngle + maxSlip - closing);
    limited = steerAngle > 0 ? clamp(limited, 0, steerAngle) : clamp(limited, steerAngle, 0);
    return lerp(steerAngle, limited, f);
  };

  VFCar.prototype._steerLimit = function (steer, fwd, right, yawRate, rearSlipAngle, driftIntent, counterSteer, dt) {
    var speedSquared = Math.max(fwd * fwd + right * right, MIN_SPEED_SQUARED);
    var g = this.s.gravity;
    var peakGrip = this.latCurve.peakValue() * this.minSurfaceGrip;
    var gripSteer = peakGrip * g * this.minTurnRadius / speedSquared;
    // reach
    var rearSlip = rearSlipAngle / this.vehiclePeakSlipAngle;
    var room = lerp(MAX_REACH, BASE_REACH, inverseLerp(REAR_GRIP, REAR_SLIDING, rearSlip));
    var asksMore = Math.abs(steer) > this.reach * gripSteer;
    var target = asksMore ? room : BASE_REACH;
    var rate = target > this.reach ? REACH_GROWTH : (room < this.reach ? REACH_BACK : REACH_DECAY);
    this.reach = clamp(moveTowards(this.reach, target, rate * dt), BASE_REACH, MAX_REACH);

    var maxSteer = this.reach * gripSteer;
    var limited = clamp(steer, -maxSteer, maxSteer);
    if (fwd > MIN_LEAD_SPEED) {
      var yawingSteer = yawRate * this.minTurnRadius / fwd;
      var led = limited + LEAD * (limited - yawingSteer);
      limited = steer > 0 ? clamp(led, 0, steer) : clamp(led, steer, 0);
    }
    limited = lerp(limited, steer, counterSteer);
    limited = lerp(limited, steer, driftIntent);
    var rollSteer = this.rollGrip * g * this.minTurnRadius / speedSquared;
    return clamp(limited, -rollSteer, rollSteer);
  };

  // ------------------------------------------------------------------ Drive (Engine, Clutch, Gearbox, Engine braking)
  VFCar.prototype._gearRatio = function () {
    var gb = this.s.gearbox;
    return (this.gear < 0 ? -gb.reverseRatio : gb.ratios[this.gear - 1]) * gb.finalDrive;
  };
  VFCar.prototype._drivenSpeeds = function () {
    var sumW = 0, sumT = 0, sumR = 0, tot = 0, totR = 0, contact = false, minPk = Infinity;
    for (var a = 0; a < 2; a++) {
      var ax = this.axles[a], sh = ax.driveShare;
      if (!(sh > 0)) continue;
      var L = ax.left, R = ax.right;
      sumW += sh * 0.5 * (L.angularVelocity + R.angularVelocity);
      sumT += sh * 0.5 * (L.turningAngularVelocity + R.turningAngularVelocity);
      // road speed only from driven wheels on the ground (an airborne wheel reads 0 and would shift down)
      if (L.isGrounded) { sumR += sh * L.forwardSpeed / L.radius; totR += sh; }
      if (R.isGrounded) { sumR += sh * R.forwardSpeed / R.radius; totR += sh; }
      if (L.isGrounded) minPk = Math.min(minPk, L.lonPeakSlip);
      if (R.isGrounded) minPk = Math.min(minPk, R.lonPeakSlip);
      tot += sh;
      if (L.isGrounded || R.isGrounded) contact = true;
    }
    this.drivenWheelSpeed = tot > 0 ? sumW / tot : 0;
    this.drivenTurningSpeed = tot > 0 ? sumT / tot : 0;
    this.drivenRollingSpeed = totR > 0 ? sumR / totR : 0;
    this.drivenPeakSlipNow = minPk < Infinity ? minPk : this.drivenPeakSlip;
    this.hasDrivenGroundContact = contact;
  };
  VFCar.prototype._shift = function (dt) {
    this.shiftTimer -= dt;
    if (this.shiftTimer > 0 || this.gear < 0) return;
    var gb = this.s.gearbox, maxRpm = this.s.engine.maxRpm;
    var roadRpm = Math.abs(this.drivenRollingSpeed * this._gearRatio()) * RAD_PER_SEC_TO_RPM;
    var held = this.isAtLimiter && this.driftIntent <= 0 && roadRpm * (1 + this.drivenPeakSlipNow) > maxRpm - LIMITER_BAND;
    if (this.gear < gb.ratios.length && (roadRpm > Math.min(gb.shiftUpRpm, maxRpm) || held)) { this.gear++; this.shiftTimer = SHIFT_DELAY; }
    else if (roadRpm < gb.shiftDownRpm && this.gear > 1) { this.gear--; this.shiftTimer = SHIFT_DELAY; }
  };
  VFCar.prototype._drive = function (throttleIn, dt) {
    var e = this.s.engine;
    // selectDirection (travel speed)
    if (throttleIn < 0 && this.gear > 0 && this.travelSpeed < DIRECTION_CHANGE_SPEED) this.gear = -1;
    else if (throttleIn > 0 && this.gear < 0 && this.travelSpeed > -DIRECTION_CHANGE_SPEED) this.gear = 1;
    if (this.hasDrivenGroundContact) this._shift(dt);
    var ratio = this._gearRatio();
    var gearboxRpm = this.drivenWheelSpeed * ratio * RAD_PER_SEC_TO_RPM, gearboxSpeed = Math.abs(gearboxRpm);
    var throttle = clamp01(throttleIn * Math.sign(ratio));
    var idle = e.idleRpm, maxRpm = e.maxRpm, release = idle * CLUTCH_RELEASE_FACTOR;
    this.rpm = clamp(this.rpm, idle, maxRpm);
    this.isAtLimiter = false;
    var throttleTorque = this.torqueCurve.evaluate(inverseLerp(idle, maxRpm, this.rpm)) * e.maxTorque * throttle;
    var clutch = clamp01(throttle / CLUTCH_CLOSED_THROTTLE);
    var engineBrake = e.engineBrakeTorque * inverseLerp(release, maxRpm * FULL_ENGINE_BRAKE_SHARE, gearboxSpeed) * Math.sign(gearboxRpm);
    if (throttle > 0 && clutch >= 1) {
      var wheelRpm = Math.abs(this.drivenTurningSpeed * ratio * RAD_PER_SEC_TO_RPM);
      this.rpm = Math.max(wheelRpm, this.launchRpm);
      this.isAtLimiter = wheelRpm > maxRpm - LIMITER_BAND;
      if (this.isAtLimiter) throttleTorque *= inverseLerp(maxRpm, maxRpm - LIMITER_BAND, wheelRpm);
    } else if (throttle > 0) {
      this.rpm += throttleTorque * REV_UP_RATE * dt;
      this.rpm = moveTowards(this.rpm, Math.max(gearboxSpeed, idle), clutch * CLUTCH_PULL_RATE * dt);
    } else if (gearboxSpeed > release) {
      this.rpm = moveTowards(this.rpm, gearboxSpeed, COAST_RATE * dt);
    } else {
      this.rpm = moveTowards(this.rpm, idle, IDLE_RETURN_RATE * dt);
    }
    this.rpm = clamp(this.rpm, idle, maxRpm);
    this.drivelineInertia = e.inertia * ratio * ratio;
    return (throttleTorque * clutch - engineBrake) * ratio;
  };

  // ------------------------------------------------------------------ Tire (grip curves, combined slip, tire force)
  function peakTorque(w) { return w.longitudinalPeakGrip * w.load * w.radius; }

  VFCar.prototype._combineSlip = function (w, slipAngle, longSlip, longGrip, latGrip, out) {
    var latSlip = Math.tan(Math.min(slipAngle, MAX_COMBINED_SLIP_ANGLE));
    var slip = Math.sqrt(longSlip * longSlip + latSlip * latSlip);
    if (slip === 0) { out[0] = longGrip; out[1] = latGrip; return; }
    var lo = longSlip / w.lonPeakSlip, la = latSlip / w.latPeakTan;
    var combined = Math.sqrt(lo * lo + la * la);
    var combinedSlipAngle = Math.atan(combined * w.latPeakTan);
    out[0] = this._evalLong(w, combined * w.lonPeakSlip) * (longSlip / slip);
    out[1] = this._evalLat(w, combinedSlipAngle) * (latSlip / slip);
  };
  var _pair = new Float64Array(2);

  VFCar.prototype._updateGrip = function (w, isBraking, driftGrip, dt) {
    var slipSpeed = w.angularVelocity * w.radius - w.forwardSpeed;
    var forwardSpeed = Math.abs(w.forwardSpeed);
    w.sr = forwardSpeed > 0 ? clamp(slipSpeed / forwardSpeed, -1, 1) : Math.sign(slipSpeed);
    var slipAngle = Math.atan2(Math.abs(w.sideSpeed), forwardSpeed);
    w.slipAngleDeg = slipAngle * RAD_TO_DEG;
    var isHolding = isBraking && forwardSpeed < HOLD_SPEED;
    w.isHolding = isHolding;
    var isLocked = isBraking && w.angularVelocity === 0 && !w.isAntiLocked;
    // updateSpinning
    var torque = Math.abs(w.driveTorque), pk = peakTorque(w);
    var isOverloaded = torque > SPIN_OVERLOAD * pk;
    var isLoose = w.hasOwnSpin && w.axle.driveShare > 0
      && (torque > pk || Math.abs(slipSpeed) > Math.max(w.lonPeakSlip * forwardSpeed, MIN_SPIN_SPEED));
    w.isSpinning = isOverloaded || isLoose;
    w.isRolling = !isHolding && !isLocked && !w.isSpinning;

    var gripSlip = w.isRolling
      ? (w.isAntiLockActive ? w.lonPeakSlip : Math.min(Math.abs(w.sr), w.lonPeakSlip))
      : Math.abs(w.sr);
    var longTarget = this._evalLong(w, gripSlip);
    var latTarget = this._evalLat(w, slipAngle);
    if (!isHolding && (isLocked || w.isSpinning)) {
      var longSlip = w.isSpinning && forwardSpeed > 0 ? Math.abs(slipSpeed) / forwardSpeed : Math.abs(w.sr);
      var rollingLateral = latTarget;
      this._combineSlip(w, slipAngle, longSlip, longTarget, latTarget, _pair);
      longTarget = _pair[0]; latTarget = _pair[1];
      if (w.isSpinning && !isLocked) latTarget = lerp(latTarget, rollingLateral, driftGrip);
    }
    longTarget *= Math.sign(w.sr);
    latTarget *= -Math.sign(w.sideSpeed);
    if (isHolding) longTarget = -Math.sign(w.forwardSpeed);
    longTarget *= w.surfaceGrip;
    latTarget *= w.surfaceGrip;
    w.longitudinalGrip = lerp(w.longitudinalGrip, longTarget, Math.abs(slipSpeed) * dt / this.s.longitudinalRelaxation);
    w.lateralGrip = lerp(w.lateralGrip, latTarget, Math.abs(w.sideSpeed) * dt / this.s.lateralRelaxation);
  };

  VFCar.prototype._applyTireForce = function (w, isBraking, driftGrip, dt, slipStep) {
    var M = this._m;
    w.load = w.suspensionForce;
    var upright = M[4];
    if (w.ny < STEEP_GROUND_NORMAL) {
      upright = lerp(M[1] * w.nx + M[4] * w.ny + M[7] * w.nz, M[4], Math.max(w.ny, 0) / STEEP_GROUND_NORMAL);
    }
    var normalForce = w.suspensionForce * upright;
    this._updateGrip(w, isBraking, driftGrip, dt);
    // Torque limit (a rolling wheel's one-step slip uses the guide's 50 Hz step, see LEGGIMI)
    if (!(isBraking && Math.abs(w.forwardSpeed) < HOLD_SPEED)) {
      var inertia = w.isSpinning ? w.inertia + w.drivelineInertia : w.inertia;
      var step = w.isSpinning ? dt : slipStep;
      var wheelTorque = Math.max(inertia * Math.abs(w.angularVelocity - w.forwardSpeed / w.radius) / step, w.brakeTorque);
      var maxGrip = w.load > 0 ? wheelTorque / w.radius / w.load : 0;
      w.longitudinalGrip = clamp(w.longitudinalGrip, -maxGrip, maxGrip);
    }
    // Friction circle
    w.corneringGrip = w.lateralGrip;
    if (w.isRolling && w.isAntiLocked) {
      var lo = w.longitudinalGrip / w.longitudinalPeakGrip, la = w.lateralGrip / w.lateralPeakGrip;
      var comb = Math.sqrt(lo * lo + la * la);
      if (comb > 1) { w.longitudinalGrip /= comb; w.lateralGrip /= comb; }
    }
    if (w.isRolling) {
      w.sr = this.slipSearch.slipAtGrip(Math.abs(w.longitudinalGrip) / w.surfaceGrip) * w.lonPeak * Math.sign(w.longitudinalGrip);
    }
    var longF = w.longitudinalGrip * w.load;
    var rollF = -w.roll * w.load * clamp(w.forwardSpeed / ROLLING_RESISTANCE_SPEED, -1, 1);
    var latF = w.lateralGrip * w.load;
    var a = longF + rollF;
    this._addForceAt(w.nx * normalForce + w.fx * a + w.rx * latF,
                     w.ny * normalForce + w.fy * a + w.ry * latF,
                     w.nz * normalForce + w.fz * a + w.rz * latF, w.px, w.py, w.pz);
  };

  function resetTire(w) {
    w.isHolding = false;
    w.load = 0; w.longitudinalGrip = 0; w.lateralGrip = 0; w.corneringGrip = 0;
    w.sr = 0; w.slipAngleDeg = 0; w.isSpinning = false; w.isRolling = false;
  }

  // ------------------------------------------------------------------ Wheel step (Wheel spin, Brakes, ABS)
  VFCar.prototype._wheelSim = function (w, driveTorque, dlI, brakeTorque, handbrakeTorque, spinBrake, A, dt, slipStep) {
    w.isAntiLockActive = false;
    var isWithinPeak = false;
    if (A.antiLock > 0 && w.isGrounded) {
      var lat = w.lateralPeakGrip > 0 ? Math.min(Math.abs(w.corneringGrip) / w.lateralPeakGrip, 1) : 1;
      var share = Math.max(Math.sqrt(1 - lat * lat), MIN_CORNERING_BRAKE_SHARE);
      var peak = peakTorque(w) * lerp(1, share, A.corneringBrakes);
      var limited = fade(brakeTorque, Math.min(brakeTorque, peak), A.antiLock);
      w.isAntiLockActive = limited < brakeTorque && Math.abs(w.forwardSpeed) >= HOLD_SPEED;
      isWithinPeak = limited <= peak;
      brakeTorque = limited;
      if (w.isAntiLockActive && driveTorque * w.forwardSpeed < 0) driveTorque = fade(driveTorque, 0, A.antiLock);
    }
    w.driveTorque = driveTorque;
    w.drivelineInertia = dlI;
    w.isAntiLocked = isWithinPeak && brakeTorque > 0 && brakeTorque >= handbrakeTorque;
    w.brakeTorque = Math.max(brakeTorque, handbrakeTorque);

    if (w.isGrounded) this._applyTireForce(w, w.brakeTorque > 0, A.driftGrip, dt, slipStep);
    else resetTire(w);

    var inertia = w.inertia + dlI;
    if (w.isGrounded && !w.isSpinning) {
      w.angularVelocity = w.forwardSpeed / w.radius + (driveTorque / w.inertia) * slipStep;
    } else {
      var spin = w.hasOwnSpin ? w.angularVelocity : w.shownAngularVelocity;
      spin += ((driveTorque - w.longitudinalGrip * w.load * w.radius) / inertia) * dt;
      w.angularVelocity = w.isGrounded
        ? moveTowards(spin, w.forwardSpeed / w.radius, (spinBrake / inertia) * dt)
        : moveTowards(spin, 0, (AIRBORNE_DRAG_TORQUE / inertia) * dt);
    }
    w.hasOwnSpin = !w.isGrounded || w.isSpinning;
    w.angularVelocity = moveTowards(w.angularVelocity, 0,
      (w.brakeTorque / (w.hasOwnSpin ? inertia : w.inertia)) * (w.hasOwnSpin ? dt : slipStep));
    w.shownAngularVelocity = w.isRolling
      ? (w.forwardSpeed + w.sr * Math.abs(w.forwardSpeed)) / w.radius
      : w.angularVelocity;
    w.turningAngularVelocity = w.hasOwnSpin ? w.angularVelocity : w.forwardSpeed / w.radius;
  };

  // ------------------------------------------------------------------ Axle step (TC, differential, traction brake)
  VFCar.prototype._axleSim = function (ax, driveTorque, dlI, brakeT, hbT, A, dt, slipStep) {
    var L = ax.left, R = ax.right;
    if (A.traction > 0) {
      var sg = Math.sign(driveTorque);
      // slip in units of the guide tire (thresholds 0.2..0.6 scale with the surface peak slip)
      var spinL = L.isGrounded ? Math.max(0, L.sr * sg) / L.lonPeak : 0, spinR = R.isGrounded ? Math.max(0, R.sr * sg) / R.lonPeak : 0;
      var target = lerp(1 - inverseLerp(TRACTION_SLIP_START, TRACTION_SLIP_FULL, Math.max(spinL, spinR)), A.driftDrive, A.driftIntent);
      var rate = target < ax.tractionScale ? TRACTION_CUT_RATE : TRACTION_RECOVER_RATE;
      ax.tractionScale = moveTowards(ax.tractionScale, target, rate * dt);
      driveTorque *= fade(1, ax.tractionScale, A.traction);
    }
    var tl = driveTorque * 0.5, tr = driveTorque * 0.5;
    var ls = L.hasOwnSpin, rs = R.hasOwnSpin;
    if (ax.limitedSlip > 0 && (ls || rs)) {
      var dir = signPos(driveTorque);
      var diff = (L.turningAngularVelocity - R.turningAngularVelocity) * dir;
      var transfer = ax.limitedSlip * Math.abs(driveTorque) * 0.5 * clamp(diff / LIMITED_SLIP_FULL_DIFFERENCE, -1, 1);
      tl -= transfer * dir; tr += transfer * dir;
    }
    var wI = dlI * (ls && rs ? 0.5 : 0.25);
    var sbL = 0, sbR = 0;
    ax.tractionBrakeTorque = 0;
    if (A.traction > 0) {
      var lp = peakTorque(L), rp = peakTorque(R);
      var leftWeak = lp < rp, weak = leftWeak ? L : R;
      var weakT = Math.abs(leftWeak ? tl : tr), strongT = Math.abs(leftWeak ? tr : tl);
      var weakP = Math.min(lp, rp), strongP = Math.max(lp, rp);
      var excess = Math.max(0, weakT - weakP);
      var strongOver = strongP > 0 ? strongT / strongP : Infinity;
      var strength = (1 - inverseLerp(1, SPIN_OVERLOAD, strongOver)) * (1 - A.tractionBrakeRelease) * A.traction;
      var tgt = (weakT >= TRACTION_BRAKE_READY_SHARE * weakP || weak.hasOwnSpin) && strength > 0 ? 1 : 0;
      var r2 = tgt > ax.tractionBrakeLevel ? TRACTION_BRAKE_BUILD_RATE : TRACTION_BRAKE_RELEASE_RATE;
      ax.tractionBrakeLevel = moveTowards(ax.tractionBrakeLevel, tgt, r2 * dt);
      if (weak.hasOwnSpin && weak.isGrounded) {
        var spinv = Math.abs(weak.angularVelocity - weak.forwardSpeed / weak.radius);
        var sb = (weak.inertia + wI) * spinv / SPIN_STOP_TIME * strength * ax.tractionBrakeLevel;
        if (leftWeak) sbL = sb; else sbR = sb;
      }
      ax.tractionBrakeTorque = excess * strength * ax.tractionBrakeLevel;
      if (ax.tractionBrakeTorque > 0) {
        if (leftWeak) tl = moveTowards(tl, 0, ax.tractionBrakeTorque); else tr = moveTowards(tr, 0, ax.tractionBrakeTorque);
      }
    }
    this._wheelSim(L, tl, wI, brakeT, hbT, sbL, A, dt, slipStep);
    this._wheelSim(R, tr, wI, brakeT, hbT, sbR, A, dt, slipStep);
  };

  // ------------------------------------------------------------------ Input layer (Keyboard input and pedal ramps)
  VFCar.prototype._inputLayer = function (input, dt) {
    var s = this.s;
    var steer = clamp(+input.steer || 0, -1, 1);
    var thr = clamp01(+input.throttle || 0), brk = clamp01(+input.brake || 0);
    var hb = input.handbrake === true ? 1 : clamp01(+input.handbrake || 0);
    var travel = this.travelSpeed;
    var thrKey = 0, brkKey = 0;
    // Direction (module input layer): brake key asks for reverse near standstill, throttle brakes while reversing
    if (this.gear < 0) {
      if (thr > 0 && travel < -DIRECTION_CHANGE_SPEED) brkKey = thr;
      else if (thr > 0) thrKey = thr;
      else if (brk > 0) thrKey = -brk;
    } else {
      if (brk > 0 && thr === 0 && travel < DIRECTION_CHANGE_SPEED) thrKey = -brk;
      else { thrKey = thr; brkKey = brk; }
    }
    // Parking hold (module): no pedal, (nearly) stopped, on the ground
    if (s.autoHold && thrKey === 0 && brkKey === 0 && hb === 0 && Math.abs(travel) < AUTO_HOLD_SPEED && !this.airborne) brkKey = 1;

    // Throttle ramp + throttle limit
    var key = Math.abs(thrKey), dirSign = signPos(thrKey), throttle;
    if (s.pedalRamps) {
      if (key === 0 || dirSign !== this.rampSign) { this.rampThrottle = 0; this.pullingThrottle = -1; this.onTopHeld = 0; this.rampSign = dirSign; }
      if (key > 0) {
        if (this.pullingThrottle < 0) {
          this.rampThrottle = moveTowards(this.rampThrottle, key, CATCH_UP_RATE * dt);
          if (this.forwardAccel * dirSign >= PULLING_ACCELERATION || this.rampThrottle >= key) this.pullingThrottle = this.rampThrottle;
        } else {
          this.onTopHeld += dt;
          var buildUp = lerp(BUILD_UP_TIME, BUILD_UP_TIME_FAST, inverseLerp(30 / 3.6, 80 / 3.6, Math.abs(travel)));
          var sh = clamp01(this.onTopHeld / buildUp);
          this.rampThrottle = lerp(this.pullingThrottle, key, sh * sh);
        }
      }
      // limit backs off past the driven tires' peak, grows back 10 % per 50 Hz step while they grip
      if (this.driveOverload > 1) this.throttleLimit = Math.max(THROTTLE_LIMIT_FLOOR, this.throttleLimit / Math.pow(this.driveOverload, dt / GUIDE_STEP));
      else this.throttleLimit = Math.min(1, this.throttleLimit * Math.pow(1 + THROTTLE_LIMIT_GROWTH, dt / GUIDE_STEP));
      throttle = key > 0 ? lerp(Math.min(this.rampThrottle, this.throttleLimit), key, this.driftIntent) * dirSign : 0;
    } else throttle = thrKey;

    // Brake ramp (with anti-lock brakes on)
    var brake = 0;
    if (brkKey > 0) {
      this.brakeHeld += dt;
      if (s.pedalRamps && this.assistAbs > 0) {
        var bs = clamp01(this.brakeHeld / BRAKE_BUILD_UP_TIME);
        brake = travel < 2 ? brkKey : (bs < 1 ? Math.min(brkKey, this._brakeAtTotalPeak() * bs) : brkKey);
      } else brake = brkKey;
    } else this.brakeHeld = 0;

    var o = this._in;
    o.steer = steer; o.throttle = throttle; o.brake = brake; o.handbrake = hb;
    return o;
  };
  VFCar.prototype._brakeAtTotalPeak = function () {
    var peak = 0, full = 0;
    for (var i = 0; i < 4; i++) {
      var w = this.wheels[i], t = this.s.maxBrakeTorque * w.axle.brakeShare;
      if (t > 0 && w.isGrounded) { peak += peakTorque(w); full += t; }
    }
    return full > 0 ? clamp01(peak / full) : 1;
  };

  // ------------------------------------------------------------------ The physics step in order
  var _lv = new Float64Array(3), _lw = new Float64Array(3);

  VFCar.prototype.step = function (h, input, env) {
    var dt = h, s = this.s, M = this._m, ground = env.ground;
    var slipStep = Math.max(dt, GUIDE_STEP);
    this._dt = dt;
    this._updateRotation();
    this._syncOrigin();

    // Input layer (ramps, reverse, parking hold)
    var inp = this._inputLayer(input || {}, dt);

    // 2. Local velocities (ground is static), slide angles
    var v = this.vel, om = this.angVel, c = this.comLocal;
    _lv[0] = M[0] * v.x + M[3] * v.y + M[6] * v.z; _lv[1] = M[1] * v.x + M[4] * v.y + M[7] * v.z; _lv[2] = M[2] * v.x + M[5] * v.y + M[8] * v.z;
    _lw[0] = M[0] * om.x + M[3] * om.y + M[6] * om.z; _lw[1] = M[1] * om.x + M[4] * om.y + M[7] * om.z; _lw[2] = M[2] * om.x + M[5] * om.y + M[8] * om.z;
    var fwd = _lv[0], right = _lv[2];
    var yawRate = -_lw[1];   // positive turning right (guide)
    var rrx = this.turnCenter - c.x, rry = -c.y, rrz = -c.z;   // rear axle (on the ground) from the CoM
    var rearF = _lv[0] + _lw[1] * rrz - _lw[2] * rry, rearR = _lv[2] + _lw[0] * rry - _lw[1] * rrx;
    this.slideAngle = Math.atan2(Math.abs(right), Math.abs(fwd)) * RAD_TO_DEG;
    var rearSlideAngle = Math.atan2(Math.abs(rearR), Math.abs(rearF)) * RAD_TO_DEG;
    var slideRate = (this.slideAngle - this.previousSlideAngle) / dt;
    this.previousSlideAngle = this.slideAngle;

    // 3. Driver intent: drift intent (handbrake), counter-steer share
    var speedSq = fwd * fwd + right * right;
    if (inp.handbrake > 0) this.driftIntent = moveTowards(this.driftIntent, 1, DRIFT_INTENT_RISE * inp.handbrake * dt);
    else if (!(speedSq > MIN_SLIDE_SPEED_SQUARED && rearSlideAngle >= this.vehiclePeakSlipAngle)) this.driftIntent = moveTowards(this.driftIntent, 0, DRIFT_INTENT_FALL * dt);
    var rearCounterSlide = inp.steer * rearR * rearF > 0 ? rearSlideAngle : 0;
    var rearShare = inverseLerp(0, COUNTER_STEER_FADE_ANGLE, rearCounterSlide);
    if (rearShare > 0) this.counterSteerSide = signPos(inp.steer);
    this.rearCounterSteered = Math.max(rearShare, moveTowards(this.rearCounterSteered, 0, dt / COUNTER_STEER_MEMORY));
    var heading = Math.atan2(Math.abs(right), fwd) * RAD_TO_DEG;
    var counterSteer = (inp.steer * this.counterSteerSide > 0 ? this.rearCounterSteered : 0) * inverseLerp(BACKWARDS_ANGLE, SPINNING_ANGLE, heading);

    // 4a. Steering assist on the input
    var steering = this.assistSteer * lerp(1, REVERSE_STEERING_HELP, inverseLerp(-REVERSE_FADE_START, -REVERSE_FADE_END, this.travelSpeed));
    var steer = inp.steer;
    if (steering > 0) {
      var freeCounterSteer = counterSteer * inverseLerp(0.5 * this.vehiclePeakSlipAngle, this.vehiclePeakSlipAngle, Math.max(rearCounterSlide, this.slideAngle));
      var rearSlip = Math.max(this.axles[1].left.slipAngleDeg, this.axles[1].right.slipAngleDeg);
      var limited = this._steerLimit(steer, fwd, right, yawRate, rearSlip, this.driftIntent, freeCounterSteer, dt);
      steer = fade(steer, limited, steering);
    }
    // 4b/4c. Per axle: Ackermann, wheel limit, contacts
    this.Fx = 0; this.Fy = 0; this.Fz = 0; this.Tx = 0; this.Ty = 0; this.Tz = 0;
    for (var a = 0; a < 2; a++) {
      var ax = this.axles[a];
      this._axleSteer(ax, steer);
      if (steering > 0) {
        var closing = counterSteer * Math.max(0, -slideRate) * COUNTER_STEER_LEAD;
        var st = (1 - this.driftIntent) * steering, cst = counterSteer * steering;
        ax.left.steerAngle = this._limitedSteerAngle(ax.left, _lv, _lw, st, cst, closing);
        ax.right.steerAngle = this._limitedSteerAngle(ax.right, _lv, _lw, st, cst, closing);
      }
      this._updateAxleContacts(ax, ground, env.surface);
    }
    var minSurf = Infinity, grounded = 0;
    for (var i = 0; i < 4; i++) { var wi = this.wheels[i]; if (wi.isGrounded) { grounded++; if (wi.surfaceGrip < minSurf) minSurf = wi.surfaceGrip; } }
    if (grounded > 0) this.minSurfaceGrip = minSurf;

    // 5. Handbrake (drift assist's handbrake limit not used: drift assist off)
    var handbrake = inp.handbrake;

    // 6. Drive torque, speed limit
    this._drivenSpeeds();
    var driveTorque = this._drive(inp.throttle, dt);
    if (s.speedLimit > 0 && driveTorque * this.speedForward > 0) {
      driveTorque *= inverseLerp(s.speedLimit, s.speedLimit - SPEED_LIMIT_BAND, Math.abs(this.speedForward) * 3.6);
    }

    // 7. Assist states
    var FA = this.frontAssists, RA = this.rearAssists;
    RA.driftIntent = FA.driftIntent = this.driftIntent;
    RA.tractionBrakeRelease = this.driftIntent; FA.tractionBrakeRelease = this.driftIntent;
    RA.traction = FA.traction = this.assistTc;
    RA.antiLock = FA.antiLock = this.assistAbs;
    RA.corneringBrakes = (1 - this.driftIntent) * this.assistAbs; FA.corneringBrakes = 0;

    // 8. Per axle: split drive, brakes, TC, differential, wheels
    for (a = 0; a < 2; a++) {
      var ax2 = this.axles[a];
      var share = this.driveShareTotal > 0 ? ax2.driveShare / this.driveShareTotal : 0;
      this._axleSim(ax2, driveTorque * share, this.drivelineInertia * share,
        s.maxBrakeTorque * inp.brake * ax2.brakeShare, s.maxHandbrakeTorque * handbrake * ax2.handbrakeShare,
        ax2.isRear ? RA : FA, dt, slipStep);
    }

    // 9. Air drag at the centre of mass
    var vl = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z), k = -0.5 * AIR_DENSITY * s.dragArea * vl;
    this.Fx += v.x * k; this.Fy += v.y * k; this.Fz += v.z * k;

    // Rigid body: gravity, semi-implicit Euler
    this._integrate(dt);
    this._bodyContacts(ground, dt);

    // 10. Speeds for the next step
    this._updateRotation();
    this._syncOrigin();
    var sf = v.x * M[0] + v.y * M[3] + v.z * M[6];
    var side = v.x * M[2] + v.y * M[5] + v.z * M[8];
    var accRaw = (sf - this.speedForward) / dt;
    this.forwardAccel += (accRaw - this.forwardAccel) * clamp01(dt / 0.05);
    this.speedForward = sf;
    this.travelSpeed = sf;
    if (sf < 0) {
      var planar = Math.sqrt(sf * sf + side * side);
      if (planar >= SLIDE_SPEED && Math.abs(side) > -sf * BACKWARDS_TOLERANCE) this.travelSpeed = planar;
    }

    // Throttle limit input for the next step: the largest share of its peak a driven wheel carried
    var over = 0;
    for (i = 0; i < 4; i++) {
      var w = this.wheels[i];
      if (w.axle.driveShare > 0 && w.isGrounded) { var pk = peakTorque(w); if (pk > 0) over = Math.max(over, Math.abs(w.driveTorque) / pk); }
    }
    // averaged over one guide step (50 Hz), so load flicker on rough ground does not strangle the throttle
    this.driveOverload += (over - this.driveOverload) * Math.min(1, dt / GUIDE_STEP);

    // Peak slip angle the vehicle-level assists read: the rear tires on their current surface
    this.vehiclePeakSlipAngle = 0.5 * (this.axles[1].left.peakSlipAngle + this.axles[1].right.peakSlipAngle);

    // Public outputs
    this.airborne = grounded === 0;
    this.speedKmh = vl * 3.6;
    this.throttleOut = Math.abs(inp.throttle); this.brakeOut = inp.brake;
    this.steerOut = steer;
    for (i = 0; i < 4; i++) {
      var ww = this.wheels[i];
      ww.contact = ww.isGrounded;
      ww.omega = ww.shownAngularVelocity;
      // public slip: the guide's slip ratio, 0 for a wheel holding at standstill (there it means nothing);
      // slipSpeed (m/s, shown spin vs ground) is what tire marks / smoke should read
      ww.slipRatio = ww.isHolding ? 0 : ww.sr;
      ww.slipSpeed = ww.isGrounded ? ww.shownAngularVelocity * ww.radius - ww.forwardSpeed : 0;
      ww.slipAngle = ww.slipAngleDeg * DEG_TO_RAD;
      ww.steer = ww.steerAngle * DEG_TO_RAD;
      ww.steerVisual = moveTowards(ww.steerVisual, ww.steer, VISUAL_STEER_SPEED * dt);
      ww.spinAngle = (ww.spinAngle + ww.shownAngularVelocity * dt) % (2 * Math.PI * 1000);
      if (ww.isGrounded) { ww._point.set(ww.px, ww.py, ww.pz); ww.point = ww._point; ww.normal.set(ww.nx, ww.ny, ww.nz); }
      else { ww.point = null; ww.compression = 0; }
    }
    this._guardNaN();
  };

  VFCar.prototype._integrate = function (dt) {
    var M = this._m, s = this.s, v = this.vel, om = this.angVel, I = this.inertia, iI = this.invI;
    v.x += this.Fx * this.invMass * dt;
    v.y += (this.Fy * this.invMass - s.gravity) * dt;
    v.z += this.Fz * this.invMass * dt;
    // angular, in the body frame with the gyroscopic term
    var wx = M[0] * om.x + M[3] * om.y + M[6] * om.z, wy = M[1] * om.x + M[4] * om.y + M[7] * om.z, wz = M[2] * om.x + M[5] * om.y + M[8] * om.z;
    var tx = M[0] * this.Tx + M[3] * this.Ty + M[6] * this.Tz, ty = M[1] * this.Tx + M[4] * this.Ty + M[7] * this.Tz, tz = M[2] * this.Tx + M[5] * this.Ty + M[8] * this.Tz;
    var Lx = I.x * wx, Ly = I.y * wy, Lz = I.z * wz;
    var gx = wy * Lz - wz * Ly, gy = wz * Lx - wx * Lz, gz = wx * Ly - wy * Lx;
    wx += (tx - gx) * iI.x * dt; wy += (ty - gy) * iI.y * dt; wz += (tz - gz) * iI.z * dt;
    om.set(M[0] * wx + M[1] * wy + M[2] * wz, M[3] * wx + M[4] * wy + M[5] * wz, M[6] * wx + M[7] * wy + M[8] * wz);
    this.com.x += v.x * dt; this.com.y += v.y * dt; this.com.z += v.z * dt;
    var q = this.quat, hx = 0.5 * dt * om.x, hy = 0.5 * dt * om.y, hz = 0.5 * dt * om.z;
    var qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    q.x = qx + (hx * qw + hy * qz - hz * qy);
    q.y = qy + (hy * qw + hz * qx - hx * qz);
    q.z = qz + (hz * qw + hx * qy - hy * qx);
    q.w = qw - (hx * qx + hy * qy + hz * qz);
    q.normalize();
    this._updateRotation();
  };

  // Body box vs heightfield: impulses with friction + position correction (stand-in for a physics engine's collider)
  VFCar.prototype._applyImpulse = function (jx, jy, jz, rx, ry, rz) {
    var M = this._m, iI = this.invI, v = this.vel, om = this.angVel;
    v.x += jx * this.invMass; v.y += jy * this.invMass; v.z += jz * this.invMass;
    var tx = ry * jz - rz * jy, ty = rz * jx - rx * jz, tz = rx * jy - ry * jx;
    var bx = (M[0] * tx + M[3] * ty + M[6] * tz) * iI.x, by = (M[1] * tx + M[4] * ty + M[7] * tz) * iI.y, bz = (M[2] * tx + M[5] * ty + M[8] * tz) * iI.z;
    om.x += M[0] * bx + M[1] * by + M[2] * bz; om.y += M[3] * bx + M[4] * by + M[5] * bz; om.z += M[6] * bx + M[7] * by + M[8] * bz;
  };
  VFCar.prototype._effMass = function (nx, ny, nz, rx, ry, rz) {
    var M = this._m, iI = this.invI;
    var tx = ry * nz - rz * ny, ty = rz * nx - rx * nz, tz = rx * ny - ry * nx;
    var bx = (M[0] * tx + M[3] * ty + M[6] * tz) * iI.x, by = (M[1] * tx + M[4] * ty + M[7] * tz) * iI.y, bz = (M[2] * tx + M[5] * ty + M[8] * tz) * iI.z;
    var wx = M[0] * bx + M[1] * by + M[2] * bz, wy = M[3] * bx + M[4] * by + M[5] * bz, wz = M[6] * bx + M[7] * by + M[8] * bz;
    var cx = wy * rz - wz * ry, cy = wz * rx - wx * rz, cz = wx * ry - wy * rx;
    return this.invMass + nx * cx + ny * cy + nz * cz;
  };
  VFCar.prototype._bodyContacts = function (ground, dt) {
    var M = this._m, P = this.bodyPoints, s = this.s, c = this.comLocal, n = P.length / 3;
    var maxPen = 0, pnx = 0, pny = 1, pnz = 0;
    for (var i = 0; i < n; i++) {
      var lx = P[i * 3] - c.x, ly = P[i * 3 + 1] - c.y, lz = P[i * 3 + 2] - c.z;
      var rx = M[0] * lx + M[1] * ly + M[2] * lz, ry = M[3] * lx + M[4] * ly + M[5] * lz, rz = M[6] * lx + M[7] * ly + M[8] * lz;
      var px = this.com.x + rx, py = this.com.y + ry, pz = this.com.z + rz;
      var gy = ground(px, pz).y, pen = gy - py;
      if (pen <= 0) continue;
      var e = NORMAL_EPS;
      var dhdx = (ground(px + e, pz).y - ground(px - e, pz).y) / (2 * e), dhdz = (ground(px, pz + e).y - ground(px, pz - e).y) / (2 * e);
      var inv = 1 / Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz), nx = -dhdx * inv, ny = inv, nz = -dhdz * inv;
      var v = this.vel, om = this.angVel;
      var vx = v.x + om.y * rz - om.z * ry, vy = v.y + om.z * rx - om.x * rz, vz = v.z + om.x * ry - om.y * rx;
      var vn = vx * nx + vy * ny + vz * nz;
      if (vn < 0) {
        var j = -(1 + s.bodyRestitution) * vn / this._effMass(nx, ny, nz, rx, ry, rz);
        this._applyImpulse(nx * j, ny * j, nz * j, rx, ry, rz);
        vx = v.x + om.y * rz - om.z * ry; vy = v.y + om.z * rx - om.x * rz; vz = v.z + om.x * ry - om.y * rx;
        vn = vx * nx + vy * ny + vz * nz;
        var tx = vx - nx * vn, ty = vy - ny * vn, tz = vz - nz * vn, tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
        if (tl > 1e-6) {
          tx /= tl; ty /= tl; tz /= tl;
          var jt = Math.min(s.bodyFriction * j, tl / this._effMass(tx, ty, tz, rx, ry, rz));
          this._applyImpulse(-tx * jt, -ty * jt, -tz * jt, rx, ry, rz);
        }
      }
      if (pen > maxPen) { maxPen = pen; pnx = nx; pny = ny; pnz = nz; }
    }
    if (maxPen > 0) { var k = 0.8 * maxPen; this.com.x += pnx * k; this.com.y += pny * k; this.com.z += pnz * k; }
  };

  // Safety net: a non-finite state puts the car back at the last good place (counted in car.nanCount).
  VFCar.prototype._guardNaN = function () {
    var v = this.vel, o = this.angVel, p = this.pos, q = this.quat, g = this._lastGood;
    if (isFinite(v.x + v.y + v.z + o.x + o.y + o.z + p.x + p.y + p.z + q.x + q.y + q.z + q.w)) {
      g.x = p.x; g.y = p.y; g.z = p.z; g.yaw = Math.atan2(-this._m[6], this._m[0]);
      return;
    }
    this.nanCount++;
    this.reset({ x: g.x, y: g.y, z: g.z, yaw: g.yaw });
  };

  window.VFAuto = {
    create: function (params) { return new VFCar(params); },
    defaults: DEFAULTS,
    Curve: Curve,
  };
})();
