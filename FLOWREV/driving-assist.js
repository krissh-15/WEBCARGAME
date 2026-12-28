// Shared limits for the easier free-drive handling.
export const drivingAssist = {
  speed: 200 / 3.6,
  boostSpeed: 250 / 3.6,
  throttle: .78,
  limiterBand: 1.5
}

export function assistedThrottle(throttle, speed, boosting = false) {
  const limit = boosting ? drivingAssist.boostSpeed : drivingAssist.speed
  const taper = Math.max(0, Math.min(1, (limit - Math.abs(speed)) / drivingAssist.limiterBand))
  return throttle * drivingAssist.throttle * taper
}

export function limitedSpeed(speed, boosting = false, dt = 0) {
  const limit = boosting ? drivingAssist.boostSpeed : drivingAssist.speed
  const ceiling = Math.max(limit, speed - 8 * dt)
  return Math.max(-15, Math.min(drivingAssist.boostSpeed, ceiling, speed))
}
