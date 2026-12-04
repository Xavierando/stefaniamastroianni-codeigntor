import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { createPortal } from "react-dom";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { EventImage } from "@/types";
import { galleryAlt } from "@/lib/eventGallery";

interface EventGalleryLightboxProps {
  images: EventImage[];
  startIndex: number;
  title: string;
  onClose: () => void;
}

/**
 * Foto della galleria a tutto schermo: swipe sul telefono, frecce sul
 * computer, tastiera (frecce ed Esc). Il focus resta dentro finche e aperta.
 */
export function EventGalleryLightbox({ images, startIndex, title, onClose }: EventGalleryLightboxProps) {
  const [emblaRef, emblaApi] = useEmblaCarousel({ startIndex, loop: false });
  const [selected, setSelected] = useState(startIndex);
  const [visible, setVisible] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const scrollPrev = useCallback(() => emblaApi?.scrollPrev(), [emblaApi]);
  const scrollNext = useCallback(() => emblaApi?.scrollNext(), [emblaApi]);

  // Indice corrente, aggiornato a ogni cambio di foto.
  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setSelected(emblaApi.selectedScrollSnap());
    onSelect();
    emblaApi.on("select", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
    };
  }, [emblaApi]);

  // Apertura: dissolvenza, focus sul bottone Chiudi, pagina sotto bloccata.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setVisible(true));
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Tab e Shift+Tab girano solo tra i bottoni della vista. Ascoltato sul
  // documento: se il bottone col focus si disattiva (freccia all'ultima foto)
  // il focus torna al body, e da li il Tab deve rientrare nella vista.
  const trapFocus = useCallback((e: KeyboardEvent) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const focusable = Array.from(dialog.querySelectorAll<HTMLButtonElement>("button:not([disabled])")).filter(
      (el) => el.offsetParent !== null,
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    const inside = dialog.contains(active);
    if (e.shiftKey && (!inside || active === first)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (!inside || active === last)) {
      e.preventDefault();
      first.focus();
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        trapFocus(e);
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        scrollPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        scrollNext();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, scrollPrev, scrollNext, trapFocus]);

  // Un clic sullo sfondo (non sulla foto) chiude. Embla blocca da solo il
  // clic che segue uno swipe.
  const closeOnBackdrop = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  const isFirst = selected === 0;
  const isLast = selected === images.length - 1;
  const arrowClass =
    "hidden md:flex absolute top-1/2 -translate-y-1/2 items-center justify-center w-12 h-12 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors duration-500 ease-in-out disabled:opacity-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white";

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Foto di ${title}`}
      className={`fixed inset-0 z-[100] bg-[#2D2422]/95 transition-opacity duration-500 ease-in-out ${visible ? "opacity-100" : "opacity-0"}`}
    >
      <div className="h-full overflow-hidden" ref={emblaRef}>
        <div className="flex h-full">
          {images.map((image, index) => (
            <div
              key={image.id}
              onClick={closeOnBackdrop}
              className="flex-[0_0_100%] min-w-0 h-full flex items-center justify-center px-4 py-20 md:px-24 md:py-16"
            >
              <img
                src={image.url}
                alt={galleryAlt(image, title, index)}
                loading={Math.abs(index - selected) <= 1 ? "eager" : "lazy"}
                draggable={false}
                className="max-w-full max-h-full object-contain rounded-xl select-none"
              />
            </div>
          ))}
        </div>
      </div>

      <p className="absolute top-6 left-6 text-white/80 text-sm tracking-wider" aria-live="polite">
        {selected + 1} / {images.length}
      </p>

      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Chiudi"
        className="absolute top-4 right-4 flex items-center justify-center w-12 h-12 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors duration-500 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <X size={24} />
      </button>

      <button type="button" onClick={scrollPrev} disabled={isFirst} aria-label="Foto precedente" className={`${arrowClass} left-4`}>
        <ChevronLeft size={28} />
      </button>
      <button type="button" onClick={scrollNext} disabled={isLast} aria-label="Foto successiva" className={`${arrowClass} right-4`}>
        <ChevronRight size={28} />
      </button>
    </div>,
    document.body,
  );
}
