<?php
// sitemap.xml: ana sayfa, tüm işler, kategoriler ve her iş sayfası
declare(strict_types=1);
require __DIR__ . '/lib.php';
$d = json_decode((string)@file_get_contents(CONTENT), true) ?: [];
$base = site_url();
$e = fn(string $s) => htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
$urls = [[$base, ''], [$base . 'work', '']];
foreach ($d['categories'] ?? [] as $c) if (!empty($c['slug'])) $urls[] = [$base . 'category/' . $c['slug'], ''];
foreach ($d['works'] ?? [] as $w) if (!empty($w['slug']) && empty($w['draft'])) $urls[] = [$base . 'work/' . $w['slug'], preg_match('~^\d{4}-\d{2}-\d{2}$~', (string)($w['date'] ?? '')) ? $w['date'] : ''];
header('Content-Type: application/xml; charset=utf-8');
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach ($urls as [$u, $m]) echo '  <url><loc>' . $e($u) . '</loc>' . ($m ? '<lastmod>' . $m . '</lastmod>' : '') . "</url>\n";
echo "</urlset>\n";
