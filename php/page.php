<?php
// Sayfaları paylaşım önizlemesiyle verir: WhatsApp, LinkedIn, X, Facebook JavaScript çalıştırmaz,
// bu yüzden başlık, açıklama ve kapak görseli HTML'e sunucuda yazılır. Sayfanın geri kalanı aynen çalışır.
declare(strict_types=1);
require __DIR__ . '/lib.php';

$f = (string)($_GET['f'] ?? 'index');
$file = ['index' => 'index.html', 'all' => 'all.html', 'work' => 'work.html'][$f] ?? 'index.html';
$d = json_decode((string)@file_get_contents(CONTENT), true) ?: [];
// ana sayfa teması: admin'deki seçim (home.theme); ?theme=classic|drawers kaydetmeden önizletir
$theme = (string)($_GET['theme'] ?? ($d['home']['theme'] ?? 'classic'));
if ($theme === 'drawers') $file = 'drawers.html';   // çekmeceler: ana sayfa, tüm işler ve iş sayfası tek sayfada
$html = (string)@file_get_contents(__DIR__ . '/' . $file);
$site = $d['site'] ?? [];
$name = (string)($site['name'] ?? 'Janset Atacan');
$path = ltrim(substr(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/', strlen(base_path())), '/');
$url = site_url() . $path;

$title = $name . (!empty($site['title']) ? ' · ' . $site['title'] : '');
$desc = (string)($site['intro'] ?? '');
$image = abs_img((string)($site['portrait'] ?? ''));
if ($image === '') foreach ($d['works'] ?? [] as $x) if (!empty($x['featured']) && empty($x['draft']) && work_cover($x) !== '') { $image = abs_img(work_cover($x)); break; }
$type = 'website';
$lang = 'en';

if ($f === 'work') {
  $slug = (string)($_GET['slug'] ?? '');
  $w = null;
  foreach ($d['works'] ?? [] as $x) if (($x['slug'] ?? '') === $slug && empty($x['draft'])) { $w = $x; break; }
  if (!$w) http_response_code(404);
  else {
    $title = (($w['titleEn'] ?? '') ?: $w['title']) . ' · ' . $name;
    $desc = trim((string)($w['excerpt'] ?? '')) ?: trim((string)($w['description'] ?? ''));
    $desc = trim(($w['outlet'] ?? '') . ($desc !== '' ? ' — ' . $desc : ''));
    $image = abs_img(work_cover($w)) ?: $image;
    $type = 'article';
    $lang = ($w['lang'] ?? '') === 'tr' ? 'tr' : 'en';
  }
} elseif ($f === 'all') {
  $title = 'All work · ' . $name;
  if (preg_match('~^category/([^/]+)~', $path, $m)) foreach ($d['categories'] ?? [] as $c)
    if (($c['slug'] ?? '') === $m[1]) { $title = $c['name'] . ' · ' . $name; $desc = (string)($c['description'] ?? '') ?: $desc; }
}

$cut = fn(string $s, int $n) => mb_strlen($s) > $n ? rtrim(mb_substr($s, 0, $n - 1)) . '…' : $s;
$e = fn(string $s) => htmlspecialchars($s, ENT_QUOTES | ENT_HTML401, 'UTF-8');
$desc = $cut(preg_replace('~\s+~u', ' ', $desc), 200);

$tags = [
  '<meta name="description" content="' . $e($desc) . '">',
  '<link rel="canonical" href="' . $e($url) . '">',
  '<meta property="og:type" content="' . $type . '">',
  '<meta property="og:site_name" content="' . $e($name) . '">',
  '<meta property="og:title" content="' . $e($title) . '">',
  '<meta property="og:description" content="' . $e($desc) . '">',
  '<meta property="og:url" content="' . $e($url) . '">',
  '<meta property="og:locale" content="' . ($lang === 'tr' ? 'tr_TR' : 'en_GB') . '">',
  '<meta name="twitter:card" content="' . ($image ? 'summary_large_image' : 'summary') . '">',
  '<meta name="twitter:title" content="' . $e($title) . '">',
  '<meta name="twitter:description" content="' . $e($desc) . '">',
];
if ($image) array_push($tags, '<meta property="og:image" content="' . $e($image) . '">', '<meta name="twitter:image" content="' . $e($image) . '">');

$html = preg_replace('~<meta name="description"[^>]*>\s*~', '', $html);
$html = preg_replace('~<title>.*?</title>~s', '<title>' . $e($title) . '</title>', $html, 1);
$html = str_replace('</head>', '  ' . implode("\n  ", $tags) . "\n</head>", $html);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
echo $html;
