import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";

export interface PreviewItem {
  id: string;
  label: string;
  url: string;
}

interface CreatePreviewsButtonProps {
  /** Foto ancora senza anteprime. Se vuoto il pulsante non compare. */
  pending: PreviewItem[];
  /** Crea e invia le anteprime di una foto, partendo dall'immagine già online. */
  process: (item: PreviewItem, source: Blob) => Promise<void>;
  onDone: () => void;
}

/**
 * Pulsante "Crea anteprime" per le foto caricate prima delle anteprime
 * sfocate: le elabora una alla volta e, se una fallisce, prosegue con le altre.
 */
export function CreatePreviewsButton({ pending, process, onDone }: CreatePreviewsButtonProps) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState<string[]>([]);

  if (pending.length === 0 && failed.length === 0) return null;

  const run = async () => {
    const items = [...pending];
    const errors: string[] = [];
    setFailed([]);
    setProgress({ done: 0, total: items.length });

    for (const [index, item] of items.entries()) {
      try {
        const response = await fetch(item.url, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        await process(item, await response.blob());
      } catch (error) {
        console.error("Anteprima non creata per", item.url, error);
        errors.push(item.label);
      }
      setProgress({ done: index + 1, total: items.length });
    }

    setProgress(null);
    setFailed(errors);
    onDone();
  };

  return (
    <div className="p-4 rounded-xl border border-brand-primary/20 bg-brand-primary/5 space-y-2">
      {pending.length > 0 && (
        <>
          <button
            type="button"
            onClick={run}
            disabled={progress !== null}
            className="inline-flex items-center gap-2 bg-brand-primary text-white px-5 py-2.5 rounded-full hover:bg-brand-primary/90 transition-colors font-medium disabled:opacity-60"
          >
            {progress ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
            {progress
              ? `Creazione anteprime… ${progress.done} di ${progress.total}`
              : `Crea anteprime (${pending.length})`}
          </button>
          <p className="text-sm text-brand-contrast/60">
            Alcune foto caricate prima non hanno l'anteprima sfocata.
          </p>
        </>
      )}
      {failed.length > 0 && progress === null && (
        <p role="alert" className="text-sm text-red-600">
          Non è stato possibile creare l'anteprima per: {failed.join(", ")}
        </p>
      )}
    </div>
  );
}
