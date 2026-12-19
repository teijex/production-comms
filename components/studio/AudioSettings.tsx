"use client";
import { useEffect, useRef, useState } from "react";
import { Volume2, X } from "lucide-react";
import {
  MicPipeline, describeMicError, listAudioDevices, supportsSinkId, type MicSettings,
} from "@/lib/studio/mic";
import { cn } from "@/lib/utils";

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div>
        <p className="text-sm font-semibold text-white">{label}</p>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
      <button
        type="button" role="switch" aria-checked={on} aria-label={label}
        onClick={() => onChange(!on)}
        className={cn("relative h-6 w-11 shrink-0 rounded-full transition", on ? "bg-signal" : "bg-white/15")}
      >
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all", on ? "left-5" : "left-0.5")} />
      </button>
    </div>
  );
}

export default function AudioSettings({
  settings, onChange, onClose,
}: { settings: MicSettings; onChange: (s: MicSettings) => void; onClose: () => void }) {
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);
  const [testing, setTesting] = useState(false);
  const [monitor, setMonitor] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState<ReturnType<MicPipeline["applied"]> | null>(null);
  const testRef = useRef<MicPipeline | null>(null);
  const monitorRef = useRef(false);
  monitorRef.current = monitor;

  const encSupported =
    typeof navigator !== "undefined" && !!navigator.mediaDevices?.getSupportedConstraints?.().noiseSuppression;

  async function loadDevices() {
    try {
      const d = await listAudioDevices();
      setInputs(d.inputs);
      setOutputs(d.outputs);
    } catch { /* ignore */ }
  }

  useEffect(() => {
    loadDevices();
    navigator.mediaDevices?.addEventListener?.("devicechange", loadDevices);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", loadDevices);
  }, []);

  useEffect(() => {
    if (!testing) return;
    let raf = 0;
    let cancelled = false;
    let pipe: MicPipeline | null = null;
    (async () => {
      try {
        pipe = await MicPipeline.create(settings);
      } catch (e) {
        setError(describeMicError(e));
        setTesting(false);
        return;
      }
      if (cancelled) { pipe.stop(); return; }
      testRef.current = pipe;
      pipe.setMonitor(monitorRef.current);
      setApplied(pipe.applied());
      loadDevices();
      const loop = () => { setLevel(pipe!.level()); raf = requestAnimationFrame(loop); };
      loop();
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      pipe?.stop();
      testRef.current = null;
    };
  }, [testing, settings.deviceId, settings.enc, settings.echo, settings.agc]);

  useEffect(() => { testRef.current?.setSensitivity(settings.sensitivity); }, [settings.sensitivity]);
  useEffect(() => { testRef.current?.setMonitor(monitor); }, [monitor]);

  async function playTone() {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      g.gain.value = 0.15;
      osc.frequency.value = 880;
      const dest = ctx.createMediaStreamDestination();
      osc.connect(g).connect(dest);
      const el = new Audio();
      el.srcObject = dest.stream;
      if (settings.outputId && supportsSinkId()) await (el as any).setSinkId(settings.outputId).catch(() => {});
      await el.play();
      osc.start();
      setTimeout(() => { osc.stop(); el.pause(); ctx.close(); }, 700);
    } catch { setError("Could not play the test tone."); }
  }

  const set = (patch: Partial<MicSettings>) => onChange({ ...settings, ...patch });
  const yn = (v?: boolean) => (v === undefined ? "unknown" : v ? "ON" : "OFF");

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center" role="dialog" aria-modal="true" aria-label="Audio settings">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal-900 p-5 sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Audio settings</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-white hover:bg-white/10"><X className="h-5 w-5" /></button>
        </div>

        {error && <p role="alert" className="mb-3 rounded-lg border border-alert/40 bg-alert/10 px-3 py-2 text-sm text-red-300">{error}</p>}

        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="mic">Microphone</label>
            <select id="mic" className="input" value={settings.deviceId} onChange={(e) => set({ deviceId: e.target.value })}>
              <option value="">System default</option>
              {inputs.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>)}
            </select>
          </div>

          {supportsSinkId() ? (
            <div>
              <label className="label" htmlFor="out">Audio output</label>
              <select id="out" className="input" value={settings.outputId} onChange={(e) => set({ outputId: e.target.value })}>
                <option value="">System default</option>
                {outputs.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Output ${i + 1}`}</option>)}
              </select>
            </div>
          ) : (
            <p className="text-xs text-slate-500">This browser does not allow choosing an audio output. The system default is used.</p>
          )}

          <div className="divide-y divide-white/5 rounded-xl border border-white/10 px-4">
            <Toggle on={settings.enc} onChange={(v) => set({ enc: v })} label="Environmental Noise Cancellation (ENC)"
              hint="Reduces crowd, fan and generator noise on your microphone before it is sent." />
            <Toggle on={settings.echo} onChange={(v) => set({ echo: v })} label="Echo cancellation"
              hint="Prevents your speakers feeding back into your microphone." />
            <Toggle on={settings.agc} onChange={(v) => set({ agc: v })} label="Automatic gain control"
              hint="Keeps your voice at a steady level." />
            <Toggle on={settings.ducking} onChange={(v) => set({ ducking: v })} label="Director priority"
              hint="Lowers other voices on your device while the director speaks." />
          </div>

          <p className="rounded-lg bg-white/5 p-3 text-xs text-slate-400">
            ENC uses your browser&apos;s built-in noise suppression. It is on or off only; its strength cannot be adjusted.
            Quality varies by browser and device. {encSupported ? "" : "This browser does not report noise-suppression support."}
          </p>

          <div>
            <label className="label" htmlFor="sens">Microphone sensitivity: {Math.round(settings.sensitivity * 100)}%</label>
            <input id="sens" type="range" min={0.5} max={2} step={0.05} value={settings.sensitivity}
              onChange={(e) => set({ sensitivity: Number(e.target.value) })} className="w-full accent-green-500" />
            <p className="text-xs text-slate-500">Software input gain applied before transmission.</p>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 p-4">
            <h3 className="text-sm font-semibold text-white">Audio test</h3>
            <div className="h-3 overflow-hidden rounded-full bg-white/10" aria-label="Microphone level">
              <div className="h-full bg-signal transition-[width] duration-75" style={{ width: `${testing ? level * 100 : 0}%` }} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={testing ? "btn-danger" : "btn-primary"} onClick={() => { setError(null); setTesting(!testing); if (testing) setApplied(null); }}>
                {testing ? "Stop test" : "Test microphone"}
              </button>
              <button className="btn-secondary" onClick={playTone}><Volume2 className="h-4 w-4" /> Play test tone</button>
            </div>
            {testing && (
              <>
                <Toggle on={monitor} onChange={setMonitor} label="Hear myself" hint="Use headphones, or you will get feedback." />
                {applied && (
                  <p className="text-xs text-slate-400">
                    Browser reports: noise suppression {yn(applied.noiseSuppression)}, echo cancellation {yn(applied.echoCancellation)}, gain control {yn(applied.autoGainControl)}.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
        <button className="btn-primary mt-5 w-full" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
