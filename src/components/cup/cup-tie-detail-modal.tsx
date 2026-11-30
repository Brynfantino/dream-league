"use client";

import { useEffect } from "react";

import { CupTieDetail } from "@/components/cup/cup-tie-detail";
import type { CupCentreTieView } from "@/lib/league/cup-centre-shared";

export function CupTieDetailModal({
  tie,
  onClose,
}: {
  tie: CupCentreTieView;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-pitch-950/40 backdrop-blur-[1px]"
        aria-label="Close tie details"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cup-tie-detail-heading"
        className="cup-tie-drawer relative z-[1] flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-pitch-300 bg-[#f3f7f1] p-4 shadow-[-8px_0_24px_rgba(15,26,18,0.18)]"
      >
        <CupTieDetail tie={tie} onClose={onClose} />
      </div>
    </div>
  );
}
