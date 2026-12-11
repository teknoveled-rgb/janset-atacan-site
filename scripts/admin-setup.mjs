// Admin kurulumu: sunucu ayarı (.hosting/config.php) ve kullanıcı listesi (.hosting/users.json).
// Şifreler burada üretilmez: sunucu her kullanıcıya rastgele bir şifre üretip e-postayla gönderir (npm run hosting -- --invite).
// Kullanım: node scripts/admin-setup.mjs janset:jansdesidero@gmail.com sosyalyabani:sosyalyabani@gmail.com
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const list = process.argv.slice(2).map(x => { const [username, email] = x.split(':'); return { username, email }; });
if (!list.length || list.some(u => !u.username || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(u.email || ''))) {
  console.error('Kullanım: node scripts/admin-setup.mjs <kullanıcı>:<e-posta> [<kullanıcı>:<e-posta> …]'); process.exit(1);
}
const dir = path.join(ROOT, '.hosting');
fs.mkdirSync(dir, { recursive: true });
const cfgFile = path.join(dir, 'config.php');
if (!fs.existsSync(cfgFile)) {
  const r = () => crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(cfgFile, `<?php\n// scripts/admin-setup.mjs · ${new Date().toISOString().slice(0, 10)}\nreturn [\n  'secret' => '${r()}',\n  'setup_key' => '${r()}',\n];\n`, { mode: 0o600 });
}
fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify(list, null, 2) + '\n', { mode: 0o600 });
console.log(`${list.length} kullanıcı → .hosting/users.json. Sunucuya: npm run hosting -- --config --users --invite`);
