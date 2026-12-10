// צלילי התראה שנוצרים בדפדפן (Web Audio) - בלי קבצי שמע.
// דפדפנים מאפשרים צליל רק אחרי לחיצה ראשונה בעמוד, לכן unlock() נקרא בלחיצה הראשונה.
export type SoundName = "chime" | "bell" | "pop" | "none";

let ctx: AudioContext | null = null;

export function unlockAudio() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx.state === "running";
}
export const audioReady = () => ctx?.state === "running";

function tone(c: AudioContext, freq: number, start: number, dur: number, vol: number, type: OscillatorType = "sine") {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(c.destination);
  o.start(start);
  o.stop(start + dur + 0.05);
}

export function playSound(name: SoundName, volume = 0.7) {
  if (name === "none") return;
  unlockAudio();
  const c = ctx!;
  const t = c.currentTime + 0.03;
  const v = Math.max(0.0002, volume * 0.35);
  if (name === "chime") {
    // שלושה צלילים עולים ושמחים, פעמיים
    [0, 0.9].forEach((o) => [659.25, 783.99, 1046.5].forEach((f, i) => tone(c, f, t + o + i * 0.14, 0.7, v)));
  } else if (name === "bell") {
    [0, 0.8, 1.6].forEach((o) => { tone(c, 880, t + o, 1.2, v); tone(c, 1760, t + o, 0.6, v * 0.35); });
  } else {
    [0, 0.25, 0.5].forEach((o) => tone(c, 600 + o * 400, t + o, 0.15, v, "triangle"));
  }
}
