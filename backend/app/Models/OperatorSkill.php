<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OperatorSkill extends Model
{
    public const SKILL_DEFINITIONS = [
        ['code' => 'preparation', 'label' => 'Preparation', 'short' => 'Prep'],
        ['code' => 'spreading', 'label' => 'Spreading', 'short' => 'Spreading'],
        ['code' => 'cutting', 'label' => 'Cutting', 'short' => 'Cutting'],
        ['code' => 'numbering', 'label' => 'Numbering', 'short' => 'Numbering'],
        ['code' => 'fuse', 'label' => 'Fuse', 'short' => 'Fuse'],
        ['code' => 'loading', 'label' => 'Loading', 'short' => 'Loading'],
        ['code' => 'repinning', 'label' => 'Repinning', 'short' => 'Repinning'],
        ['code' => 'check_replace', 'label' => 'Check & Replace', 'short' => 'C&R'],
    ];

    public const SKILL_CODES = [
        'preparation',
        'spreading',
        'cutting',
        'numbering',
        'fuse',
        'loading',
        'repinning',
        'check_replace',
    ];

    protected $fillable = [
        'operator_id',
        'skill_code',
        'level',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'level' => 'integer',
        ];
    }

    public function operator(): BelongsTo
    {
        return $this->belongsTo(Operator::class);
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
