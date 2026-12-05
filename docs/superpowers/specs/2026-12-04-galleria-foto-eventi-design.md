# Galleria di foto nel dettaglio evento

Data: 2026-12-04

## Obiettivo

Poter associare a ogni evento una galleria di foto (da una a molte), gestita
dall'admin e mostrata nella pagina di dettaglio dell'evento.

**Perché:** le foto servono a chi sta decidendo se iscriversi. Devono far
vedere com'è l'evento (ambiente, atmosfera, persone) senza allontanare chi
legge dal bottone di prenotazione.

## Obiettivi, non-obiettivi, anti-obiettivi

**Obiettivi**

- L'admin carica, riordina ed elimina le foto di un evento dal form evento.
- La pagina evento mostra la galleria con un layout che si adatta al numero di
  foto (1, 2, 3–5, 6+).
- Ogni foto si apre a tutto schermo; si scorre tra le foto con frecce, swipe e
  tastiera.

**Non-obiettivi**

- Galleria nella lista eventi, nelle card o nel carosello della home.
- Didascalie visibili sotto le foto (c'è solo il testo alternativo).
- Zoom dentro la foto, download, condivisione.
- Toccare la galleria generale esistente (`GalleryImage`, `MarqueeGallery`).
- Modificare la Privacy Policy: il consenso delle persone fotografate
  (liberatorie) è gestito fuori dal sito.
- Ripulire i file orfani che già oggi restano quando si elimina un evento
  (copertina, locandina): problema preesistente, fuori da qui.

**Anti-obiettivi** (la funzione fallirebbe anche se "funziona")

- Sul telefono il bottone "Prenota" finisce sotto una galleria lunga.
- La pagina evento diventa pesante da caricare per colpa delle foto.
- La pagina di un evento senza foto cambia aspetto.

## Contesto accertato

Fatti verificati sul codice:

- `EventDetail.tsx` usa `ContentDetailLayout` (condiviso con `BlogPost.tsx`):
  copertina, poi griglia `lg:grid-cols-3` con descrizione Markdown in
  `lg:col-span-2` e sidebar "Informazioni Pratiche" (`sticky top-32`) in
  `lg:col-span-1`. Sul telefono la griglia è una colonna sola: descrizione,
  poi sidebar.
- Il bottone di prenotazione vive nella sidebar.
- Il dettaglio arriva da `GET /api/events/{id|slug}` (`EventController::show`)
  dopo l'idratazione: il prerender non contiene i dati dell'evento.
- Gli upload passano da `HandlesImageUploads::storeUploadedImage($file, $subDir)`:
  tipo verificato sul contenuto, estensione decisa dal server, nome casuale,
  limite 5 MB, file in `FCPATH/uploads/<subDir>`. Le copertine evento vanno in
  `uploads/events`.
- `ImageOptimizer.optimizeImage(file, maxWidth, quality)` ridimensiona e
  converte in WebP nel browser. Il form evento lo usa per la copertina
  (2600px, 0.85).
- Il form admin salva con un `POST` multipart (`events` o `events/{id}`) e poi
  torna a `/admin/events`.
- La tabella `events` ha `id INT UNSIGNED AUTO_INCREMENT`, motore InnoDB. Il
  progetto usa già chiavi esterne con CASCADE (`comments.postId`).
- `embla-carousel-react` è già una dipendenza (usato da `EventCarousel`).
- Esiste la tabella `GalleryImage` (galleria generale del sito, senza legame
  con gli eventi). Non si riusa: ha un altro scopo e nessun ordine.
- Test: PHPUnit nel backend (`backend/tests/unit`), nessun test nel frontend.
- Un push su `main` esegue le migrazioni in produzione.

## Approcci considerati (posizione della galleria)

1. **Sotto la descrizione, con la sidebar che sul telefono sale sopra la
   galleria. Scelto.** Sul computer la galleria è nella colonna di sinistra
   sotto la descrizione, con la sidebar (fissa) accanto. Sul telefono l'ordine
   è descrizione → informazioni e prenotazione → galleria. Chi legge vede le
   foto senza perdere la prenotazione.
2. **Striscia di foto sotto la copertina, prima del testo.** Foto in primo
   piano, ma sul telefono spinge giù testo e prenotazione, e crea due blocchi
   di immagini uno sopra l'altro. Scartato.
3. **Sotto la descrizione, ordine invariato sul telefono.** Il più semplice, ma
   con molte foto il bottone "Prenota" finisce molto in basso: è
   l'anti-obiettivo principale. Scartato.

## Design

### Dati

Nuova tabella `event_images` (migrazione
`2026-12-05-120000_CreateEventImages.php`):

| Campo        | Tipo                        | Note                                   |
|--------------|-----------------------------|----------------------------------------|
| `id`         | INT UNSIGNED AUTO_INCREMENT | PK                                     |
| `event_id`   | INT UNSIGNED                | FK → `events.id`, ON DELETE CASCADE    |
| `url`        | VARCHAR(255)                | foto grande                            |
| `thumb_url`  | VARCHAR(255)                | miniatura per la griglia               |
| `alt`        | VARCHAR(255) NULL           | testo alternativo                      |
| `sort_order` | INT UNSIGNED                | 0, 1, 2… ordine di visualizzazione     |
| `createdAt`  | DATETIME NULL               | come le altre tabelle                  |

Indice su (`event_id`, `sort_order`). Nuovo `EventImageModel`.

### API

Pubblica:

- `GET /api/events/{id|slug}` aggiunge al JSON `images: [{ id, url, thumbUrl, alt }]`,
  in ordine di `sort_order`. Array vuoto se non ci sono foto.
  `GET /api/events` (lista) **non** include le foto.

Admin (dentro il gruppo protetto, come le altre rotte eventi):

- `POST /api/events/{id}/images`: una foto per richiesta. Campi `image` (grande),
  `thumb` (miniatura), `alt` facoltativo. Entrambi i file passano da
  `storeUploadedImage(…, 'events/gallery')`. La foto va in coda
  (`sort_order` = massimo + 1). Risponde con la foto creata. Rifiuta oltre
  **30 foto** per evento.
- `PUT /api/events/{id}/images/order`: corpo `{ ids: [..] }` con tutti gli id
  delle foto dell'evento nel nuovo ordine. Rifiuta liste che non
  corrispondono esattamente alle foto dell'evento.
- `PUT /api/events/{id}/images/{imageId}`: aggiorna `alt` (PUT come le altre rotte di modifica, già collaudato su Aruba).
- `DELETE /api/events/{id}/images/{imageId}`: cancella riga e i due file.

`EventController::delete` cancella anche i file delle foto dell'evento
(le righe le toglie la CASCADE).

Una foto per richiesta perché il limite `post_max_size` di Aruba non è noto:
così ogni richiesta resta sotto i 5 MB per file già in vigore.

### Admin (`AdminEventForm`)

Nuova sezione "Galleria foto", in un riquadro a sé sotto il form (le sue modifiche non dipendono da "Salva").

- **Evento nuovo (non ancora salvato):** la sezione mostra solo il messaggio
  "Potrai aggiungere le foto dopo aver salvato l'evento."
- **Evento esistente:** le operazioni sulla galleria hanno effetto subito,
  indipendenti dal bottone "Salva" del form:
  - campo file con selezione multipla; ogni file viene ottimizzato nel browser
    in due versioni (grande: 2000px lato lungo, WebP 0.85; miniatura: 800px,
    WebP 0.8) e caricato uno alla volta, con avanzamento "Caricamento 3 di 8";
  - griglia di miniature nell'ordine attuale; per ognuna: frecce
    sinistra/destra per spostarla, campo testo alternativo (salvato all'uscita
    dal campo), bottone elimina con conferma;
  - un file rifiutato (tipo, peso, limite 30) mostra l'errore e non blocca gli
    altri.

Nota: `ImageOptimizer` oggi limita solo la larghezza. Per le foto verticali
serve limitare il lato lungo: aggiungere un'opzione, senza cambiare il
comportamento per la copertina.

### Pagina evento

**Posizione.** `ContentDetailLayout` riceve una nuova prop facoltativa
`afterContent?: ReactNode`. Senza la prop il layout resta identico (Blog
compreso). Con la prop:

```
Computer (lg)                         Telefono
┌──────────────────┐┌──────────┐      ┌──────────────┐
│ Descrizione      ││ Info     │      │ Descrizione  │
│                  ││ Prenota  │      ├──────────────┤
├──────────────────┤│ (sticky) │      │ Info/Prenota │
│ Galleria         │└──────────┘      ├──────────────┤
└──────────────────┘                  │ Galleria     │
                                      └──────────────┘
```

Realizzazione: griglia con tre elementi; descrizione e galleria in colonna 1–2
su due righe, sidebar in colonna 3 che occupa entrambe le righe
(`lg:row-span-2`), così resta sticky per tutta l'altezza. Sul telefono
l'ordine del DOM (descrizione, sidebar, galleria) dà già la sequenza voluta.

**Titolo della sezione:** "Uno sguardo all'evento" (serif, stile titoli
esistenti).

**Layout in base al numero di foto** (miniature, `loading="lazy"`,
`object-cover`, angoli `rounded-[2rem]` come le card):

- **1 foto:** una sola immagine a tutta larghezza della colonna, proporzione 3:2.
- **2 foto:** due affiancate, 4:5 ciascuna. Sul telefono restano affiancate.
- **3–5 foto:** una grande a sinistra (2/3 della larghezza) e una colonna a
  destra con le successive impilate:
  - 3 foto: grande + 2 impilate;
  - 4 foto: grande + 3 impilate;
  - 5 foto: grande + 2 impilate, e sotto le ultime 2 affiancate a metà
    larghezza ciascuna.

  Sul telefono: la prima a tutta larghezza, le altre in griglia a 2 colonne.
  Se resta una foto sola nell'ultima riga, occupa entrambe le colonne
  (*scelta mia*, per non lasciare buchi).
- **6+ foto:** griglia a 3 colonne (2 sul telefono) di quadrati. Si vedono le
  prime 6; sull'ultima casella un velo con "+N" (N = foto non mostrate) che
  apre la vista a tutto schermo su quella foto.

Senza foto la sezione non compare.

**Vista a tutto schermo** (nuovo componente `EventGalleryLightbox`, basato su
Embla):

- si apre sulla foto toccata; mostra la foto grande (`url`), contenuta nello
  schermo, su sfondo `brand-contrast` quasi opaco;
- frecce sinistra/destra (nascoste sul telefono, dove si usa lo swipe),
  contatore "3 / 12", bottone chiudi;
- tastiera: frecce per scorrere, Esc per chiudere; il focus resta nella vista
  finché è aperta e torna alla miniatura alla chiusura;
- scroll della pagina bloccato mentre è aperta;
- precarica la foto precedente e la successiva;
- `role="dialog"`, `aria-modal`, `aria-label` sul dialogo e sui bottoni;
  transizioni 500ms come da DESIGN.md.

Testo alternativo: quello inserito dall'admin, altrimenti
`"{titolo evento}, foto {n}"`.

## Verifica

- Test PHPUnit **senza database** (*scelta mia*): il progetto non ha un
  database di test e la cronologia delle migrazioni non gira su SQLite, quindi
  la logica va in funzioni pure, testate come quelle già presenti in
  `backend/tests/unit` (es. `EventMultiDayTest`). Da coprire: validazione
  della lista in `order` (id mancanti, in più, di un altro evento), limite 30,
  calcolo del `sort_order` della nuova foto, elenco dei file da cancellare
  quando si elimina un evento (verificato su una cartella temporanea). Niente
  infrastruttura di test con database in questo lavoro.
- A mano, sull'ambiente Docker locale: ordine delle foto nella risposta di
  `show` e cancellazione di un evento con foto (righe e file spariti).
- A mano, su `npm run dev`: evento con 0, 1, 2, 3, 4, 5, 6, 12 foto, su computer e su
  telefono (sidebar sopra la galleria); vista a tutto schermo con mouse,
  tastiera e swipe; pagina di un articolo del blog invariata.

## Lasciato a chi costruisce

- Dettagli visivi fini (spaziature, ombre, aspetto del velo "+N", icone),
  nel rispetto di DESIGN.md.
- Struttura interna dei componenti e nomi dei file.
- Messaggi di errore dell'admin, in italiano e nello stile di quelli esistenti.
