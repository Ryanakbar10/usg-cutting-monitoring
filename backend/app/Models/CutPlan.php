<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CutPlan extends Model
{
    protected $fillable = [
        'plan_date',
        'shift_id',
        'cutting_order_id',
        'line',
        'buyer',
        'alloc',
        'product_type',
        'po_number',
        'style',
        'color',
        'special_process',
        'order_qty',
        'to_cut_qty',
        'cumm_cut_qty',
        'plan_qty_yds',
        'plan_qty_pcs',
        'pcd_date',
        'delivery_date',
        'delivery_status',
        'need_fuse',
        'need_repinning',
        'panels',
        'status',
        'notes',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'plan_date' => 'date:Y-m-d',
            'pcd_date' => 'date:Y-m-d',
            'delivery_date' => 'date:Y-m-d',
            'order_qty' => 'integer',
            'to_cut_qty' => 'integer',
            'cumm_cut_qty' => 'integer',
            'plan_qty_yds' => 'float',
            'plan_qty_pcs' => 'integer',
            'need_fuse' => 'boolean',
            'need_repinning' => 'boolean',
        ];
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function cuttingOrder(): BelongsTo
    {
        return $this->belongsTo(CuttingOrder::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function productionLogs(): HasMany
    {
        return $this->hasMany(ProductionLog::class);
    }
}
