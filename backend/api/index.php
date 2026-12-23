<?php

// Prepare writable /tmp directories for Vercel's read-only serverless filesystem
if (getenv('VERCEL') || is_dir('/tmp')) {
    foreach ([
        '/tmp/storage/app',
        '/tmp/storage/framework/cache/data',
        '/tmp/storage/framework/sessions',
        '/tmp/storage/framework/views',
        '/tmp/storage/logs',
        '/tmp/views',
    ] as $dir) {
        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
}

// Forward Vercel serverless requests to Laravel's public entry point
require __DIR__.'/../public/index.php';
