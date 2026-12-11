<?php
// İçerik API'si. Okuma herkese açık; yazma yalnızca admin oturumuyla.
// Adresler (.htaccess ile): api, api/login, api/logout, api/me, api/site, api/home, api/<koleksiyon>[/<id>]
declare(strict_types=1);
require __DIR__ . '/lib.php';

$r = trim((string)($_GET['r'] ?? ''), '/');
$parts = $r === '' ? [] : explode('/', $r);
$col = $parts[0] ?? '';
$id = $parts[1] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$body = function (): array {
  $raw = file_get_contents('php://input') ?: '';
  if (strlen($raw) > 2_000_000) json_out(['error' => 'çok büyük'], 413);
  $j = json_decode($raw, true);
  return is_array($j) ? $j : [];
};

// ---------- oturum ----------
if ($col === 'me') json_out(['admin' => is_admin(), 'user' => current_user()]);
if ($col === 'login' && $method === 'POST') {
  if (login_locked()) json_out(['error' => 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.'], 429);
  $b = $body();
  $user = check_login((string)($b['username'] ?? ''), (string)($b['password'] ?? ''));
  if ($user !== null) { sign_in($user, !empty($b['remember'])); json_out(['ok' => true, 'user' => $user]); }
  login_failed();
  usleep(800000);
  json_out(['error' => 'Kullanıcı adı ya da şifre hatalı'], 401);
}
if ($col === 'logout') { sign_out(); json_out(['ok' => true]); }

// şifremi unuttum: kayıtlı adrese tek kullanımlık bağlantı (1 saat). Kullanıcı var mı yok mu belli edilmez.
if ($col === 'forgot' && $method === 'POST') {
  if (login_locked('forgot')) json_out(['error' => 'Çok fazla deneme. 15 dakika sonra tekrar deneyin.'], 429);
  login_failed('forgot'); // her istek sayılır: 15 dakikada en fazla 8
  $all = users(); $i = find_user($all, (string)($body()['who'] ?? ''));
  if ($i !== null && !empty($all[$i]['email'])) {
    $token = bin2hex(random_bytes(24));
    $all[$i]['reset_hash'] = hash('sha256', $token); $all[$i]['reset_exp'] = time() + 3600;
    save_users($all);
    send_mail($all[$i]['email'], 'Site yönetimi · şifre sıfırlama',
      "Merhaba,\n\nŞifre sıfırlama isteği aldık. Yeni bir şifre almak için bir saat içinde şu bağlantıyı açın:\n\n" . site_url() . "admin?reset=$token\n\nBu isteği siz yapmadıysanız bu e-postayı dikkate almayın; şifreniz değişmez.\n");
  }
  json_out(['ok' => true]);
}
// bağlantı açılınca: yeni rastgele şifre üretilir ve e-postayla gönderilir
if ($col === 'reset' && $method === 'POST') {
  $h = hash('sha256', (string)($body()['token'] ?? ''));
  $all = users();
  foreach ($all as $i => $u) if (!empty($u['reset_hash']) && hash_equals($u['reset_hash'], $h)) {
    if (($u['reset_exp'] ?? 0) < time()) json_out(['error' => 'Bağlantının süresi dolmuş. Yeniden "Şifremi unuttum" deyin.'], 410);
    $pw = random_password(); set_password($all[$i], $pw);
    // önce e-posta: gönderilemezse eski şifre ve bağlantı geçerli kalır
    if (!mail_password($all[$i], $pw, 'Şifreniz sıfırlandı. Yeni giriş bilgileriniz:')) json_out(['error' => 'E-posta gönderilemedi, şifre değişmedi. Biraz sonra tekrar deneyin.'], 500);
    save_users($all);
    json_out(['ok' => true]);
  }
  json_out(['error' => 'Bağlantı geçersiz ya da daha önce kullanılmış.'], 400);
}
// ilk kurulum: şifresi olmayan kullanıcılara rastgele şifre üretip gönderir (config'deki kurulum anahtarıyla)
if ($col === 'invite' && $method === 'POST') {
  $key = (string)(cfg()['setup_key'] ?? '');
  if ($key === '' || !hash_equals($key, (string)($_SERVER['HTTP_X_SETUP'] ?? ''))) json_out(['error' => 'yetkisiz'], 403);
  $all = users(); $sent = [];
  foreach ($all as $i => $u) if (empty($u['hash']) && !empty($u['email'])) {
    $copy = $all[$i]; $pw = random_password(); set_password($copy, $pw);
    $sent[$u['username']] = mail_password($copy, $pw, 'Janset Atacan sitesinin yönetim paneli için hesabınız açıldı. Giriş bilgileriniz:');
    if ($sent[$u['username']]) $all[$i] = $copy; // gönderilemeyenin şifresi boş kalır, --invite tekrar denenebilir
  }
  save_users($all);
  json_out(['sent' => $sent]);
}

// ---------- okuma ----------
if ($method === 'GET' && $col !== 'backups') {
  $d = read_content();
  if ($col === '') json_out($d);
  if ($col === 'site' || $col === 'home') json_out($d[$col] ?? null);
  if (isset($d[$col]) && is_array($d[$col])) {
    if ($id === '') json_out($d[$col]);
    foreach ($d[$col] as $it) if (($it['id'] ?? '') === $id) json_out($it);
    json_out(null, 404);
  }
  json_out(['error' => 'bulunamadı'], 404);
}

// ---------- yazma: oturum + özel başlık (başka siteden gelen istekleri keser) ----------
if (!is_admin()) json_out(['error' => 'Giriş gerekli'], 401);
if (($_SERVER['HTTP_X_JA'] ?? '') !== '1') json_out(['error' => 'geçersiz istek'], 400);

// ---------- yedekler: her kayıttan önce data/backups'a kopya alınır (son 40) ----------
if ($col === 'backups') {
  $file = fn(string $n) => preg_match('~^content-\d{8}-\d{6}-[0-9a-f]{6}\.json$~', $n) ? BACKUPS . '/' . $n : null;
  if ($method === 'GET' && $id === '') {
    $all = glob(BACKUPS . '/content-*.json') ?: [];
    rsort($all);
    $out = [];
    foreach ($all as $f) {
      $j = json_decode((string)file_get_contents($f), true);
      $out[] = ['name' => basename($f), 'time' => date('c', filemtime($f)), 'size' => filesize($f), 'works' => count($j['works'] ?? [])];
    }
    json_out(['current' => count(read_content()['works'] ?? []), 'backups' => $out]);
  }
  // indir: api/backups/current ya da api/backups/<ad>
  if ($method === 'GET') {
    $f = $id === 'current' ? CONTENT : $file($id);
    if (!$f || !is_file($f)) json_out(['error' => 'bulunamadı'], 404);
    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="janset-icerik-' . ($id === 'current' ? date('Ymd-His') : preg_replace('~^content-|\.json$~', '', $id)) . '.json"');
    header('Cache-Control: no-store');
    readfile($f); exit;
  }
  // geri yükle: önce şimdiki hâl yedeklenir (write_content), sonra seçilen kopya yazılır
  if ($method === 'POST' && $id !== '') {
    $f = $file($id);
    if (!$f || !is_file($f)) json_out(['error' => 'bulunamadı'], 404);
    $j = json_decode((string)file_get_contents($f), true);
    if (!is_array($j) || !isset($j['works'], $j['site'])) json_out(['error' => 'Yedek dosyası bozuk'], 400);
    write_content($j);
    json_out(['ok' => true, 'works' => count($j['works'])]);
  }
  json_out(['error' => 'desteklenmiyor'], 405);
}

// ---------- bağlantıdan doldur: { url } → başlık, açıklama, görsel, tarih, yayın adı, dil ----------
if ($col === 'meta' && $method === 'POST') {
  $url = trim((string)($body()['url'] ?? ''));
  if (!preg_match('~^https?://~i', $url)) json_out(['error' => 'Geçerli bir bağlantı girin'], 400);
  $r = fetch_url($url);
  if (!$r || $r['code'] >= 400) json_out(['error' => in_array($r['code'] ?? 0, [401, 403, 429, 503], true) ? 'Bu site otomatik okumaya izin vermiyor' : 'Sayfa açılamadı' . ($r ? ' (' . $r['code'] . ')' : '')], 502);
  $m = page_meta($r['body'], $r['url']);
  if (preg_match('~(?:youtube\.com/(?:watch\?v=|shorts/|embed/)|youtu\.be/)([\w-]{6,})~', $url, $y)) {
    $m['image'] = 'https://i.ytimg.com/vi/' . $y[1] . '/hqdefault.jpg';
    if ($m['site'] === 'YouTube' && preg_match('~"ownerChannelName"\s*:\s*"([^"]+)"~', $r['body'], $c)) $m['site'] = json_decode('"' . $c[1] . '"') ?: $m['site'];
  }
  if ($m['title'] === '' && $m['description'] === '') json_out(['error' => 'Sayfada bilgi bulunamadı (site erişimi engelliyor olabilir)'], 422);
  json_out($m + ['url' => $r['url']]);
}

// şifre değiştir: mevcut + yeni
if ($col === 'password' && $method === 'POST') {
  $b = $body(); $me = current_user();
  if (check_login($me, (string)($b['current'] ?? '')) === null) { usleep(800000); json_out(['error' => 'Mevcut şifre hatalı'], 400); }
  $new = (string)($b['new'] ?? '');
  if (mb_strlen($new) < 10) json_out(['error' => 'Yeni şifre en az 10 karakter olmalı'], 400);
  $all = users(); $i = find_user($all, $me); set_password($all[$i], $new); save_users($all);
  sign_in($me, true);
  json_out(['ok' => true]);
}

// görsel yükleme: { name, data(base64) } → uploads/
if ($col === 'upload' && $method === 'POST') {
  $b = $body();
  $buf = base64_decode((string)($b['data'] ?? ''), true);
  if ($buf === false || strlen($buf) > 12_000_000) json_out(['error' => 'Görsel okunamadı ya da çok büyük'], 400);
  $info = @getimagesizefromstring($buf);
  $ext = [IMAGETYPE_JPEG => '.jpg', IMAGETYPE_PNG => '.png', IMAGETYPE_WEBP => '.webp', IMAGETYPE_GIF => '.gif'][$info[2] ?? 0] ?? null;
  if (!$ext) json_out(['error' => 'Yalnızca JPG, PNG, WebP ya da GIF'], 400);
  $name = preg_replace('/\.[^.]+$/', '', (string)($b['name'] ?? 'gorsel'));
  $rel = 'uploads/' . date('Y-m-d') . '-' . substr(slugify($name), 0, 40) . '-' . base_convert((string)(int)(microtime(true) * 1000), 10, 36) . $ext;
  if (!is_dir(__DIR__ . '/uploads')) @mkdir(__DIR__ . '/uploads', 0755, true);
  if (file_put_contents(__DIR__ . '/' . $rel, $buf) === false) json_out(['error' => 'yazılamadı (izin?)'], 500);
  json_out(['path' => $rel], 201);
}

$d = read_content();
if (($col === 'site' || $col === 'home') && $method === 'PUT') {
  $d[$col] = $body(); write_content($d); json_out($d[$col]);
}

$NAMEKEY = ['works' => 'title', 'categories' => 'name', 'outlets' => 'name', 'experience' => 'role'];
if (!isset($NAMEKEY[$col])) json_out(['error' => 'bilinmeyen koleksiyon'], 404);
$list = $d[$col] ?? [];
$slugged = in_array($col, ['works', 'categories'], true);

if ($method === 'POST') {
  $it = $body();
  $it['id'] = $it['id'] ?? (substr($col, 0, 2) . '-' . base_convert((string)(int)(microtime(true) * 1000), 10, 36));
  if ($slugged) $it['slug'] = unique_slug($list, (string)($it['slug'] ?? $it[$NAMEKEY[$col]] ?? ''), $it['id']);
  $list[] = $it; $d[$col] = $list; write_content($d); json_out($it, 201);
}
if ($method === 'PUT' && $id !== '') {
  foreach ($list as $i => $it) if (($it['id'] ?? '') === $id) {
    $new = array_merge($it, $body(), ['id' => $id]);
    if ($slugged) $new['slug'] = unique_slug($list, (string)($new['slug'] ?? $new[$NAMEKEY[$col]] ?? ''), $id);
    $list[$i] = $new; $d[$col] = $list; write_content($d); json_out($new);
  }
  json_out(['error' => 'bulunamadı'], 404);
}
if ($method === 'PUT' && $id === '') { // sıralama: [id, id, ...]
  $order = $body(); $byId = [];
  foreach ($list as $it) $byId[$it['id']] = $it;
  $out = [];
  foreach ($order as $oid) if (isset($byId[$oid])) { $out[] = $byId[$oid]; unset($byId[$oid]); }
  $d[$col] = array_merge($out, array_values($byId)); write_content($d); json_out($d[$col]);
}
if ($method === 'DELETE' && $id !== '') {
  foreach ($list as $i => $it) if (($it['id'] ?? '') === $id) {
    array_splice($list, $i, 1); $d[$col] = $list;
    if ($col === 'categories') foreach ($d['works'] as &$w) $w['categories'] = array_values(array_filter($w['categories'] ?? [], fn($c) => $c !== $id));
    write_content($d); json_out($it);
  }
  json_out(['error' => 'bulunamadı'], 404);
}
json_out(['error' => 'desteklenmiyor'], 405);
