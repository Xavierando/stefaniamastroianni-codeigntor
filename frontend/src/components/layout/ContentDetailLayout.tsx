import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";

function getObjectPositionClass(position?: string): string {
  switch (position) {
    case 'alto':
      return 'object-top';
    case 'basso':
      return 'object-bottom';
    case 'centrato':
    default:
      return 'object-center';
  }
}

interface ContentDetailLayoutProps {
  title: string;
  imageSrc?: string;
  imagePosition?: string;
  isFull?: boolean;
  backLink: string;
  backLabel: string;
  sidebar?: ReactNode;
  isMarkdown?: boolean;
  /**
   * Blocco sotto il contenuto (es. la galleria di un evento). Su schermi
   * grandi sta sotto il testo con la sidebar accanto; sul telefono viene dopo
   * la sidebar, cosi le informazioni pratiche restano vicine al testo.
   */
  afterContent?: ReactNode;
  children: ReactNode;
}

export function ContentDetailLayout({
  title,
  imageSrc,
  imagePosition,
  isFull,
  backLink,
  backLabel,
  sidebar,
  isMarkdown,
  afterContent,
  children,
}: ContentDetailLayoutProps) {
  // La riga 1fr assorbe l'altezza della sidebar (che occupa due righe): senza,
  // una sidebar piu alta della descrizione aprirebbe un vuoto sopra il blocco.
  const withAfter = Boolean(afterContent && sidebar);

  return (
    <div className="flex flex-col min-h-screen bg-brand-base pb-24">
      {/* Immagine di Copertina e Intestazione */}
      <div className="relative w-full h-[40vh] md:h-[50vh] bg-brand-primary overflow-hidden">
        {imageSrc && (
          <img 
            src={imageSrc} 
            alt={title}
            className={`w-full h-full object-cover opacity-80 ${getObjectPositionClass(imagePosition)}`}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-brand-base via-transparent to-transparent" />
        
        <div className="absolute bottom-0 left-0 w-full  md:p-12">
          <div className="container mx-auto">
            <Link to={backLink} className="inline-flex items-center text-brand-primary hover:bg-primary transition-colors mb-2  rounded-full text-md font-medium">
              <ArrowLeft size={16} className="mr-2" />
              {backLabel}
            </Link>
            {(isFull) && (
              <div className="flex items-center gap-3 mb-4">
                {isFull && (
                  <span className="bg-red-500 text-white text-xs px-3 py-1 rounded-full font-medium shadow-sm">
                    Al Completo
                  </span>
                )}
              </div>
            )}
            <h1 className="text-2xl sm:text-3xl md:text-5xl lg:text-5xl pl-3 font-serif text-brand-contrast leading-tight max-w-5xl">
              {title}
            </h1>
          </div>
        </div>
      </div>

      {/* Dettagli Contenuto */}
      <div className="container mx-auto px-4 mt-8 md:mt-12">
        <div className={`grid grid-cols-1 ${sidebar ? 'lg:grid-cols-3' : ''} ${withAfter ? 'lg:grid-rows-[auto_1fr]' : ''} gap-12 max-w-6xl mx-auto`}>
          
          <div className={`${sidebar ? 'lg:col-span-2' : 'col-span-1'} prose prose-lg prose-headings:font-serif prose-headings:text-brand-contrast prose-p:text-brand-contrast/80`}>
            {isMarkdown && typeof children === 'string' ? (
              <MarkdownRenderer content={children} />
            ) : (
              children
            )}
          </div>

          {sidebar && (
            <div className={withAfter ? 'lg:col-start-3 lg:row-start-1 lg:row-span-2' : 'lg:col-span-1'}>
              {sidebar}
            </div>
          )}

          {afterContent && (
            <div className={sidebar ? 'lg:col-span-2' : 'col-span-1'}>
              {afterContent}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
