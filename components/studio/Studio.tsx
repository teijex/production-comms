"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DisconnectReason, LocalAudioTrack, Room, RoomEvent, Track } from "livekit-client";
import {
  Headphones, Loader2, Lock, Megaphone, Mic, MicOff, PhoneOff, Settings2, Signal, WifiOff,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  MicPipeline, describeMicError, loadSettings, saveSettings, type MicSettings, DEFAULT_SETTINGS,
} from "@/lib/studio/mic";
import type { Channel, Crew, StudioMe, StudioProduction } from "@/lib/studio/types";
import { PRODUCTION_ROLES, cn, statusStyle } from "@/lib/utils";
import Notice from "@/components/Notice";
import AudioSettings from "./AudioSettings";
import DirectorPanel from "./DirectorPanel";

type ChStatus = "connecting" | "connected" | "reconnecting" | "disconnected";
type Props = {
  production: StudioProduction;
  me: StudioMe;
  channels: Channel[];
  crew: Crew[];
  channelMembers: Record<string, string[]>;
};

const QUALITY: Record<string, { label: string; cls: string }> = {
  excellent: { label: "Excellent", cls: "text-signal" },
  good: { label: "Good", cls: "text-green-300" },
  poor: { label: "Poor", cls: "text-amber-400" },
  lost: { label: "Lost", cls: "text-red-400" },
  unknown: { label: "—", cls: "text-slate-500" },
};

export default function Studio({ production, me, channels, crew, channelMembers }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [phase, setPhase] = useState<"idle" | "joining" | "live">("idle");
  const [error, setError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [settings, setSettings] = useState<MicSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [status, setStatus] = useState<Record<string, ChStatus>>({});
  const [talking, setTalking] = useState<Record<string, boolean>>({});
  const [selfMuted, setSelfMuted] = useState(false);
  const [volumes, setVolumes] = useState<Record<string, number>>({});
  const [prodStatus, setProdStatus] = useState(production.status);
  const [allCall, setAllCall] = useState(production.all_call_active);
  const [forcedMute, setForcedMute] = useState(me.forcedMute);
  const [presence, setPresence] = useState<Record<string, { muted: boolean; reconnecting: boolean }>>({});
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [rtReady, setRtReady] = useState(false);
  const [, setTick] = useState(0);

  const roomsRef = useRef(new Map<string, Room>());
  const localRef = useRef(new Map<string, LocalAudioTrack>());
  const canPubRef = useRef<Record<string, boolean>>({});
  const wantRef = useRef(new Map<string, boolean>());
  const retryRef = useRef(new Map<string, { n: number; t?: ReturnType<typeof setTimeout> }>());
  const micRef = useRef<MicPipeline | null>(null);
  const audioHost = useRef<HTMLDivElement>(null);
  const presenceCh = useRef<any>(null);
  const leftRef = useRef(false);
  const listenOnlyRef = useRef(false);
  const connectRef = useRef<((ch: Channel, talk: boolean, retry?: boolean) => Promise<void>) | null>(null);

  const effectiveMuted = selfMuted || forcedMute || prodStatus === "paused";
  const anyReconnecting = Object.values(status).includes("reconnecting");

  const phaseRef = useRef(phase); phaseRef.current = phase;
  const mutedRef = useRef(effectiveMuted); mutedRef.current = effectiveMuted;
  const volumesRef = useRef(volumes); volumesRef.current = volumes;
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const channelsRef = useRef(channels); channelsRef.current = channels;

  const bump = useCallback(() => setTick((t) => t + 1), []);
  const setSt = (id: string, s: ChStatus) => setStatus((p) => ({ ...p, [id]: s }));

  useEffect(() => { setSettings(loadSettings()); }, []);

  const logEvent = useCallback((event: string, channelId?: string) => {
    fetch("/api/studio/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ production_id: production.id, event, channel_id: channelId ?? null }),
      keepalive: true,
    }).catch(() => {});
  }, [production.id]);

  const applyVolumes = useCallback(() => {
    let directorSpeaking = false;
    roomsRef.current.forEach((room) =>
      room.remoteParticipants.forEach((p) => {
        if (p.identity === production.director_id && p.isSpeaking) directorSpeaking = true;
      })
    );
    const duck = settingsRef.current.ducking && directorSpeaking && me.id !== production.director_id;
    roomsRef.current.forEach((room) =>
      room.remoteParticipants.forEach((p) => {
        const base = volumesRef.current[p.identity] ?? 1;
        p.setVolume(p.identity === production.director_id ? base : duck ? base * 0.3 : base);
      })
    );
  }, [production.director_id, me.id]);

  const startTalk = useCallback(async (channelId: string) => {
    const room = roomsRef.current.get(channelId);
    if (!room || localRef.current.has(channelId)) return;
    if (!canPubRef.current[channelId]) { setNotice("You can only listen in this channel."); return; }
    try {
      if (!micRef.current) micRef.current = await MicPipeline.create(settingsRef.current);
    } catch (e) { setMicError(describeMicError(e)); return; }
    const track = new LocalAudioTrack(micRef.current.cloneTrack(), undefined, true);
    if (mutedRef.current) await track.mute();
    await room.localParticipant.publishTrack(track, { source: Track.Source.Microphone, name: "mic" });
    localRef.current.set(channelId, track);
    setTalking((t) => ({ ...t, [channelId]: true }));
  }, []);

  const stopTalk = useCallback(async (channelId: string) => {
    const room = roomsRef.current.get(channelId);
    const track = localRef.current.get(channelId);
    localRef.current.delete(channelId);
    setTalking((t) => ({ ...t, [channelId]: false }));
    if (room && track) { try { await room.localParticipant.unpublishTrack(track, true); } catch { /* closed */ } }
    else track?.stop();
  }, []);

  function scheduleRetry(id: string) {
    if (!wantRef.current.has(id) || leftRef.current) return;
    const entry = retryRef.current.get(id) ?? { n: 0 };
    if (entry.n >= 6) {
      wantRef.current.delete(id);
      setNotice("Could not reconnect. Check your network, then tap Listen on the channel.");
      return;
    }
    entry.n += 1;
    entry.t = setTimeout(() => {
      const ch = channelsRef.current.find((c) => c.id === id);
      if (ch) connectRef.current?.(ch, wantRef.current.get(id) ?? false, true);
    }, Math.min(1500 * entry.n, 8000));
    retryRef.current.set(id, entry);
    setSt(id, "reconnecting");
  }

  function handleDisconnected(id: string, room: Room, reason?: DisconnectReason) {
    if (roomsRef.current.get(id) !== room) return; // we disconnected on purpose
    roomsRef.current.delete(id);
    const t = localRef.current.get(id);
    if (t) { t.stop(); localRef.current.delete(id); }
    setTalking((x) => ({ ...x, [id]: false }));
    setSt(id, "disconnected");
    logEvent("disconnected", id);
    bump();
    if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
      wantRef.current.delete(id);
      setNotice("You were removed from this channel by the production team.");
      return;
    }
    if (reason === DisconnectReason.ROOM_DELETED) { wantRef.current.delete(id); return; }
    if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
      wantRef.current.delete(id);
      setNotice("You joined from another tab or device, so this one was disconnected.");
      return;
    }
    scheduleRetry(id);
  }

  function wire(room: Room, id: string) {
    room
      .on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) {
          audioHost.current?.appendChild(track.attach());
          applyVolumes();
        }
      })
      .on(RoomEvent.TrackUnsubscribed, (track) => { track.detach().forEach((el) => el.remove()); })
      .on(RoomEvent.ActiveSpeakersChanged, () => { applyVolumes(); bump(); })
      .on(RoomEvent.ParticipantConnected, () => { applyVolumes(); bump(); })
      .on(RoomEvent.ParticipantDisconnected, () => bump())
      .on(RoomEvent.TrackMuted, () => bump())
      .on(RoomEvent.TrackUnmuted, () => bump())
      .on(RoomEvent.ConnectionQualityChanged, () => bump())
      .on(RoomEvent.AudioPlaybackStatusChanged, () => setAudioBlocked(!room.canPlaybackAudio))
      .on(RoomEvent.Reconnecting, () => { setSt(id, "reconnecting"); logEvent("reconnecting", id); })
      .on(RoomEvent.Reconnected, () => { setSt(id, "connected"); logEvent("reconnected", id); })
      .on(RoomEvent.Disconnected, (reason?: DisconnectReason) => handleDisconnected(id, room, reason));
  }

  async function connectChannel(ch: Channel, wantTalk: boolean, isRetry = false) {
    if (roomsRef.current.has(ch.id)) { if (wantTalk) await startTalk(ch.id); return; }
    wantRef.current.set(ch.id, wantTalk);
    setSt(ch.id, isRetry ? "reconnecting" : "connecting");
    try {
      const res = await fetch("/api/livekit/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ production_id: production.id, channel_id: ch.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403 || res.status === 503) wantRef.current.delete(ch.id);
        throw Object.assign(new Error(json.error ?? "Could not join this channel."), { fatal: res.status === 403 || res.status === 503 });
      }
      const room = new Room({ dynacast: true });
      wire(room, ch.id);
      await room.connect(json.url, json.token);
      roomsRef.current.set(ch.id, room);
      canPubRef.current[ch.id] = !!json.canPublish;
      retryRef.current.delete(ch.id);
      setSt(ch.id, "connected");
      room.startAudio().catch(() => {});
      if (settingsRef.current.outputId) {
        room.switchActiveDevice("audiooutput", settingsRef.current.outputId).catch(() => {});
      }
      applyVolumes();
      bump();
      if (wantTalk && !listenOnlyRef.current) await startTalk(ch.id);
    } catch (e: any) {
      setSt(ch.id, "disconnected");
      if (isRetry && !e?.fatal) return scheduleRetry(ch.id);
      wantRef.current.delete(ch.id);
      setError(e?.message ?? "Connection failed.");
    }
  }
  connectRef.current = connectChannel;

  async function disconnectChannel(id: string) {
    wantRef.current.delete(id);
    const r = retryRef.current.get(id);
    if (r?.t) clearTimeout(r.t);
    retryRef.current.delete(id);
    await stopTalk(id);
    const room = roomsRef.current.get(id);
    roomsRef.current.delete(id);
    room?.disconnect();
    setSt(id, "disconnected");
    bump();
  }

  async function join(listenOnly: boolean) {
    setError(null); setMicError(null); setNotice(null);
    setPhase("joining");
    listenOnlyRef.current = listenOnly;
    leftRef.current = false;
    if (!listenOnly) {
      try { micRef.current = await MicPipeline.create(settingsRef.current); }
      catch (e) { setMicError(describeMicError(e)); setPhase("idle"); return; }
    }
    const main =
      channelsRef.current.find((c) => c.kind === "standard" && c.name === "Main Production") ??
      channelsRef.current.find((c) => c.kind !== "all_call");
    if (!main) { setError("There are no channels you can join in this production."); setPhase("idle"); return; }
    logEvent("joined");
    setPhase("live");
    await connectChannel(main, !listenOnly);
  }

  async function leave() {
    leftRef.current = true;
    for (const id of Array.from(roomsRef.current.keys())) await disconnectChannel(id);
    await micRef.current?.stop();
    micRef.current = null;
    logEvent("left");
    setPhase("idle");
    setSelfMuted(false);
  }

  async function toggleListen(ch: Channel) {
    if (roomsRef.current.has(ch.id) || wantRef.current.has(ch.id)) await disconnectChannel(ch.id);
    else await connectChannel(ch, false);
  }

  async function toggleTalk(ch: Channel) {
    if (listenOnlyRef.current) {
      try { micRef.current = micRef.current ?? (await MicPipeline.create(settingsRef.current)); listenOnlyRef.current = false; }
      catch (e) { return setMicError(describeMicError(e)); }
    }
    if (!roomsRef.current.has(ch.id)) return connectChannel(ch, true);
    if (localRef.current.has(ch.id)) { await stopTalk(ch.id); logEvent("channel_switched", ch.id); }
    else { await startTalk(ch.id); logEvent("channel_switched", ch.id); }
  }

  async function applySettings(next: MicSettings) {
    const prev = settingsRef.current;
    setSettings(next);
    settingsRef.current = next;
    saveSettings(next);
    if (next.outputId !== prev.outputId) {
      roomsRef.current.forEach((r) => r.switchActiveDevice("audiooutput", next.outputId || "default").catch(() => {}));
    }
    if (!micRef.current) return;
    const rebuild = next.deviceId !== prev.deviceId || next.enc !== prev.enc || next.echo !== prev.echo || next.agc !== prev.agc;
    if (!rebuild) { micRef.current.setSensitivity(next.sensitivity); return; }
    try {
      const fresh = await MicPipeline.create(next);
      const old = micRef.current;
      micRef.current = fresh;
      for (const [id, oldTrack] of Array.from(localRef.current.entries())) {
        const room = roomsRef.current.get(id);
        if (!room) continue;
        await room.localParticipant.unpublishTrack(oldTrack, true);
        const t = new LocalAudioTrack(fresh.cloneTrack(), undefined, true);
        if (mutedRef.current) await t.mute();
        await room.localParticipant.publishTrack(t, { source: Track.Source.Microphone, name: "mic" });
        localRef.current.set(id, t);
      }
      await old.stop();
    } catch (e) { setMicError(describeMicError(e)); }
  }

  // Realtime: production status, all-call, my channel access, director mute, presence
  useEffect(() => {
    const ch = supabase.channel(`studio:${production.id}`, { config: { presence: { key: me.id } } });
    presenceCh.current = ch;
    ch.on("presence", { event: "sync" }, () => {
        const state = ch.presenceState() as Record<string, any[]>;
        const next: Record<string, { muted: boolean; reconnecting: boolean }> = {};
        Object.entries(state).forEach(([k, v]) => {
          const last = v[v.length - 1];
          next[k] = { muted: !!last?.muted, reconnecting: !!last?.reconnecting };
        });
        setPresence(next);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "productions", filter: `id=eq.${production.id}` },
        (payload: any) => { setProdStatus(payload.new.status); setAllCall(!!payload.new.all_call_active); })
      .on("postgres_changes", { event: "*", schema: "public", table: "channel_members", filter: `user_id=eq.${me.id}` },
        () => router.refresh())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "production_members", filter: `user_id=eq.${me.id}` },
        (payload: any) => { if (payload.new.production_id === production.id) setForcedMute(!!payload.new.is_muted_by_director); })
      .subscribe((s: string) => { if (s === "SUBSCRIBED") setRtReady(true); });
    return () => { supabase.removeChannel(ch); };
  }, [production.id, me.id, supabase, router]);

  useEffect(() => {
    const ch = presenceCh.current;
    if (!ch || !rtReady) return;
    if (phase === "live") ch.track({ name: me.name, muted: effectiveMuted, reconnecting: anyReconnecting });
    else ch.untrack();
  }, [phase, effectiveMuted, anyReconnecting, rtReady, me.name]);

  useEffect(() => {
    localRef.current.forEach((t) => { (effectiveMuted ? t.mute() : t.unmute()).catch(() => {}); });
  }, [effectiveMuted]);

  useEffect(() => { applyVolumes(); }, [volumes, settings.ducking, applyVolumes]);

  useEffect(() => {
    roomsRef.current.forEach((_r, id) => {
      if (!channels.some((c) => c.id === id)) disconnectChannel(id);
    });
  }, [channels]);

  useEffect(() => {
    if (phase !== "live") return;
    const ac = channels.find((c) => c.kind === "all_call");
    if (!ac) return;
    if (allCall) connectChannel(ac, me.canManage);
    else if (roomsRef.current.has(ac.id) || wantRef.current.has(ac.id)) disconnectChannel(ac.id);
  }, [allCall, phase]);

  useEffect(() => {
    if ((prodStatus === "ended" || prodStatus === "cancelled") && phaseRef.current === "live") {
      leave().then(() => setNotice("The production has ended."));
    }
  }, [prodStatus]);

  useEffect(() => {
    const onHide = () => {
      if (phaseRef.current === "live") {
        navigator.sendBeacon("/api/studio/event",
          new Blob([JSON.stringify({ production_id: production.id, event: "left" })], { type: "application/json" }));
      }
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      leftRef.current = true;
      onHide();
      roomsRef.current.forEach((r) => r.disconnect());
      roomsRef.current.clear();
      localRef.current.forEach((t) => t.stop());
      retryRef.current.forEach((e) => e.t && clearTimeout(e.t));
      micRef.current?.stop();
    };
  }, [production.id]);

  // ---------- derived UI data ----------
  function worstQuality() {
    const order = ["excellent", "good", "poor", "lost"];
    let worst = -1; let label = "unknown";
    roomsRef.current.forEach((r) => {
      const q = String(r.localParticipant.connectionQuality);
      const i = order.indexOf(q);
      if (i > worst) { worst = i; label = q; }
    });
    return label;
  }

  function crewInfo(u: Crew) {
    const isMe = u.user_id === me.id;
    const pres = presence[u.user_id];
    const online = isMe ? phase === "live" : !!pres;
    let speaking = false; let quality = "unknown";
    roomsRef.current.forEach((room) => {
      const p = isMe ? room.localParticipant : room.remoteParticipants.get(u.user_id);
      if (!p) return;
      if (p.isSpeaking) speaking = true;
      quality = String(p.connectionQuality);
    });
    const muted = isMe ? effectiveMuted : (pres?.muted ?? false) || u.muted;
    const reconnecting = isMe ? anyReconnecting : !!pres?.reconnecting;
    return { isMe, online, speaking: speaking && !muted, quality, muted, reconnecting };
  }

  const listRows = channels.filter((c) => c.kind !== "all_call");
  const allCallCh = channels.find((c) => c.kind === "all_call");
  const net = QUALITY[worstQuality()] ?? QUALITY.unknown;
  const live = phase === "live";

  return (
    <div className="pb-28">
      <div ref={audioHost} className="sr-only" aria-hidden="true" />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/productions/${production.id}`} className="text-xs text-slate-500 hover:text-signal">← {production.org_name}</Link>
          <h1 className="text-2xl font-bold text-white">{production.name}</h1>
        </div>
        <span className={`badge ${statusStyle(prodStatus)}`}>{prodStatus}</span>
      </div>

      <div className="mb-4 space-y-2">
        {error && <Notice>{error}</Notice>}
        {notice && <Notice tone="info">{notice}</Notice>}
        {prodStatus === "paused" && <Notice tone="info">Production paused. Microphones are muted until the director resumes.</Notice>}
        {forcedMute && <Notice>You were muted by the director.</Notice>}
        {allCall && (
          <div className="flex items-center gap-2 rounded-lg border border-signal bg-signal/15 px-3 py-2 text-sm font-bold text-signal animate-pulse">
            <Megaphone className="h-4 w-4" /> ALL-CALL ACTIVE{me.canManage ? " — everyone can hear you" : " — the director is speaking to everyone"}
          </div>
        )}
        {audioBlocked && live && (
        <button className="btn-primary w-full" onClick={() => roomsRef.current.forEach((r) => r.startAudio())}>
            Tap to enable audio playback
          </button>
        )}
      </div>

      {!live && (
        <div className="card mx-auto max-w-xl space-y-4 text-center">
          <h2 className="text-lg font-bold text-white">Ready to join?</h2>
          <p className="text-sm text-slate-400">
            Your microphone stays open while you are connected. There is no push-to-talk. Use headphones to avoid echo.
          </p>
          {micError && <Notice>{micError}</Notice>}
          <button className="btn-primary w-full" disabled={phase === "joining"} onClick={() => join(false)}>
            {phase === "joining" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />} Join with microphone
          </button>
          <button className="btn-secondary w-full" disabled={phase === "joining"} onClick={() => join(true)}>
            <Headphones className="h-4 w-4" /> Join listen-only
          </button>
          <button className="text-sm text-signal hover:underline" onClick={() => setShowSettings(true)}>Audio settings</button>
        </div>
      )}

      {live && (
        <div className="grid gap-6 lg:grid-cols-5">
          <section className="card lg:col-span-3">
            <h2 className="mb-4 font-semibold text-white">Channels</h2>
            <ul className="space-y-2">
              {listRows.map((c) => {
                const st = status[c.id] ?? "disconnected";
                const room = roomsRef.current.get(c.id);
                const connected = st === "connected" || st === "reconnecting";
                const isTalking = !!talking[c.id];
                const speakers = room
                  ? [room.localParticipant, ...Array.from(room.remoteParticipants.values())].filter((p) => p.isSpeaking).map((p) => p.name || "Crew")
                  : [];
                return (
                  <li key={c.id} className={cn("rounded-xl border p-3", connected ? "border-signal/40 bg-signal/5" : "border-white/10 bg-white/[0.02]")}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 font-semibold text-white">
                          {c.kind === "private" && <Lock className="h-3.5 w-3.5 text-slate-400" />}
                          <span className="truncate">{c.name}</span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {st === "connecting" && "Connecting…"}
                          {st === "reconnecting" && <span className="text-amber-400">Reconnecting…</span>}
                          {st === "disconnected" && "Not connected"}
                          {st === "connected" && `${room ? room.remoteParticipants.size + 1 : 1} here${speakers.length ? ` · ${speakers.join(", ")} speaking` : ""}`}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => toggleListen(c)} aria-pressed={connected}
                          className={cn("btn !px-3 !py-1.5 text-xs", connected ? "bg-white/15 text-white" : "btn-secondary")}>
                          {st === "connecting" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Headphones className="h-3.5 w-3.5" />}
                          {connected ? "Listening" : "Listen"}
                        </button>
                        <button onClick={() => toggleTalk(c)} aria-pressed={isTalking}
                          className={cn("btn !px-3 !py-1.5 text-xs", isTalking ? "bg-signal text-charcoal-950" : "btn-secondary")}>
                          <Mic className="h-3.5 w-3.5" /> {isTalking ? "Talking" : "Talk"}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
              {listRows.length === 0 && <p className="text-sm text-slate-500">No channels assigned to you yet.</p>}
            </ul>
            {allCallCh && !allCall && me.canManage && (
              <p className="mt-3 text-xs text-slate-500">Use Director controls to start an all-call.</p>
            )}
          </section>

          <section className="card lg:col-span-2">
            <h2 className="mb-4 font-semibold text-white">Crew</h2>
            <ul className="space-y-2">
              {crew.map((u) => {
                const i = crewInfo(u);
                const q = QUALITY[i.quality] ?? QUALITY.unknown;
                return (
                  <li key={u.user_id} className="rounded-lg bg-white/[0.03] p-2.5">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-700 text-sm font-bold text-white",
                        i.speaking && "animate-speaking ring-2 ring-signal", !i.online && "opacity-40")}>
                        {u.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{u.name}{i.isMe && " (you)"}</p>
                        <p className="truncate text-xs text-slate-500">
                          {PRODUCTION_ROLES.find((r) => r.value === u.role)?.label ?? u.role}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        {i.online && !i.reconnecting && <span className={cn("flex items-center gap-1", q.cls)}><Signal className="h-3.5 w-3.5" />{q.label}</span>}
                        {!i.online && <span className="flex items-center gap-1 text-slate-500"><WifiOff className="h-3.5 w-3.5" />Offline</span>}
                        {i.reconnecting && <span className="text-amber-400">Reconnecting</span>}
                        {i.online && i.muted && <MicOff className="h-4 w-4 text-red-400" aria-label="Muted" />}
                        {i.online && !i.muted && i.speaking && <span className="font-bold text-signal">Speaking</span>}
                      </div>
                    </div>
                    {!i.isMe && i.online && (
                      <div className="mt-2 flex items-center gap-2 pl-12">
                        <span className="text-[10px] uppercase tracking-wider text-slate-500">Vol</span>
                        <input type="range" min={0} max={1} step={0.05} aria-label={`Volume for ${u.name}`}
                          value={volumes[u.user_id] ?? 1} className="h-1 w-full accent-green-500"
                          onChange={(e) => setVolumes((v) => ({ ...v, [u.user_id]: Number(e.target.value) }))} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-slate-500">Online status shows who is in the studio. Speaking and quality show for people in channels you are connected to.</p>
          </section>

          {me.canManage && (
            <div className="lg:col-span-5">
              <DirectorPanel
                productionId={production.id}
                meId={me.id}
                crew={crew}
                channels={channels}
                channelMembers={channelMembers}
                allCall={allCall}
                onDone={() => router.refresh()}
              />
            </div>
          )}
        </div>
      )}

      {live && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-charcoal-900/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <button
              onClick={() => setSelfMuted((m) => !m)}
              disabled={forcedMute || prodStatus === "paused" || listenOnlyRef.current}
              aria-pressed={effectiveMuted}
              className={cn("btn flex-1 sm:flex-none sm:min-w-[11rem]", effectiveMuted ? "bg-alert text-white" : "bg-signal text-charcoal-950")}
            >
              {effectiveMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {listenOnlyRef.current ? "Listen-only" : effectiveMuted ? "Muted" : "Mic live"}
            </button>
            <div className={cn("hidden items-center gap-1 text-xs sm:flex", net.cls)}>
              <Signal className="h-4 w-4" /> Network: {net.label}
            </div>
            <div className="flex gap-2">
              <button className="btn-secondary" onClick={() => setShowSettings(true)} aria-label="Audio settings"><Settings2 className="h-4 w-4" /></button>
              <button className="btn-danger" onClick={leave}><PhoneOff className="h-4 w-4" /> Leave</button>
            </div>
          </div>
        </div>
      )}

      {showSettings && <AudioSettings settings={settings} onChange={applySettings} onClose={() => setShowSettings(false)} />}
    </div>
  );
}
