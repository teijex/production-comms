import "server-only";
import { RoomServiceClient } from "livekit-server-sdk";

export function livekitConfig() {
  const url = process.env.NEXT_PUBLIC_LIVEKIT_URL ?? "";
  const key = process.env.LIVEKIT_API_KEY ?? "";
  const secret = process.env.LIVEKIT_API_SECRET ?? "";
  const host = url.replace(/^wss:\/\//, "https://").replace(/^ws:\/\//, "http://");
  const ok = !!url && !!key && !!secret && key !== "placeholder" && !url.includes("placeholder");
  return { url, key, secret, host, ok };
}

export function roomService() {
  const c = livekitConfig();
  return new RoomServiceClient(c.host, c.key, c.secret);
}

export function channelRoomName(livekitRoom: string, channelId: string) {
  return `${livekitRoom}_${channelId.replace(/-/g, "")}`;
}
