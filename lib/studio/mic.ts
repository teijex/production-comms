export type MicSettings = {
  deviceId: string;
  outputId: string;
  enc: boolean;
  echo: boolean;
  agc: boolean;
  sensitivity: number; // software input gain, 0.5 - 2
  ducking: boolean;
};

export const DEFAULT_SETTINGS: MicSettings = {
  deviceId: "", outputId: "", enc: true, echo: true, agc: true, sensitivity: 1, ducking: true,
};

const KEY = "pc-audio-settings-v1";

export function loadSettings(): MicSettings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: MicSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

export function describeMicError(e: unknown): string {
  const name = (e as any)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone permission was denied. Tap the lock icon in your browser's address bar, allow the microphone, then try again.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No microphone was found. Plug one in or choose another device in Audio settings.";
  }
  if (name === "NotReadableError") {
    return "Your microphone is being used by another app. Close it and try again.";
  }
  return "Could not start the microphone. Please check your browser settings.";
}

export async function listAudioDevices() {
  const all = await navigator.mediaDevices.enumerateDevices();
  return {
    inputs: all.filter((d) => d.kind === "audioinput"),
    outputs: all.filter((d) => d.kind === "audiooutput"),
  };
}

export const supportsSinkId = () =>
  typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

export class MicPipeline {
  stream!: MediaStream;
  ctx!: AudioContext;
  gain!: GainNode;
  analyser!: AnalyserNode;
  dest!: MediaStreamAudioDestinationNode;

  static async create(s: MicSettings): Promise<MicPipeline> {
    const p = new MicPipeline();
    const base = {
      noiseSuppression: s.enc,
      echoCancellation: s.echo,
      autoGainControl: s.agc,
      channelCount: 1,
    };
    try {
      p.stream = await navigator.mediaDevices.getUserMedia({
        audio: { ...base, ...(s.deviceId ? { deviceId: { exact: s.deviceId } } : {}) },
        video: false,
      });
    } catch (e: any) {
      if (e?.name === "OverconstrainedError" && s.deviceId) {
        p.stream = await navigator.mediaDevices.getUserMedia({ audio: base, video: false });
      } else {
        throw e;
      }
    }
    p.ctx = new AudioContext({ latencyHint: "interactive" });
    await p.ctx.resume().catch(() => {});
    const src = p.ctx.createMediaStreamSource(p.stream);
    p.gain = p.ctx.createGain();
    p.gain.gain.value = s.sensitivity;
    p.analyser = p.ctx.createAnalyser();
    p.analyser.fftSize = 512;
    p.dest = p.ctx.createMediaStreamDestination();
    src.connect(p.gain);
    p.gain.connect(p.analyser);
    p.gain.connect(p.dest);
    return p;
  }

  /** A fresh copy of the processed track, one per LiveKit room. */
  cloneTrack(): MediaStreamTrack {
    return this.dest.stream.getAudioTracks()[0].clone();
  }

  setSensitivity(v: number) {
    this.gain.gain.value = v;
  }

  setMonitor(on: boolean) {
    try {
      if (on) this.gain.connect(this.ctx.destination);
      else this.gain.disconnect(this.ctx.destination);
    } catch { /* not connected */ }
  }

  /** What the browser actually applied (may differ from what was requested). */
  applied() {
    const s = this.stream.getAudioTracks()[0]?.getSettings() as any;
    return {
      noiseSuppression: s?.noiseSuppression as boolean | undefined,
      echoCancellation: s?.echoCancellation as boolean | undefined,
      autoGainControl: s?.autoGainControl as boolean | undefined,
    };
  }

  level(): number {
    const buf = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(buf);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
    return Math.min(1, (peak / 128) * 1.5);
  }

  async stop() {
    this.stream.getTracks().forEach((t) => t.stop());
    await this.ctx.close().catch(() => {});
  }
}
