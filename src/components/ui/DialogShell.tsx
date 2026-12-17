"use client";

import { ReactNode, useCallback, useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { useScrollLock } from "@/lib/hooks/useScrollLock";

interface DialogShellProps {
  isOpen: boolean;
  onClose: () => void;
  dismissible?: boolean;
  maxWidthClass?: string;
  children: (ctx: { titleId: string; requestClose: () => void }) => ReactNode;
}

export default function DialogShell({
  isOpen,
  onClose,
  dismissible = true,
  maxWidthClass = "max-w-lg",
  children,
}: DialogShellProps) {
  const [mounted, setMounted] = useState(false);
  const titleId = useId();
  useScrollLock(isOpen);

  useEffect(() => {
    setMounted(true);
  }, []);

  const requestClose = useCallback(() => {
    if (dismissible) {
      onClose();
    }
  }, [dismissible, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, requestClose]);

  if (!mounted || !isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-background/85 backdrop-blur-xl"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          requestClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-[2.5rem] bg-background/95 border border-white/10 shadow-[0_40px_100px_rgba(0,0,0,0.8)] backdrop-blur-[60px] overflow-hidden animate-in fade-in zoom-in-95 duration-300`}
        onClick={(e) => e.stopPropagation()}
      >
        {children({ titleId, requestClose })}
      </div>
    </div>,
    document.body
  );
}
