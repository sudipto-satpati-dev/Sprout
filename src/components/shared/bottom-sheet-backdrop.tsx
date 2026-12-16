'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface BottomSheetBackdropProps {
  ariaLabel: string;
  onClose: () => void;
  children: ReactNode;
  zIndexClassName?: string;
}

/**
 * Portals a bottom sheet to document.body above the BottomNav (z-[60]) and locks
 * background document scrolling while the sheet is open.
 */
export function BottomSheetBackdrop({
  ariaLabel,
  onClose,
  children,
  zIndexClassName = 'z-[60]',
}: BottomSheetBackdropProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const content = (
    <div
      className={`fixed inset-0 ${zIndexClassName} flex items-end justify-center bg-black/45 backdrop-blur-[2px] overscroll-none`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      {children}
    </div>
  );

  if (!mounted || typeof document === 'undefined') {
    return content;
  }

  return createPortal(content, document.body);
}
