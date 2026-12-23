<?php

// 1. Prepare writable /tmp directories for Vercel's read-only serverless filesystem
foreach ([
    '/tmp/storage/app/public',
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

// 2. Fix Laravel/Symfony base-path stripping when Vercel invokes /api/index.php
$_SERVER['SCRIPT_FILENAME'] = dirname(__DIR__).'/public/index.php';
$_SERVER['SCRIPT_NAME'] = '/index.php';
$_SERVER['PHP_SELF'] = '/index.php';

// 3. Forward Vercel serverless requests to Laravel's public entry point
require __DIR__.'/../public/index.php';
