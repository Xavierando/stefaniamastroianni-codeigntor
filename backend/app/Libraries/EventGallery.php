<?php

namespace App\Libraries;

/**
 * Regole della galleria foto di un evento, senza database: limite di foto,
 * ordine, forma pubblica delle righe e cancellazione dei file.
 */
final class EventGallery
{
    public const MAX_IMAGES = 30;
    public const UPLOAD_DIR = 'events/gallery';

    /** Solo i file sotto questa cartella possono essere cancellati. */
    private const DELETABLE_PREFIX = '/uploads/events/gallery/';

    public static function canAddImage(int $currentCount): bool
    {
        return $currentCount < self::MAX_IMAGES;
    }

    /** Posizione della prossima foto: in coda alle esistenti. */
    public static function nextSortOrder(array $images): int
    {
        if ($images === []) {
            return 0;
        }

        return max(array_map(static fn ($row) => (int) $row['sort_order'], $images)) + 1;
    }

    /**
     * Il nuovo ordine deve contenere esattamente le foto dell'evento, una
     * volta ciascuna. Restituisce null se valido, altrimenti il messaggio.
     */
    public static function validateOrder(array $currentIds, array $requestedIds): ?string
    {
        $error = "L'ordine inviato non corrisponde alle foto dell'evento.";

        foreach ($requestedIds as $id) {
            if (!is_int($id) && !(is_string($id) && ctype_digit($id))) {
                return $error;
            }
        }

        $requested = array_map('intval', $requestedIds);
        $current   = array_map('intval', $currentIds);

        if (count($requested) !== count(array_unique($requested))) {
            return $error;
        }

        sort($requested);
        sort($current);

        return $requested === $current ? null : $error;
    }

    /** Righe del database nella forma restituita dall'API, in ordine. */
    public static function toPublic(array $rows): array
    {
        usort($rows, static fn ($a, $b) => [(int) $a['sort_order'], (int) $a['id']] <=> [(int) $b['sort_order'], (int) $b['id']]);

        return array_map(static fn ($row) => [
            'id'       => (int) $row['id'],
            'url'      => $row['url'],
            'thumbUrl' => $row['thumb_url'],
            'alt'      => ($row['alt'] ?? '') !== '' ? $row['alt'] : null,
        ], $rows);
    }

    /**
     * Cancella foto grande e miniatura delle righe date. Ignora i percorsi
     * fuori dalla cartella della galleria e i file che non esistono.
     */
    public static function deleteFiles(array $rows, string $publicRoot): void
    {
        foreach ($rows as $row) {
            foreach ([$row['url'] ?? null, $row['thumb_url'] ?? null] as $url) {
                if (!is_string($url) || !str_starts_with($url, self::DELETABLE_PREFIX) || str_contains($url, '..')) {
                    continue;
                }

                $path = rtrim($publicRoot, '/') . $url;
                if (is_file($path)) {
                    unlink($path);
                }
            }
        }
    }
}
