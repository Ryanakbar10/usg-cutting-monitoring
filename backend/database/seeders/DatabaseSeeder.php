<?php

namespace Database\Seeders;

use App\Models\Section;
use App\Models\Shift;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $sectionsData = [
            [
                'code' => 'spreading',
                'name' => 'Spreading',
                'subtitle' => 'Gelar kain sesuai No. LOT',
                'unit' => 'Pcs',
                'color' => '#2563EB',
                'sort_order' => 1,
            ],
            [
                'code' => 'cutting',
                'name' => 'Cutting',
                'subtitle' => 'Potong kain per panel & No. LOT',
                'unit' => 'Pcs',
                'color' => '#16A34A',
                'sort_order' => 2,
            ],
            [
                'code' => 'numbering',
                'name' => 'Numbering',
                'subtitle' => 'Penomoran panel / bundle',
                'unit' => 'Pcs',
                'color' => '#9333EA',
                'sort_order' => 3,
            ],
            [
                'code' => 'fuse',
                'name' => 'Fuse',
                'subtitle' => 'Gosok / fusing interlining panel',
                'unit' => 'Pcs',
                'color' => '#EA580C',
                'sort_order' => 4,
            ],
            [
                'code' => 'repinning',
                'name' => 'Repinning',
                'subtitle' => 'Susun ulang & cek motif panel',
                'unit' => 'Pcs',
                'color' => '#0D9488',
                'sort_order' => 5,
            ],
            [
                'code' => 'check_replace',
                'name' => 'Check and Replace',
                'subtitle' => 'Spesial Proses: perbaikan panel defect/reject',
                'unit' => 'Pcs',
                'color' => '#10B981',
                'sort_order' => 6,
            ],
            [
                'code' => 'loading',
                'name' => 'Loading',
                'subtitle' => 'Serah terima set lengkap ke line sewing',
                'unit' => 'Pcs',
                'color' => '#4F46E5',
                'sort_order' => 7,
            ],
            [
                'code' => 'sewing',
                'name' => 'Sewing',
                'subtitle' => 'Output jahit per line sewing',
                'unit' => 'Pcs',
                'color' => '#EC4899',
                'sort_order' => 8,
            ],
        ];

        $sections = [];
        foreach ($sectionsData as $item) {
            $sections[$item['code']] = Section::updateOrCreate(
                ['code' => $item['code']],
                $item
            );
        }

        Shift::updateOrCreate(
            ['name' => 'Shift 1'],
            ['start_time' => '07:00:00', 'end_time' => '19:00:00', 'is_active' => true]
        );
        Shift::updateOrCreate(
            ['name' => 'Shift 2'],
            ['start_time' => '19:00:00', 'end_time' => '07:00:00', 'is_active' => true]
        );

        User::updateOrCreate(
            ['email' => 'admin@usg.co.id'],
            [
                'name' => 'Admin Sistem USG',
                'password' => Hash::make('1000'),
                'password_lookup' => User::makePasswordLookup('1000'),
                'role' => 'admin',
                'section_id' => null,
                'employee_code' => 'USG-ADM-001',
            ]
        );

        User::updateOrCreate(
            ['email' => 'ppic@usg.co.id'],
            [
                'name' => 'Petugas WIP & Plan Cut',
                'password' => Hash::make('2000'),
                'password_lookup' => User::makePasswordLookup('2000'),
                'role' => 'ppic',
                'section_id' => null,
                'employee_code' => 'USG-PPIC-01',
            ]
        );

        User::updateOrCreate(
            ['email' => 'viewer@usg.co.id'],
            [
                'name' => 'Manager Produksi USG',
                'password' => Hash::make('9000'),
                'password_lookup' => User::makePasswordLookup('9000'),
                'role' => 'viewer',
                'section_id' => null,
                'employee_code' => 'USG-MGR-001',
            ]
        );

        User::updateOrCreate(
            ['email' => 'cutting@usg.co.id'],
            [
                'name' => 'Petugas Input Cutting',
                'password' => Hash::make('3000'),
                'password_lookup' => User::makePasswordLookup('3000'),
                'role' => 'leader',
                'section_id' => null,
                'employee_code' => 'USG-CUT-01',
            ]
        );
    }
}
