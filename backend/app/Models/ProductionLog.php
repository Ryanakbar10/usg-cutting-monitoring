<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProductionLog extends Model
{
    protected $fillable = [
        'section_id',
        'shift_id',
        'cutting_order_id',
        'cut_plan_id',
        'upload_batch_id',
        'user_id',
        'production_date',
        'recorded_time',
        'po_number',
        'style',
        'lot_number',
        'panel_name',
        'size',
        'sewing_line',
        'qty_actual',
        'qty_pcs',
        'layer',
        'ratio',
        'qty_defect',
        'defect_note',
        'repair_status',
        'return_source',
    ];

    protected function casts(): array
    {
        return [
            'production_date' => 'date:Y-m-d',
            'qty_actual' => 'float',
            'qty_pcs' => 'float',
            'layer' => 'integer',
            'qty_defect' => 'float',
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

    public function cuttingOrder(): BelongsTo
    {
        return $this->belongsTo(CuttingOrder::class);
    }

    public function cutPlan(): BelongsTo
    {
        return $this->belongsTo(CutPlan::class);
    }

    public function uploadBatch(): BelongsTo
    {
        return $this->belongsTo(UploadBatch::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
