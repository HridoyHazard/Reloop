import { useState, type ChangeEvent } from 'react';
import { CircleAlert, ImagePlus, Trash2 } from 'lucide-react';

export interface UploadItem {
  id: string;
  name: string;
  previewUrl: string;
  file?: File;
}

interface UploadFieldProps {
  id: string;
  label: string;
  hint?: string;
  maxFiles: number;
  maxBytes?: number;
  items: UploadItem[];
  onAdd: (files: File[]) => void;
  onRemove: (id: string) => void;
  error?: string;
  accept?: string;
}

const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_ACCEPT = 'image/jpeg,image/png,image/webp';

export function UploadField({
  id,
  label,
  hint = 'JPEG, PNG or WebP only. Real photos of your actual part — no stock or AI images.',
  maxFiles,
  maxBytes = DEFAULT_MAX_BYTES,
  items,
  onAdd,
  onRemove,
  error,
  accept = ALLOWED_ACCEPT,
}: UploadFieldProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const isFull = items.length >= maxFiles;
  const alertMessage = localError ?? error;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (selected.length === 0) return;

    const problems: string[] = [];
    const valid: File[] = [];

    for (const file of selected) {
      if (!ALLOWED_TYPES.has(file.type)) {
        problems.push(`${file.name} is not a JPEG, PNG or WebP photo.`);
        continue;
      }
      if (file.size > maxBytes) {
        problems.push(
          `${file.name} is too large (maximum ${maxBytes.toLocaleString('en-GB')} bytes).`,
        );
        continue;
      }
      valid.push(file);
    }

    const remaining = Math.max(0, maxFiles - items.length);
    let accepted = valid;
    if (valid.length > remaining) {
      problems.push(`You can add up to ${maxFiles} photo${maxFiles === 1 ? '' : 's'} in total.`);
      accepted = valid.slice(0, remaining);
    }

    setLocalError(problems.length > 0 ? problems.join(' ') : null);
    if (accepted.length > 0) {
      onAdd(accepted);
    }
  }

  return (
    <div className={`upload-field${localError || error ? ' upload-field--error' : ''}`}>
      <span className="field__label">{label}</span>

      {items.length > 0 ? (
        <div className="upload-field__previews">
          {items.map((item) => (
            <div key={item.id} className="upload-field__preview">
              <img src={item.previewUrl} alt={`Photo preview: ${item.name}`} />
              <button
                type="button"
                className="upload-field__remove"
                aria-label={`Remove ${item.name}`}
                onClick={() => onRemove(item.id)}
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="upload-field__controls">
        <input
          id={id}
          className="upload-field__input"
          type="file"
          accept={accept}
          multiple
          disabled={isFull}
          onChange={handleChange}
        />
        <label htmlFor={id} className="upload-field__label" aria-disabled={isFull}>
          <ImagePlus size={18} aria-hidden="true" />
          Add photos
        </label>
        <span className="upload-field__count" aria-live="polite">
          {items.length} of {maxFiles} photos added
        </span>
      </div>

      {hint ? <p className="upload-field__hint">{hint}</p> : null}

      {alertMessage ? (
        <p className="upload-field__error" role="alert">
          <CircleAlert size={15} aria-hidden="true" />
          <span>{alertMessage}</span>
        </p>
      ) : null}
    </div>
  );
}
