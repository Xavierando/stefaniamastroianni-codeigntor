import { useState } from "react";
import { cn } from "@/lib/utils";

interface BlurImageProps {
  src: string;
  /** Foto da provare se `src` non si carica (es. l'originale al posto del riquadro). */
  fallbackSrc?: string;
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
export function BlurImage({ src, fallbackSrc, placeholder, alt, className }: BlurImageProps) {
  // Stati legati alla foto corrente: se cambia, si riparte dallo sfocato.
  const [fallbackFor, setFallbackFor] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const currentSrc = fallbackSrc && fallbackFor === src ? fallbackSrc : src;
  const loaded = loadedSrc === currentSrc;
  const failed = failedSrc === currentSrc;

  const handleError = () => {
    if (fallbackSrc && currentSrc !== fallbackSrc) {
      setFallbackFor(src);
      return;
    }
    // Nessuna alternativa: si mostra comunque la foto (o il suo testo
    // alternativo) e si toglie lo sfocato, che non deve restare bloccato.
    setFailedSrc(currentSrc);
    setLoadedSrc(currentSrc);
  };

  return (
    <>
      {/* Resta sotto la foto: durante la dissolvenza non si vede mai il vuoto. */}
      {placeholder && !failed && (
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
          if (el && !loaded && el.complete && el.naturalWidth > 0) setLoadedSrc(currentSrc);
        }}
        src={currentSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoadedSrc(currentSrc)}
        onError={handleError}
        className={cn(
          "absolute inset-0 w-full h-full object-cover transition-opacity duration-500 motion-reduce:transition-none",
          loaded ? "opacity-100" : "opacity-0",
          className
        )}
      />
    </>
  );
}
