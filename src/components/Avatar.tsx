import { getInitials } from './WhatsAppGlyphs';

interface AvatarProps {
  name: string;
  imageUrl?: string | null;
  bgColor?: string;
  sizeClass?: string;
  textClass?: string;
}

/**
 * Reusable circular contact avatar displaying a custom uploaded photo
 * (when saved locally) or falling back to crisp WhatsApp-style initials.
 */
export function Avatar({
  name,
  imageUrl,
  bgColor = 'var(--wa-brand-fill)',
  sizeClass = 'w-10 h-10',
  textClass = 'text-sm',
}: AvatarProps) {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={name}
        className={`${sizeClass} rounded-full shrink-0 object-cover shadow-xs select-none`}
      />
    );
  }
  return (
    <div
      className={`${sizeClass} rounded-full shrink-0 flex items-center justify-center text-white font-semibold shadow-xs select-none ${textClass}`}
      style={{ backgroundColor: bgColor }}
    >
      {getInitials(name)}
    </div>
  );
}

/** Resize an uploaded avatar image into a compact 160x160 JPEG data URL for localStorage. */
export function resizeAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const sw = size / scale;
        const sh = size / scale;
        const sx = (img.width - sw) / 2;
        const sy = (img.height - sh) / 2;
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
