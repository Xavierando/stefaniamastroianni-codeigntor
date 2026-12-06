<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

/**
 * Anteprime per galleria e recensioni, create nel browser:
 * - GalleryImage.thumbUrl: riquadro leggero per la striscia della home;
 * - placeholder: anteprima sfocata da 200 px come data URI.
 * NULL = foto caricata prima, ancora senza anteprime.
 */
class AddPreviewsToGalleryAndReviews extends Migration
{
    public function up()
    {
        $this->forge->addColumn('GalleryImage', [
            'thumbUrl' => [
                'type'       => 'VARCHAR',
                'constraint' => 255,
                'null'       => true,
                'after'      => 'url',
            ],
            'placeholder' => [
                'type'  => 'TEXT',
                'null'  => true,
                'after' => 'thumbUrl',
            ],
        ]);

        $this->forge->addColumn('Review', [
            'placeholder' => [
                'type'  => 'TEXT',
                'null'  => true,
                'after' => 'imageUrl',
            ],
        ]);
    }

    public function down()
    {
        $this->forge->dropColumn('GalleryImage', ['thumbUrl', 'placeholder']);
        $this->forge->dropColumn('Review', 'placeholder');
    }
}
