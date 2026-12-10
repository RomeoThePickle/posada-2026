import confetti from 'canvas-confetti'

// Colores del papel picado del hero.
const COLORS = ['#e5007d', '#ffd23f', '#16a99a', '#ff8a1f', '#7cc142', '#ffffff', '#9b5de5']

export function celebrate() {
  const base = { colors: COLORS, zIndex: 60, disableForReducedMotion: true }
  confetti({ ...base, particleCount: 170, spread: 110, startVelocity: 52, origin: { y: 0.62 } })

  const end = Date.now() + 1400
  const frame = () => {
    confetti({ ...base, particleCount: 5, angle: 60, spread: 58, origin: { x: 0, y: 0.8 } })
    confetti({ ...base, particleCount: 5, angle: 120, spread: 58, origin: { x: 1, y: 0.8 } })
    if (Date.now() < end) requestAnimationFrame(frame)
  }
  frame()
}

let context: AudioContext | null = null
let noise: AudioBuffer | null = null
let stopRoll: (() => void) | null = null

/** Llamar dentro de un evento del usuario (tap/tecla) para poder sonar después. */
export function unlockAudio() {
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
  } catch {
    context = null
  }
}

function whiteNoise(ac: AudioContext) {
  if (noise) return noise
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
  const channel = noise.getChannelData(0)
  for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1
  return noise
}

/** Redoble de tambor que acelera y crece durante `ms`. */
export function playDrumroll(ms: number) {
  unlockAudio()
  const ac = context
  if (!ac) return
  stopDrumroll()

  const start = ac.currentTime
  const end = start + ms / 1000
  const master = ac.createGain()
  master.gain.setValueAtTime(0.12, start)
  master.gain.exponentialRampToValueAtTime(0.8, end)
  master.connect(ac.destination)

  const snare = ac.createBiquadFilter()
  snare.type = 'bandpass'
  snare.frequency.value = 1800
  snare.Q.value = 0.7
  snare.connect(master)

  const buffer = whiteNoise(ac)
  let at = start
  let gap = 0.075
  while (at < end) {
    const hit = ac.createBufferSource()
    hit.buffer = buffer
    const envelope = ac.createGain()
    envelope.gain.setValueAtTime(0.9, at)
    envelope.gain.exponentialRampToValueAtTime(0.01, at + 0.06)
    hit.connect(envelope).connect(snare)
    hit.start(at, Math.random() * 0.8, 0.07)
    at += gap
    gap = Math.max(0.032, gap * 0.97)
  }

  const stop = () => {
    const now = ac.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setValueAtTime(0.0001, now)
    setTimeout(() => master.disconnect(), 100)
  }
  stopRoll = stop
  setTimeout(() => {
    if (stopRoll === stop) stopRoll = null
  }, ms + 50)
}

export function stopDrumroll() {
  stopRoll?.()
  stopRoll = null
}

/** Platillo + bombo para el momento del ganador. */
export function playCrash() {
  unlockAudio()
  const ac = context
  if (!ac) return
  const now = ac.currentTime

  const cymbal = ac.createBufferSource()
  cymbal.buffer = whiteNoise(ac)
  const highpass = ac.createBiquadFilter()
  highpass.type = 'highpass'
  highpass.frequency.value = 5000
  const cymbalGain = ac.createGain()
  cymbalGain.gain.setValueAtTime(0.55, now)
  cymbalGain.gain.exponentialRampToValueAtTime(0.001, now + 1.8)
  cymbal.connect(highpass).connect(cymbalGain).connect(ac.destination)
  cymbal.start(now)
  cymbal.stop(now + 1.9)

  const kick = ac.createOscillator()
  kick.frequency.setValueAtTime(120, now)
  kick.frequency.exponentialRampToValueAtTime(40, now + 0.4)
  const kickGain = ac.createGain()
  kickGain.gain.setValueAtTime(0.9, now)
  kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6)
  kick.connect(kickGain).connect(ac.destination)
  kick.start(now)
  kick.stop(now + 0.65)
}
