<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DailyTarget extends Model
{
    protected $fillable = [
        'production_date',
        'shift_id',
        'section_id',
        'target_qty',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'production_date' => 'date:Y-m-d',
            'target_qty' => 'float',
        ];
    }

    public function section(): BelongsTo
    {
        return $this->belongsTo(Section::class);
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
