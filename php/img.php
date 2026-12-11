<?php
// Görsel vekili: img?u=<url>&w=<genişlik>. Yalnızca içerikte geçen görselleri verir (açık vekil olmasın).
// Önce yerelden yüklenmiş küçük kopyaya bakar, yoksa indirip GD ile küçültür ve önbelleğe alır.
declare(strict_types=1);
require __DIR__ . '/lib.php';

$u = (string)($_GET['u'] ?? '');
$w = max(0, min(2400, (int)($_GET['w'] ?? 0)));
$upload = preg_match('~^uploads/[\w.-]+$~', $u) === 1;
if (!$upload && !preg_match('~^https?://~i', $u)) { http_response_code(400); exit; }

// YouTube kapakları: hqdefault (480×360, siyah bantlı) yerine en büyük boyutu çek
$yt = preg_match('~^https://i\.ytimg\.com/vi/([\w-]{6,})/hqdefault\.jpg$~', $u, $ym) ? $ym[1] : '';
$key = sha1($u) . ($yt ? '-hd' : '');
$orig = CACHE . "/$key";
$small = $w ? CACHE . "/$key-w$w.jpg" : '';
$send = function (string $file, string $type) {
  header('Content-Type: ' . $type);
  header('Cache-Control: public, max-age=2592000, immutable');
  header('Content-Length: ' . filesize($file));
  readfile($file); exit;
};
if ($small && is_file($small)) $send($small, 'image/jpeg');

// izin listesi: içerikteki kapak görselleri, YouTube küçük resimleri, portre
$allowed = function (string $u): bool {
  $d = read_content();
  if (($d['site']['portrait'] ?? '') === $u) return true;
  foreach ($d['works'] ?? [] as $x) {
    if (($x['image'] ?? '') === $u) return true;
    if (($x['embed']['type'] ?? '') === 'youtube' && $u === 'https://i.ytimg.com/vi/' . $x['embed']['id'] . '/hqdefault.jpg') return true;
  }
  return false;
};

if ($upload) {
  $orig = __DIR__ . '/' . $u;
  if (!is_file($orig)) { http_response_code(404); exit; }
  if (!is_dir(CACHE)) @mkdir(CACHE, 0755, true);
} elseif (!is_file($orig)) {
  if (!$allowed($u)) { http_response_code(403); exit; }
  if (!is_dir(CACHE)) @mkdir(CACHE, 0755, true);
  $ctx = stream_context_create(['http' => ['timeout' => 20, 'follow_location' => 1, 'max_redirects' => 3,
    'header' => "User-Agent: Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/130 Safari/537.36\r\nAccept: image/*\r\n"]]);
  $buf = false;
  foreach ($yt ? ["https://i.ytimg.com/vi/$yt/maxresdefault.jpg", "https://i.ytimg.com/vi/$yt/sddefault.jpg", $u] : [$u] as $src) {
    $buf = @file_get_contents($src, false, $ctx, 0, 15_000_000);
    $sz = $buf === false ? false : @getimagesizefromstring($buf);
    if ($sz && (!$yt || $sz[0] > 120)) break; // YouTube olmayan boyut için 120×90 gri yer tutucu döndürür
    $buf = false;
  }
  if ($buf === false) { http_response_code(502); exit; }
  // 4:3 kapaklarda (sd/hq) üst-alt siyah bantları kırp → 16:9
  if ($yt && $sz[0] / $sz[1] < 1.5 && function_exists('imagecreatefromstring') && ($im = @imagecreatefromstring($buf))) {
    $ch = (int)round($sz[0] * 9 / 16);
    $c = imagecrop($im, ['x' => 0, 'y' => (int)(($sz[1] - $ch) / 2), 'width' => $sz[0], 'height' => $ch]);
    if ($c) { ob_start(); imagejpeg($c, null, 90); $buf = ob_get_clean(); }
  }
  file_put_contents($orig, $buf);
}
$info = @getimagesize($orig);
if (!$info) { http_response_code(502); exit; }

if ($small && function_exists('imagecreatefromstring')) {
  $im = @imagecreatefromstring((string)file_get_contents($orig));
  if ($im) {
    [$ow, $oh] = [imagesx($im), imagesy($im)];
    $scale = min(1, $w / max($ow, $oh));
    [$nw, $nh] = [max(1, (int)round($ow * $scale)), max(1, (int)round($oh * $scale))];
    $out = imagecreatetruecolor($nw, $nh);
    imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255)); // saydam PNG'ler beyaz zemine
    imagecopyresampled($out, $im, 0, 0, 0, 0, $nw, $nh, $ow, $oh);
    imageinterlace($out, true);
    imagejpeg($out, $small, 78);
    $send($small, 'image/jpeg');
  }
}
$send($orig, $info['mime']);
