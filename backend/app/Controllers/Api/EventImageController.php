<?php

namespace App\Controllers\Api;

use App\Controllers\Api\Concerns\HandlesImageUploads;
use App\Libraries\EventGallery;
use App\Models\EventImageModel;
use App\Models\EventModel;
use CodeIgniter\RESTful\ResourceController;

/**
 * Galleria foto di un evento (solo admin): caricamento di una foto per
 * richiesta, riordino, testo alternativo, eliminazione.
 */
class EventImageController extends ResourceController
{
    use HandlesImageUploads;

    protected $modelName = EventImageModel::class;
    protected $format    = 'json';

    public function create($eventId = null)
    {
        if (!$this->eventExists($eventId)) {
            return $this->failNotFound('Evento non trovato');
        }

        $images = $this->model->forEvent((int) $eventId);
        if (!EventGallery::canAddImage(count($images))) {
            return $this->failValidationErrors(['image' => 'Puoi caricare al massimo ' . EventGallery::MAX_IMAGES . ' foto per evento.']);
        }

        $image = $this->storeUploadedImage($this->request->getFile('image'), EventGallery::UPLOAD_DIR);
        if (!$image['ok']) {
            return $this->failValidationErrors(['image' => $image['error']]);
        }
        if ($image['url'] === null) {
            return $this->failValidationErrors(['image' => 'Seleziona un\'immagine.']);
        }

        // Se la miniatura non va, la foto grande gia salvata non deve restare orfana.
        $thumb = $this->storeUploadedImage($this->request->getFile('thumb'), EventGallery::UPLOAD_DIR);
        if (!$thumb['ok'] || $thumb['url'] === null) {
            EventGallery::deleteFiles([['url' => $image['url'], 'thumb_url' => null]], FCPATH);

            return $this->failValidationErrors(['thumb' => $thumb['error'] ?? 'Miniatura mancante.']);
        }

        $alt = trim((string) ($this->request->getPost('alt') ?? ''));
        $row = [
            'event_id'   => (int) $eventId,
            'url'        => $image['url'],
            'thumb_url'  => $thumb['url'],
            'alt'        => $alt !== '' ? mb_substr($alt, 0, 255) : null,
            'sort_order' => EventGallery::nextSortOrder($images),
        ];

        $id = $this->model->insert($row);
        if ($id === false) {
            EventGallery::deleteFiles([$row], FCPATH);

            return $this->failValidationErrors($this->model->errors());
        }

        return $this->respondCreated(EventGallery::toPublic([$row + ['id' => $id]])[0]);
    }

    public function reorder($eventId = null)
    {
        if (!$this->eventExists($eventId)) {
            return $this->failNotFound('Evento non trovato');
        }

        $ids = $this->jsonBody()['ids'] ?? null;
        if (!is_array($ids)) {
            $ids = [null]; // forma sbagliata: la validazione la rifiuta
        }

        $images = $this->model->forEvent((int) $eventId);
        $error  = EventGallery::validateOrder(array_column($images, 'id'), $ids);
        if ($error !== null) {
            return $this->failValidationErrors(['ids' => $error]);
        }

        $db = \Config\Database::connect();
        $db->transStart();
        foreach (array_values($ids) as $position => $id) {
            $this->model->update((int) $id, ['sort_order' => $position]);
        }
        $db->transComplete();

        if ($db->transStatus() === false) {
            return $this->failServerError('Impossibile salvare il nuovo ordine.');
        }

        return $this->respond(EventGallery::toPublic($this->model->forEvent((int) $eventId)));
    }

    public function update($eventId = null, $imageId = null)
    {
        $row = $this->findImage($eventId, $imageId);
        if ($row === null) {
            return $this->failNotFound('Foto non trovata');
        }

        $alt = trim((string) ($this->jsonBody()['alt'] ?? ''));
        $alt = $alt !== '' ? mb_substr($alt, 0, 255) : null;

        $this->model->update((int) $row['id'], ['alt' => $alt]);

        return $this->respond(EventGallery::toPublic([array_merge($row, ['alt' => $alt])])[0]);
    }

    public function delete($eventId = null, $imageId = null)
    {
        $row = $this->findImage($eventId, $imageId);
        if ($row === null) {
            return $this->failNotFound('Foto non trovata');
        }

        EventGallery::deleteFiles([$row], FCPATH);
        $this->model->delete((int) $row['id']);

        return $this->respondDeleted(['success' => true]);
    }

    private function eventExists($eventId): bool
    {
        return ctype_digit((string) $eventId) && (new EventModel())->find((int) $eventId) !== null;
    }

    private function findImage($eventId, $imageId): ?array
    {
        if (!ctype_digit((string) $eventId) || !ctype_digit((string) $imageId)) {
            return null;
        }

        return $this->model->where('event_id', (int) $eventId)->find((int) $imageId);
    }

    /** Corpo JSON della richiesta; vuoto se assente o non valido. */
    private function jsonBody(): array
    {
        try {
            $data = $this->request->getJSON(true);
        } catch (\Throwable) {
            return [];
        }

        return is_array($data) ? $data : [];
    }
}
