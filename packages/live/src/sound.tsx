"use client";
import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, Volume2 } from "lucide-react";
import { cn } from "@repo/ui";

/* Warm bell-like chimes: a sine fundamental plus soft overtones with a long exponential decay, through a compressor so
   they are LOUD without distorting. Each role has its own melody so staff can tell them apart without looking. */
export type Chime = "order" | "ready" | "pickup" | "urgent";
let ctx: AudioContext | null = null, master: GainNode | null = null;
export function unlockAudio(): AudioContext | null {
  try {
    if (!ctx) { ctx = new AudioContext(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; master = ctx.createGain(); master.connect(comp); comp.connect(ctx.destination); }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch { return null; }
}
function bell(c: AudioContext, freq: number, at: number, ring: number, vol: number) {
  for (const [mult, amp] of [[1, 1], [2, 0.35], [3, 0.12]] as const) {
    const o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol * amp, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + ring);
    o.connect(g); g.connect(master!); o.start(at); o.stop(at + ring + 0.05);
  }
}
const MELODY: Record<Chime, { notes: number[]; gap: number; ring: number; repeat: number; every: number }> = {
  order: { notes: [523.25, 659.25, 783.99, 1046.5], gap: 0.15, ring: 0.9, repeat: 2, every: 1.1 },      // C-E-G-C rising arpeggio, twice (kitchen)
  ready: { notes: [783.99, 587.33], gap: 0.42, ring: 1.3, repeat: 2, every: 1.3 },                      // soft "ding-dong" (counter)
  pickup: { notes: [659.25, 830.61, 987.77], gap: 0.12, ring: 0.8, repeat: 2, every: 0.9 },             // E-G#-B triple ping (waiter)
  urgent: { notes: [1318.5, 1046.5, 1318.5], gap: 0.14, ring: 0.7, repeat: 3, every: 0.9 },             // brighter, repeated (waiting too long)
};
export function playChime(kind: Chime, volume = 0.8) {
  const c = unlockAudio(); if (!c || !master) return; const m = MELODY[kind], t0 = c.currentTime + 0.03; master.gain.value = Math.max(0, Math.min(1, volume)) * 1.6;
  for (let r = 0; r < m.repeat; r++) m.notes.forEach((f, i) => bell(c, f, t0 + r * m.every + i * m.gap, m.ring, 0.55));
}
/** Desktop/phone notification + vibration, when the user has allowed them. */
export function notifyUser(title: string, body: string) {
  try { if ("Notification" in window && Notification.permission === "granted" && document.hidden) new Notification(title, { body }); } catch { /* unsupported */ }
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* unsupported */ }
}
export function useSound(key: string) {
  const [enabled, setEnabledState] = useState(false), [volume, setVolumeState] = useState(0.8), [locked, setLocked] = useState(false);
  useEffect(() => { try { const e = localStorage.getItem(key + ":on") === "1"; setEnabledState(e); setVolumeState(Number(localStorage.getItem(key + ":vol") ?? 0.8)); setLocked(e); } catch { /* ignore */ } }, [key]);
  useEffect(() => { const un = () => { unlockAudio(); setLocked(false); }; window.addEventListener("pointerdown", un); window.addEventListener("keydown", un); return () => { window.removeEventListener("pointerdown", un); window.removeEventListener("keydown", un); }; }, []);
  const setEnabled = useCallback((v: boolean) => { setEnabledState(v); try { localStorage.setItem(key + ":on", v ? "1" : "0"); } catch { /* ignore */ } if (v) { unlockAudio(); setLocked(false); try { if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission(); } catch { /* ignore */ } } }, [key]);
  const setVolume = useCallback((v: number) => { setVolumeState(v); try { localStorage.setItem(key + ":vol", String(v)); } catch { /* ignore */ } }, [key]);
  const play = useCallback((k: Chime) => { if (enabled) playChime(k, volume); }, [enabled, volume]);
  return { enabled, setEnabled, volume, setVolume, locked, play, test: (k: Chime) => playChime(k, volume) };
}
export function SoundControl({ sound, kind, className }: { sound: ReturnType<typeof useSound>; kind: Chime; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <button onClick={() => sound.setEnabled(!sound.enabled)} aria-pressed={sound.enabled} aria-label={sound.enabled ? "Turn alert sound off" : "Turn alert sound on"} title="Alert sound" className={cn("grid h-11 w-11 place-items-center rounded-field border", sound.enabled ? "border-accent bg-accent-soft text-accent" : "border-line")}>{sound.enabled ? <Bell size={20} /> : <BellOff size={20} />}</button>
      {sound.enabled && <><label className="sr-only" htmlFor={`vol-${kind}`}>Volume</label><input id={`vol-${kind}`} type="range" min={0.2} max={1} step={0.05} value={sound.volume} onChange={(e) => sound.setVolume(Number(e.target.value))} className="w-24 accent-[var(--accent)]" />
        <button onClick={() => sound.test(kind)} className="flex h-11 items-center gap-1 rounded-field border border-line px-3 text-[13px] font-semibold"><Volume2 size={16} aria-hidden />Test</button></>}
    </div>
  );
}
export function SoundBanner({ sound }: { sound: ReturnType<typeof useSound> }) {
  if (!sound.enabled || !sound.locked) return null;
  return <p role="status" className="bg-info-bg px-4 py-2 text-center font-semibold text-info">Tap anywhere to activate alert sound</p>;
}
