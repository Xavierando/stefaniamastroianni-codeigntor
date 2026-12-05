import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Calendar, Clock, MapPin, Tag } from "lucide-react";
import { ContentDetailLayout } from "@/components/layout/ContentDetailLayout";
import { SEO } from "@/components/common/SEO";
import { useContactCta } from "@/hooks/useContactCta";
import { LogoSpinner } from "@/components/common/LogoSpinner";
import { PosterDownloadLink } from "@/components/ui/PosterDownloadLink";
import { formatDuration, formatEventDate } from "@/lib/eventDates";
import { EventGallery } from "@/components/events/EventGallery";

// "Ogni settimana fino al 18 dicembre 2026" per le serie ricorrenti.
function describeRecurrence(intervalDays: number, endDate: string | null): string {
  const every =
    intervalDays === 7
      ? "Ogni settimana"
      : intervalDays % 7 === 0
        ? `Ogni ${intervalDays / 7} settimane`
        : intervalDays === 1
          ? "Ogni giorno"
          : `Ogni ${intervalDays} giorni`;
  if (!endDate) return every;
  const until = new Date(`${endDate}T00:00:00`).toLocaleDateString("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return `${every} fino al ${until}`;
}

export function EventDetail() {
  const { slug } = useParams();
  const { whatsappEnabled, contactTarget } = useContactCta();
  const [event, setEvent] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;

    const controller = new AbortController();
    let ignore = false;

    async function fetchEvent() {
      try {
        setIsLoading(true);
        const data = await apiFetch(`/events/${slug}`, { signal: controller.signal });
        if (ignore) return;
        if (data) {
          const truthy = (v: unknown) => v === true || v === 1 || v === "1";
          // Map to correct format safely
          setEvent({
            id: data.id,
            slug: data.slug || "",
            title: data.title,
            description: data.description,
            category: data.category,
            price: data.price ?? null,
            date: formatEventDate(data.date, truthy(data.is_multiday) ? data.end_date : null),
            isMultiDay: truthy(data.is_multiday),
            // Vuota o 0: la riga della durata non compare.
            duration: formatDuration(data.duration),
            location: data.location || "Studio Olistico Mastroianni",
            imageSrc: data.imageUrl || undefined,
            posterUrl: data.posterUrl || undefined,
            images: Array.isArray(data.images) ? data.images : [],
            imagePosition: data.imagePosition || 'centrato',
            isBookingEnabled: truthy(data.is_booking_enabled),
            // Backend returns snake_case capacity flags — map them so the CTA,
            // capacity banner and price reflect reality.
            isFull: truthy(data.is_full),
            isPast: truthy(data.is_past),
            remainingCapacity: data.remaining_capacity ?? null,
            recurrence: truthy(data.is_recurring)
              ? describeRecurrence(Number(data.recurrence_interval_days), data.recurrence_end_date)
              : null,
          });
        } else {
          setError("Evento non trovato");
        }
      } catch (err: any) {
        if (ignore || err?.name === "AbortError") return;
        console.error("Failed to fetch event data:", err);
        setError("Errore nel caricamento dell'evento");
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }

    fetchEvent();

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [slug]);

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen bg-brand-base items-center justify-center">
        <LogoSpinner />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="flex flex-col min-h-screen bg-brand-base items-center justify-center text-center p-4">
        <h2 className="text-2xl font-serif text-brand-primary mb-4">{error || "Evento non trovato"}</h2>
        <Link to="/laboratori-eventi">
          <Button variant="outline">Torna agli Eventi</Button>
        </Link>
      </div>
    );
  }

  const Sidebar = (
    <div className="bg-white p-8 rounded-[2rem] shadow-soft sticky top-32">
      <h3 className="text-xl font-serif text-brand-primary mb-6">Informazioni Pratiche</h3>
      
      <div className="flex items-start mb-6">
        <div className="bg-brand-primary/5 p-3 rounded-full mr-4 text-brand-secondary">
          <Calendar size={24} />
        </div>
        <div>
          <p className="text-sm font-bold text-brand-contrast/50 uppercase tracking-wider mb-1">
            {event.recurrence && !event.isPast ? "Prossimo incontro" : event.isMultiDay ? "Date" : "Data"}
          </p>
          <p className="text-brand-primary font-medium text-lg">{event.date}</p>
          {event.recurrence && (
            <p className="text-sm text-brand-contrast/70 mt-1">{event.recurrence}</p>
          )}
        </div>
      </div>

      {event.duration && (
        <div className="flex items-start mb-6">
          <div className="bg-brand-primary/5 p-3 rounded-full mr-4 text-brand-secondary">
            <Clock size={24} />
          </div>
          <div>
            <p className="text-sm font-bold text-brand-contrast/50 uppercase tracking-wider mb-1">Durata</p>
            <p className="text-brand-primary font-medium">{event.duration}</p>
          </div>
        </div>
      )}

      <div className="flex items-start mb-8">
        <div className="bg-brand-primary/5 p-3 rounded-full mr-4 text-brand-secondary">
          <MapPin size={24} />
        </div>
        <div>
          <p className="text-sm font-bold text-brand-contrast/50 uppercase tracking-wider mb-1">Luogo</p>
          <p className="text-brand-primary font-medium">{event.location}</p>
        </div>
      </div>

      {/* Prezzo vuoto o a zero ("0", "0.00"): niente riga invece di "€ 0". */}
      {event.price && Number(event.price) !== 0 && (
        <div className="flex items-start mb-8">
          <div className="bg-brand-primary/5 p-3 rounded-full mr-4 text-brand-secondary">
            <Tag size={24} />
          </div>
          <div>
            <p className="text-sm font-bold text-brand-contrast/50 uppercase tracking-wider mb-1">Quota di Partecipazione</p>
            <p className="text-brand-primary font-medium">€ {event.price}</p>
          </div>
        </div>
      )}

      {event.posterUrl && (
        <PosterDownloadLink url={event.posterUrl} slug={event.slug} className="w-full mb-8" />
      )}

      {!event.isPast && event.remainingCapacity !== null && event.remainingCapacity > 0 && event.remainingCapacity <= 5 && (
        <div className="mb-6 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-sm font-medium animate-pulse">
            ⚠️ Ultimi {event.remainingCapacity} posti rimasti!
        </div>
      )}

      {event.isBookingEnabled && (
        <div className="pt-6 border-t border-brand-primary/10">
          {event.isPast ? (
            <Link to="/laboratori-eventi" className="block w-full">
              <Button variant="outline" className="w-full py-6 text-lg shadow-sm hover:translate-y-[-2px] transition-transform">
                Evento Concluso
              </Button>
            </Link>
          ) : (
            (() => {
              const message = event.isFull
                ? `Ciao Stefania! L'evento "${event.title}" risulta al completo: vorrei essere inserita/o in lista d'attesa.`
                : `Ciao Stefania! Vorrei prenotare un posto per l'evento "${event.title}".`;
              const target = contactTarget(message);
              const label = event.isFull
                ? "Richiedi lista d'attesa"
                : whatsappEnabled
                  ? "Prenota su WhatsApp"
                  : "Prenota un posto";
              const button = (
                <Button
                  variant={event.isFull ? "outline" : "primary"}
                  className="w-full py-6 text-lg shadow-sm hover:translate-y-[-2px] transition-transform"
                >
                  {label}
                </Button>
              );

              return target.external ? (
                <a href={target.href} target="_blank" rel="noopener noreferrer" className="block w-full">
                  {button}
                </a>
              ) : (
                <Link to={target.href} className="block w-full">
                  {button}
                </Link>
              );
            })()
          )}
          {!event.isFull && !event.isPast && (
              <p className="text-center text-sm text-brand-contrast/50 mt-4">
                {whatsappEnabled
                  ? "Scrivimi su WhatsApp per prenotare il tuo posto."
                  : "Compila il modulo per prenotare il tuo posto."}
              </p>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <SEO 
        title={event.title} 
        description={event.description ? event.description.substring(0, 160).replace(/[#*`]/g, '') : `Partecipa a ${event.title} a ${event.location}. Un evento dedicato al benessere e alla crescita personale.`}
        image={event.imageSrc}
        type="article"
      />
      <ContentDetailLayout
      title={event.title}
      imageSrc={event.imageSrc}
      imagePosition={event.imagePosition}
      isFull={event.isFull}
      backLink="/laboratori-eventi"
      backLabel="Torna agli Eventi"
      sidebar={Sidebar}
      afterContent={event.images.length > 0 ? <EventGallery images={event.images} title={event.title} /> : undefined}
      isMarkdown
    >
      {event.description || ''}
    </ContentDetailLayout>
    </>
  );
}
