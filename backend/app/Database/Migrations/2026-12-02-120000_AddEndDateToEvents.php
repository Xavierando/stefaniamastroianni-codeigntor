<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

/**
 * Eventi di piu giorni: `date` e l'inizio, `end_date` l'ultimo giorno.
 * NULL = evento di un solo giorno (o serie ricorrente). Le due cose si
 * escludono: un evento ricorrente non ha `end_date`.
 */
class AddEndDateToEvents extends Migration
{
    public function up()
    {
        $this->forge->addColumn('events', [
            'end_date' => [
                'type'  => 'DATE',
                'null'  => true,
                'after' => 'date',
            ],
        ]);
    }

    public function down()
    {
        $this->forge->dropColumn('events', 'end_date');
    }
}
