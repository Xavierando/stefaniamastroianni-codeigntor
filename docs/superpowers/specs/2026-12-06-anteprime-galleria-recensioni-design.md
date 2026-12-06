# Anteprime sfocate e caricamento differito per galleria e recensioni

Data: 2026-12-06

## Obiettivo

Alleggerire il primo caricamento della home (oggi circa 5 MB, misurati a cache
vuota) facendo scaricare le foto della **galleria** e delle **recensioni** solo
quando chi visita si avvicina a quelle sezioni. Al posto della foto non ancora
arrivata si vede subito un'**anteprima sfocata** (lato lungo 200 px, circa 7 KB),
poi la foto nitida compare con una dissolvenza.

**Perché:** la home è lenta da caricare e circa 2,7 MB vengono da galleria
(1,9 MB, 5 foto) e recensioni (800 KB, 8 foto), entrambe in fondo alla pagina
e scaricate subito anche se nessuno ci arriva. La proprietaria accetta il
caricamento differito solo se non si vedono riquadri vuoti mentre le foto
arrivano.

## Obiettivi, non-obiettivi, anti-obiettivi

**Obiettivi**

- Galleria (`MarqueeGallery`, solo in home): ogni foto ha tre versioni:
  anteprima sfocata, **riquadro** dimensionato per la striscia, originale per
  l'ingrandimento a tutto schermo.
- Recensioni (`ReviewCard`, in home e nelle pagine Yoga, Maternità,
  Trattamenti, Consulenze): foto attuale + anteprima sfocata.
- Entrambe con caricamento differito e dissolvenza sfocato → nitido.
- Le foto nuove ottengono le anteprime **nel browser**, al momento del
  caricamento dal pannello, come fa già la galleria degli eventi.
- Le foto già online (5 galleria + 8 recensioni) ottengono le anteprime con un
  pulsante **"Crea anteprime"** nel pannello, senza ricaricarle e senza
  cambiare l'ordine.

**Non-obiettivi**

- Copertine degli eventi, foto dei servizi, immagini fisse del sito (hero,
  sezioni della home): restano come sono.
- Una versione intermedia per le recensioni: oggi vengono salvate a 1024 px,
  che è già la misura giusta (il telefono ne mostra circa 972 in larghezza).
- Ricomprimere gli originali della galleria già online (ad esempio "Prenatal
  Yoga Retreat", 918 KB a 2600 px): si scaricano solo aprendo
  l'ingrandimento. Il PNG da 4,2 MB "Lezioni di Yoga" è già stato
  sostituito da un WebP; oggi la galleria ha 5 foto, tutte WebP.
- Compressione del JavaScript sul server, cache delle immagini, `srcset`:
  interventi separati.
- Cancellare il file quando si elimina una recensione (oggi non succede):
  problema preesistente, fuori da qui.

**Anti-obiettivi** (fallirebbe anche se "funziona")

- Riquadri vuoti o bianchi mentre le foto arrivano.
- Il layout salta quando la foto nitida arriva.
- L'ingrandimento della galleria mostra una versione sgranata.
- Una foto resta sfocata per sempre perché era già in cache o il caricamento
  è fallito.
- Per sistemare le foto vecchie bisogna ricaricarle, o l'ordine della galleria
  cambia.
- Una foto senza anteprime (vecchia, non ancora elaborata) smette di vedersi.

## Misure reali (home in produzione, browser automatico)

| Dispositivo | Foto recensione | Riquadro galleria |
|---|---|---|
| Telefono 390 px ×3 | 324×249 → 972×747 px reali | 280×350 → 840×1050 px reali |
| Tablet verticale ×2 | 229×653 → 458×1306 px reali | 380×475 → 760×950 px reali |
| Mac retina ×2 | 340×478 → 680×956 px reali | 380×475 → 760×950 px reali |
| Desktop ×1 | 340×478 px | 380×475 px |

Da qui la misura del riquadro galleria: deve **coprire 840×1050** (formato
4:5, il caso più esigente è il telefono ×3).

## Approcci considerati

1. **Anteprime create nel browser al caricamento + pulsante nel pannello per
   le foto vecchie** — *scelto*. Il pannello già riduce e converte le foto con
   un canvas (`frontend/src/lib/imageOptimization.ts`), e la galleria eventi
   crea così le sue miniature. Funziona su qualsiasi hosting. Il pulsante usa
   lo stesso codice partendo dall'immagine già online.
2. **Anteprime create sul server con GD** — scartato: dipende dal supporto
   WebP nel PHP di Aruba, non verificabile in anticipo; si scoprirebbe solo in
   produzione.
3. **Miniatura vera (400–800 px) come segnaposto invece dello sfocato** —
   scartato dalla proprietaria: è un download in più per foto e recupera solo
   in parte il peso risparmiato.

## Design

### Dati

Colonne nuove, tutte facoltative (`NULL`), aggiunte con una migrazione
(il deploy esegue le migrazioni in automatico):

- `GalleryImage.thumbUrl` — `VARCHAR(255) NULL`: percorso del riquadro.
- `GalleryImage.placeholder` — `TEXT NULL`: anteprima sfocata come data URI
  (`data:image/webp;base64,...` o `data:image/jpeg;base64,...`).
- `Review.placeholder` — `TEXT NULL`: come sopra.

I nomi seguono lo stile camelCase già usato in queste tabelle (`createdAt`,
`imageUrl`). Le API pubbliche `GET /gallery` e `GET /reviews` restituiscono i
campi nuovi; i modelli vanno aggiornati in `allowedFields`.

### Creazione nel browser

In `imageOptimization.ts`:

- **Anteprima sfocata:** lato lungo **200 px** (scelta della proprietaria),
  WebP qualità circa 0,5; se il browser non sa codificare WebP (Safari) usa
  JPEG, come fa già `optimizeImage`. Restituisce la data URI. Prova sulla foto
  più ricca di dettagli della galleria: circa 7 KB (0,2 KB a 20 px, 16 KB a
  320 px). La sfocatura CSS resta, ma può essere più leggera che con una
  anteprima da 20 px.
- **Riquadro galleria:** ridimensionamento "a copertura": la foto viene
  ridotta finché è ancora almeno 840 px di larghezza **e** 1050 px di altezza,
  **senza ritagli** (il ritaglio lo fa già `object-cover` nel riquadro). Mai
  ingrandita. **Qualità fissa 0,7.** 100 KB è un obiettivo, non un vincolo:
  non si abbassa la qualità né la risoluzione per rientrarci. Prova sulle 5
  foto attuali: quattro tra 76 e 100 KB, "Prenatal Yoga Retreat" (molto
  ricca di dettagli) circa 270 KB; non scenderebbe sotto 100 KB nemmeno a
  qualità 0,2. Totale riquadri circa 620 KB contro 1,9 MB di oggi.
  Alternative scartate dalla proprietaria: ritaglio 4:5 al centro;
  qualità variabile per forzare i 100 KB.

Flussi di caricamento:

- **Galleria (`GalleryUploadForm`):** l'originale resta com'è oggi (2600 px,
  0,85) e serve per l'ingrandimento. In più si inviano `thumb` (file) e
  `placeholder` (testo) nella stessa richiesta `POST gallery`.
- **Recensioni (`AdminReviewForm`):** la foto resta com'è oggi (1024 px,
  0,85); si invia anche `placeholder`, creato dalla foto già ottimizzata. Se
  si sostituisce la foto, l'anteprima si sostituisce con lei.

### Server

- `POST gallery`: accetta `thumb` (stesse regole di `storeUploadedImage`,
  salvato in una sottocartella dedicata, ad esempio `uploads/gallery/`) e
  `placeholder`. Entrambi facoltativi, perché la foto senza anteprime deve
  continuare a funzionare.
- `POST reviews` e `POST reviews/{id}`: accettano `placeholder`. Se arriva una
  foto nuova senza `placeholder`, l'anteprima vecchia va azzerata, per non
  mostrare lo sfocato di un'altra foto.
- **Validazione dell'anteprima:** deve iniziare con
  `data:image/webp;base64,` o `data:image/jpeg;base64,`, contenere base64
  valido e non superare **25 KB** (lunghezza della data URI; limite della
  proprietaria). Altrimenti la
  richiesta viene rifiutata. Va in una piccola classe di regole senza
  database, testata come `EventGallery`.
- **Eliminazione dalla galleria:** oltre all'originale va cancellato anche il
  riquadro.

### Pulsante "Crea anteprime" (foto già online)

- Nuovi endpoint admin, nello stesso gruppo protetto degli altri:
  - `POST gallery/{id}/previews` con `thumb` e `placeholder`;
  - `POST reviews/{id}/placeholder` con `placeholder`.
- Il pulsante sta nella pagina admin della **galleria** e in quella delle
  **recensioni**. Si vede solo se c'è almeno una foto senza anteprime
  (galleria: manca `thumbUrl` o `placeholder`; recensioni: c'è `imageUrl` ma
  manca `placeholder`).
- Elabora le foto una alla volta: scarica l'immagine già online (stessa
  origine del pannello, quindi il canvas non è bloccato), crea le versioni,
  le invia. Mostra l'avanzamento ("3 di 8"). Se una foto fallisce, prosegue
  con le altre e alla fine elenca quelle non riuscite. Si può ripremere: tocca
  solo le foto ancora senza anteprime.
- Non cambia `createdAt`, quindi l'ordine della galleria resta invariato.

### Visualizzazione sul sito

Un piccolo componente condiviso per "foto con anteprima sfocata", usato da
`MarqueeGallery` e `ReviewCard`:

- Sotto, l'anteprima sfocata a tutta area (sfocatura CSS e leggero
  ingrandimento per nascondere i bordi), decorativa per i lettori di schermo.
- Sopra, la foto vera con `loading="lazy"` e `decoding="async"`, invisibile
  finché non è caricata, poi in dissolvenza. Niente dissolvenza con
  `prefers-reduced-motion`.
- Se la foto è già in cache (`complete` al montaggio) si mostra subito; se il
  caricamento fallisce si toglie comunque lo sfocato, per non restare bloccati.
- Senza `placeholder` (foto vecchia non ancora elaborata): solo caricamento
  differito, con lo sfondo attuale del riquadro.
- Il riquadro ha già dimensioni fisse in entrambi i casi (galleria 4:5,
  recensione `min-h` più `absolute inset-0`), quindi il layout non salta.
- Galleria: la striscia usa `thumbUrl` se c'è, altrimenti `url`;
  l'ingrandimento usa sempre `url`.

## Criteri di successo

- A cache vuota, aprendo la home senza scorrere, non si scaricano foto della
  galleria né delle recensioni (verifica con lo stesso script di misura usato
  per questo documento).
- Riquadri della galleria a qualità 0,7 senza ritaglio: la maggior parte
  sotto circa 100 KB, totale delle 5 foto attuali intorno a 600 KB.
- Ogni anteprima sotto 25 KB. Le anteprime arrivano con i dati della pagina
  all'apertura: con 13 foto circa 90–130 KB in più nelle risposte API, costo
  accettato in cambio di un'anteprima più fedele.
- Scorrendo, nessun riquadro vuoto: prima lo sfocato, poi la foto.
- Dopo "Crea anteprime" le 13 foto esistenti hanno le anteprime, nello stesso
  ordine di prima.

## Lasciato a chi costruisce

- Lo script di misura del peso della home non è nel repository: va riscritto
  (Playwright, cache vuota, senza scorrere e poi scorrendo) e usato per
  rimisurare il "prima" e il "dopo".
- Nome e posizione del componente condiviso e della classe di regole.
- Nomi esatti della cartella dei riquadri e dei campi dei form.
- Testi esatti del pulsante e dei messaggi di avanzamento.
- Durata della dissolvenza e intensità della sfocatura.
