<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'name',
        'email',
        'password',
        'password_lookup',
        'role',
        'section_id',
        'employee_code',
    ];

    protected $hidden = [
        'password',
        'password_lookup',
        'remember_token',
    ];

    public static function makePasswordLookup(string $plainPassword): string
    {
        return hash_hmac('sha256', $plainPassword, (string) config('app.key'));
    }

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function section(): BelongsTo
    {
        return $this->belongsTo(Section::class);
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function isManager(): bool
    {
        return $this->role === 'manager';
    }

    public function isPpic(): bool
    {
        return $this->role === 'ppic';
    }

    public function isLeader(): bool
    {
        return $this->role === 'leader';
    }

    public function isAttendanceLeader(): bool
    {
        return $this->role === 'attendance_leader';
    }

    /**
     * Only PPIC (Petugas WIP & Plan Cut) can manage daily Cut Plans & WIP Targets.
     */
    public function canManagePlanning(): bool
    {
        return $this->isPpic();
    }

    /**
     * Single Petugas Input Cutting (role: leader) can input/upload/edit across all cutting sections.
     * Admin, PPIC, Attendance Leader, and Viewer cannot modify production section logs.
     */
    public function canManageSection(int $sectionId): bool
    {
        return $this->isLeader();
    }

    /**
     * Admin can manage attendance across all sections;
     * Attendance Leader can manage operators & daily attendance strictly for their own section.
     */
    public function canManageAttendance(?int $sectionId = null): bool
    {
        if ($this->isAdmin()) {
            return true;
        }
        if ($this->isAttendanceLeader()) {
            if ($sectionId === null) {
                return $this->section_id !== null;
            }
            return (int) $this->section_id === $sectionId;
        }

        return false;
    }
}
