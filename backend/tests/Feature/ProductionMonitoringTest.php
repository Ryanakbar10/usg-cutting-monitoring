<?php

namespace Tests\Feature;

use App\Models\Section;
use App\Models\Shift;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductionMonitoringTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_dashboard_returns_all_eight_usg_sections_with_units(): void
    {
        $response = $this->getJson('/api/dashboard');

        $response->assertOk()
            ->assertJsonCount(8, 'cards')
            ->assertJsonFragment(['code' => 'spreading', 'unit' => 'Pcs'])
            ->assertJsonFragment(['code' => 'cutting', 'unit' => 'Pcs'])
            ->assertJsonFragment(['code' => 'check_replace', 'name' => 'Check and Replace']);
    }

    public function test_guest_cannot_submit_or_upload_production_data(): void
    {
        $cutting = Section::where('code', 'cutting')->firstOrFail();
        $shift = Shift::firstOrFail();

        $this->postJson('/api/production-logs', [
            'section_id' => $cutting->id,
            'shift_id' => $shift->id,
            'production_date' => now()->toDateString(),
            'recorded_time' => '09:00',
            'lot_number' => 'LOT-99A',
            'panel_name' => 'Front Body',
            'qty_actual' => 500,
        ])->assertUnauthorized();
    }

    public function test_section_leader_can_only_update_own_section(): void
    {
        $cuttingLeader = User::where('email', 'cutting@usg.co.id')->firstOrFail();
        $cutting = Section::where('code', 'cutting')->firstOrFail();
        $spreading = Section::where('code', 'spreading')->firstOrFail();
        $shift = Shift::firstOrFail();

        // Login via API (password-only auto-detects Cutting Leader)
        $login = $this->postJson('/api/auth/login', [
            'password' => '1102',
        ])->assertOk();

        $token = $login->json('token');

        // Own section (Cutting) -> Allowed (201)
        $this->withToken($token)->postJson('/api/production-logs', [
            'section_id' => $cutting->id,
            'shift_id' => $shift->id,
            'production_date' => now()->toDateString(),
            'recorded_time' => '10:00',
            'po_number' => 'PO-USG-2601',
            'style' => 'OXF-SHIRT-01',
            'lot_number' => 'LOT-26A',
            'panel_name' => 'Front Body',
            'size' => 'M',
            'qty_actual' => 450,
            'qty_defect' => 3,
        ])->assertCreated();

        // Another section (Spreading) -> Forbidden (403)
        $this->withToken($token)->postJson('/api/production-logs', [
            'section_id' => $spreading->id,
            'shift_id' => $shift->id,
            'production_date' => now()->toDateString(),
            'recorded_time' => '10:00',
            'lot_number' => 'LOT-26A',
            'qty_actual' => 800,
        ])->assertForbidden();

        // Bulk upload to own section -> Allowed (201) & Rollback (200)
        $upload = $this->withToken($token)->postJson('/api/production-logs/upload', [
            'section_id' => $cutting->id,
            'shift_id' => $shift->id,
            'production_date' => now()->toDateString(),
            'file_name' => 'cutting_shift1.xlsx',
            'rows' => [
                [
                    'recorded_time' => '11:00',
                    'po_number' => 'PO-USG-2601',
                    'lot_number' => 'LOT-26A',
                    'panel_name' => 'Collar',
                    'size' => 'L',
                    'qty_actual' => 300,
                    'qty_defect' => 2,
                ],
            ],
        ])->assertCreated();

        $batchId = $upload->json('batch.id');
        $this->withToken($token)->deleteJson("/api/upload-batches/{$batchId}")->assertOk();
    }
}
