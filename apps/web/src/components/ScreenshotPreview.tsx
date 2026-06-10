import { useEffect } from 'react';
import { X, ExternalLink } from 'lucide-react';

interface Props {
  url: string;
  onClose: () => void;
}

export function ScreenshotPreview({ url, onClose }: Props) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] max-w-[90vw] overflow-auto rounded-lg bg-white p-2 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute right-2 top-2 z-10 flex gap-1">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="rounded-md bg-white/95 p-1.5 text-slate-700 shadow-sm hover:bg-slate-100"
            title="Open in new tab"
          >
            <ExternalLink size={16} />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-white/95 p-1.5 text-slate-700 shadow-sm hover:bg-slate-100"
            title="Close (Esc)"
          >
            <X size={16} />
          </button>
        </div>
        <img
          src={url}
          alt="Payment screenshot"
          className="max-h-[86vh] max-w-[86vw] rounded object-contain"
        />
      </div>
    </div>
  );
}
