<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Operator;
use App\Models\OperatorSkill;
use App\Models\Section;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class SkillMatrixController extends Controller
{
    public const MATRIX_SECTION_CODES = [
        'spreading',
        'cutting',
        'numbering',
        'fuse',
        'special_process',
    ];

    public function index(Request $request): JsonResponse
    {
        $sectionId = $request->filled('section_id') ? (int) $request->query('section_id') : null;
        $skillCodeFilter = $request->filled('skill_code') ? trim((string) $request->query('skill_code')) : null;
        $minLevelParam = $request->query('min_level');

        $codeOrder = array_flip(self::MATRIX_SECTION_CODES);
        $attendanceSections = Section::whereIn('code', self::MATRIX_SECTION_CODES)
            ->get()
            ->sortBy(fn (Section $s) => $codeOrder[$s->code] ?? 99)
            ->values();

        $sectionLookup = $attendanceSections->keyBy('id');
        $activeSection = $sectionId ? $sectionLookup->get($sectionId) : null;

        if ($sectionId && ! $activeSection) {
            return response()->json(['message' => 'Section ini tidak termasuk dalam Matriks Skill (Spreading s/d Spesial Proses).'], 404);
        }

        $sectionIds = $activeSection
            ? [$activeSection->id]
            : $attendanceSections->pluck('id')->all();

        $operators = Operator::whereIn('section_id', $sectionIds)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        // Sort by official team order when viewing All Teams
        if (! $activeSection) {
            $secRank = [];
            foreach ($attendanceSections as $idx => $sec) {
                $secRank[$sec->id] = $idx;
            }
            $operators = $operators->sortBy(function (Operator $op) use ($secRank) {
                return sprintf('%02d-%06d-%08d', $secRank[$op->section_id] ?? 99, (int) $op->sort_order, (int) $op->id);
            })->values();
        }

        $opIds = $operators->pluck('id')->all();
        $skillsByOp = [];

        if ($opIds !== [] && Schema::hasTable('operator_skills')) {
            $records = OperatorSkill::whereIn('operator_id', $opIds)
                ->get(['operator_id', 'skill_code', 'level']);
            foreach ($records as $rec) {
                $skillsByOp[$rec->operator_id][$rec->skill_code] = (int) $rec->level;
            }
        }

        $leaderName = null;
        if ($activeSection) {
            $leader = User::where('role', 'attendance_leader')
                ->where('section_id', $activeSection->id)
                ->first(['id', 'name']);
            $leaderName = $leader?->name ?: "Leader {$activeSection->name}";
        }

        $rows = [];
        $bySkill = [];
        foreach (OperatorSkill::SKILL_CODES as $code) {
            $bySkill[$code] = [
                'level_1' => 0,
                'level_2' => 0,
                'level_3' => 0,
                'level_4' => 0,
                'mastered' => 0,
            ];
        }

        $assessedOps = 0;
        $multiSkillOps = 0;
        $totalMasteredCells = 0;

        foreach ($operators as $op) {
            $skillMap = [];
            $masteredCount = 0;
            $learningCount = 0;
            $expertCount = 0;

            foreach (OperatorSkill::SKILL_CODES as $code) {
                $lvl = (int) ($skillsByOp[$op->id][$code] ?? 0);
                $lvl = max(0, min(4, $lvl));
                $skillMap[$code] = $lvl;
                if ($lvl === 1 || $lvl === 2) {
                    $learningCount++;
                } elseif ($lvl === 3) {
                    $masteredCount++;
                } elseif ($lvl === 4) {
                    $masteredCount++;
                    $expertCount++;
                }
            }

            // Optional skill filter
            if ($skillCodeFilter && in_array($skillCodeFilter, OperatorSkill::SKILL_CODES, true)) {
                $opLvl = $skillMap[$skillCodeFilter] ?? 0;
                if ($minLevelParam === '0' || $minLevelParam === 'none') {
                    if ($opLvl !== 0) {
                        continue;
                    }
                } else {
                    $minLevel = is_numeric($minLevelParam) ? max(1, min(4, (int) $minLevelParam)) : 3;
                    if ($opLvl < $minLevel) {
                        continue;
                    }
                }
            }

            if ($masteredCount > 0 || $learningCount > 0) {
                $assessedOps++;
            }
            if ($masteredCount >= 2) {
                $multiSkillOps++;
            }
            $totalMasteredCells += $masteredCount;

            foreach (OperatorSkill::SKILL_CODES as $code) {
                $lvl = $skillMap[$code];
                if ($lvl === 1) {
                    $bySkill[$code]['level_1']++;
                } elseif ($lvl === 2) {
                    $bySkill[$code]['level_2']++;
                } elseif ($lvl === 3) {
                    $bySkill[$code]['level_3']++;
                    $bySkill[$code]['mastered']++;
                } elseif ($lvl === 4) {
                    $bySkill[$code]['level_4']++;
                    $bySkill[$code]['mastered']++;
                }
            }

            $sec = $sectionLookup->get($op->section_id);
            $rows[] = [
                'no' => count($rows) + 1,
                'operator_id' => $op->id,
                'name' => $op->name,
                'nik' => $op->nik ?: '',
                'special_role' => $op->special_role ?: null,
                'section_id' => $op->section_id,
                'section_code' => $sec?->code ?: '',
                'section_name' => $sec?->name ?: '-',
                'section_color' => $sec?->color ?: '#64748B',
                'skills' => $skillMap,
                'mastered_count' => $masteredCount,
                'learning_count' => $learningCount,
                'expert_count' => $expertCount,
            ];
        }

        $totalOps = count($rows);

        return response()->json([
            'skills' => OperatorSkill::SKILL_DEFINITIONS,
            'section' => $activeSection ? [
                'id' => $activeSection->id,
                'code' => $activeSection->code,
                'name' => $activeSection->name,
                'color' => $activeSection->color,
            ] : null,
            'leader_name' => $leaderName,
            'summary' => [
                'total_operators' => $totalOps,
                'assessed_operators' => $assessedOps,
                'multi_skill_operators' => $multiSkillOps,
                'total_mastered_cells' => $totalMasteredCells,
                'avg_mastered_skills' => $totalOps > 0 ? round($totalMasteredCells / $totalOps, 1) : 0.0,
                'by_skill' => $bySkill,
            ],
            'rows' => $rows,
        ]);
    }

    public function save(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'section_id' => ['required', 'exists:sections,id'],
            'entries' => ['required', 'array', 'min:1'],
            'entries.*.operator_id' => ['required', 'integer', 'exists:operators,id'],
            'entries.*.skills' => ['required', 'array'],
        ]);

        $sectionId = (int) $validated['section_id'];
        if (! $request->user()->canManageAttendance($sectionId)) {
            return response()->json([
                'message' => 'Hanya Leader section ini atau Admin yang dapat menyimpan matriks skill.',
            ], 403);
        }

        $validOperatorIds = Operator::where('section_id', $sectionId)
            ->pluck('id')
            ->flip();

        $validSkillSet = array_flip(OperatorSkill::SKILL_CODES);
        $userId = $request->user()->id;
        $now = now();

        $upsertRows = [];
        $clearPairsByOp = [];
        $touchedOperators = [];

        foreach ($validated['entries'] as $entry) {
            $opId = (int) $entry['operator_id'];
            if (! $validOperatorIds->has($opId)) {
                continue;
            }
            $touchedOperators[$opId] = true;

            foreach ($entry['skills'] as $skillCode => $rawLevel) {
                $code = trim((string) $skillCode);
                if (! isset($validSkillSet[$code])) {
                    continue;
                }
                $level = max(0, min(4, (int) $rawLevel));
                if ($level === 0) {
                    $clearPairsByOp[$opId][] = $code;
                } else {
                    $upsertRows[] = [
                        'operator_id' => $opId,
                        'skill_code' => $code,
                        'level' => $level,
                        'updated_by' => $userId,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }
            }
        }

        foreach ($clearPairsByOp as $opId => $codes) {
            OperatorSkill::where('operator_id', $opId)
                ->whereIn('skill_code', $codes)
                ->delete();
        }

        if ($upsertRows !== []) {
            foreach (array_chunk($upsertRows, 250) as $chunk) {
                OperatorSkill::upsert(
                    $chunk,
                    ['operator_id', 'skill_code'],
                    ['level', 'updated_by', 'updated_at']
                );
            }
        }

        $savedOps = count($touchedOperators);
        $secName = Section::where('id', $sectionId)->value('name') ?: 'Section';

        return response()->json([
            'message' => "Matriks skill {$secName} berhasil disimpan ({$savedOps} operator diperbarui).",
            'saved_operators' => $savedOps,
        ]);
    }
}
