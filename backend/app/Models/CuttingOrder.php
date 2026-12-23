<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CuttingOrder extends Model
{
    protected $fillable = [
        'po_number',
        'line',
        'style',
        'buyer',
        'color',
        'target_pcs',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'target_pcs' => 'integer',
        ];
    }

    public function productionLogs(): HasMany
    {
        return $this->hasMany(ProductionLog::class);
    }
}
