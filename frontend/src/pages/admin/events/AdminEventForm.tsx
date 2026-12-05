import { useState, useEffect } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Save, ArrowLeft, Loader2, FileText } from "lucide-react";
import { Card } from "../../../components/admin/ui/Card";
import { apiFetch } from "../../../lib/api";
import { useSelector } from "react-redux";
import type { RootState } from "../../../store";
import { Category, CategoryLabels } from "../../../types";
import type { EventImage } from "../../../types";

import { ImageOptimizer } from "../../../lib/imageOptimization";
import { MarkdownEditor } from "@/components/admin/ui/MarkdownEditor";
import { EventGalleryManager } from "./EventGalleryManager";

export function AdminEventForm() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const token = useSelector((state: RootState) => state.auth.token);

  const [formData, setFormData] = useState({
    title: "",
    category: "",
    shortDescription: "",
    description: "",
    price: "",
    date: "",
    location: "",
    imagePosition: "centrato",
    max_capacity: "",
    duration: "",
    is_booking_enabled: "1",
    recurrence_interval_days: "",
    recurrence_end_date: "",
    end_date: "",
  });
  // Evento di un giorno, di piu giorni (con data di fine) o ricorrente.
  const [schedule, setSchedule] = useState<"single" | "multiday" | "recurring">("single");
  
  const [image, setImage] = useState<File | null>(null);
  const [currentImageUrl, setCurrentImageUrl] = useState<string | null>(null);
  const [poster, setPoster] = useState<File | null>(null);
  const [currentPosterUrl, setCurrentPosterUrl] = useState<string | null>(null);
  const [removePoster, setRemovePoster] = useState(false);
  const [galleryImages, setGalleryImages] = useState<EventImage[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(isEditing);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isEditing) {
      const fetchEvent = async () => {
        try {
          const event = await apiFetch(`events/${id}`);
          
          setFormData({
            title: event.title || "",
            category: event.category || "",
            shortDescription: event.shortDescription || "",
            description: event.description || "",
            price: event.price?.toString() || "",
            // Per le serie ricorrenti l'API mette in `date` la prossima occorrenza:
            // il form modifica la prima data della serie.
            date: (event.series_start ?? event.date)?.substring(0, 16) ?? "", // Format for datetime-local
            location: event.location || "",
            imagePosition: event.imagePosition || "centrato",
            max_capacity: event.max_capacity?.toString() || "",
            // Durata vuota o 0 = non mostrata sul sito.
            duration: Number(event.duration) > 0 ? String(event.duration) : "",
            is_booking_enabled: event.is_booking_enabled?.toString() ?? "1",
            recurrence_interval_days: event.recurrence_interval_days?.toString() ?? "",
            recurrence_end_date: event.recurrence_end_date ?? "",
            end_date: event.end_date ?? "",
          });
          setSchedule(
            Number(event.recurrence_interval_days) > 0
              ? "recurring"
              : event.end_date
                ? "multiday"
                : "single",
          );
          
          if (event.imageUrl) {
            setCurrentImageUrl(event.imageUrl);
          }
          if (event.posterUrl) {
            setCurrentPosterUrl(event.posterUrl);
          }
          setGalleryImages(Array.isArray(event.images) ? event.images : []);
        } catch (err) {
          setError("Errore nel caricamento dell'evento.");
          console.error(err);
        } finally {
          setIsLoading(false);
        }
      };
      fetchEvent();
    }
  }, [id, isEditing]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setImage(e.target.files[0]);
    }
  };

  const handlePosterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setPoster(e.target.files[0]);
      setRemovePoster(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError("");

    try {
      // Si invia solo cio che vale per il tipo scelto: gli altri campi vuoti
      // dicono al backend di azzerarli.
      const payload = {
        ...formData,
        recurrence_interval_days: schedule === "recurring" ? formData.recurrence_interval_days : "",
        recurrence_end_date: schedule === "recurring" ? formData.recurrence_end_date : "",
        end_date: schedule === "multiday" ? formData.end_date : "",
      };
      const submitData = new FormData();
      Object.entries(payload).forEach(([key, value]) => {
        submitData.append(key, value);
      });
      
      if (image) {
        const optimizedFile = await ImageOptimizer.optimizeImage(image, 2600, 0.85);
        submitData.append("image", optimizedFile);
      }

      // La locandina va scaricata e stampata: si carica cosi com'e, senza ottimizzarla.
      if (poster) {
        submitData.append("poster", poster);
      } else if (removePoster) {
        submitData.append("remove_poster", "1");
      }

      await apiFetch(isEditing ? `events/${id}` : "events", {
        method: "POST", // CI4 uses POST for multipart form submissions
        headers: {
          Authorization: `Bearer ${token}`
          // Don't set Content-Type for FormData
        },
        body: submitData
      });

      navigate("/admin/events");
    } catch (err: any) {
      setError(err.message || "Errore sconosciuto durante il salvataggio.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isRecurring = schedule === "recurring";
  const isMultiDay = schedule === "multiday";
  const startDay = formData.date ? formData.date.substring(0, 10) : undefined;
  // La fine di un evento di piu giorni parte dal giorno dopo l'inizio.
  const dayAfterStart = startDay
    ? new Date(new Date(`${startDay}T12:00:00`).getTime() + 86400000).toISOString().substring(0, 10)
    : undefined;

  if (isLoading) {
    return <div className="p-8 text-center text-brand-contrast">Caricamento in corso...</div>;
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div className="flex items-center gap-4">
        <Link to="/admin/events" className="p-2 text-brand-contrast/50 hover:text-brand-primary hover:bg-brand-primary/5 rounded-full transition-colors">
          <ArrowLeft size={24} />
        </Link>
        <div>
          <h1 className="text-3xl font-serif text-brand-primary mb-2">
            {isEditing ? "Modifica Evento" : "Nuovo Evento"}
          </h1>
          <p className="text-brand-contrast/60">Compila i campi per pubblicare un nuovo evento o laboratorio.</p>
        </div>
      </div>

      <Card className="p-6 md:p-8 bg-white border border-brand-primary/10">
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="p-4 bg-red-50 text-red-600 border border-red-200 rounded-md">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="title" className="block text-sm font-medium text-brand-contrast/80">
                Titolo Evento *
              </label>
              <input
                type="text"
                id="title"
                name="title"
                value={formData.title}
                onChange={handleChange}
                required
                className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50 focus:border-transparent transition-shadow"
                placeholder="es. Ritiro Yoga"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="category" className="block text-sm font-medium text-brand-contrast/80">
                Categoria *
              </label>
              <select
                id="category"
                name="category"
                value={formData.category}
                onChange={handleChange}
                required
                className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50 bg-white"
              >
                <option value="">Seleziona...</option>
                {(Object.values(Category) as Category[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CategoryLabels[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="shortDescription" className="block text-sm font-medium text-brand-contrast/80">
              Descrizione Breve (per la card dell'evento) *
            </label>
            <textarea
              id="shortDescription"
              name="shortDescription"
              value={formData.shortDescription}
              onChange={handleChange}
              required
              rows={2}
              maxLength={150}
              className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50 resize-y"
              placeholder="Un riassunto o introduzione (max 150 caratteri)..."
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="description" className="block text-sm font-medium text-brand-contrast/80">
              Descrizione Completa (per la pagina dettaglio) *
            </label>
            <MarkdownEditor
              id="description"
              value={formData.description}
              onChange={(description) => setFormData((prev) => ({ ...prev, description }))}
              required
              rows={8}
              placeholder="Descrivi l'evento nel dettaglio..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label htmlFor="date" className="block text-sm font-medium text-brand-contrast/80">
                {isRecurring ? "Prima Data e Ora *" : isMultiDay ? "Inizio (Data e Ora) *" : "Data e Ora Evento *"}
              </label>
              <input
                type="datetime-local"
                id="date"
                name="date"
                value={formData.date}
                onChange={handleChange}
                required
                className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="location" className="block text-sm font-medium text-brand-contrast/80">
                Luogo Evento *
              </label>
              <input
                type="text"
                id="location"
                name="location"
                value={formData.location}
                onChange={handleChange}
                required
                className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
                placeholder="es. Studio Olistico"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="price" className="block text-sm font-medium text-brand-contrast/80">
                Prezzo (opzionale)
              </label>
              <input
                type="text"
                id="price"
                name="price"
                value={formData.price}
                onChange={handleChange}
                className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
                placeholder="es. 50"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="max_capacity" className="block text-sm font-medium text-brand-contrast/80">
                Capacità Massima (Posti)
              </label>
              <input
                type="number"
                id="max_capacity"
                name="max_capacity"
                value={formData.max_capacity}
                onChange={handleChange}
                min="0"
                className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
                placeholder="0 = illimitati"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="duration" className="block text-sm font-medium text-brand-contrast/80">
                Durata in minuti (opzionale)
              </label>
              <input
                type="number"
                id="duration"
                name="duration"
                value={formData.duration}
                onChange={handleChange}
                min="0"
                className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
                placeholder="vuoto o 0 = non mostrata"
              />
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="image" className="block text-sm font-medium text-brand-contrast/80">
                Immagine di Copertina {isEditing ? "(Lascia vuoto per mantenere)" : "(opzionale)"}
              </label>
              {currentImageUrl && (
                <div className="mb-2">
                  <img src={currentImageUrl} alt="Current" className="h-24 object-cover rounded" />
                </div>
              )}
              <input
                type="file"
                id="image"
                name="image"
                accept="image/*"
                onChange={handleImageChange}
                className="w-full p-2 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-brand-primary/10 file:text-brand-primary hover:file:bg-brand-primary/20"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="imagePosition" className="block text-sm font-medium text-brand-contrast/80">
                Posizione Immagine
              </label>
              <select
                id="imagePosition"
                name="imagePosition"
                value={formData.imagePosition}
                onChange={handleChange}
                className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50 bg-white"
              >
                <option value="alto">Alto</option>
                <option value="centrato">Centrato</option>
                <option value="basso">Basso</option>
              </select>
              <p className="text-xs text-brand-contrast/50">Controlla la posizione verticale dell'immagine nella sezione hero</p>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="poster" className="block text-sm font-medium text-brand-contrast/80">
              Locandina (opzionale)
            </label>
            {currentPosterUrl && !poster && (
              <div className="flex flex-wrap items-center gap-4 mb-2">
                <a
                  href={currentPosterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 text-sm text-brand-primary hover:underline ${removePoster ? "line-through opacity-50" : ""}`}
                >
                  <FileText size={18} />
                  Locandina attuale
                </a>
                <label className="inline-flex items-center gap-2 text-sm text-brand-contrast/70">
                  <input
                    type="checkbox"
                    checked={removePoster}
                    onChange={(e) => setRemovePoster(e.target.checked)}
                    className="w-4 h-4 text-brand-primary border-brand-primary/20 rounded focus:ring-brand-primary"
                  />
                  Rimuovi locandina
                </label>
              </div>
            )}
            <input
              type="file"
              id="poster"
              name="poster"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={handlePosterChange}
              className="w-full p-2 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-brand-primary/10 file:text-brand-primary hover:file:bg-brand-primary/20"
            />
            <p className="text-xs text-brand-contrast/50">
              PDF o immagine (JPEG, PNG, WebP), massimo 10 MB. Se presente, sul sito compare il pulsante "Scarica locandina".
              {currentPosterUrl && " Caricando un nuovo file sostituisci quella attuale."}
            </p>
          </div>

          <div className="bg-brand-primary/5 p-4 rounded-md border border-brand-primary/10 space-y-4">
            <fieldset>
              <legend className="font-medium text-brand-primary mb-3">Tipo di evento</legend>
              <div className="flex flex-wrap gap-2">
                {([
                  ["single", "Un solo giorno"],
                  ["multiday", "Più giorni"],
                  ["recurring", "Ricorrente"],
                ] as const).map(([value, label]) => (
                  <label
                    key={value}
                    className={`cursor-pointer px-4 py-2 rounded-full border text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-primary/50 ${
                      schedule === value
                        ? "bg-brand-primary text-white border-brand-primary"
                        : "bg-white text-brand-contrast/80 border-brand-primary/20 hover:border-brand-primary/50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="schedule"
                      value={value}
                      checked={schedule === value}
                      onChange={() => {
                        setSchedule(value);
                        if (value === "recurring" && formData.recurrence_interval_days === "") {
                          setFormData((prev) => ({ ...prev, recurrence_interval_days: "7" }));
                        }
                      }}
                      className="sr-only"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>

            {isMultiDay && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label htmlFor="end_date" className="block text-sm font-medium text-brand-contrast/80">
                      Ultimo giorno *
                    </label>
                    <input
                      type="date"
                      id="end_date"
                      name="end_date"
                      value={formData.end_date}
                      onChange={handleChange}
                      required
                      min={dayAfterStart}
                      className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50 bg-white"
                    />
                  </div>
                </div>
                <p className="text-xs text-brand-contrast/50">
                  Sul sito compare "Dal … al …". L'evento resta tra quelli in programma fino alla fine dell'ultimo giorno.
                </p>
              </div>
            )}

            {isRecurring && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label htmlFor="recurrence_interval_days" className="block text-sm font-medium text-brand-contrast/80">
                      Ripeti ogni (giorni) *
                    </label>
                    <input
                      type="number"
                      id="recurrence_interval_days"
                      name="recurrence_interval_days"
                      value={formData.recurrence_interval_days}
                      onChange={handleChange}
                      required
                      min="1"
                      className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50 bg-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="recurrence_end_date" className="block text-sm font-medium text-brand-contrast/80">
                      Data di fine *
                    </label>
                    <input
                      type="date"
                      id="recurrence_end_date"
                      name="recurrence_end_date"
                      value={formData.recurrence_end_date}
                      onChange={handleChange}
                      required
                      min={formData.date ? formData.date.substring(0, 10) : undefined}
                      className="w-full p-3 border border-brand-primary/20 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary/50 bg-white"
                    />
                  </div>
                </div>
                <p className="text-xs text-brand-contrast/50">
                  Sul sito l'evento mostra sempre la prossima data: passata una data, scatta alla successiva fino alla data di fine. I posti valgono per ogni singola data.
                </p>
              </>
            )}
          </div>

          <div className="bg-brand-primary/5 p-4 rounded-md border border-brand-primary/10">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="is_booking_enabled"
                name="is_booking_enabled"
                checked={formData.is_booking_enabled === "1"}
                onChange={(e) => setFormData(prev => ({ ...prev, is_booking_enabled: e.target.checked ? "1" : "0" }))}
                className="w-5 h-5 text-brand-primary border-brand-primary/20 rounded focus:ring-brand-primary"
              />
              <label htmlFor="is_booking_enabled" className="font-medium text-brand-primary">
                Abilita Prenotazioni per questo evento
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-4">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 bg-brand-primary text-white px-8 py-3 rounded-full hover:bg-brand-primary/90 transition-colors font-medium shadow-sm disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  Salvataggio...
                </>
              ) : (
                <>
                  <Save size={20} />
                  Salva Evento
                </>
              )}
            </button>
          </div>
        </form>
      </Card>

      {isEditing && id ? (
        <EventGalleryManager eventId={id} initialImages={galleryImages} />
      ) : (
        <Card className="p-6 md:p-8 bg-white border border-brand-primary/10">
          <h2 className="text-2xl font-serif text-brand-primary mb-2">Galleria foto</h2>
          <p className="text-sm text-brand-contrast/60">Potrai aggiungere le foto dopo aver salvato l'evento.</p>
        </Card>
      )}
    </div>
  );
}
