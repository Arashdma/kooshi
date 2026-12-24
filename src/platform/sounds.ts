/** The short tick of a button. It is made here, not loaded. */
let audio: AudioContext | undefined;
let rest: ReturnType<typeof setTimeout> | undefined;

export function playTap() {
  try {
    audio ??= new AudioContext();
    void audio.resume().catch(() => {});
    const at = audio.currentTime;
    const source = new OscillatorNode(audio);
    const gain = new GainNode(audio, { gain: 0.0001 });
    source.frequency.setValueAtTime(520, at);
    source.frequency.exponentialRampToValueAtTime(340, at + 0.07);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.12, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    source.connect(gain).connect(audio.destination);
    source.start(at);
    source.stop(at + 0.07);
    // An open sound channel costs a phone some battery.
    clearTimeout(rest);
    rest = setTimeout(() => void audio?.suspend().catch(() => {}), 2000);
  } catch {
    // A computer without a sound card. Kooshi is fine without sounds.
  }
}
