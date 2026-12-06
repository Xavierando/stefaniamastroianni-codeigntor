import { useState } from "react";
import { cn } from "@/lib/utils";

interface BlurImageProps {
  src: string;
  /** Anteprima sfocata (data URI). Senza, si vede lo sfondo del contenitore. */
  placeholder?: string | null;
  alt: string;
  /** Classi della foto vera (posizione, object-fit, effetti hover). */
  className?: string;
}

/**
 * Foto caricata solo quando ci si avvicina, con l'anteprima sfocata al suo
 * posto finché non arriva. Va dentro un contenitore `relative overflow-hidden`:
 * entrambi i livelli occupano tutta l'area.
 */
export function BlurImage({ src, placeholder, alt, className }: BlurImageProps) {
  // Legato a src: se la foto cambia, si torna allo sfocato.
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const loaded = loadedSrc === src;
  const markLoaded = () => setLoadedSrc(src);

  return (
    <>
      {/* Resta sotto la foto: durante la dissolvenza non si vede mai il vuoto. */}
      {placeholder && (
        <img
          src={placeholder}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover blur-md scale-110"
        />
      )}
      <img
        // Foto già in cache: l'evento load può essere arrivato prima di React.
        ref={(el) => {
          if (el && !loaded && el.complete && el.naturalWidth > 0) markLoaded();
        }}
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={markLoaded}
        // Se la foto non arriva non deve restare invisibile sotto lo sfocato.
        onError={markLoaded}
        className={cn(
          "absolute inset-0 w-full h-full object-cover transition-opacity duration-500 motion-reduce:transition-none",
          loaded ? "opacity-100" : "opacity-0",
          className
        )}
      />
    </>
  );
}
