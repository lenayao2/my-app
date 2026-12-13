// Background sounds that loop quietly to make the library feel like a real
// one. For now there's one: gentle rain (public/sounds/rain.m4a, a 45-second
// loop cut from a CC0 Freesound recording; see the README's Credits).
//
// It plays through the browser's sound mixer (Web Audio), which repeats a
// sound with no gap; a plain audio clip pauses for a moment each time it
// jumps back to the start. The rain gets a mixer of its own, so switching
// it off can freeze it mid-drop and switching it on carries on from there.

const RAIN_FILE = `${import.meta.env.BASE_URL}sounds/rain.m4a`

/** Quiet enough to stay in the background. */
const RAIN_VOLUME = 0.35

/** Anything quieter than this counts as the silence compressed audio adds at each end. */
const SILENCE = 0.0001

let mixer: AudioContext | null = null
let loading: Promise<void> | null = null
/** Whether the rain should be playing, so a quick Off during loading still wins. */
let wanted = false

/** Where the sound in a recording starts and ends, leaving out silence at either end. */
export function soundBounds(samples: Float32Array): { start: number; end: number } {
  let start = 0
  while (start < samples.length && Math.abs(samples[start]) < SILENCE) start++
  let end = samples.length
  while (end > start && Math.abs(samples[end - 1]) < SILENCE) end--
  return { start, end }
}

/** Loads the rain, trims the silence off both ends, and sets it looping. */
async function loadRain(audio: AudioContext) {
  const response = await fetch(RAIN_FILE)
  const decoded = await audio.decodeAudioData(await response.arrayBuffer())
  const samples = decoded.getChannelData(0)
  const { start, end } = soundBounds(samples)
  const trimmed = audio.createBuffer(1, end - start, decoded.sampleRate)
  trimmed.getChannelData(0).set(samples.subarray(start, end))

  const source = audio.createBufferSource()
  source.buffer = trimmed
  source.loop = true
  const volume = audio.createGain()
  volume.gain.value = RAIN_VOLUME
  source.connect(volume).connect(audio.destination)
  source.start()
}

/**
 * Starts the rain, or carries on from where it was paused. Stays quiet if
 * the browser won't play it.
 */
export async function startRain(): Promise<void> {
  if (typeof AudioContext === 'undefined') return
  wanted = true
  // Made and woken straight away, while the click that started it still counts.
  mixer ??= new AudioContext()
  const audio = mixer
  try {
    if (audio.state !== 'running') await audio.resume()
    loading ??= loadRain(audio)
    await loading
    if (!wanted) await audio.suspend()
  } catch {
    // Blocked or missing: the switch should never break the page.
    loading = null
  }
}

/** Pauses the rain where it is. */
export function stopRain() {
  wanted = false
  if (mixer?.state === 'running') void mixer.suspend()
}
