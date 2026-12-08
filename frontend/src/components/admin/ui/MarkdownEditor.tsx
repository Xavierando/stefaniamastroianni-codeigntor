import { useRef, useState } from "react";
import {
  Bold,
  Italic,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link2,
  Eye,
  PenLine,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { cn } from "@/lib/utils";

type Tool = {
  label: string;
  icon: typeof Bold;
  shortcut?: string;
  apply: (ta: HTMLTextAreaElement) => void;
};

interface MarkdownEditorProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  /** "inline": solo grassetto, corsivo e link (testi brevi come le recensioni). */
  variant?: "full" | "inline";
  className?: string;
}

/**
 * Sostituisce il testo tra start e end lasciando il cursore/selezione dove
 * serve. Passa da execCommand cosi Ctrl+Z continua a funzionare e React riceve
 * il normale evento di input; se il browser non lo supporta scrive il valore.
 */
function replaceRange(
  ta: HTMLTextAreaElement,
  start: number,
  end: number,
  text: string,
  selStart: number,
  selEnd: number,
  fallback: (value: string) => void,
) {
  ta.focus();
  ta.setSelectionRange(start, end);
  const ok = document.execCommand?.("insertText", false, text);
  if (!ok) {
    fallback(ta.value.slice(0, start) + text + ta.value.slice(end));
  }
  requestAnimationFrame(() => {
    ta.focus();
    ta.setSelectionRange(selStart, selEnd);
  });
}

export function MarkdownEditor({
  id,
  value,
  onChange,
  required,
  rows = 8,
  maxLength,
  placeholder,
  variant = "full",
  className,
}: MarkdownEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);

  // **grassetto**, *corsivo*: avvolge la selezione o, se il testo e gia
  // avvolto, toglie i simboli. Senza selezione inserisce un testo d'esempio.
  const wrap = (marker: string, sample: string) => (ta: HTMLTextAreaElement) => {
    const { selectionStart: s, selectionEnd: e, value: v } = ta;
    const m = marker.length;
    // Per il corsivo "*" non va scambiato per meta di un "**" del grassetto.
    // Conta gli asterischi consecutivi attorno ad `at`: 1 o 3 = corsivo presente.
    const starRun = (at: number) => {
      let a = at;
      let b = at;
      while (a > 0 && v[a - 1] === "*") a--;
      while (b < v.length && v[b] === "*") b++;
      return b - a;
    };
    const isMarker = (at: number) =>
      at >= 0 &&
      v.slice(at, at + m) === marker &&
      (marker !== "*" || [1, 3].includes(starRun(at)));
    if (isMarker(s - m) && isMarker(e)) {
      replaceRange(ta, s - m, e + m, v.slice(s, e), s - m, e - m, onChange);
      return;
    }
    const inner = v.slice(s, e) || sample;
    replaceRange(ta, s, e, marker + inner + marker, s + m, s + m + inner.length, onChange);
  };

  // Titoli, elenchi, citazioni: un prefisso su ogni riga selezionata.
  // Se tutte le righe lo hanno gia, il prefisso viene tolto.
  const prefix = (make: (i: number) => string, match: RegExp) => (ta: HTMLTextAreaElement) => {
    const { selectionStart: s, selectionEnd: e, value: v } = ta;
    const lineStart = v.lastIndexOf("\n", s - 1) + 1;
    const nl = v.indexOf("\n", e);
    const lineEnd = nl === -1 ? v.length : nl;
    const lines = v.slice(lineStart, lineEnd).split("\n");
    const allHave = lines.every((l) => match.test(l));
    const out = lines
      .map((l, i) => {
        const bare = l.replace(/^(#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)/, "");
        return allHave ? bare : make(i) + bare;
      })
      .join("\n");
    replaceRange(ta, lineStart, lineEnd, out, lineStart, lineStart + out.length, onChange);
  };

  const link = (ta: HTMLTextAreaElement) => {
    const { selectionStart: s, selectionEnd: e, value: v } = ta;
    const label = v.slice(s, e) || "testo del link";
    const url = "https://";
    const text = `[${label}](${url})`;
    const urlStart = s + label.length + 3;
    replaceRange(ta, s, e, text, urlStart, urlStart + url.length, onChange);
  };

  const tools: Tool[] = [
    { label: "Grassetto", icon: Bold, shortcut: "b", apply: wrap("**", "testo in grassetto") },
    { label: "Corsivo", icon: Italic, shortcut: "i", apply: wrap("*", "testo in corsivo") },
    ...(variant === "full"
      ? [
          { label: "Titolo", icon: Heading2, apply: prefix(() => "## ", /^##\s/) },
          { label: "Sottotitolo", icon: Heading3, apply: prefix(() => "### ", /^###\s/) },
          { label: "Elenco puntato", icon: List, apply: prefix(() => "- ", /^[-*+]\s/) },
          { label: "Elenco numerato", icon: ListOrdered, apply: prefix((i) => `${i + 1}. `, /^\d+\.\s/) },
          { label: "Citazione", icon: Quote, apply: prefix(() => "> ", /^>\s?/) },
        ]
      : []),
    { label: "Link", icon: Link2, shortcut: "k", apply: link },
  ];

  const run = (tool: Tool) => {
    if (ref.current) tool.apply(ref.current);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    const tool = tools.find((t) => t.shortcut === e.key.toLowerCase());
    if (tool) {
      e.preventDefault();
      run(tool);
    }
  };

  return (
    <div
      className={cn(
        "border border-brand-primary/20 rounded-md overflow-hidden bg-white focus-within:ring-2 focus-within:ring-brand-primary/50",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 border-b border-brand-primary/10 bg-brand-primary/5">
        {tools.map((tool) => (
          <button
            key={tool.label}
            type="button"
            onClick={() => run(tool)}
            disabled={preview}
            title={tool.shortcut ? `${tool.label} (Ctrl+${tool.shortcut.toUpperCase()})` : tool.label}
            aria-label={tool.label}
            className="p-2 rounded text-brand-contrast/70 hover:bg-white hover:text-brand-primary transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <tool.icon size={16} />
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPreview((p) => !p)}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded text-sm text-brand-primary hover:bg-white transition-colors"
        >
          {preview ? <PenLine size={15} /> : <Eye size={15} />}
          {preview ? "Scrivi" : "Anteprima"}
        </button>
      </div>

      {/* La textarea resta montata anche in anteprima: cosi `required` continua
          a bloccare l'invio del form e la posizione del cursore non si perde. */}
      <textarea
        ref={ref}
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        required={required}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        className={cn(
          "w-full p-3 focus:outline-none resize-y leading-relaxed block",
          preview && "sr-only",
        )}
      />

      {preview && (
        <div className="p-4 max-h-[600px] overflow-y-auto">
          {value.trim() === "" ? (
            <p className="text-brand-contrast/40 italic">Niente da mostrare.</p>
          ) : variant === "inline" ? (
            <div className="text-brand-contrast/80 italic leading-relaxed text-lg">
              <ReactMarkdown>{value}</ReactMarkdown>
            </div>
          ) : (
            <MarkdownRenderer content={value} />
          )}
        </div>
      )}
    </div>
  );
}
