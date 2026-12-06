# Anteprime sfocate per galleria e recensioni — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Le foto della galleria (home) e delle recensioni si scaricano solo quando ci si avvicina, con un'anteprima sfocata da 200 px al loro posto; la galleria usa un riquadro leggero per la striscia e l'originale solo per l'ingrandimento.

**Architecture:** Due colonne `placeholder` (data URI) e una `thumbUrl` (solo galleria), facoltative. Le regole (validazione dell'anteprima, cosa salvare quando cambia la foto, cancellazione dei file) stanno in una classe pura `App\Libraries\ImagePreviews`, testata senza database. Il browser crea anteprima e riquadro con canvas, sia al caricamento sia dal pulsante "Crea anteprime" per le foto esistenti. Sul sito un componente `BlurImage` mostra l'anteprima e poi la foto in dissolvenza, con `loading="lazy"`.

**Tech Stack:** CodeIgniter 4 (PHP 8.5, PHPUnit), MySQL, React + TypeScript + Tailwind, canvas del browser.

**Spec:** `docs/superpowers/specs/2026-12-06-anteprime-galleria-recensioni-design.md`

## Global Constraints

- Branch `feat/anteprime-galleria-recensioni` da `main`. Commit locali per task. **Mai `git push`, mai merge su `main`** senza il via esplicito dell'utente: un push su `main` esegue le migrazioni in produzione.
- Anteprima: **lato lungo 200 px**, WebP qualità **0,5**, ripiego JPEG se il browser restituisce altro (Safari). Data URI con prefisso `data:image/webp;base64,` o `data:image/jpeg;base64,`. Lunghezza massima della data URI **25 KB = 25600 caratteri**.
- Riquadro galleria: **copre 840×1050** (larghezza ≥ 840 **e** altezza ≥ 1050), **senza ritaglio**, mai ingrandito, qualità **0,7** fissa. 100 KB è un obiettivo, non un vincolo.
- Originale galleria invariato: `optimizeImage(file, 2600, 0.85)`. Foto recensione invariata: `optimizeImage(image, 1024, 0.85)`.
- Riquadri salvati con `storeUploadedImage($file, 'gallery')` → `/uploads/gallery/…`.
- Nomi colonne camelCase: `GalleryImage.thumbUrl VARCHAR(255) NULL`, `GalleryImage.placeholder TEXT NULL`, `Review.placeholder TEXT NULL`.
- Una foto senza anteprime deve continuare a vedersi (solo `loading="lazy"`).
- "Crea anteprime" non cambia `createdAt` (ordine invariato) e tocca solo le foto senza anteprime.
- Testi dell'interfaccia in italiano. Nessuna dipendenza npm o composer nuova. Transizioni 500 ms (DESIGN.md); niente dissolvenza con `prefers-reduced-motion`.
- Verifiche: `cd backend && vendor/bin/phpunit tests/unit` tutto verde. `cd frontend && npx tsc -b` senza errori. `npx eslint <file toccati>` senza errori nuovi (`eslint .` ha problemi preesistenti da non toccare).
- Ambiente locale: docker compose in `docker/dev` (frontend `http://localhost:81`, backend `http://localhost:8081`); migrazioni con `docker exec stefaniamastroianni-backend php spark migrate`.

## Review Focus

1. **Foto di una recensione sostituita senza anteprima nuova** (creazione fallita nel browser): l'anteprima vecchia va azzerata, non deve restare lo sfocato di un'altra foto. Test `testPlaceholderClearedWhenImageReplacedWithoutOne` nel Task 1.
2. **Anteprima non valida** (PNG, base64 rotto, oltre 25600 caratteri, campo inviato a mano): richiesta rifiutata con 422 e nessun file lasciato su disco. Test nel Task 1; nel Task 2 la validazione avviene **prima** di salvare i file.
3. **Foto già in cache o caricamento fallito**: la foto non deve restare invisibile sotto lo sfocato. Verifica manuale nel Task 5.
4. **"Crea anteprime" con una foto che non si scarica** (file mancante): le altre proseguono, alla fine compare l'elenco delle non riuscite, e ripremendo si ritentano solo quelle. Verifica manuale nel Task 4.
5. **`thumbUrl` sporco o fuori cartella** (`../`, altro percorso) all'eliminazione dalla galleria: quel file non va toccato. Test `testDeleteGalleryFilesIgnoresPathsOutsideDirs` nel Task 1.

---

### Task 1: Regole pure `ImagePreviews`

**Files:**
- Create: `backend/app/Libraries/ImagePreviews.php`
- Test: `backend/tests/unit/ImagePreviewsTest.php`

**Interfaces:**
- Produces (`final class ImagePreviews`, namespace `App\Libraries`, tutto `public static`):
  - `const MAX_PLACEHOLDER_LENGTH = 25600;` `const THUMB_DIR = 'gallery';`
  - `validatePlaceholder(string $value): ?string` — `null` se valida, altrimenti `"Anteprima non valida."`. Valida se: prefisso `data:image/webp;base64,` o `data:image/jpeg;base64,`; parte dopo il prefisso non vuota e decodificabile con `base64_decode($x, true)`; lunghezza totale ≤ 25600.
  - `placeholderForSave(?string $posted, bool $imageReplaced): array` — restituisce `['error' => ?string, 'set' => bool, 'value' => ?string]`. `$posted` vuoto o null: se `$imageReplaced` → `set=true, value=null` (azzera), altrimenti `set=false`. `$posted` presente: se non valido → `error`; se valido → `set=true, value=$posted`.
  - `deleteGalleryFiles(array $row, string $publicRoot): void` — cancella `url` solo se inizia per `/uploads/` e ha un solo livello (`/uploads/<file>`), e `thumbUrl` solo se inizia per `/uploads/gallery/`; mai percorsi con `..`; valori `null` o vuoti e file mancanti ignorati.

- [ ] **Step 1: Crea il branch e aggiungi spec e piano**

```bash
git checkout -b feat/anteprime-galleria-recensioni
git add docs/superpowers/specs/2026-12-06-anteprime-galleria-recensioni-design.md docs/superpowers/plans/2026-12-06-anteprime-galleria-recensioni.md
```

- [ ] **Step 2: Scrivi i test che falliscono** (stile di `EventGalleryTest`, cartella temporanea per i file)

```php
testValidWebpPlaceholder:      validatePlaceholder('data:image/webp;base64,' . base64_encode('abc')) === null
testValidJpegPlaceholder:      validatePlaceholder('data:image/jpeg;base64,' . base64_encode('abc')) === null
testRejectsPngPrefix:          validatePlaceholder('data:image/png;base64,' . base64_encode('abc')) === 'Anteprima non valida.'
testRejectsBrokenBase64:       validatePlaceholder('data:image/webp;base64,@@@') !== null
testRejectsEmptyPayload:       validatePlaceholder('data:image/webp;base64,') !== null
testRejectsTooLong:            $v = 'data:image/webp;base64,' . str_repeat('A', 25600); validatePlaceholder($v) !== null
testAcceptsNearMaxLength:      'data:image/webp;base64,' . str_repeat('A', 25576)  (totale 25599) → null
testPlaceholderKeptWhenNothingSent:              placeholderForSave(null, false) == ['error'=>null,'set'=>false,'value'=>null]
testPlaceholderClearedWhenImageReplacedWithoutOne: placeholderForSave('', true) == ['error'=>null,'set'=>true,'value'=>null]
testPlaceholderSavedWhenValid:                   placeholderForSave($valid, true)['value'] === $valid
testPlaceholderErrorWhenInvalid:                 placeholderForSave('data:image/png;base64,QQ==', false)['error'] === 'Anteprima non valida.'
testDeleteGalleryFilesRemovesBoth:               crea uploads/a.webp e uploads/gallery/t.webp; dopo la chiamata non esistono
testDeleteGalleryFilesWithoutThumb:              thumbUrl null → cancella solo l'originale, nessun errore
testDeleteGalleryFilesIgnoresPathsOutsideDirs:   url '/uploads/../x.webp', thumbUrl '/uploads/events/t.webp' e '/elsewhere/t.webp' → quei file esistono ancora
testDeleteGalleryFilesIgnoresMissingFiles:       percorsi validi ma inesistenti → nessuna eccezione
```

- [ ] **Step 3: Verifica che falliscano** — `cd backend && vendor/bin/phpunit tests/unit/ImagePreviewsTest.php` → FAIL, classe inesistente.

- [ ] **Step 4: Implementa `ImagePreviews`** con le firme dell'Interfaces block.

- [ ] **Step 5: Test verdi** — `cd backend && vendor/bin/phpunit tests/unit` → tutto PASS.

- [ ] **Step 6: Commit** `git add backend/app/Libraries/ImagePreviews.php backend/tests/unit/ImagePreviewsTest.php` (più spec e piano dallo Step 1) → `git commit -m "feat(anteprime): regole per anteprime e riquadri della galleria"`

---

### Task 2: Database, API galleria e recensioni

**Files:**
- Create: `backend/app/Database/Migrations/2026-12-06-120000_AddPreviewsToGalleryAndReviews.php`
- Modify: `backend/app/Models/GalleryImageModel.php`, `backend/app/Models/ReviewModel.php` (`allowedFields`)
- Modify: `backend/app/Controllers/Api/GalleryController.php`, `backend/app/Controllers/Api/ReviewController.php`
- Modify: `backend/app/Config/Routes.php` (gruppo `auth`)

**Interfaces:**
- Consumes: `ImagePreviews::placeholderForSave`, `ImagePreviews::deleteGalleryFiles`, `ImagePreviews::THUMB_DIR` (Task 1).
- Produces (API, tutte admin tranne i GET):
  - `GET /api/gallery` → ogni elemento ha anche `thumbUrl: string|null`, `placeholder: string|null`.
  - `GET /api/reviews` → ogni elemento ha anche `placeholder: string|null`.
  - `POST /api/gallery` multipart: `image` (obbligatorio), `alt`, `thumb` (file, facoltativo), `placeholder` (testo, facoltativo).
  - `POST /api/gallery/{id}/previews` multipart: `thumb` (file, obbligatorio), `placeholder` (testo, obbligatorio). Risposta `{success: true, thumbUrl, placeholder}`. Se esisteva già un riquadro, il file vecchio va cancellato.
  - `POST /api/reviews` e `POST /api/reviews/{id}`: campo `placeholder` facoltativo, gestito con `placeholderForSave($posted, $fotoNuovaCaricata)`.
  - `POST /api/reviews/{id}/placeholder` campo `placeholder` (obbligatorio, valido). Risposta `{success: true}`. 404 se la recensione non esiste o non ha `imageUrl`.

- [ ] **Step 1: Migrazione** — `up()`: `addColumn('GalleryImage', thumbUrl VARCHAR 255 null after url, placeholder TEXT null after thumbUrl)` e `addColumn('Review', placeholder TEXT null after imageUrl)`; `down()` le toglie. Stile di `2026-10-31-120000_AddPosterToEvents.php`.

- [ ] **Step 2: Applica in locale** — `docker exec stefaniamastroianni-backend php spark migrate` → "Migrations complete". Poi `curl -s http://localhost:8081/api/gallery | head -c 400` mostra `"thumbUrl":null,"placeholder":null` (dopo aver aggiunto i campi ai modelli).

- [ ] **Step 3: Modelli** — aggiungi `thumbUrl`, `placeholder` a `GalleryImageModel::$allowedFields`; `placeholder` a `ReviewModel::$allowedFields`.

- [ ] **Step 4: `GalleryController::create`** — ordine obbligato: (1) `placeholderForSave(getPost('placeholder'), true)`; se `error` → 422 senza salvare nulla; (2) salva `image`; (3) se c'è `thumb`, salvalo in `ImagePreviews::THUMB_DIR`; se fallisce, cancella l'originale appena salvato e rispondi 422; (4) inserisci la riga con `thumbUrl` e `placeholder`.

- [ ] **Step 5: `GalleryController::previews($id)`** — 404 se manca la riga; placeholder obbligatorio e valido (422 altrimenti, prima di salvare il file); `thumb` obbligatorio; salva il riquadro nuovo, cancella il vecchio con `deleteGalleryFiles(['url' => null, 'thumbUrl' => $old], FCPATH)`, aggiorna la riga. Non toccare `createdAt`.

- [ ] **Step 6: `GalleryController::delete`** — sostituisci la cancellazione manuale con `ImagePreviews::deleteGalleryFiles($image, FCPATH)`.

- [ ] **Step 7: `ReviewController` create/update** — togli sempre `placeholder` da `$data` prima di usarlo; calcola `placeholderForSave($posted, $upload['url'] !== null)`; `error` → 422 **prima** di salvare la foto; se `set`, metti `$data['placeholder'] = value`.

- [ ] **Step 8: `ReviewController::placeholder($id)`** come da Interfaces.

- [ ] **Step 9: Rotte** nel gruppo `auth`, **prima** delle rotte generiche `reviews/(:segment)`:
  `post('gallery/(:segment)/previews', 'GalleryController::previews/$1')`, `post('reviews/(:segment)/placeholder', 'ReviewController::placeholder/$1')`.

- [ ] **Step 10: Prova con curl** — login `POST http://localhost:8081/api/auth/login` con le credenziali admin locali (chiedile all'utente se non le hai), poi:
  - `POST /api/reviews/{id}/placeholder` con `placeholder=data:image/png;base64,QQ==` → 422;
  - con `placeholder=data:image/webp;base64,QQ==` → 200, e `GET /api/reviews` lo restituisce;
  - `POST /api/gallery/{id}/previews` senza token → 401.

- [ ] **Step 11: Test unit verdi** `cd backend && vendor/bin/phpunit tests/unit`

- [ ] **Step 12: Commit** `git commit -m "feat(anteprime): colonne e API per anteprime di galleria e recensioni"`

---

### Task 3: Creazione nel browser e invio al caricamento

**Files:**
- Modify: `frontend/src/lib/imageOptimization.ts`
- Modify: `frontend/src/pages/admin/gallery/GalleryUploadForm.tsx`
- Modify: `frontend/src/pages/admin/reviews/AdminReviewForm.tsx`

**Interfaces:**
- Produces (metodi statici di `ImageOptimizer`):
  - `createPlaceholder(source: Blob, longSide = 200, quality = 0.5): Promise<string | null>` — data URI WebP, ripiego JPEG; `null` se il canvas fallisce o il risultato supera 25600 caratteri.
  - `createCoverThumb(source: Blob, minWidth = 840, minHeight = 1050, quality = 0.7): Promise<File | null>` — fattore `min(1, max(minWidth / w, minHeight / h))`, nessun ritaglio, WebP con ripiego JPEG; `null` se fallisce.
  - La codifica WebP→JPEG oggi dentro `optimizeImage` va estratta in un aiutante privato condiviso dai tre metodi.

- [ ] **Step 1: Implementa i due metodi** secondo le firme.

- [ ] **Step 2: `GalleryUploadForm`** — dopo `optimizeImage(file, 2600, 0.85)`, crea in parallelo `createCoverThumb(file)` e `createPlaceholder(file)` partendo dal file originale scelto; aggiungi `thumb` e `placeholder` al `FormData` solo se non `null`.

- [ ] **Step 3: `AdminReviewForm`** — se c'è una foto nuova, `createPlaceholder(optimizedFile)` e aggiungi `placeholder` se non `null`.

- [ ] **Step 4: Verifica tipi** `cd frontend && npx tsc -b` → nessun errore; `npx eslint` sui tre file → nessun errore nuovo.

- [ ] **Step 5: Prova manuale** su `http://localhost:81/admin`: carica una foto orizzontale in galleria e una foto in una recensione. `GET http://localhost:8081/api/gallery` mostra `thumbUrl` sotto `/uploads/gallery/` e `placeholder` che inizia per `data:image/`; il riquadro scaricato copre 840×1050 senza ritaglio (`identify` sul file in `backend/public/uploads/gallery/`); la lunghezza del placeholder è < 25600.

- [ ] **Step 6: Commit** `git commit -m "feat(anteprime): anteprima e riquadro creati nel pannello al caricamento"`

---

### Task 4: Pulsante "Crea anteprime"

**Files:**
- Create: `frontend/src/components/admin/ui/CreatePreviewsButton.tsx`
- Modify: `frontend/src/pages/admin/gallery/AdminGallery.tsx`
- Modify: `frontend/src/pages/admin/reviews/AdminReviews.tsx`

**Interfaces:**
- Consumes: `ImageOptimizer.createPlaceholder`, `ImageOptimizer.createCoverThumb` (Task 3); endpoint `gallery/{id}/previews`, `reviews/{id}/placeholder` (Task 2).
- Produces: `CreatePreviewsButton({ pending, process, onDone }: { pending: { id: string; label: string; url: string }[]; process: (item: { id: string; url: string }, source: Blob) => Promise<void>; onDone: () => void })`. Non rende nulla se `pending` è vuoto.

- [ ] **Step 1: Componente** — al clic elabora `pending` **uno alla volta**: `fetch(item.url)` → `blob` → `process`. Durante: pulsante disabilitato e testo **"Creazione anteprime… {n} di {totale}"**. Errore su una foto: annota `label` e prosegui. Alla fine: `onDone()` e, se ci sono errori, messaggio **"Non è stato possibile creare l'anteprima per: {elenco}"**. Etichetta del pulsante: **"Crea anteprime ({n})"**, con una riga sotto: **"Alcune foto caricate prima non hanno l'anteprima sfocata."**

- [ ] **Step 2: `AdminGallery`** — `pending` = immagini senza `thumbUrl` o senza `placeholder` (`label` = `alt` o "Foto senza titolo"). `process`: crea riquadro e anteprima dal blob, `POST gallery/{id}/previews` con token; se una delle due è `null`, lancia un errore. `onDone` = `loadImages`. Aggiorna l'interfaccia `GalleryImage` (id `string`, `thumbUrl`, `placeholder`).

- [ ] **Step 3: `AdminReviews`** — `pending` = recensioni con `imageUrl` e senza `placeholder` (`label` = nome). `process`: `POST reviews/{id}/placeholder`. `onDone` = `loadReviews`.

- [ ] **Step 4: Verifica tipi e lint** come nel Task 3.

- [ ] **Step 5: Prova manuale** — in locale azzera a mano l'anteprima di due recensioni e di una foto della galleria (SQL nel container mysql) e punta una recensione a un file inesistente. Premi il pulsante: l'avanzamento conta, la foto rotta compare nell'elenco degli errori, le altre ottengono l'anteprima, l'ordine della galleria non cambia. Ripremendo, viene ritentata solo quella rotta.

- [ ] **Step 6: Commit** `git commit -m "feat(anteprime): pulsante Crea anteprime per le foto già caricate"`

---

### Task 5: Foto con anteprima sfocata sul sito

**Files:**
- Create: `frontend/src/components/common/BlurImage.tsx`
- Modify: `frontend/src/components/sections/MarqueeGallery.tsx`, `frontend/src/components/ui/ReviewCard.tsx`

**Interfaces:**
- Produces: `BlurImage({ src, placeholder, alt, className }: { src: string; placeholder?: string | null; alt: string; className?: string })` — rende due livelli `absolute inset-0` dentro il contenitore del chiamante (che è già `relative overflow-hidden`). `className` va sulla foto vera.
- `GalleryImageProps` acquista `thumbUrl?: string | null; placeholder?: string | null`. `ReviewProps` acquista `placeholder?: string | null`.

- [ ] **Step 1: `BlurImage`** — livello sotto: `<img src={placeholder} alt="" aria-hidden>` `object-cover`, sfocatura leggera (`blur-md`) e `scale-110`; solo se `placeholder` c'è. Livello sopra: `<img loading="lazy" decoding="async">` con `opacity-0` finché non è caricata, poi `opacity-100` con `transition-opacity duration-500 motion-reduce:transition-none`. Alla montatura, se `ref.current.complete` è già vero, segna caricata. `onError` segna caricata (lo sfocato non resta bloccato).

- [ ] **Step 2: `MarqueeGallery`** — la striscia usa `<BlurImage src={img.thumbUrl ?? img.url} placeholder={img.placeholder} …>` mantenendo le classi di hover; l'ingrandimento resta su `img.url`.

- [ ] **Step 3: `ReviewCard`** — sostituisci l'`<img>` con `BlurImage` (stesso `alt`, stesse classi).

- [ ] **Step 4: Verifica tipi e lint**, poi `cd frontend && npm run build` → build e prerender senza errori.

- [ ] **Step 5: Prova manuale** su `http://localhost:81` con throttling "Slow 4G" in DevTools e cache disattivata: aprendo la home non partono richieste per `/uploads/` di galleria e recensioni finché non si scorre vicino; scorrendo si vede prima lo sfocato poi la foto, mai un riquadro vuoto. Ricarica con cache attiva: le foto compaiono subito, niente sfocato bloccato. Una foto con URL rotto (modifica temporanea nel DB) non resta invisibile per sempre. Clic su una foto della galleria: l'ingrandimento carica l'originale.

- [ ] **Step 6: Commit** `git commit -m "feat(anteprime): galleria e recensioni con anteprima sfocata e caricamento differito"`

---

### Task 6: Misura finale

**Files:** nessuno nel repository (script nella cartella temporanea della sessione).

- [ ] **Step 1: Script di misura** — Playwright (`playwright-core` installato fuori dal repo, Chromium di sistema `/usr/bin/chromium`), cache vuota, viewport 1920×1080 e 390×844 ×3: registra i byte trasferiti (CDP `Network.loadingFinished.encodedDataLength`) separando "apertura senza scorrere" e "scorrendo fino in fondo", raggruppati per galleria / recensioni / altro.

- [ ] **Step 2: Misura in locale** su `http://localhost:81/` → all'apertura **zero** richieste a foto di galleria e recensioni; scorrendo arrivano i riquadri (`/uploads/gallery/…`) e non gli originali.

- [ ] **Step 3: Riporta all'utente** i numeri e ricorda che la misura in produzione (rispetto ai 5 MB di partenza) si fa dopo il suo via al push e dopo aver premuto "Crea anteprime" nel pannello di produzione.
