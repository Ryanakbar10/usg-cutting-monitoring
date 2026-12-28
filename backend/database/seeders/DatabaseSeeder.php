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
            ['email' => 'manager@usg.co.id'],
            [
                'name' => 'Manager Cutting USG',
                'password' => Hash::make('9000'),
                'password_lookup' => User::makePasswordLookup('9000'),
                'role' => 'manager',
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

        self::seedAttendanceLeaders($sections);
    }

    /**
     * Idempotently ensures attendance-only teams (Spesial Proses, Preparation, Record)
     * and Leader Absensi accounts exist, and migrates any Repinning / Check & Replace
     * attendance data into Spesial Proses. Never overwrites existing passwords.
     */
    public static function seedAttendanceLeaders(?array $sectionsByCode = null): int
    {
        // 1) Ensure attendance-only teams exist (scope='attendance', is_active=false so production views ignore them)
        $attendanceOnlyTeams = [
            [
                'code' => 'special_process',
                'name' => 'Spesial Proses',
                'subtitle' => 'Gabungan Repinning & Check and Replace (Absensi)',
                'unit' => 'Pcs',
                'color' => '#0D9488',
                'sort_order' => 5,
                'is_active' => false,
                'scope' => 'attendance',
            ],
            [
                'code' => 'preparation',
                'name' => 'Preparation',
                'subtitle' => 'Direct Staff — Tim Preparation',
                'unit' => 'Org',
                'color' => '#0284C7',
                'sort_order' => 0,
                'is_active' => false,
                'scope' => 'attendance',
            ],
            [
                'code' => 'record',
                'name' => 'Record & Leader',
                'subtitle' => 'Indirect Staff — Tim Record & Leader',
                'unit' => 'Org',
                'color' => '#7C3AED',
                'sort_order' => 10,
                'is_active' => false,
                'scope' => 'attendance',
            ],
        ];

        foreach ($attendanceOnlyTeams as $team) {
            Section::updateOrCreate(['code' => $team['code']], $team);
        }

        $allSections = Section::whereIn('code', array_merge(
            Section::ATTENDANCE_CODES,
            ['repinning', 'check_replace', 'loading']
        ))->get()->keyBy('code');

        // 2) Migrate any existing operators & attendance records from repinning / check_replace into special_process
        $specialSec = $allSections->get('special_process');
        $oldMergeIds = array_values(array_filter([
            $allSections->get('repinning')?->id,
            $allSections->get('check_replace')?->id,
        ]));

        if ($specialSec && $oldMergeIds !== []) {
            \App\Models\Operator::whereIn('section_id', $oldMergeIds)
                ->update(['section_id' => $specialSec->id]);
            \App\Models\OperatorAttendance::whereIn('section_id', $oldMergeIds)
                ->update(['section_id' => $specialSec->id]);
        }

        // 2b) Loading & Fuse share the same attendance team: migrate any Loading operators/records into Fuse
        $fuseSec = $allSections->get('fuse');
        $loadingSec = $allSections->get('loading');
        if ($fuseSec && $loadingSec) {
            \App\Models\Operator::where('section_id', $loadingSec->id)
                ->update(['section_id' => $fuseSec->id]);
            \App\Models\OperatorAttendance::where('section_id', $loadingSec->id)
                ->update(['section_id' => $fuseSec->id]);
        }

        // 3) Remove obsolete split Repinning, Check & Replace, and Loading attendance leaders, plus unused Viewer role
        User::whereIn('email', [
            'leader.repinning@usg.co.id',
            'leader.check_replace@usg.co.id',
            'leader.loading@usg.co.id',
        ])->where('role', 'attendance_leader')->delete();
        User::where('role', 'viewer')->delete();

        // 3b) Idempotently ensure Manager Cutting account exists (PIN 9000, full read-only access)
        User::firstOrCreate(
            ['email' => 'manager@usg.co.id'],
            [
                'name' => 'Manager Cutting USG',
                'password' => Hash::make('9000'),
                'password_lookup' => User::makePasswordLookup('9000'),
                'role' => 'manager',
                'section_id' => null,
                'employee_code' => 'USG-MGR-001',
            ]
        );

        // 4) Ensure all 7 Leader Absensi accounts exist (6 Direct Staff + 1 Indirect Staff)
        $leaders = [
            ['code' => 'preparation', 'email' => 'leader.preparation@usg.co.id', 'name' => 'Leader Absensi Preparation', 'pin' => '4008', 'emp' => 'USG-ABS-08'],
            ['code' => 'spreading', 'email' => 'leader.spreading@usg.co.id', 'name' => 'Leader Absensi Spreading', 'pin' => '4001', 'emp' => 'USG-ABS-01'],
            ['code' => 'cutting', 'email' => 'leader.cutting@usg.co.id', 'name' => 'Leader Absensi Cutting', 'pin' => '4002', 'emp' => 'USG-ABS-02'],
            ['code' => 'numbering', 'email' => 'leader.numbering@usg.co.id', 'name' => 'Leader Absensi Numbering', 'pin' => '4003', 'emp' => 'USG-ABS-03'],
            ['code' => 'fuse', 'email' => 'leader.fuse@usg.co.id', 'name' => 'Leader Absensi Fuse', 'pin' => '4004', 'emp' => 'USG-ABS-04'],
            ['code' => 'special_process', 'email' => 'leader.special_process@usg.co.id', 'name' => 'Leader Absensi Spesial Proses', 'pin' => '4005', 'emp' => 'USG-ABS-05'],
            ['code' => 'record', 'email' => 'leader.record@usg.co.id', 'name' => 'Leader Absensi Record & Leader', 'pin' => '4009', 'emp' => 'USG-ABS-09'],
        ];

        // Keep existing Record attendance leader name synced to Record & Leader without touching password
        User::where('email', 'leader.record@usg.co.id')
            ->where('name', 'Leader Absensi Record')
            ->update(['name' => 'Leader Absensi Record & Leader']);

        $created = 0;
        foreach ($leaders as $item) {
            $sec = $allSections->get($item['code']);
            if (! $sec) {
                continue;
            }
            $user = User::firstOrCreate(
                ['email' => $item['email']],
                [
                    'name' => $item['name'],
                    'password' => Hash::make($item['pin']),
                    'password_lookup' => User::makePasswordLookup($item['pin']),
                    'role' => 'attendance_leader',
                    'section_id' => $sec->id,
                    'employee_code' => $item['emp'],
                ]
            );
            if ($user->wasRecentlyCreated) {
                $created++;
            }
        }

        return $created;
    }

    /**
     * Seeds default Indonesian national holidays (2025–2027) ONLY when the holidays table is empty,
     * so Admin edits/deletions are always respected on subsequent /api/setup runs.
     */
    public static function seedDefaultHolidays(): int
    {
        if (! \Illuminate\Support\Facades\Schema::hasTable('holidays')) {
            return 0;
        }
        if (\App\Models\Holiday::count() > 0) {
            return 0;
        }

        $defaults = [
            // 2025
            ['2025-01-01', 'Tahun Baru Masehi 2025', 'national'],
            ['2025-01-27', 'Isra Mikraj Nabi Muhammad SAW', 'national'],
            ['2025-01-29', 'Tahun Baru Imlek 2576', 'national'],
            ['2025-03-29', 'Hari Suci Nyepi 1947', 'national'],
            ['2025-03-31', 'Hari Raya Idul Fitri 1446 H', 'national'],
            ['2025-04-01', 'Hari Raya Idul Fitri 1446 H', 'national'],
            ['2025-04-18', 'Wafat Yesus Kristus', 'national'],
            ['2025-05-01', 'Hari Buruh Internasional', 'national'],
            ['2025-05-12', 'Hari Raya Waisak 2569', 'national'],
            ['2025-05-29', 'Kenaikan Yesus Kristus', 'national'],
            ['2025-06-01', 'Hari Lahir Pancasila', 'national'],
            ['2025-06-06', 'Hari Raya Idul Adha 1446 H', 'national'],
            ['2025-06-27', 'Tahun Baru Islam 1447 H', 'national'],
            ['2025-08-17', 'Hari Kemerdekaan RI', 'national'],
            ['2025-09-05', 'Maulid Nabi Muhammad SAW', 'national'],
            ['2025-12-25', 'Hari Raya Natal', 'national'],
            // 2026
            ['2026-01-01', 'Tahun Baru Masehi 2026', 'national'],
            ['2026-01-16', 'Isra Mikraj Nabi Muhammad SAW', 'national'],
            ['2026-02-17', 'Tahun Baru Imlek 2577', 'national'],
            ['2026-03-19', 'Hari Suci Nyepi 1948', 'national'],
            ['2026-03-21', 'Hari Raya Idul Fitri 1447 H', 'national'],
            ['2026-03-22', 'Hari Raya Idul Fitri 1447 H', 'national'],
            ['2026-04-03', 'Wafat Yesus Kristus', 'national'],
            ['2026-05-01', 'Hari Buruh Internasional', 'national'],
            ['2026-05-14', 'Kenaikan Yesus Kristus', 'national'],
            ['2026-05-27', 'Hari Raya Idul Adha 1447 H', 'national'],
            ['2026-05-31', 'Hari Raya Waisak 2570', 'national'],
            ['2026-06-01', 'Hari Lahir Pancasila', 'national'],
            ['2026-06-16', 'Tahun Baru Islam 1448 H', 'national'],
            ['2026-08-17', 'Hari Kemerdekaan RI', 'national'],
            ['2026-08-25', 'Maulid Nabi Muhammad SAW', 'national'],
            ['2026-12-25', 'Hari Raya Natal', 'national'],
            // 2027
            ['2027-01-01', 'Tahun Baru Masehi 2027', 'national'],
            ['2027-01-05', 'Isra Mikraj Nabi Muhammad SAW', 'national'],
            ['2027-02-06', 'Tahun Baru Imlek 2578', 'national'],
            ['2027-03-09', 'Hari Suci Nyepi 1949', 'national'],
            ['2027-03-10', 'Hari Raya Idul Fitri 1448 H', 'national'],
            ['2027-03-11', 'Hari Raya Idul Fitri 1448 H', 'national'],
            ['2027-03-26', 'Wafat Yesus Kristus', 'national'],
            ['2027-05-01', 'Hari Buruh Internasional', 'national'],
            ['2027-05-06', 'Kenaikan Yesus Kristus', 'national'],
            ['2027-05-17', 'Hari Raya Idul Adha 1448 H', 'national'],
            ['2027-05-20', 'Hari Raya Waisak 2571', 'national'],
            ['2027-06-01', 'Hari Lahir Pancasila', 'national'],
            ['2027-06-06', 'Tahun Baru Islam 1449 H', 'national'],
            ['2027-08-17', 'Hari Kemerdekaan RI', 'national'],
            ['2027-08-15', 'Maulid Nabi Muhammad SAW', 'national'],
            ['2027-12-25', 'Hari Raya Natal', 'national'],
        ];

        $now = now();
        $rows = array_map(fn ($item) => [
            'holiday_date' => $item[0],
            'name' => $item[1],
            'type' => $item[2],
            'created_by' => null,
            'created_at' => $now,
            'updated_at' => $now,
        ], $defaults);

        \App\Models\Holiday::insertOrIgnore($rows);

        return count($rows);
    }
}
