<?php

namespace App\Controllers\Api;

use CodeIgniter\RESTful\ResourceController;
use App\Models\GalleryImageModel;
use App\Controllers\Api\Concerns\HandlesImageUploads;
use App\Libraries\ImagePreviews;

class GalleryController extends ResourceController
{
    use HandlesImageUploads;

    protected $modelName = GalleryImageModel::class;
    protected $format    = 'json';

    public function index()
    {
        $limit = $this->request->getGet('limit');

        $this->model->orderBy('createdAt', 'DESC');

        if ($limit !== null && is_numeric($limit)) {
            return $this->respond($this->model->findAll((int)$limit));
        }

        return $this->respond($this->model->findAll());
    }

    public function create()
    {
        $file = $this->request->getFile('image');
        $alt  = $this->request->getPost('alt') ?? '';

        // Anteprima controllata prima di salvare qualsiasi file.
        $placeholder = ImagePreviews::placeholderForSave($this->request->getPost('placeholder'), true);
        if ($placeholder['error'] !== null) {
            return $this->failValidationErrors(['placeholder' => $placeholder['error']]);
        }

        $upload = $this->storeUploadedImage($file);
        if (!$upload['ok']) {
            return $this->failValidationErrors(['image' => $upload['error']]);
        }
        if ($upload['url'] === null) {
            return $this->failValidationErrors(['image' => 'Invalid or missing image file.']);
        }

        // Riquadro facoltativo: se c'è ma non è valido, niente foto a metà.
        $thumb = $this->storeUploadedImage($this->request->getFile('thumb'), ImagePreviews::THUMB_DIR);
        if (!$thumb['ok']) {
            ImagePreviews::deleteGalleryFiles(['url' => $upload['url']], FCPATH);
            return $this->failValidationErrors(['thumb' => $thumb['error']]);
        }

        $data = [
            'url'         => $upload['url'],
            'thumbUrl'    => $thumb['url'],
            'placeholder' => $placeholder['value'],
            'alt'         => $alt
        ];

        if ($this->model->insert($data)) {
            return $this->respondCreated(['success' => true, 'data' => $data]);
        }

        return $this->failValidationErrors($this->model->errors());
    }

    /**
     * Aggiunge riquadro e anteprima a una foto caricata prima
     * (pulsante "Crea anteprime"). Non cambia l'ordine della galleria.
     */
    public function previews($id = null)
    {
        $image = $this->model->find($id);
        if (!$image) {
            return $this->failNotFound('Image not found');
        }

        $posted = (string) ($this->request->getPost('placeholder') ?? '');
        $error  = $posted === '' ? 'Anteprima mancante.' : ImagePreviews::validatePlaceholder($posted);
        if ($error !== null) {
            return $this->failValidationErrors(['placeholder' => $error]);
        }

        $thumb = $this->storeUploadedImage($this->request->getFile('thumb'), ImagePreviews::THUMB_DIR);
        if (!$thumb['ok'] || $thumb['url'] === null) {
            return $this->failValidationErrors(['thumb' => $thumb['error'] ?? 'Riquadro mancante.']);
        }

        if (!$this->model->update($id, ['thumbUrl' => $thumb['url'], 'placeholder' => $posted])) {
            ImagePreviews::deleteGalleryFiles(['thumbUrl' => $thumb['url']], FCPATH);
            return $this->failValidationErrors($this->model->errors());
        }

        ImagePreviews::deleteGalleryFiles(['thumbUrl' => $image['thumbUrl'] ?? null], FCPATH);

        return $this->respond(['success' => true, 'thumbUrl' => $thumb['url'], 'placeholder' => $posted]);
    }

    public function delete($id = null)
    {
        $image = $this->model->find($id);
        if (!$image) {
            return $this->failNotFound('Image not found');
        }

        if ($this->model->delete($id)) {
            ImagePreviews::deleteGalleryFiles($image, FCPATH);
            return $this->respondDeleted(['success' => true]);
        }

        return $this->failNotFound('Error deleting image');
    }
}
