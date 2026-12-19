import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Sheet({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/60 fade-in" onClick={onClose} />
      <div className="sheet-up relative max-h-[82%] overflow-y-auto no-scrollbar rounded-t-2xl border-t border-cardBorder bg-nav">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-nav px-4 pb-2 pt-4">
          <h3 className="text-[15px] font-bold text-t1">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-lg bg-elevated p-1.5 text-t2 active:scale-95"
            aria-label="Close"
          >
            <X size={15} />
          </button>
        </div>
        <div className="px-4 pb-6">{children}</div>
      </div>
    </div>
  );
}
