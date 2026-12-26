import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, X, ZoomIn } from 'lucide-react';
import { useBodyScrollLock } from '../../lib/useBodyScrollLock';

export interface GalleryImage {
  id: string;
  src: string;
  alt?: string;
}

interface PhotoGalleryProps {
  images: GalleryImage[];
  title: string;
}

const PLACEHOLDER_TEXT = 'No real product photo available.';

export function PhotoGallery({ images, title }: PhotoGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(() => new Set());
  const [zoomOpen, setZoomOpen] = useState(false);
  const zoomButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useBodyScrollLock(zoomOpen);

  const safeIndex = images.length > 0 ? Math.min(activeIndex, images.length - 1) : 0;
  const activeImage = images[safeIndex];
  const activeAlt = activeImage ? activeImage.alt || `${title} photo ${safeIndex + 1}` : title;
  const activeBroken = activeImage ? brokenIds.has(activeImage.id) : true;

  useEffect(() => {
    if (!zoomOpen) return;
    const opener = zoomButtonRef.current;
    closeButtonRef.current?.focus();
    return () => {
      opener?.focus();
    };
  }, [zoomOpen]);

  function selectIndex(next: number) {
    if (images.length === 0) return;
    setActiveIndex(((next % images.length) + images.length) % images.length);
  }

  function markBroken(id: string) {
    setBrokenIds((previous) => {
      if (previous.has(id)) return previous;
      const next = new Set(previous);
      next.add(id);
      return next;
    });
  }

  function handleThumbKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      selectIndex(safeIndex + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      selectIndex(safeIndex - 1);
    }
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      setZoomOpen(false);
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      selectIndex(safeIndex + 1);
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      selectIndex(safeIndex - 1);
      return;
    }
    if (event.key === 'Tab') {
      const focusables = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])');
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  if (images.length === 0) {
    return (
      <div className="photo-gallery">
        <div className="mp-photo-placeholder">
          <ImageOff size={28} aria-hidden="true" />
          <span>{PLACEHOLDER_TEXT}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="photo-gallery">
      <div className="photo-gallery__main">
        {activeBroken ? (
          <div className="mp-photo-placeholder">
            <ImageOff size={28} aria-hidden="true" />
            <span>{PLACEHOLDER_TEXT}</span>
          </div>
        ) : (
          <img
            key={activeImage.id}
            src={activeImage.src}
            alt={activeAlt}
            onError={() => markBroken(activeImage.id)}
          />
        )}
        {!activeBroken ? (
          <button
            ref={zoomButtonRef}
            type="button"
            className="photo-gallery__open"
            onClick={() => setZoomOpen(true)}
          >
            <ZoomIn size={15} aria-hidden="true" />
            Zoom photo
          </button>
        ) : null}
      </div>

      <div className="mp-row mp-row--between">
        <div className="photo-gallery__thumbs">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              className="photo-gallery__thumb"
              aria-label={`Show photo ${index + 1}${image.alt ? `: ${image.alt}` : ''}`}
              aria-pressed={index === safeIndex}
              onClick={() => setActiveIndex(index)}
              onKeyDown={handleThumbKeyDown}
            >
              <img src={image.src} alt="" aria-hidden="true" />
            </button>
          ))}
        </div>
        <span className="photo-gallery__count" aria-live="polite">
          Photo {safeIndex + 1} of {images.length}
        </span>
      </div>

      {zoomOpen ? (
        <div
          ref={dialogRef}
          className="photo-zoom"
          role="dialog"
          aria-modal="true"
          aria-label={`Enlarged photo: ${title}`}
          onKeyDown={handleDialogKeyDown}
          onClick={(event) => {
            if (event.target === event.currentTarget) setZoomOpen(false);
          }}
        >
          <div className="photo-zoom__inner">
            <div className="photo-zoom__bar">
              <span className="photo-zoom__title">
                {title} — Photo {safeIndex + 1} of {images.length}
              </span>
              <button
                ref={closeButtonRef}
                type="button"
                className="photo-zoom__close"
                aria-label="Close zoom"
                onClick={() => setZoomOpen(false)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="photo-zoom__stage">
              {activeBroken ? (
                <div className="photo-zoom__empty">{PLACEHOLDER_TEXT}</div>
              ) : (
                <img
                  key={`zoom-${activeImage.id}`}
                  src={activeImage.src}
                  alt={activeAlt}
                  onError={() => markBroken(activeImage.id)}
                />
              )}
            </div>

            <div className="photo-zoom__controls">
              <button
                type="button"
                className="photo-zoom__nav"
                aria-label="Previous photo"
                onClick={() => selectIndex(safeIndex - 1)}
              >
                <ChevronLeft size={22} aria-hidden="true" />
              </button>

              <div className="photo-zoom__thumbs">
                {images.map((image, index) => (
                  <button
                    key={`zoom-${image.id}`}
                    type="button"
                    className="photo-zoom__thumb"
                    aria-label={`Show photo ${index + 1}${image.alt ? `: ${image.alt}` : ''}`}
                    aria-pressed={index === safeIndex}
                    onClick={() => setActiveIndex(index)}
                  >
                    <img src={image.src} alt="" aria-hidden="true" />
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="photo-zoom__nav"
                aria-label="Next photo"
                onClick={() => selectIndex(safeIndex + 1)}
              >
                <ChevronRight size={22} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
