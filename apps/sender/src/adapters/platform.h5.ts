import type { PlatformInfo } from "@core/ports";

function browserName(ua: string): string {
  if (/Edg\//.test(ua)) return "Edge";
  if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) return "Safari";
  if (/Firefox\//.test(ua)) return "Firefox";
  return "浏览器";
}

function deviceName(ua: string): string {
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Mac OS X/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "这台设备";
}

export const platform: PlatformInfo = {
  kind: "h5",
  inWeChatBrowser: /MicroMessenger/i.test(navigator.userAgent),
  defaultSenderName() {
    const ua = navigator.userAgent;
    return `${deviceName(ua)} · ${browserName(ua)}`;
  },
  onVisibilityChange(cb) {
    const handler = () => cb(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  },
  isOnline() {
    return navigator.onLine;
  },
};
