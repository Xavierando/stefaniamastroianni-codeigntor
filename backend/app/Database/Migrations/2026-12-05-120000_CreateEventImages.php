<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

/**
 * Galleria foto degli eventi: foto grande, miniatura, testo alternativo e
 * posizione. Le righe spariscono con l'evento (CASCADE); i file li cancella
 * EventController::delete.
 */
class CreateEventImages extends Migration
{
    public function up()
    {
        $this->forge->addField([
            'id' => [
                'type'           => 'INT',
                'constraint'     => 11,
                'unsigned'       => true,
                'auto_increment' => true,
            ],
            'event_id' => [
                'type'       => 'INT',
                'constraint' => 11,
                'unsigned'   => true,
            ],
            'url' => [
                'type'       => 'VARCHAR',
                'constraint' => '255',
            ],
            'thumb_url' => [
                'type'       => 'VARCHAR',
                'constraint' => '255',
            ],
            'alt' => [
                'type'       => 'VARCHAR',
                'constraint' => '255',
                'null'       => true,
            ],
            'sort_order' => [
                'type'       => 'INT',
                'unsigned'   => true,
                'default'    => 0,
            ],
            'createdAt' => [
                'type' => 'DATETIME',
                'null' => true,
            ],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addKey(['event_id', 'sort_order']);
        $this->forge->addForeignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE');
        $this->forge->createTable('event_images');
    }

    public function down()
    {
        $this->forge->dropTable('event_images');
    }
}
