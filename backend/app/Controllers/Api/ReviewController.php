<?php

namespace App\Controllers\Api;

use CodeIgniter\RESTful\ResourceController;
use App\Models\ReviewModel;
use App\Controllers\Api\Concerns\HandlesImageUploads;
use App\Libraries\ImagePreviews;

class ReviewController extends ResourceController
{
    use HandlesImageUploads;

    protected $modelName = ReviewModel::class;
    protected $format    = 'json';

    public function index()
    {
        $category = $this->request->getGet('category');
        $limit = $this->request->getGet('limit');

        if ($category !== null && $category !== '') {
            $this->model->where('category', (string) $category);
        }

        $this->model->orderBy('createdAt', 'DESC');

        if ($limit !== null && is_numeric($limit)) {
            return $this->respond($this->model->findAll((int)$limit));
        }

        return $this->respond($this->model->findAll());
    }

    public function show($id = null)
    {
        $review = $this->model->find($id);
        if (!$review) {
            return $this->failNotFound('Review not found');
        }
        return $this->respond($review);
    }

    public function create()
    {
        $data = $this->request->getPost();
        if (empty($data)) {
            $data = json_decode($this->request->getBody(), true) ?? [];
        }

        if (empty($data['name']) || empty($data['description'])) {
            return $this->failValidationErrors(['name' => 'Name and description are required']);
        }

        $error = $this->applyImageAndPlaceholder($data);
        if ($error !== null) {
            return $this->failValidationErrors($error);
        }

        if ($this->model->insert($data)) {
            return $this->respondCreated(['success' => true, 'data' => $data]);
        }

        return $this->failValidationErrors($this->model->errors());
    }

    public function update($id = null)
    {
        $data = $this->request->getPost();
        if (empty($data)) {
            $data = $this->request->getRawInput();
        }
        if (empty($data)) {
            $data = json_decode($this->request->getBody(), true) ?? [];
        }

        $error = $this->applyImageAndPlaceholder($data);
        if ($error !== null) {
            return $this->failValidationErrors($error);
        }

        if ($this->model->update($id, $data)) {
            return $this->respond(['success' => true]);
        }

        return $this->failValidationErrors($this->model->errors());
    }

    public function delete($id = null)
    {
        if ($this->model->delete($id)) {
            return $this->respondDeleted(['success' => true]);
        }

        return $this->failNotFound('Review not found');
    }

    /**
     * Salva la foto (se inviata) e decide l'anteprima: controllata prima di
     * salvare il file; azzerata se la foto cambia senza anteprima nuova.
     * Modifica $data; restituisce gli errori o null.
     */
    private function applyImageAndPlaceholder(array &$data): ?array
    {
        $posted = $data['placeholder'] ?? null;
        unset($data['placeholder']);

        $file        = $this->request->getFile('image');
        $hasNewImage = $file !== null && $file->getError() !== UPLOAD_ERR_NO_FILE;

        $placeholder = ImagePreviews::placeholderForSave(is_string($posted) ? $posted : null, $hasNewImage);
        if ($placeholder['error'] !== null) {
            return ['placeholder' => $placeholder['error']];
        }

        $upload = $this->storeUploadedImage($file, 'reviews');
        if (!$upload['ok']) {
            return ['image' => $upload['error']];
        }
        if ($upload['url'] !== null) {
            $data['imageUrl'] = $upload['url'];
        }
        if ($placeholder['set']) {
            $data['placeholder'] = $placeholder['value'];
        }

        return null;
    }

    /** Anteprima per una recensione già esistente (pulsante "Crea anteprime"). */
    public function placeholder($id = null)
    {
        $review = $this->model->find($id);
        if (!$review || empty($review['imageUrl'])) {
            return $this->failNotFound('Review not found');
        }

        $posted = (string) ($this->request->getPost('placeholder') ?? '');
        $error  = $posted === '' ? 'Anteprima mancante.' : ImagePreviews::validatePlaceholder($posted);
        if ($error !== null) {
            return $this->failValidationErrors(['placeholder' => $error]);
        }

        if ($this->model->update($id, ['placeholder' => $posted])) {
            return $this->respond(['success' => true]);
        }

        return $this->failValidationErrors($this->model->errors());
    }
}
