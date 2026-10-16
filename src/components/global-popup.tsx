"use client";

import { useEffect, useRef } from "react";
import "./global-popup.css";

export type PopupType = "success" | "error" | "warning" | "loading" | "confirm";

export type PopupState = {
type: PopupType;
title: string;
message: string;
duration?: number;
confirmText?: string;
cancelText?: string;
closeOnBackdrop?: boolean;
} | null;

type GlobalPopupProps = {
popup: PopupState;
onClose: () => void;
onConfirm: (confirmed: boolean) => void;
};

const popupIcons: Record<PopupType, string> = {
success: "✓",
error: "×",
warning: "!",
loading: "",
confirm: "?",
};

export default function GlobalPopup({ popup, onClose, onConfirm }: GlobalPopupProps) {
const closeButtonRef = useRef<HTMLButtonElement>(null);

useEffect(() => {
if (!popup) return;

closeButtonRef.current?.focus();

function handleKeyDown(event: KeyboardEvent) {
  if (!popup) return;
  if (event.key !== "Escape" || popup.type === "loading") return;

  if (popup.type === "confirm") {
    onConfirm(false);
  } else {
    onClose();
  }
}

window.addEventListener("keydown", handleKeyDown);
return () => window.removeEventListener("keydown", handleKeyDown);

}, [popup, onClose, onConfirm]);

if (!popup) return null;

const isConfirm = popup.type === "confirm";
const canClose = popup.type !== "loading";

return (
<div
className="vq-popup-overlay"
role="presentation"
onMouseDown={(event) => {
if (event.target !== event.currentTarget || !popup.closeOnBackdrop || !canClose) return;

    if (isConfirm) {
      onConfirm(false);
    } else {
      onClose();
    }
  }}
>
  <section
    className={`vq-popup-card vq-popup-${popup.type}`}
    role={isConfirm ? "alertdialog" : "alert"}
    aria-modal="true"
    aria-labelledby="vq-popup-title"
    aria-describedby="vq-popup-message"
  >
    <div className="vq-popup-orbit" aria-hidden="true" />
    <div className="vq-popup-icon" aria-hidden="true">
      {popup.type === "loading" ? <span className="vq-popup-spinner" /> : popupIcons[popup.type]}
    </div>
    <h2 id="vq-popup-title" className="vq-popup-title">{popup.title}</h2>
    <p id="vq-popup-message" className="vq-popup-message">{popup.message}</p>

    {isConfirm ? (
      <div className="vq-popup-actions">
        <button
          type="button"
          className="vq-popup-button vq-popup-button-secondary"
          onClick={() => onConfirm(false)}
        >
          {popup.cancelText ?? "ยกเลิก"}
        </button>
        <button
          type="button"
          className="vq-popup-button vq-popup-button-primary"
          onClick={() => onConfirm(true)}
        >
          {popup.confirmText ?? "ยืนยัน"}
        </button>
      </div>
    ) : canClose ? (
      <button
        ref={closeButtonRef}
        type="button"
        className="vq-popup-close"
        onClick={onClose}
        aria-label="ปิดข้อความแจ้งเตือน"
      >
        ปิด
      </button>
    ) : (
      <p className="vq-popup-loading-label">กรุณารอสักครู่...</p>
    )}

    {popup.type === "success" && popup.duration ? (
      <div
        className="vq-popup-progress"
        style={{ animationDuration: `${popup.duration}ms` }}
        aria-hidden="true"
      />
    ) : null}
  </section>
</div>

);
}