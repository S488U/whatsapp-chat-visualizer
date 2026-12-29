import { Camera, Pencil, RotateCcw, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Avatar, resizeAvatarToDataUrl } from '../Avatar';

interface ContactsAliasSectionProps {
  participants: string[];
  contactAliases: Record<string, string>;
  contactAvatars: Record<string, string>;
  onRenameContact: (rawName: string, alias: string) => void;
  onSetAvatar: (rawName: string, dataUrl: string | null) => void;
}

/**
 * Reusable inline contact editor allowing users to set custom display names
 * AND upload profile photos per contact (both persisted in localStorage).
 */
export function ContactsAliasSection({
  participants,
  contactAliases,
  contactAvatars,
  onRenameContact,
  onSetAvatar,
}: ContactsAliasSectionProps) {
  const [editingSender, setEditingSender] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const avatarTargetRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePickAvatar = (raw: string) => {
    avatarTargetRef.current = raw;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = avatarTargetRef.current;
    if (!file || !target) return;
    try {
      const dataUrl = await resizeAvatarToDataUrl(file);
      onSetAvatar(target, dataUrl);
    } catch {
      // Ignore invalid image
    }
  };

  return (
    <section
      className="rounded-xl p-3.5 space-y-2.5"
      style={{ backgroundColor: 'var(--wa-card-bg)' }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div
        className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider"
        style={{ color: 'var(--wa-text-secondary)' }}
      >
        <Pencil className="w-3.5 h-3.5" style={{ color: 'var(--wa-teal)' }} />
        Names & profile photos
      </div>

      <div className="space-y-2">
        {participants.map((raw) => {
          const alias = contactAliases[raw]?.trim();
          const avatarUrl = contactAvatars[raw];
          const isEditing = editingSender === raw;
          const displayName = alias || raw;

          return (
            <div key={raw} className="flex items-center gap-2.5">
              {/* Clickable avatar to upload custom photo */}
              <button
                type="button"
                onClick={() => handlePickAvatar(raw)}
                className="relative group shrink-0 cursor-pointer rounded-full"
                title={`Upload photo for ${displayName}`}
                aria-label={`Upload photo for ${displayName}`}
              >
                <Avatar
                  name={displayName}
                  imageUrl={avatarUrl}
                  sizeClass="w-9 h-9"
                  textClass="text-xs"
                />
                <span className="absolute inset-0 rounded-full bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                  <Camera className="w-3.5 h-3.5" />
                </span>
              </button>

              {isEditing ? (
                <form
                  className="flex-1 flex items-center gap-1.5 min-w-0"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onRenameContact(raw, draftName.trim());
                    setEditingSender(null);
                  }}
                >
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder={raw}
                    autoFocus
                    className="flex-1 min-w-0 rounded-lg px-2.5 py-1 text-[12.5px] border outline-none"
                    style={{
                      backgroundColor: 'var(--wa-input-bg)',
                      borderColor: 'var(--wa-teal)',
                      color: 'var(--wa-text-primary)',
                    }}
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded-lg text-[11.5px] font-medium text-white cursor-pointer shrink-0"
                    style={{ backgroundColor: 'var(--wa-brand-fill)' }}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSender(null)}
                    className="p-1 rounded-full hover:bg-black/10 cursor-pointer shrink-0"
                    style={{ color: 'var(--wa-text-secondary)' }}
                    aria-label="Cancel rename"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium truncate">{displayName}</div>
                    <div className="text-[10.5px] truncate flex items-center gap-2" style={{ color: 'var(--wa-text-muted)' }}>
                      {alias && alias !== raw && <span>{raw}</span>}
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => onSetAvatar(raw, null)}
                          className="hover:underline cursor-pointer"
                          style={{ color: 'var(--wa-danger)' }}
                        >
                          Remove photo
                        </button>
                      )}
                    </div>
                  </div>
                  {alias && (
                    <button
                      type="button"
                      onClick={() => onRenameContact(raw, '')}
                      className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer shrink-0"
                      style={{ color: 'var(--wa-text-muted)' }}
                      title="Reset to original name/number"
                      aria-label={`Reset name for ${raw}`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSender(raw);
                      setDraftName(alias || raw);
                    }}
                    className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer shrink-0"
                    style={{ color: 'var(--wa-teal)' }}
                    title={`Rename ${raw}`}
                    aria-label={`Rename ${raw}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
