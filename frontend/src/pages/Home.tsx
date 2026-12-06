import { useEffect, useState } from "react";
import { Hero } from "@/components/ui/Hero";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";
import { EventCarousel } from "@/components/sections/EventCarousel";
import { ServiceOverview } from "@/components/sections/ServiceOverview";
import { MarqueeGallery } from "@/components/sections/MarqueeGallery";
import { TestimonialsCarousel } from "@/components/sections/TestimonialsCarousel";
import { apiFetch } from "@/lib/api";
import { formatEventDate } from "@/lib/eventDates";
import { useImagePreloader } from "@/hooks/useImagePreloader";
import { Link } from "react-router-dom";
import { SEO } from "@/components/common/SEO";
import { SITE_URL } from "@/config/site";
import { LogoSpinner } from "@/components/common/LogoSpinner";

export function Home() {
  const [eventsData, setEventsData] = useState([]);
  const [reviewsData, setReviewsData] = useState([]);
  const [galleryData, setGalleryData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    // Recensioni e galleria stanno in fondo alla pagina e portano con sé le
    // anteprime sfocate: arrivano dopo, senza trattenere il caricamento iniziale.
    apiFetch("/reviews?limit=8")
      .then((res) => setReviewsData(res || []))
      .catch((error) => console.error("Failed to load reviews", error));
    apiFetch("/gallery?limit=10")
      .then((res) => setGalleryData(res || []))
      .catch((error) => console.error("Failed to load gallery", error));

    async function fetchHomeData() {
      try {
        const eventsRes = await apiFetch("/events?upcoming=1&limit=6");

        // Format events data
        const formattedEvents = (eventsRes || []).map((e: any) => ({
          id: e.id,
          slug: e.slug || "",
          title: e.title,
          shortDescription: e.shortDescription,
          description: e.description,
          category: e.category,
          date: formatEventDate(e.date, e.is_multiday ? e.end_date : null),
          location: e.location || "Studio Olistico Mastroianni",
          isFull: e.is_full,
          isPast: e.is_past,
          imageSrc: e.imageUrl || undefined,
        }));

        setEventsData(formattedEvents);
      } catch (error) {
        console.error("Failed to load home data", error);
      } finally {
        setIsLoading(false);
      }
    }

    fetchHomeData();
  }, []);

  const isHeroLoaded = useImagePreloader("/images/home/home-hero-yoga.webp");

  const isReady = !isLoading && isHeroLoaded;

  const localBusinessSchema = {
    "@context": "https://schema.org",
    "@type": "HealthAndBeautyBusiness",
    name: "Stefania Mastroianni",
    description:
      "Operatrice per la Salute e il Benessere - Yoga, Trattamenti, Accompagnamento alla nascita",
    url: SITE_URL,
    address: {
      "@type": "PostalAddress",
      addressLocality: "Aosta",
      addressRegion: "Valle d'Aosta",
      addressCountry: "IT",
    },
    founder: {
      "@type": "Person",
      name: "Stefania Mastroianni",
    },
  };

  return (
    <>
      {!isReady && (
        <div className="fixed inset-0 z-[100] flex flex-col bg-brand-base items-center justify-center">
          <LogoSpinner />
        </div>
      )}

      <SEO schema={localBusinessSchema} />

      <div
        className={`flex flex-col min-h-screen bg-brand-base transition-opacity duration-500 ${!isReady ? "opacity-0 h-screen overflow-hidden" : "opacity-100"}`}
      >
        {/* 1. Hero Section */}
        <Hero imageSrc="/images/home/home-hero-yoga.webp" imagePosition="top" />

        {/* 2. Introduzione (Benvenuto) */}
        <section className="w-full pb-24 pt-6 md:py-24 px-0 sm:px-4 bg-brand-base text-center relative overflow-hidden border-b border-brand-contrast/5">
          <div className="container mx-auto flex flex-col items-center max-w-4xl">
            <h1 className="font-serif mb-8 leading-tight text-4xl lg:text-5xl italic font-semibold text-brand-primary">
              Benvenuta/o,
            </h1>

            {/* Su mobile il testo appare allo scroll; il titolo resta visibile */}
            <RevealOnScroll className="flex flex-col items-center w-full">
              <div className="text-brand-contrast/80 leading-relaxed font-light text-lg md:text-xl space-y-6 max-w-4xl">
                <p>
                  Questo spazio nasce{" "}
                  <strong className="font-semibold text-brand-contrast">
                    da un profondo amore per la vita. Per la cura. Per lo
                    scambio gentile.
                  </strong>
                </p>
                <p>
                  Un luogo sicuro in cui sperimentare{" "}
                  <strong className="font-semibold text-brand-contrast">
                    momenti di movimento consapevole,
                    {/* A capo voluto solo da tablet in su; su mobile va a capo da sé */}
                    <br className="hidden md:inline" />
                    di dialogo, di contatto, di gioco e condivisione.
                  </strong>
                </p>
                <p className="italic">
                  L'invito è ascoltare il corpo, le emozioni, ciò che abita
                  dentro.
                </p>
                <p>
                  Per{" "}
                  <strong className="font-semibold text-brand-contrast">
                    ritrovare il centro, accendere sguardi nuovi e trasformare
                  </strong>{" "}
                  seguendo i tuoi tempi.
                </p>
              </div>

              <Link
                to="/chi-sono"
                className="mt-12 inline-flex items-center justify-center rounded-full font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-secondary bg-brand-primary text-white hover:bg-brand-primary/90 h-14 px-10 text-lg shadow-sm"
              >
                Scopri di più su di me
              </Link>
            </RevealOnScroll>
          </div>
        </section>

        {/* 3. Carosello Eventi */}
        <EventCarousel events={eventsData} className="bg-brand-base" />

        {/* 4. Panoramica Servizi */}
        <div className="flex flex-col w-full">
          <ServiceOverview
            title="Maternità"
            description="Un accompagnamento dolce dal preconcepimento al post-parto. Spazi di condivisione, preparazione corporea ed emotiva per vivere la nascita in pienezza."
            imageSrc="/images/home/maternita-home.webp"
            href="/maternita"
            ctaText="Scopri i percorsi nascita"
            imagePosition="left"
            alternateBackground={false}
            alternateColorClass="bg-white"
            backgroundColorClass="bg-brand-base"
          />

          <ServiceOverview
            title="Trattamenti Olistici"
            description="Massaggi e tecniche manuali per sciogliere le tensioni profonde, riequilibrare il sistema nervoso e favorire il rilassamento rigenerante."
            imageSrc="/images/home/trattamenti-olistici-home.webp"
            href="/trattamenti"
            ctaText="Scopri i trattamenti"
            imagePosition="right"
            alternateBackground={true}
            alternateColorClass="bg-white"
            backgroundColorClass="bg-brand-base"
          />

          <ServiceOverview
            title="Yoga e Meditazione"
            description="Pratiche corporee, del respiro e di concentrazione per coltivare la presenza, flessibilità e forza, adattate per ogni livello di esperienza."
            imageSrc="/images/home/yoga-home.webp"
            href="/yoga-e-meditazione"
            ctaText="Inizia a praticare"
            imagePosition="left"
            alternateBackground={false}
            alternateColorClass="bg-white"
            backgroundColorClass="bg-brand-base"
          />

          <ServiceOverview
            title="Consulenze e Percorsi"
            description="Percorsi individualizzati per attraversare momenti di passaggio, ritrovare la propria centratura e definire nuovi obiettivi di benessere."
            imageSrc="/images/home/consulenze-2.webp"
            href="/consulenze"
            ctaText="Richiedi una consulenza"
            imagePosition="right"
            alternateBackground={true}
            alternateColorClass="bg-white"
            backgroundColorClass="bg-brand-base"
          />
        </div>

        {/* 5. Recensioni */}
        <TestimonialsCarousel reviews={reviewsData} className="bg-brand-base" />

        {/* 6. Galleria "Marquee" */}
        <MarqueeGallery images={galleryData} className="bg-white" />
      </div>
    </>
  );
}
