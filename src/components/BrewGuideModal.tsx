import { Download } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

interface BrewGuideModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  imageSrc: string | null;
  downloadLabel: string;
  closeLabel: string;
}

export function BrewGuideModal({
  open,
  onClose,
  title,
  imageSrc,
  downloadLabel,
  closeLabel,
}: BrewGuideModalProps) {
  return (
    <ModalDialog open={open} onClose={onClose} title={title} closeLabel={closeLabel}>
      {imageSrc && (
        <div className="space-y-3">
          <div
            className="rounded-xl overflow-hidden border"
            style={{ borderColor: 'var(--border)', backgroundColor: '#faf6ef' }}
          >
            <img
              src={imageSrc}
              alt={title}
              className="w-full h-auto block"
              loading="lazy"
            />
          </div>
          <a
            href={imageSrc}
            download={`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Download className="w-4 h-4" />
            {downloadLabel}
          </a>
        </div>
      )}
    </ModalDialog>
  );
}
