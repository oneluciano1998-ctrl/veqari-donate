import { useCallback, useSyncExternalStore } from "react";

type PreviewKind = "profile-image" | "profile-cover";
type PreviewListener = () => void;

const STORAGE_KEY_PREFIXES: Record<PreviewKind, string> = {
  "profile-image": "veqari:profile-image-preview:",
  "profile-cover": "veqari:profile-cover-preview:",
};
const listeners = new Map<string, Set<PreviewListener>>();

function getStorageKey(kind: PreviewKind, userId: string | null | undefined) {
  return userId ? `${STORAGE_KEY_PREFIXES[kind]}${userId}` : null;
}

function readPreview(key: string | null) {
  if (!key || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function notifyPreviewChange(key: string) {
  listeners.get(key)?.forEach((listener) => listener());
}

function subscribeToPreview(key: string | null, listener: PreviewListener) {
  if (!key || typeof window === "undefined") return () => {};
  const keyListeners = listeners.get(key) ?? new Set<PreviewListener>();
  keyListeners.add(listener);
  listeners.set(key, keyListeners);
  function handleStorageChange(event: StorageEvent) {
    if (event.key === key || event.key === null) listener();
  }
  window.addEventListener("storage", handleStorageChange);
  return () => {
    window.removeEventListener("storage", handleStorageChange);
    keyListeners.delete(listener);
    if (keyListeners.size === 0) listeners.delete(key);
  };
}

function useImagePreview(kind: PreviewKind, userId: string | null | undefined) {
  const key = getStorageKey(kind, userId);
  const subscribe = useCallback(
    (listener: PreviewListener) => subscribeToPreview(key, listener),
    [key],
  );
  const getSnapshot = useCallback(() => readPreview(key), [key]);
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

function savePreview(kind: PreviewKind, userId: string, image: string) {
  const key = getStorageKey(kind, userId);
  if (!key) throw new Error("ไม่พบรหัสบัญชีสำหรับบันทึกภาพ Preview");
  window.localStorage.setItem(key, image);
  notifyPreviewChange(key);
}

export function useProfileImagePreview(userId: string | null | undefined) {
  return useImagePreview("profile-image", userId);
}

export function useProfileCoverPreview(userId: string | null | undefined) {
  return useImagePreview("profile-cover", userId);
}

export function saveProfileImagePreview(userId: string, image: string) {
  savePreview("profile-image", userId, image);
}

export function saveProfileCoverPreview(userId: string, image: string) {
  savePreview("profile-cover", userId, image);
}
