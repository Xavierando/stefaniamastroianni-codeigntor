# Galleria foto nel dettaglio evento — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ogni evento può avere una galleria di foto, gestita dall'admin e mostrata nella pagina evento sotto la descrizione, con vista a tutto schermo.

**Architecture:** Nuova tabella `event_images` collegata a `events` con CASCADE. La logica (limite, ordine, mappatura, cancellazione file) sta in una classe pura `App\Libraries\EventGallery`, testata senza database. Un nuovo `EventImageController` espone le rotte admin per caricare, riordinare, modificare l'alt ed eliminare. `GET /api/events/{id|slug}` restituisce `images`. Nel frontend: un gestore galleria nel form admin, un componente griglia e una lightbox basata su Embla, inseriti in `ContentDetailLayout` tramite una nuova prop `afterContent`.

**Tech Stack:** CodeIgniter 4 (PHP 8.5, PHPUnit), MySQL/InnoDB, React + TypeScript + Tailwind, `embla-carousel-react` 8 (già presente).

**Spec:** `docs/superpowers/specs/2026-12-04-galleria-foto-eventi-design.md`

## Global Constraints

- Lavoro su un branch `feat/galleria-eventi` creato da `main`. Commit locali per task. **Mai `git push`, mai merge su `main`** senza il via esplicito dell'utente: un push su `main` esegue le migrazioni in produzione.
- Limite: **30 foto per evento** (`EventGallery::MAX_IMAGES`).
- File su disco in `uploads/events/gallery`, sempre tramite `storeUploadedImage($file, 'events/gallery')` (5 MB per file, tipo verificato sul contenuto).
- Ottimizzazione nel browser: grande **2000px lato lungo, WebP 0.85**; miniatura **800px lato lungo, WebP 0.8**.
- Una foto per richiesta HTTP.
- Testi dell'interfaccia in italiano. Titolo della sezione pubblica: **"Uno sguardo all'evento"**. Alt di ripiego: **`"{titolo evento}, foto {n}"`** (n parte da 1).
- Griglia 6+: si vedono le prime **6** foto, l'ultima casella mostra **"+N"**.
- Transizioni 500ms (DESIGN.md). Angoli `rounded-[2rem]`.
- Nessuna dipendenza npm o composer nuova.
- Un evento senza foto: la pagina resta identica a oggi. La pagina articolo del blog (`BlogPost.tsx`, stesso layout) resta identica.
- Rotte di modifica con `PUT`, come commenti e contatti (la spec citava PATCH per l'alt: si usa PUT, metodo già collaudato su Aruba).
- Verifiche: `cd backend && vendor/bin/phpunit tests/unit` tutto verde. `cd frontend && npx tsc -b` senza errori. `npx eslint <file toccati>` senza errori nuovi: `eslint .` ha già 80 problemi preesistenti, non vanno toccati.

## Review Focus

1. **Un `url` salvato che punta fuori da `uploads/events/gallery/`** (dato sporco o `../`): la cancellazione non deve toccare quel file. Test `testDeleteFilesIgnoresPathsOutsideGalleryDir` nel Task 1.
2. **Riordino con id duplicati, id come stringhe (JSON) o id di un altro evento**: le stringhe numeriche valgono come gli int, i duplicati e gli estranei vengono rifiutati. Test nel Task 1.
3. **La miniatura fallisce dopo che la foto grande è già salvata**: la foto grande va cancellata dal disco, nessuna riga creata. Step dedicato nel Task 3.
4. **Clic sulla casella "+N"**: la vista a tutto schermo si apre su quella foto (indice 5) e permette di arrivare a tutte, anche quelle nascoste. Alla chiusura il focus torna alla casella cliccata. Verifica manuale nel Task 6.
5. **Admin che riordina o elimina mentre un caricamento è in corso**: frecce ed elimina disabilitate durante il caricamento, per non inviare un ordine senza le foto appena aggiunte. Step nel Task 4.

---

### Task 1: Logica pura `EventGallery`

**Files:**
- Create: `backend/app/Libraries/EventGallery.php`
- Test: `backend/tests/unit/EventGalleryTest.php`

**Interfaces:**
- Produces (tutti `public static`, classe `final class EventGallery` nel namespace `App\Libraries`):
  - `const MAX_IMAGES = 30;` `const UPLOAD_DIR = 'events/gallery';`
  - `canAddImage(int $currentCount): bool`: `true` se `$currentCount < 30`.
  - `nextSortOrder(array $images): int`: `max(sort_order) + 1`, `0` se vuoto. `$images` = righe DB (array con `sort_order`).
  - `validateOrder(array $currentIds, array $requestedIds): ?string`: `null` se valido, altrimenti `"L'ordine inviato non corrisponde alle foto dell'evento."`. Confronto come interi. Valido solo se stessi elementi, nessun duplicato, nessun valore non numerico.
  - `toPublic(array $rows): array`: lista di `['id' => int, 'url' => string, 'thumbUrl' => string, 'alt' => ?string]`, ordinata per `sort_order` e poi per `id`. Alt vuoto diventa `null`.
  - `deleteFiles(array $rows, string $publicRoot): void`: per ogni riga cancella `url` e `thumb_url` sotto `$publicRoot`. Considera solo percorsi che iniziano per `/uploads/events/gallery/` e non contengono `..`. File mancanti ignorati in silenzio.

- [ ] **Step 1: Crea il branch** `git checkout -b feat/galleria-eventi`

- [ ] **Step 2: Scrivi i test che falliscono** (stile di `EventMultiDayTest`: `final class EventGalleryTest extends CIUnitTestCase`)

```php
testCanAddImageUpToLimit:            canAddImage(29) === true; canAddImage(30) === false
testNextSortOrderStartsAtZero:       nextSortOrder([]) === 0
testNextSortOrderFollowsMax:         nextSortOrder([['sort_order'=>0],['sort_order'=>4],['sort_order'=>2]]) === 5
testValidateOrderAcceptsPermutation: validateOrder([3,5,9], [9,3,5]) === null
testValidateOrderAcceptsNumericStrings: validateOrder([3,5], ['5','3']) === null
testValidateOrderRejectsMissing:     validateOrder([3,5,9], [9,3]) !== null
testValidateOrderRejectsExtra:       validateOrder([3,5], [3,5,7]) !== null
testValidateOrderRejectsDuplicates:  validateOrder([3,5], [3,3]) !== null
testValidateOrderRejectsNonNumeric:  validateOrder([3,5], [3,'abc']) !== null
testToPublicSortsAndMaps:            righe [id 2 sort 1 alt '', id 7 sort 0 alt 'Cerchio']
                                     → [['id'=>7,'url'=>…,'thumbUrl'=>…,'alt'=>'Cerchio'], ['id'=>2,…,'alt'=>null]]
testDeleteFilesRemovesBothFiles:     tmp dir con uploads/events/gallery/a.webp e a_t.webp;
                                     deleteFiles([['url'=>'/uploads/events/gallery/a.webp','thumb_url'=>'/uploads/events/gallery/a_t.webp']], $tmp)
                                     → entrambi i file non esistono più
testDeleteFilesIgnoresPathsOutsideGalleryDir:
                                     tmp dir con uploads/events/cover.webp e secret.txt;
                                     righe con url '/uploads/events/cover.webp' e '/uploads/events/gallery/../../../secret.txt'
                                     → entrambi i file esistono ancora
testDeleteFilesToleratesMissingFiles: nessuna eccezione con file inesistenti
```

La cartella temporanea si crea in `setUp` (`sys_get_temp_dir()` + nome casuale) e si rimuove in `tearDown`.

- [ ] **Step 3: Esegui i test, devono fallire**
Run: `cd backend && vendor/bin/phpunit tests/unit/EventGalleryTest.php`
Expected: errore "Class App\Libraries\EventGallery not found"

- [ ] **Step 4: Implementa `EventGallery`** con le firme sopra.

- [ ] **Step 5: Esegui tutti i test unit**
Run: `cd backend && vendor/bin/phpunit tests/unit`
Expected: tutti verdi (14 esistenti + i nuovi). L'avviso "No code coverage driver" è preesistente.

- [ ] **Step 6: Commit**
`git add backend/app/Libraries/EventGallery.php backend/tests/unit/EventGalleryTest.php && git commit -m "feat(eventi): logica della galleria foto (limite, ordine, cancellazione file)"`

---

### Task 2: Tabella, modello, foto nel dettaglio e pulizia alla cancellazione

**Files:**
- Create: `backend/app/Database/Migrations/2026-12-05-120000_CreateEventImages.php`
- Create: `backend/app/Models/EventImageModel.php`
- Modify: `backend/app/Controllers/Api/EventController.php` (`show`, `delete`)

**Interfaces:**
- Consumes: `EventGallery::toPublic`, `EventGallery::deleteFiles` (Task 1).
- Produces:
  - tabella `event_images` con colonne `id` (INT 11 UNSIGNED AI, PK), `event_id` (INT 11 UNSIGNED, deve coincidere con `events.id`), `url` VARCHAR(255), `thumb_url` VARCHAR(255), `alt` VARCHAR(255) NULL, `sort_order` INT UNSIGNED default 0, `createdAt` DATETIME NULL. Chiave (`event_id`, `sort_order`). `addForeignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE')`.
  - `EventImageModel` (`$table = 'event_images'`, `returnType` array, `allowedFields = ['event_id','url','thumb_url','alt','sort_order']`, timestamp solo `createdAt` come `GalleryImageModel`) con `forEvent(int $eventId): array`: righe ordinate per `sort_order`, poi `id`.
  - `GET /api/events/{id|slug}` aggiunge `images` = `EventGallery::toPublic($model->forEvent($event['id']))`. `index()` invariato.

- [ ] **Step 1: Scrivi migrazione e modello** come sopra. Il `down()` elimina la tabella.

- [ ] **Step 2: In `show()`** aggiungi `images` all'evento trovato, dopo `withBookingStatus`.

- [ ] **Step 3: In `delete()`** leggi le righe con `forEvent($id)` prima di cancellare l'evento. Se la cancellazione riesce, chiama `EventGallery::deleteFiles($rows, FCPATH)`. Le righe le toglie la CASCADE.

- [ ] **Step 4: Applica la migrazione in locale**
Run: `cd docker/dev && docker-compose up -d && docker-compose exec backend php spark migrate`
Expected: `Running: (App) 2026-12-05-120000_App\Database\Migrations\CreateEventImages`. Poi `docker-compose exec backend php spark migrate:rollback` e di nuovo `migrate`, entrambi senza errori.

- [ ] **Step 5: Verifica `show`**
Inserisci a mano due righe per un evento esistente (`docker-compose exec mysql mysql …`), con `sort_order` 1 e 0. `curl -s localhost:8080/api/events/<slug> | jq .images` restituisce le due foto, prima quella con `sort_order` 0, con chiave `thumbUrl`. `curl -s 'localhost:8080/api/events' | jq '.[0] | has("images")'` restituisce `false`.

- [ ] **Step 6: Test unit verdi** `cd backend && vendor/bin/phpunit tests/unit`

- [ ] **Step 7: Commit**
`git commit -m "feat(eventi): tabella event_images e foto nel dettaglio evento"` (con i 3 file)

---

### Task 3: Rotte admin per la galleria

**Files:**
- Create: `backend/app/Controllers/Api/EventImageController.php`
- Modify: `backend/app/Config/Routes.php` (gruppo `auth`, sotto le rotte Events)

**Interfaces:**
- Consumes: `EventImageModel::forEvent`, `EventGallery::*`, trait `HandlesImageUploads`.
- Produces (tutte con filtro `auth`):

| Metodo | Rotta | Azione | Corpo | Risposta OK |
|---|---|---|---|---|
| POST | `events/(:num)/images` | `create/$1` | multipart: `image`, `thumb`, `alt?` | 201, foto pubblica (`toPublic` di una riga) |
| PUT | `events/(:num)/images/order` | `reorder/$1` | JSON `{ "ids": [..] }` | 200, lista `toPublic` aggiornata |
| PUT | `events/(:num)/images/(:num)` | `update/$1/$2` | JSON `{ "alt": "…" }` | 200, foto pubblica |
| DELETE | `events/(:num)/images/(:num)` | `delete/$1/$2` | — | 200 `{ "success": true }` |

Errori: evento o foto inesistente (o foto di un altro evento) → `failNotFound('Evento non trovato')` / `failNotFound('Foto non trovata')`. Oltre il limite → `failValidationErrors(['image' => 'Puoi caricare al massimo 30 foto per evento.'])`. Ordine non valido → `failValidationErrors(['ids' => <messaggio di validateOrder>])`. Upload rifiutato → `failValidationErrors(['image' => …])` o `(['thumb' => …])`. File mancante → `'Seleziona un\'immagine.'`.

- [ ] **Step 1: Implementa `create`**: controlla che l'evento esista, poi `canAddImage(count(forEvent))`. Salva `image` e poi `thumb` con `storeUploadedImage(…, EventGallery::UPLOAD_DIR)`. Inserisci con `sort_order = nextSortOrder(...)`. JSON letti con `$this->request->getJSON(true)`.

- [ ] **Step 2: Gestisci la miniatura fallita (Review Focus 3).** Se `thumb` è rifiutata o manca dopo che `image` è stata salvata, cancella il file grande (`EventGallery::deleteFiles([['url' => $imageUrl, 'thumb_url' => '']], FCPATH)`) prima di rispondere con l'errore. Stessa pulizia di entrambi i file se l'`insert` fallisce.

- [ ] **Step 3: Implementa `reorder`, `update`, `delete`.** `reorder` aggiorna `sort_order` = posizione nella lista, in una transazione. `delete` chiama `deleteFiles([$row], FCPATH)` e poi cancella la riga.

- [ ] **Step 4: Aggiungi le 4 rotte** nel gruppo `auth`, dopo `$routes->delete('events/(:segment)', …)`.

- [ ] **Step 5: Verifica con curl** sul backend Docker. Token da `POST /api/auth/login` con le credenziali admin locali. Su un evento esistente:
  1. carica 2 foto (`-F image=@a.webp -F thumb=@a_t.webp`) → 201, file presenti in `backend/public/uploads/events/gallery/`;
  2. `GET /api/events/<id>` → `images` con le due foto in ordine di caricamento;
  3. `PUT …/images/order` con gli id invertiti → l'ordine nel `GET` si inverte;
  4. `PUT …/images/order` con un id mancante → 400 col messaggio italiano;
  5. `PUT …/images/<id>` con `{"alt":"Cerchio di donne"}` → alt aggiornato;
  6. `POST` con `thumb` = file di testo → 400; nessun nuovo file grande rimasto in cartella;
  7. `DELETE …/images/<id>` → riga e due file spariti;
  8. senza token → 401;
  9. elimina l'evento (`DELETE /api/events/<id>`) → righe `event_images` e file della foto rimasta spariti.

- [ ] **Step 6: Test unit verdi** `cd backend && vendor/bin/phpunit tests/unit`

- [ ] **Step 7: Commit**
`git commit -m "feat(eventi): API admin per caricare, ordinare ed eliminare le foto della galleria"`

---

### Task 4: Gestione galleria nell'admin

**Files:**
- Modify: `frontend/src/types/index.ts` (aggiungi il tipo)
- Modify: `frontend/src/lib/imageOptimization.ts`
- Create: `frontend/src/pages/admin/events/EventGalleryManager.tsx`
- Modify: `frontend/src/pages/admin/events/AdminEventForm.tsx`

**Interfaces:**
- Consumes: rotte del Task 3, `apiFetch`.
- Produces:
  - `export interface EventImage { id: number; url: string; thumbUrl: string; alt: string | null }` in `src/types/index.ts`.
  - `ImageOptimizer.optimizeImage(file, maxWidth = 1920, quality = 0.8, options: { fitLongSide?: boolean } = {})`: con `fitLongSide` il limite vale per il lato più lungo. Senza opzione il comportamento resta identico (la copertina non cambia).
  - `EventGalleryManager({ eventId, initialImages }: { eventId: string; initialImages: EventImage[] })`.

- [ ] **Step 1: Estendi `ImageOptimizer`** con l'opzione `fitLongSide`.

- [ ] **Step 2: Scrivi `EventGalleryManager`.** Card intitolata "Galleria foto", con:
  - `<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif">`. Per ogni file, in sequenza: grande = `optimizeImage(f, 2000, 0.85, { fitLongSide: true })`, miniatura = `optimizeImage(f, 800, 0.8, { fitLongSide: true })`, poi `POST events/${eventId}/images`. Testo di avanzamento "Caricamento {i} di {n}". Un errore su un file va in una lista di errori (`"{nome file}: {messaggio}"`) e si passa al successivo. Ogni foto caricata si aggiunge in coda alla griglia. A fine giro l'input si svuota.
  - Contatore "{n} / 30 foto". Input disabilitato a 30.
  - Griglia di miniature (`thumbUrl`). Per ognuna: freccia ←/→ (disabilitate agli estremi), campo "Testo alternativo" salvato su `onBlur` solo se cambiato (`PUT events/${eventId}/images/${id}`), bottone elimina con `window.confirm("Eliminare questa foto?")`.
  - Riordino: aggiorna subito l'ordine nella griglia, poi `PUT events/${eventId}/images/order` con tutti gli id. Se fallisce, torna all'ordine precedente e mostra l'errore.
  - **Durante un caricamento** frecce ed elimina sono disabilitati (Review Focus 5).
  - Tutti i `<button>` con `type="button"`.

- [ ] **Step 3: Collega `AdminEventForm`.** Salva `event.images ?? []` dal fetch di modifica in uno stato. Dopo la `</Card>` del form (riga ~566), in modifica rendi `<EventGalleryManager eventId={id} initialImages={images} />`. Su un evento nuovo, una Card con il solo testo "Potrai aggiungere le foto dopo aver salvato l'evento.". *Scelta di piano:* la galleria sta in una Card separata sotto il form, non dentro: le sue modifiche valgono subito e non dipendono da "Salva", e così non può inviare il form per sbaglio.

- [ ] **Step 4: Verifica statica**
Run: `cd frontend && npx tsc -b && npx eslint src/pages/admin/events/EventGalleryManager.tsx src/pages/admin/events/AdminEventForm.tsx src/lib/imageOptimization.ts src/types/index.ts`
Expected: nessun errore nuovo rispetto a `main` (confronta con `git stash` se `AdminEventForm` ne aveva già).

- [ ] **Step 5: Verifica manuale** su `http://localhost:5173/admin`:
  - carica 8 foto miste (orizzontali, verticali, una PNG grande) → avanzamento visibile, 8 miniature nell'ordine;
  - nella cartella uploads la foto verticale grande è alta 2000px, la sua miniatura 800px;
  - sposta una foto, ricarica la pagina → ordine mantenuto;
  - scrivi un alt, esci dal campo, ricarica → mantenuto;
  - elimina una foto → sparisce;
  - durante un caricamento le frecce sono disabilitate;
  - un file `.txt` rinominato `.jpg` → errore in lista, gli altri caricati;
  - salvare il form evento non tocca le foto;
  - "Nuovo evento" → solo il messaggio;
  - la copertina si carica ancora come prima (larghezza 2600).

- [ ] **Step 6: Commit**
`git commit -m "feat(admin): gestione della galleria foto nel form evento"`

---

### Task 5: Galleria nella pagina evento

**Files:**
- Create: `frontend/src/lib/eventGallery.ts`
- Create: `frontend/src/components/events/EventGallery.tsx`
- Modify: `frontend/src/components/layout/ContentDetailLayout.tsx`
- Modify: `frontend/src/pages/EventDetail.tsx`

**Interfaces:**
- Consumes: `EventImage` (Task 4), campo `images` dell'API (Task 2).
- Produces:
  - `src/lib/eventGallery.ts`:
    - `export const GALLERY_GRID_VISIBLE = 6;`
    - `export type GalleryVariant = "single" | "pair" | "feature" | "grid";`
    - `export function galleryLayout(count: number): { variant: GalleryVariant; visible: number; hidden: number }`: 1 → single; 2 → pair; 3–5 → feature (visible = count); ≥6 → grid (visible 6, hidden = count − 6).
    - `export function galleryAlt(image: EventImage, title: string, index: number): string`: `image.alt` se non vuoto, altrimenti `` `${title}, foto ${index + 1}` ``.
  - `EventGallery({ images, title }: { images: EventImage[]; title: string })`: `null` se `images` è vuoto. Gestisce internamente quale foto è aperta e rende `EventGalleryLightbox` (Task 6). In questo task si apre un segnaposto vuoto, sostituito nel Task 6.
  - `ContentDetailLayout` prop nuova `afterContent?: ReactNode`.

- [ ] **Step 1: `ContentDetailLayout`.** Senza `afterContent` il markup resta identico. Con `afterContent` (e `sidebar`):
  - griglia `lg:grid-cols-3 lg:grid-rows-[auto_1fr]`;
  - figli in quest'ordine nel DOM: contenuto (`lg:col-span-2`, classi `prose` invariate), sidebar (`lg:col-start-3 lg:row-start-1 lg:row-span-2`), `afterContent` (`lg:col-span-2`, **senza** `prose`).

  La riga `1fr` evita che una sidebar alta allarghi la prima riga e lasci un buco tra descrizione e galleria. La sidebar resta sticky perché il suo contenitore copre entrambe le righe. Sul telefono l'ordine del DOM dà descrizione → sidebar → galleria.

- [ ] **Step 2: `eventGallery.ts`** con le due funzioni sopra.

- [ ] **Step 3: `EventGallery.tsx`.** Sezione con `<h2>` "Uno sguardo all'evento" (stile dei titoli serif esistenti). Ogni foto è un `<button type="button">` con `<img src={thumbUrl} alt={galleryAlt(...)} loading="lazy" class="object-cover w-full h-full">`, angoli `rounded-[2rem]`, hover morbido 500ms. Disposizione secondo `galleryLayout`:
  - **single**: una foto, `aspect-[3/2]`, tutta la larghezza;
  - **pair**: due colonne, `aspect-[4/5]`, anche sul telefono;
  - **feature** su `md+`: prima foto a 2/3 a sinistra, colonna destra con le successive impilate (3 foto: 2 a destra; 4 foto: 3 a destra; 5 foto: 2 a destra e sotto le foto 4–5 affiancate a metà larghezza). Sul telefono: prima foto a tutta larghezza, le altre in 2 colonne; se l'ultima riga ha una foto sola, occupa 2 colonne (`col-span-2`);
  - **grid**: `grid-cols-2 md:grid-cols-3`, quadrati, prime 6. Se `hidden > 0` la sesta ha un velo `bg-brand-contrast/50` con "+{hidden}" in grande e `aria-label` "Mostra altre {hidden} foto". Il clic apre la vista sull'indice 5.

  Ogni clic apre la vista all'indice della foto. Il componente conserva i ref dei bottoni per restituire il focus alla chiusura.

- [ ] **Step 4: `EventDetail.tsx`.** Nella mappatura aggiungi `images: Array.isArray(data.images) ? data.images : []`. Passa `afterContent={event.images.length > 0 ? <EventGallery images={event.images} title={event.title} /> : undefined}` a `ContentDetailLayout`.

- [ ] **Step 5: Verifica statica** `cd frontend && npx tsc -b && npx eslint src/lib/eventGallery.ts src/components/events src/components/layout/ContentDetailLayout.tsx src/pages/EventDetail.tsx` senza errori nuovi.

- [ ] **Step 6: Verifica manuale** su `npm run dev` (o Docker), a 1280px e 390px, con eventi da 0, 1, 2, 3, 4, 5, 6 e 12 foto:
  - 0 foto: pagina identica a `main` (confronto a occhio con uno screenshot prima/dopo);
  - computer: galleria sotto la descrizione, sidebar sticky accanto per tutto lo scroll, nessun buco tra descrizione corta e galleria;
  - telefono: descrizione → Informazioni/Prenota → galleria;
  - 5 foto al telefono: ultima riga senza buchi; 12 foto: "+6" sulla sesta;
  - un articolo del blog è identico a prima.

- [ ] **Step 7: Commit**
`git commit -m "feat(eventi): galleria foto nel dettaglio evento"`

---

### Task 6: Vista a tutto schermo

**Files:**
- Create: `frontend/src/components/events/EventGalleryLightbox.tsx`
- Modify: `frontend/src/components/events/EventGallery.tsx` (sostituisci il segnaposto)

**Interfaces:**
- Consumes: `EventImage`, `galleryAlt` (Task 5).
- Produces: `EventGalleryLightbox({ images, startIndex, title, onClose }: { images: EventImage[]; startIndex: number; title: string; onClose: () => void })`.

- [ ] **Step 1: Scrivi la lightbox.**
  - Resa con `createPortal` su `document.body`. Contenitore `role="dialog" aria-modal="true" aria-label={`Foto di ${title}`}`, sfondo `bg-brand-contrast/95`, fade-in 500ms.
  - `useEmblaCarousel({ startIndex, loop: false })`, una slide per foto con `<img src={url}>` contenuta (`object-contain`, max 100% di larghezza e altezza). `loading="eager"` per le foto a distanza ≤ 1 dalla corrente, `lazy` per le altre (precarica precedente e successiva).
  - Contatore "{corrente} / {totale}" aggiornato con l'evento `select` di Embla.
  - Bottoni con `aria-label`: "Chiudi", "Foto precedente", "Foto successiva". Frecce nascoste sotto `md` (sul telefono si usa lo swipe) e disabilitate agli estremi.
  - Tastiera su `document`: `ArrowLeft`/`ArrowRight` scorrono, `Escape` chiude.
  - Focus: all'apertura va sul bottone "Chiudi". `Tab`/`Shift+Tab` girano solo tra i bottoni della vista.
  - `document.body.style.overflow = "hidden"` all'apertura, ripristinato al valore precedente alla chiusura.
  - Clic sullo sfondo fuori dalla foto chiude.

- [ ] **Step 2: Collega in `EventGallery`.** Con un indice aperto rendi la lightbox. Su `onClose` azzera l'indice e rimetti il focus sul bottone della miniatura che l'aveva aperta. Per la casella "+N" il focus torna a quella casella.

- [ ] **Step 3: Verifica statica** `cd frontend && npx tsc -b && npx eslint src/components/events` senza errori.

- [ ] **Step 4: Verifica manuale** (Review Focus 4), evento con 12 foto:
  - clic sulla terza → si apre sulla terza, "3 / 12";
  - frecce e tastiera scorrono fino alla 12, la freccia successiva è disabilitata sull'ultima;
  - Esc chiude e il focus torna alla terza miniatura;
  - clic su "+6" → si apre su "6 / 12", si arriva alla 12; alla chiusura il focus torna alla casella "+6";
  - mentre è aperta la pagina sotto non scorre, e dopo la chiusura torna a scorrere;
  - al telefono (DevTools 390px, touch) lo swipe scorre e le frecce non si vedono;
  - Tab non esce dalla vista.

- [ ] **Step 5: Commit**
`git commit -m "feat(eventi): vista a tutto schermo per la galleria foto"`

---

### Task 7: Verifica finale

- [ ] **Step 1:** `cd backend && vendor/bin/phpunit tests/unit` tutto verde.
- [ ] **Step 2:** `cd frontend && npm run build` completa (tsc + vite + prerender).
- [ ] **Step 3:** Giro completo in Docker: crea un evento, salvalo, aggiungi 7 foto dall'admin, riordina, apri la pagina pubblica su computer e telefono, apri la vista a tutto schermo, elimina l'evento e controlla che `uploads/events/gallery/` non contenga più i suoi file.
- [ ] **Step 4:** Riferisci all'utente cosa è stato fatto e verificato. **Niente push né merge su `main`** finché l'utente non lo chiede. Ricorda che il merge su `main` esegue la migrazione `CreateEventImages` in produzione.
