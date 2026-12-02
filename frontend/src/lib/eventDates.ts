// "2027-05-03 10:00:00" o "2027-05-05": solo la parte di calendario, cosi il
// giorno non slitta col fuso orario.
function dayOf(value: string): Date {
  const [y, m, d] = value.substring(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

const long = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("it-IT", opts);

/**
 * Data dell'evento come la legge il visitatore:
 * - un giorno: "3 maggio 2027"
 * - piu giorni: "Dal 3 al 5 maggio 2027", "Dal 30 aprile al 2 maggio 2027",
 *   "Dal 30 dicembre 2026 al 2 gennaio 2027"
 * - senza data: "Da definire"
 */
export function formatEventDate(date?: string | null, endDate?: string | null): string {
  if (!date) return "Da definire";
  const start = dayOf(date);
  const full = long(start, { day: "numeric", month: "long", year: "numeric" });
  if (!endDate) return full;

  const end = dayOf(endDate);
  if (end <= start) return full;

  const endFull = long(end, { day: "numeric", month: "long", year: "numeric" });
  const startPart =
    start.getFullYear() !== end.getFullYear()
      ? full
      : start.getMonth() !== end.getMonth()
        ? long(start, { day: "numeric", month: "long" })
        : String(start.getDate());
  return `${elide("Dal", startPart)} ${elide("al", endFull)}`;
}

// Davanti a 1, 8 e 11 la preposizione si apostrofa: "dall'8", "all'11".
function elide(prep: string, text: string): string {
  return /^(1|8|11)\b/.test(text) ? `${prep.slice(0, -1)}ll'${text}` : `${prep} ${text}`;
}

/** "90 minuti", "1 ora", "1 ora e 30 minuti"; null se la durata non c'e. */
export function formatDuration(minutes?: number | string | null): string | null {
  const total = Number(minutes);
  if (!Number.isFinite(total) || total <= 0) return null;
  if (total < 60) return `${total} minuti`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  const hours = h === 1 ? "1 ora" : `${h} ore`;
  return m === 0 ? hours : `${hours} e ${m} minuti`;
}
