
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import GlobalPopup, { type PopupState, type PopupType } from "./global-popup";

type PopupOptions = {
  title?: string;
  duration?: number;
  confirmText?: string;
  cancelText?: string;
  closeOnBackdrop?: boolean;
};

type PopupApi = {
  show: (
    type: PopupType,
    message: string,
    options?: PopupOptions,
  ) => void;
  success: (message: string, options?: PopupOptions) => void;
  error: (message: string, options?: PopupOptions) => void;
  warning: (message: string, options?: PopupOptions) => void;
  loading: (message: string, options?: PopupOptions) => void;
  confirm: (
    message: string,
    options?: PopupOptions,
  ) => Promise<boolean>;
  close: () => void;
};

const PopupContext = createContext<PopupApi | null>(null);

const defaultTitles: Record<PopupType, string> = {
  success: "สำเร็จ",
  error: "เกิดข้อผิดพลาด",
  warning: "แจ้งเตือน",
  loading: "กำลังดำเนินการ",
  confirm: "ยืนยันการดำเนินการ",
};

export function PopupProvider({ children }: { children: ReactNode }) {
  const [popup, setPopup] = useState<PopupState>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmResolverRef = useRef<((value: boolean) => void) | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const close = useCallback(() => {
    clearTimer();
    setPopup(null);

    if (confirmResolverRef.current) {
      confirmResolverRef.current(false);
      confirmResolverRef.current = null;
    }
  }, [clearTimer]);

  const show = useCallback(
    (type: PopupType, message: string, options: PopupOptions = {}) => {
      clearTimer();

      if (confirmResolverRef.current) {
        confirmResolverRef.current(false);
        confirmResolverRef.current = null;
      }

      const duration =
        type === "success" ? (options.duration ?? 2500) : undefined;

      setPopup({
        type,
        title: options.title ?? defaultTitles[type],
        message,
        duration,
        confirmText: options.confirmText,
        cancelText: options.cancelText,
        closeOnBackdrop: options.closeOnBackdrop ?? false,
      });

      if (type === "success" && duration && duration > 0) {
        timerRef.current = setTimeout(() => {
          setPopup(null);
          timerRef.current = null;
        }, duration);
      }
    },
    [clearTimer],
  );

  const confirm = useCallback(
    (message: string, options: PopupOptions = {}) => {
      clearTimer();

      if (confirmResolverRef.current) {
        confirmResolverRef.current(false);
        confirmResolverRef.current = null;
      }

      setPopup({
        type: "confirm",
        title: options.title ?? defaultTitles.confirm,
        message,
        confirmText: options.confirmText,
        cancelText: options.cancelText,
        closeOnBackdrop: options.closeOnBackdrop ?? false,
      });

      return new Promise<boolean>((resolve) => {
        confirmResolverRef.current = resolve;
      });
    },
    [clearTimer],
  );

  const handleConfirm = useCallback(
    (confirmed: boolean) => {
      setPopup(null);
      clearTimer();

      const resolve = confirmResolverRef.current;
      confirmResolverRef.current = null;
      resolve?.(confirmed);
    },
    [clearTimer],
  );

  useEffect(() => {
    return () => {
      clearTimer();
      confirmResolverRef.current?.(false);
      confirmResolverRef.current = null;
    };
  }, [clearTimer]);

  const api = useMemo<PopupApi>(
    () => ({
      show,
      success: (message, options) => show("success", message, options),
      error: (message, options) => show("error", message, options),
      warning: (message, options) => show("warning", message, options),
      loading: (message, options) => show("loading", message, options),
      confirm,
      close,
    }),
    [show, confirm, close],
  );

  return (
    <PopupContext.Provider value={api}>
      {children}
      <GlobalPopup
        popup={popup}
        onClose={close}
        onConfirm={handleConfirm}
      />
    </PopupContext.Provider>
  );
}

export function usePopup() {
  const context = useContext(PopupContext);

  if (!context) {
    throw new Error("usePopup must be used inside PopupProvider");
  }

  return context;
}
