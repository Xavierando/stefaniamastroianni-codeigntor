import { useCallback, useEffect, useRef, useState } from "react";
import type { EventImage } from "@/types";
import { galleryAlt, galleryLayout } from "@/lib/eventGallery";
import { EventGalleryLightbox } from "./EventGalleryLightbox";

interface EventGalleryProps {
  images: EventImage[];
  title: string;
}

const containerClass = {
  single: "grid grid-cols-1",
  pair: "grid grid-cols-2 gap-3",
  feature: "grid grid-cols-2 md:grid-cols-6 gap-3",
  grid: "grid grid-cols-2 md:grid-cols-3 gap-3",
} as const;

/**
 * Dimensioni di una casella nel layout "feature" (3–5 foto). Sul computer la
 * prima occupa 2/3 a sinistra e le successive si impilano a destra; con 5
 * foto le ultime due stanno sotto, a meta larghezza. Sul telefono la prima e
 * a tutta larghezza e le altre in 2 colonne, con l'ultima rimasta da sola
 * che occupa la riga intera.
 */
function featureTileClass(index: number, count: number): string {
  if (index === 0) {
    return `col-span-2 aspect-[4/3] md:col-span-4 md:aspect-auto ${count === 4 ? "md:row-span-3" : "md:row-span-2"}`;
  }
  const rest = count - 1;
  const mobile = rest % 2 === 1 && index === count - 1 ? "col-span-2 aspect-[3/2]" : "col-span-1 aspect-square";
  const desktop = count === 5 && index >= 3 ? "md:col-span-3 md:aspect-[3/2]" : "md:col-span-2 md:aspect-[4/3]";
  return `${mobile} ${desktop}`;
}

function tileClass(variant: keyof typeof containerClass, index: number, count: number): string {
  switch (variant) {
    case "single":
      return "aspect-[3/2]";
    case "pair":
      return "aspect-[4/5]";
    case "feature":
      return featureTileClass(index, count);
    case "grid":
      return "aspect-square";
  }
}

export function EventGallery({ images, title }: EventGalleryProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Casella da cui si e aperta la vista: il focus ci torna alla chiusura.
  const openerRef = useRef<HTMLButtonElement | null>(null);

  // La vista aperta occupa una voce nella cronologia: il tasto Indietro del
  // telefono la chiude invece di lasciare la pagina.
  const backPending = useRef(false);

  const finishClose = useCallback(() => {
    backPending.current = false;
    setOpenIndex(null);
    openerRef.current?.focus();
  }, []);

  const open = (index: number) => {
    openerRef.current = tileRefs.current[index];
    window.history.pushState({ eventGallery: true }, "");
    setOpenIndex(index);
  };

  // Chiusura con X, Esc o clic sullo sfondo: si toglie la voce aggiunta
  // all'apertura, e la chiusura vera avviene al popstate.
  const close = useCallback(() => {
    if (backPending.current) return;
    if (window.history.state?.eventGallery) {
      backPending.current = true;
      window.history.back();
    } else {
      finishClose();
    }
  }, [finishClose]);

  const isOpen = openIndex !== null;
  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener("popstate", finishClose);
    return () => window.removeEventListener("popstate", finishClose);
  }, [isOpen, finishClose]);

  if (images.length === 0) return null;

  const { variant, visible, hidden } = galleryLayout(images.length);

  return (
    <section aria-labelledby="event-gallery-title" className="space-y-6">
      <h2 id="event-gallery-title" className="text-2xl md:text-3xl font-serif text-brand-contrast leading-tight">
        Uno sguardo all'evento
      </h2>

      <div className={containerClass[variant]}>
        {images.slice(0, visible).map((image, index) => {
          const isOverflowTile = hidden > 0 && index === visible - 1;
          // Le caselle grandi (foto singola, prima foto con 3–5) superano gli
          // 800px della miniatura sugli schermi retina: usano la foto grande.
          const isLargeTile = variant === "single" || (variant === "feature" && index === 0);
          return (
            <button
              key={image.id}
              type="button"
              ref={(el) => {
                tileRefs.current[index] = el;
              }}
              onClick={() => open(index)}
              aria-label={isOverflowTile ? `Mostra altre ${hidden} foto` : `Ingrandisci: ${galleryAlt(image, title, index)}`}
              className={`group relative overflow-hidden rounded-[2rem] bg-brand-primary/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 ${tileClass(variant, index, images.length)}`}
            >
              <img
                src={isLargeTile ? image.url : image.thumbUrl}
                alt={galleryAlt(image, title, index)}
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-in-out group-hover:scale-105"
              />
              {isOverflowTile && (
                <span className="absolute inset-0 flex items-center justify-center bg-brand-contrast/50 text-white font-serif text-3xl md:text-4xl transition-colors duration-500 ease-in-out group-hover:bg-brand-contrast/60">
                  +{hidden}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {openIndex !== null && (
        <EventGalleryLightbox images={images} startIndex={openIndex} title={title} onClose={close} />
      )}
    </section>
  );
}
