#!/usr/bin/env bash
set -e

PORT="${PORT:-10000}"

# Configure Apache to listen on Render's dynamic $PORT
sed -i "s/Listen 80/Listen ${PORT}/g" /etc/apache2/ports.conf
sed -i "s/:80/:${PORT}/g" /etc/apache2/sites-available/000-default.conf

# Clear stale caches & warm routes
php artisan config:clear || true
php artisan route:cache || true

# Run database migrations automatically
echo "Running Laravel migrations..."
php artisan migrate --force

# Seed initial sections, shifts, and 4 default accounts ONLY if users table is empty
USER_COUNT=$(php -r "require 'vendor/autoload.php'; \$app = require_once 'bootstrap/app.php'; \$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Models\User::count();" 2>/dev/null || echo "0")
if [ "$USER_COUNT" = "0" ]; then
  echo "Database empty — seeding initial USG Dress 2 data..."
  php artisan db:seed --force
else
  echo "Found ${USER_COUNT} existing user(s) — skipping seed."
fi

echo "Starting Apache on port ${PORT}..."
exec apache2-foreground
