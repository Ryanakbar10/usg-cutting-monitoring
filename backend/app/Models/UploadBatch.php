<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class UploadBatch extends Model
{
    protected $fillable = [
        'section_id',
        'shift_id',
        'user_id',
        'production_date',
        'file_name',
        'source_type',
        'total_rows',
        'total_qty',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'production_date' => 'date:Y-m-d',
            'total_rows' => 'integer',
            'total_qty' => 'float',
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

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function logs(): HasMany
    {
        return $this->hasMany(ProductionLog::class);
    }
}
