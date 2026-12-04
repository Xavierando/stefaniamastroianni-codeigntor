import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, Trash2 } from "lucide-react";
import { Card } from "../../../components/admin/ui/Card";
import { apiFetch } from "../../../lib/api";
import { ImageOptimizer } from "../../../lib/imageOptimization";
import type { EventImage } from "../../../types";

const MAX_IMAGES = 30;

interface EventGalleryManagerProps {
  eventId: string;
  initialImages: EventImage[];
}

/**
 * Galleria foto di un evento gia salvato. Ogni operazione va subito al
 * server, indipendente dal bottone "Salva" del form evento.
 */
export function EventGalleryManager({ eventId, initialImages }: EventGalleryManagerProps) {
  const [images, setImages] = useState<EventImage[]>(initialImages);
  const [altDrafts, setAltDrafts] = useState<Record<number, string>>(() =>
    Object.fromEntries(initialImages.map((img) => [img.id, img.alt ?? ""])),
  );
  const [isReordering, setIsReordering] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const isUploading = progress !== null;
  const isFull = images.length >= MAX_IMAGES;

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const newErrors: string[] = [];
    setErrors([]);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setProgress({ current: i + 1, total: files.length });
      try {
        const [big, thumb] = await Promise.all([
          ImageOptimizer.optimizeImage(file, 2000, 0.85, { fitLongSide: true }),
          ImageOptimizer.optimizeImage(file, 800, 0.8, { fitLongSide: true }),
        ]);
        const body = new FormData();
        body.append("image", big);
        body.append("thumb", thumb);
        const created: EventImage = await apiFetch(`events/${eventId}/images`, { method: "POST", body });
        setImages((prev) => [...prev, created]);
        setAltDrafts((prev) => ({ ...prev, [created.id]: created.alt ?? "" }));
      } catch (err) {
        newErrors.push(`${file.name}: ${err instanceof Error ? err.message : "errore sconosciuto"}`);
      }
    }

    setProgress(null);
    setErrors(newErrors);
    if (fileInput.current) fileInput.current.value = "";
  };

  // Un riordino alla volta: le frecce restano disabilitate finche il server
  // non ha confermato, cosi due richieste non possono arrivare invertite.
  const move = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (isReordering || target < 0 || target >= images.length) return;
    const next = [...images];
    [next[index], next[target]] = [next[target], next[index]];
    setImages(next);
    setErrors([]);
    setIsReordering(true);
    try {
      const saved: EventImage[] = await apiFetch(`events/${eventId}/images/order`, {
        method: "PUT",
        body: JSON.stringify({ ids: next.map((img) => img.id) }),
      });
      setImages(saved);
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Impossibile salvare il nuovo ordine."]);
      // Si rilegge l'ordine vero dal server invece di ripristinare una copia
      // locale che potrebbe essere superata.
      try {
        const event = await apiFetch(`events/${eventId}`);
        if (Array.isArray(event.images)) setImages(event.images);
      } catch {
        // resta l'errore gia mostrato
      }
    } finally {
      setIsReordering(false);
    }
  };

  const saveAlt = async (image: EventImage) => {
    const draft = (altDrafts[image.id] ?? "").trim();
    if (draft === (image.alt ?? "")) return;
    setErrors([]);
    try {
      const updated: EventImage = await apiFetch(`events/${eventId}/images/${image.id}`, {
        method: "PUT",
        body: JSON.stringify({ alt: draft }),
      });
      setImages((prev) => prev.map((img) => (img.id === updated.id ? updated : img)));
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Impossibile salvare il testo alternativo."]);
    }
  };

  const remove = async (image: EventImage) => {
    if (!window.confirm("Eliminare questa foto?")) return;
    setErrors([]);
    try {
      await apiFetch(`events/${eventId}/images/${image.id}`, { method: "DELETE" });
      setImages((prev) => prev.filter((img) => img.id !== image.id));
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Impossibile eliminare la foto."]);
    }
  };

  return (
    <Card className="p-6 md:p-8 bg-white border border-brand-primary/10 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-2xl font-serif text-brand-primary">Galleria foto</h2>
        <span className="text-sm text-brand-contrast/60">
          {images.length} / {MAX_IMAGES} foto
        </span>
      </div>
      <p className="text-sm text-brand-contrast/60">
        Le modifiche alla galleria si salvano subito, senza premere "Salva Evento".
      </p>

      <div className="space-y-2">
        <label htmlFor="gallery" className="block text-sm font-medium text-brand-contrast/80">
          Aggiungi foto
        </label>
        <input
          ref={fileInput}
          type="file"
          id="gallery"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          disabled={isUploading || isFull}
          onChange={(e) => handleFiles(e.target.files)}
          className="w-full p-2 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-brand-primary/10 file:text-brand-primary hover:file:bg-brand-primary/20 disabled:opacity-50"
        />
        {isFull && <p className="text-xs text-brand-contrast/50">Hai raggiunto il massimo di {MAX_IMAGES} foto.</p>}
        {progress && (
          <p className="flex items-center gap-2 text-sm text-brand-primary">
            <Loader2 size={16} className="animate-spin" />
            Caricamento {progress.current} di {progress.total}
          </p>
        )}
      </div>

      {errors.length > 0 && (
        <ul className="p-4 bg-red-50 text-red-600 border border-red-200 rounded-md text-sm space-y-1">
          {errors.map((message, i) => (
            <li key={i}>{message}</li>
          ))}
        </ul>
      )}

      {images.length > 0 && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {images.map((image, index) => (
            <li key={image.id} className="space-y-2">
              <img
                src={image.thumbUrl}
                alt={image.alt ?? ""}
                className="w-full aspect-square object-cover rounded-lg"
              />
              <div className="flex items-center justify-between gap-1">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={isUploading || isReordering || index === 0}
                    aria-label="Sposta prima"
                    className="p-2 rounded-full text-brand-contrast/60 hover:bg-brand-primary/5 hover:text-brand-primary disabled:opacity-30 disabled:hover:bg-transparent"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={isUploading || isReordering || index === images.length - 1}
                    aria-label="Sposta dopo"
                    className="p-2 rounded-full text-brand-contrast/60 hover:bg-brand-primary/5 hover:text-brand-primary disabled:opacity-30 disabled:hover:bg-transparent"
                  >
                    <ArrowRight size={16} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => remove(image)}
                  disabled={isUploading || isReordering}
                  aria-label="Elimina foto"
                  className="p-2 rounded-full text-red-500 hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <input
                type="text"
                value={altDrafts[image.id] ?? ""}
                onChange={(e) => setAltDrafts((prev) => ({ ...prev, [image.id]: e.target.value }))}
                onBlur={() => saveAlt(image)}
                maxLength={255}
                placeholder="Testo alternativo"
                aria-label={`Testo alternativo della foto ${index + 1}`}
                className="w-full p-2 text-sm border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
