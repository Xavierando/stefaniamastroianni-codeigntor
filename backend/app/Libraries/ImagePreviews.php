<?php

namespace App\Libraries;

/**
 * Regole delle anteprime di galleria e recensioni, senza database:
 * validazione dell'anteprima sfocata (data URI creata nel browser), cosa
 * salvare quando cambia la foto, cancellazione dei file della galleria.
 */
final class ImagePreviews
{
    /** Lunghezza massima della data URI dell'anteprima (25 KB). */
    public const MAX_PLACEHOLDER_LENGTH = 25600;

    /** Sottocartella di uploads/ per i riquadri della galleria. */
    public const THUMB_DIR = 'gallery';

    private const ALLOWED_PREFIXES = [
        'data:image/webp;base64,',
        'data:image/jpeg;base64,',
    ];

    private const INVALID = 'Anteprima non valida.';

    /** null se l'anteprima è valida, altrimenti il messaggio d'errore. */
    public static function validatePlaceholder(string $value): ?string
    {
        if (strlen($value) > self::MAX_PLACEHOLDER_LENGTH) {
            return self::INVALID;
        }

        foreach (self::ALLOWED_PREFIXES as $prefix) {
            if (str_starts_with($value, $prefix)) {
                $payload = substr($value, strlen($prefix));
                if ($payload === '' || base64_decode($payload, true) === false) {
                    return self::INVALID;
                }

                return null;
            }
        }

        return self::INVALID;
    }

    /**
     * Cosa fare dell'anteprima in un salvataggio.
     * Senza anteprima inviata: se la foto è stata sostituita si azzera
     * (per non mostrare lo sfocato di un'altra foto), altrimenti non si tocca.
     *
     * @return array{error: string|null, set: bool, value: string|null}
     */
    public static function placeholderForSave(?string $posted, bool $imageReplaced): array
    {
        if ($posted === null || $posted === '') {
            return ['error' => null, 'set' => $imageReplaced, 'value' => null];
        }

        $error = self::validatePlaceholder($posted);
        if ($error !== null) {
            return ['error' => $error, 'set' => false, 'value' => null];
        }

        return ['error' => null, 'set' => true, 'value' => $posted];
    }

    /**
     * Cancella originale e riquadro di una foto della galleria.
     * L'originale solo se sta direttamente in /uploads/, il riquadro solo se
     * sta direttamente in /uploads/gallery/. Altri percorsi e file mancanti
     * vengono ignorati.
     */
    public static function deleteGalleryFiles(array $row, string $publicRoot): void
    {
        $root = rtrim($publicRoot, '/') . '/';

        $candidates = [
            [$row['url'] ?? null, '/uploads/'],
            [$row['thumbUrl'] ?? null, '/uploads/' . self::THUMB_DIR . '/'],
        ];

        foreach ($candidates as [$url, $dir]) {
            if (!is_string($url) || !str_starts_with($url, $dir)) {
                continue;
            }

            $name = substr($url, strlen($dir));
            if ($name === '' || str_contains($name, '/') || str_contains($name, '..')) {
                continue;
            }

            $path = $root . ltrim($url, '/');
            if (is_file($path)) {
                unlink($path);
            }
        }
    }
}
