import { useEffect, useState } from "react";
import { X, ZoomIn } from "lucide-react";
import { BlurImage } from "@/components/common/BlurImage";

export interface GalleryImageProps {
  id: string;
  url: string;
  /** Riquadro leggero per la striscia; senza, si usa l'originale. */
  thumbUrl?: string | null;
  placeholder?: string | null;
  alt: string | null;
}

export function MarqueeGallery({ images, className }: { images: GalleryImageProps[], className?: string }) {
  const [selectedImage, setSelectedImage] = useState<GalleryImageProps | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  // Close the lightbox on Escape for keyboard accessibility.
  useEffect(() => {
    if (!selectedImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedImage(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedImage]);

  if (!images || images.length === 0) return null;

  // We repeat images enough times so one "set" fills large screens.
  // The CSS translates by -50%, so we render two identical sets.
  const multiplier = Math.max(1, Math.ceil(12 / images.length));
  const singleSet = Array.from({ length: multiplier }).flatMap(() => images);
  const displayImages = [...singleSet, ...singleSet];

  return (
    <section className={`w-full overflow-hidden py-16 ${className || 'bg-brand-base'}`}>
      <div className="container mx-auto px-4 mb-8 text-center">
        <h2 className="font-serif text-3xl md:text-4xl text-brand-contrast">Un'occhiata a cosa faccio</h2>
      </div>

      {/* Infinite Marquee Loop */}
      <div 
        className="relative flex overflow-x-hidden"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <div 
          className="animate-marquee whitespace-nowrap flex gap-4 px-2 items-center"
          style={{ animationPlayState: isHovered ? 'paused' : 'running' }}
        >
          {/* Render the duplicated array to create the seamless -50% translation loop */}
          {displayImages.map((img, idx) => (
            <div
              key={`${img.id}-${idx}`}
              role="button"
              tabIndex={0}
              aria-label={img.alt || "Ingrandisci immagine"}
              className="relative w-[280px] md:w-[380px] aspect-[4/5] rounded-xl overflow-hidden cursor-pointer group/item flex-shrink-0 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              onClick={() => setSelectedImage(img)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedImage(img);
                }
              }}
            >
              <BlurImage
                src={img.thumbUrl || img.url}
                fallbackSrc={img.url}
                placeholder={img.placeholder}
                alt={img.alt || `Gallery visual ${idx}`}
                className="transition-[opacity,transform] group-hover/item:scale-110"
              />
              <div className="absolute inset-0 bg-brand-contrast/0 group-hover/item:bg-brand-contrast/30 transition-colors flex items-center justify-center">
                <ZoomIn className="text-white opacity-0 group-hover/item:opacity-100 transition-opacity transform scale-50 group-hover/item:scale-100 duration-300" size={48} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fullscreen Dialog Modal */}
      {selectedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Immagine ingrandita"
          className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 md:p-8 animate-in fade-in duration-200"
          onClick={() => setSelectedImage(null)}
        >
          <button
            type="button"
            aria-label="Chiudi"
            className="absolute top-6 right-6 text-white bg-black/50 p-2 rounded-full hover:bg-white/20 transition-colors z-10"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedImage(null);
            }}
          >
            <X size={32} />
          </button>
          <div className="relative w-full h-[80vh] md:h-[90vh] max-w-7xl rounded-lg overflow-hidden flex items-center justify-center">
            <LightboxImage key={selectedImage.url} image={selectedImage} />
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Foto a tutto schermo: sotto il riquadro della striscia, già scaricato, che
 * si vede subito; sopra l'originale, che compare in dissolvenza appena arriva.
 */
function LightboxImage({ image }: { image: GalleryImageProps }) {
  const [originalLoaded, setOriginalLoaded] = useState(false);
  const preview = image.thumbUrl && image.thumbUrl !== image.url ? image.thumbUrl : null;

  return (
    <>
      {preview && (
        <img
          src={preview}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-contain"
        />
      )}
      <img
        ref={(el) => {
          if (el && !originalLoaded && el.complete && el.naturalWidth > 0) setOriginalLoaded(true);
        }}
        src={image.url}
        alt={image.alt || "Immagine ingrandita"}
        onLoad={() => setOriginalLoaded(true)}
        onError={() => setOriginalLoaded(true)}
        className={`relative w-full h-full object-contain cursor-pointer transition-opacity duration-500 motion-reduce:transition-none ${
          originalLoaded || !preview ? "opacity-100" : "opacity-0"
        }`}
      />
    </>
  );
}
