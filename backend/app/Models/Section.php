<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Section extends Model
{
    public const ATTENDANCE_CODES = [
        'spreading',
        'cutting',
        'numbering',
        'fuse',
        'special_process',
        'loading',
        'preparation',
        'record',
    ];

    public const INDIRECT_CODES = [
        'preparation',
        'record',
    ];

    protected $fillable = [
        'code',
        'name',
        'subtitle',
        'unit',
        'color',
        'sort_order',
        'is_active',
        'scope',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function leaders(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function dailyTargets(): HasMany
    {
        return $this->hasMany(DailyTarget::class);
    }

    public function productionLogs(): HasMany
    {
        return $this->hasMany(ProductionLog::class);
    }

    public function uploadBatches(): HasMany
    {
        return $this->hasMany(UploadBatch::class);
    }
}
