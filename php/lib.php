<?php
// Ortak: veri dosyası, kilitli yazma, yedek, oturum. Hostingde site klasörünün kökünde durur.
declare(strict_types=1);

const DATA_DIR = __DIR__ . '/data';
const CONTENT = DATA_DIR . '/content.json';
const BACKUPS = DATA_DIR . '/backups';
const CACHE = DATA_DIR . '/img-cache';

function cfg(): array {
  static $c = null;
  if ($c === null) $c = is_file(DATA_DIR . '/config.php') ? (require DATA_DIR . '/config.php') : [];
  return $c;
}

function json_out($data, int $code = 200): void {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}

function read_content(): array {
  $raw = @file_get_contents(CONTENT);
  if ($raw === false) json_out(['error' => 'content.json bulunamadı'], 500);
  return json_decode($raw, true) ?? [];
}

function write_content(array $d): void {
  if (!is_dir(BACKUPS)) @mkdir(BACKUPS, 0755, true);
  @copy(CONTENT, BACKUPS . '/content-' . date('Ymd-His') . '-' . substr(bin2hex(random_bytes(3)), 0, 6) . '.json');
  $all = glob(BACKUPS . '/content-*.json') ?: [];
  sort($all);
  foreach (array_slice($all, 0, max(0, count($all) - 40)) as $f) @unlink($f);
  $tmp = CONTENT . '.tmp';
  $fh = fopen($tmp, 'w');
  if (!$fh || !flock($fh, LOCK_EX)) json_out(['error' => 'yazılamadı'], 500);
  fwrite($fh, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
  fflush($fh); flock($fh, LOCK_UN); fclose($fh);
  if (!@rename($tmp, CONTENT)) json_out(['error' => 'yazılamadı (izin?)'], 500);
}

function base_path(): string {
  $b = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
  return $b . '/';
}

// ---------- kullanıcılar: data/users.json [{username, email, salt, iter, hash, reset_hash?, reset_exp?}] ----------
const USERS = DATA_DIR . '/users.json';
function users(): array { return json_decode((string)@file_get_contents(USERS), true) ?: []; }
function save_users(array $u): void {
  if (file_put_contents(USERS . '.tmp', json_encode(array_values($u), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX) === false || !rename(USERS . '.tmp', USERS))
    json_out(['error' => 'kullanıcılar kaydedilemedi'], 500);
}
function find_user(array $all, string $who): ?int {
  $who = mb_strtolower(trim($who));
  foreach ($all as $i => $u) if ($who !== '' && ($who === mb_strtolower($u['username']) || $who === mb_strtolower($u['email'] ?? ''))) return $i;
  return null;
}
function hash_pw(string $pw, string $salt, int $iter): string { return hash_pbkdf2('sha256', $pw, $salt, $iter, 64); }
function set_password(array &$u, string $pw): void {
  $u['salt'] = bin2hex(random_bytes(16)); $u['iter'] = 210000; $u['hash'] = hash_pw($pw, $u['salt'], $u['iter']);
  unset($u['reset_hash'], $u['reset_exp']);
}
function random_password(): string {
  $abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  $s = ''; for ($i = 0; $i < 16; $i++) $s .= $abc[random_int(0, strlen($abc) - 1)];
  return implode('-', str_split($s, 4)); // ör. aB3d-Kx9m-...
}
function check_login(string $who, string $pw): ?string {
  $all = users(); $i = find_user($all, $who);
  if ($i === null || empty($all[$i]['hash'])) { hash_pw($pw, 'x', 210000); return null; } // süre farkından kullanıcı adı anlaşılmasın
  $u = $all[$i];
  return hash_equals($u['hash'], hash_pw($pw, $u['salt'], (int)$u['iter'])) ? $u['username'] : null;
}

// ---------- oturum: imzalı çerez (PHP oturumu değil; paylaşımlı hostingde oturum dosyaları erken silinebiliyor) ----------
// çerez: süre.kullanıcı.rastgele.imza — imzaya şifrenin özeti de girer, şifre değişince eski oturumlar düşer
const COOKIE = 'ja_admin';
function secret(): string { $c = cfg(); return (string)($c['secret'] ?? ''); }
function set_cookie(string $v, int $exp): void {
  setcookie(COOKIE, $v, ['expires' => $exp, 'path' => base_path(), 'httponly' => true, 'samesite' => 'Strict',
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off']);
}
function cookie_mac(string $payload, string $user): string {
  $all = users(); $i = find_user($all, $user);
  return hash_hmac('sha256', $payload . '|' . ($i === null ? '' : $all[$i]['hash']), secret());
}
function sign_in(string $user, bool $remember): void {
  $exp = time() + ($remember ? 60 * 86400 : 12 * 3600);
  $payload = $exp . '.' . bin2hex($user) . '.' . bin2hex(random_bytes(8));
  set_cookie($payload . '.' . cookie_mac($payload, $user), $remember ? $exp : 0);
}
function sign_out(): void { set_cookie('', time() - 3600); }
function current_user(): ?string {
  $v = (string)($_COOKIE[COOKIE] ?? '');
  if (secret() === '' || substr_count($v, '.') !== 3) return null;
  [$exp, $uhex, $nonce, $mac] = explode('.', $v);
  $user = (string)@hex2bin($uhex);
  if ((int)$exp <= time() || $user === '') return null;
  return hash_equals(cookie_mac("$exp.$uhex.$nonce", $user), $mac) ? $user : null;
}
function is_admin(): bool { return current_user() !== null; }

// ---------- e-posta ----------
function site_url(): string {
  $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
  return ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . base_path();
}
// Gönderim: config'te mail_pass varsa SMTP (587, STARTTLS, kimlik doğrulamalı), yoksa PHP mail()
function send_mail(string $to, string $subject, string $body): bool {
  $c = cfg();
  $from = (string)($c['mail_from'] ?? 'jansetat@jansetatacan.com');
  $msg = "From: =?UTF-8?B?" . base64_encode('Janset Atacan · site') . "?= <$from>\r\nTo: <$to>\r\nSubject: =?UTF-8?B?" . base64_encode($subject) . "?=\r\n"
    . "Date: " . date('r') . "\r\nMessage-ID: <" . bin2hex(random_bytes(12)) . '@' . substr(strrchr($from, '@'), 1) . ">\r\n"
    . "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
    . chunk_split(base64_encode($body));
  if (empty($c['mail_pass'])) {
    [$h, $b] = explode("\r\n\r\n", $msg, 2);
    $h = preg_replace('/^(To|Subject):.*\r\n/m', '', $h);
    return @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $b, $h, "-f$from");
  }
  return smtp_send((string)($c['mail_host'] ?? 'localhost'), (int)($c['mail_port'] ?? 587), (string)($c['mail_user'] ?? $from), (string)$c['mail_pass'], $from, $to, $msg);
}
function smtp_send(string $host, int $port, string $user, string $pass, string $from, string $to, string $msg): bool {
  $log = function (string $m) { @file_put_contents(DATA_DIR . '/mail.log', date('c') . " $m\n", FILE_APPEND | LOCK_EX); };
  $local = in_array($host, ['localhost', '127.0.0.1'], true) || str_ends_with($host, 'jansetatacan.com'); // aynı sunucu: sertifika adı tutmayabilir
  $ctx = stream_context_create(['ssl' => $local ? ['verify_peer' => false, 'verify_peer_name' => false] : ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $host]]);
  $s = @stream_socket_client(($port === 465 ? 'ssl://' : 'tcp://') . "$host:$port", $en, $es, 15, STREAM_CLIENT_CONNECT, $ctx);
  if (!$s) { $log("bağlantı yok: $es"); return false; }
  stream_set_timeout($s, 20);
  $rd = function () use ($s) { $o = ''; while (($l = fgets($s)) !== false) { $o .= $l; if (!isset($l[3]) || $l[3] === ' ') break; } return $o; };
  $ok = function (string $cmd, string $want) use ($s, $rd, $log) {
    if ($cmd !== '') fwrite($s, $cmd . "\r\n");
    $r = $rd();
    if (strncmp($r, $want, strlen($want)) !== 0) { $log('SMTP ' . (str_starts_with($cmd, 'AUTH') || strlen($cmd) > 60 ? '[gizli]' : $cmd) . ' → ' . trim($r)); return false; }
    return true;
  };
  $ehlo = 'EHLO ' . substr(strrchr($from, '@'), 1);
  $good = $ok('', '220') && $ok($ehlo, '250');
  if ($good && $port !== 465) $good = $ok('STARTTLS', '220') && stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLS_CLIENT) && $ok($ehlo, '250');
  $good = $good && $ok('AUTH LOGIN', '334') && $ok(base64_encode($user), '334') && $ok(base64_encode($pass), '235')
    && $ok("MAIL FROM:<$from>", '250') && $ok("RCPT TO:<$to>", '25') && $ok('DATA', '354')
    && $ok(preg_replace('/^\./m', '..', $msg) . "\r\n.", '250');
  @fwrite($s, "QUIT\r\n"); fclose($s);
  if ($good) $log("gönderildi → $to");
  return $good;
}
function mail_password(array $u, string $pw, string $why): bool {
  return send_mail($u['email'], 'Site yönetimi · giriş bilgileri',
    "Merhaba,\n\n$why\n\nAdres: " . site_url() . "admin\nKullanıcı adı: {$u['username']}\nŞifre: $pw\n\nGirdikten sonra sağ üstteki \"Şifre\" düğmesinden kendi şifrenizi belirleyebilirsiniz.\n");
}

// kaba kuvvete karşı: aynı IP'den 15 dakikada 8 hatalı deneme → 15 dakika kilit
function attempts_file(): string { return DATA_DIR . '/attempts.json'; }
function login_locked(string $k = 'login'): bool {
  $ip = $k . ':' . ($_SERVER['REMOTE_ADDR'] ?? '?');
  $a = json_decode((string)@file_get_contents(attempts_file()), true) ?: [];
  $mine = array_filter($a[$ip] ?? [], fn($t) => $t > time() - 900);
  return count($mine) >= 8;
}
function login_failed(string $k = 'login'): void {
  $ip = $k . ':' . ($_SERVER['REMOTE_ADDR'] ?? '?');
  $a = json_decode((string)@file_get_contents(attempts_file()), true) ?: [];
  foreach ($a as $k => $ts) { $a[$k] = array_values(array_filter($ts, fn($t) => $t > time() - 900)); if (!$a[$k]) unset($a[$k]); }
  $a[$ip][] = time();
  @file_put_contents(attempts_file(), json_encode($a), LOCK_EX);
}

function slugify(string $s): string {
  $s = mb_strtolower($s, 'UTF-8');
  $s = strtr($s, ['ı' => 'i', 'ğ' => 'g', 'ü' => 'u', 'ş' => 's', 'ö' => 'o', 'ç' => 'c', 'â' => 'a', 'î' => 'i', 'û' => 'u']);
  if (function_exists('iconv')) $s = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s) ?: $s;
  $s = trim(preg_replace('/[^a-z0-9]+/', '-', $s), '-');
  if (strlen($s) > 72) { $s = substr($s, 0, 72); $p = strrpos($s, '-'); if ($p) $s = substr($s, 0, $p); }
  return $s ?: 'item';
}

function unique_slug(array $list, string $base, string $self): string {
  $s = slugify($base); $n = 2; $b = $s;
  $taken = fn($x) => (bool)array_filter($list, fn($i) => ($i['slug'] ?? '') === $x && ($i['id'] ?? '') !== $self);
  while ($taken($s)) $s = $b . '-' . $n++;
  return $s;
}

// ---------- dış sayfa çekme (admin "bağlantıdan doldur") ----------
// Yalnızca http(s) ve herkese açık IP'ler; yönlendirmeler tek tek kontrol edilir (iç ağa istek atılamasın).
function public_host(string $host): bool {
  $ips = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);
  if (!$ips) return false;
  foreach ($ips as $ip) if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return false;
  return true;
}
function fetch_url(string $url, int $max = 3_000_000): ?array {
  for ($hop = 0; $hop < 5; $hop++) {
    $p = parse_url($url);
    if (!$p || !in_array(strtolower($p['scheme'] ?? ''), ['http', 'https'], true) || empty($p['host']) || !public_host($p['host'])) return null;
    $ctx = stream_context_create(['http' => ['timeout' => 15, 'follow_location' => 0, 'ignore_errors' => true,
      'header' => "User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36\r\nAccept: text/html,application/xhtml+xml,*/*\r\nAccept-Language: tr,en;q=0.8\r\n"]]);
    $body = @file_get_contents($url, false, $ctx, 0, $max);
    $hdr = $http_response_header ?? [];
    $code = preg_match('~^HTTP/\S+\s+(\d+)~', $hdr[0] ?? '', $m) ? (int)$m[1] : 0;
    if ($code >= 300 && $code < 400) {
      $loc = '';
      foreach ($hdr as $h) if (stripos($h, 'Location:') === 0) $loc = trim(substr($h, 9));
      if ($loc === '') return null;
      if (!preg_match('~^https?://~i', $loc)) $loc = ($p['scheme'] . '://' . $p['host']) . ($loc[0] === '/' ? $loc : '/' . $loc);
      $url = $loc; continue;
    }
    return $body === false ? null : ['code' => $code, 'body' => $body, 'url' => $url];
  }
  return null;
}
// HTML'den başlık, açıklama, görsel, tarih, yayın adı, dil
function page_meta(string $html, string $url): array {
  $meta = [];
  if (preg_match_all('~<meta\b[^>]*>~i', $html, $tags)) foreach ($tags[0] as $t) {
    $attr = [];
    if (preg_match_all('~([\w:-]+)\s*=\s*("([^"]*)"|\'([^\']*)\')~', $t, $am, PREG_SET_ORDER))
      foreach ($am as $a) $attr[strtolower($a[1])] = $a[3] !== '' ? $a[3] : ($a[4] ?? '');
    $k = strtolower($attr['property'] ?? $attr['name'] ?? $attr['itemprop'] ?? '');
    if ($k !== '' && isset($attr['content']) && !isset($meta[$k])) $meta[$k] = html_entity_decode($attr['content'], ENT_QUOTES | ENT_HTML5, 'UTF-8');
  }
  $pick = function (array $keys) use ($meta) { foreach ($keys as $k) if (!empty($meta[$k])) return trim($meta[$k]); return ''; };
  $title = $pick(['og:title', 'twitter:title']);
  if ($title === '' && preg_match('~<title[^>]*>(.*?)</title>~is', $html, $m)) $title = trim(html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
  $date = $pick(['article:published_time', 'datepublished', 'uploaddate', 'date', 'pubdate', 'og:updated_time']);
  if ($date === '' && preg_match('~"datePublished"\s*:\s*"([^"]+)"~', $html, $m)) $date = $m[1];
  if ($date === '' && preg_match('~"uploadDate"\s*:\s*"([^"]+)"~', $html, $m)) $date = $m[1];
  $date = preg_match('~(\d{4}-\d{2}-\d{2})~', $date, $m) ? $m[1] : '';
  $img = $pick(['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']);
  if ($img !== '' && str_starts_with($img, '//')) $img = 'https:' . $img;
  elseif ($img !== '' && str_starts_with($img, '/')) { $p = parse_url($url); $img = $p['scheme'] . '://' . $p['host'] . $img; }
  // açıklama: bazı siteler og:description'a yalnızca site adını yazar; site adı/başlık olmayan en uzun adayı al
  $site = $pick(['og:site_name', 'application-name']);
  $desc = '';
  foreach (['og:description', 'twitter:description', 'description'] as $k) {
    $v = trim($meta[$k] ?? '');
    if ($v === '' || strcasecmp($v, $site) === 0 || strcasecmp($v, $title) === 0) continue;
    if (mb_strlen($v) > mb_strlen($desc)) $desc = $v;
  }
  $lang = preg_match('~<html[^>]*\blang=["\']?([a-z]{2})~i', $html, $m) ? strtolower($m[1]) : '';
  return [
    'title' => $title,
    'description' => $desc,
    'image' => $img,
    'date' => $date,
    'site' => $pick(['og:site_name', 'application-name']),
    'lang' => in_array($lang, ['tr', 'en'], true) ? $lang : '',
  ];
}

// ---------- paylaşım önizlemesi ----------
// Kapak görselinin tam adresi (sosyal ağlar göreli adres okumaz); kendi görsel vekilimizden 1200 px
function abs_img(string $u): string {
  if ($u === '') return '';
  if (str_starts_with($u, '/')) return preg_replace('~/$~', '', site_url()) . $u;
  return site_url() . 'img?u=' . rawurlencode($u) . '&w=1200' . (str_contains($u, 'ytimg.com') ? '&hd' : '');
}
function work_cover(array $w): string {
  return (string)($w['image'] ?? '') ?: ((($w['embed']['type'] ?? '') === 'youtube') ? 'https://i.ytimg.com/vi/' . $w['embed']['id'] . '/hqdefault.jpg' : '');
}
