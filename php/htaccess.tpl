# Janset Atacan · paylaşımlı hosting (Apache). deploy sırasında RewriteBase doldurulur.
Options -Indexes
DirectoryIndex index.html
AddDefaultCharset UTF-8

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase {{BASE}}
  RewriteRule ^api/?(.*)$ api.php?r=$1 [QSA,L]
  RewriteRule ^img$ img.php [QSA,L]
  RewriteRule ^admin/?$ admin.html [L]
  RewriteRule ^$ page.php?f=index [QSA,L]
  RewriteRule ^index\.html$ page.php?f=index [QSA,L]
  RewriteRule ^sitemap\.xml$ sitemap.php [L]
  RewriteRule ^work/?$ page.php?f=all [QSA,L]
  RewriteRule ^category/[^/]+/?$ page.php?f=all [QSA,L]
  RewriteRule ^work/([^/]+)/?$ page.php?f=work&slug=$1 [QSA,L]
</IfModule>

# yardımcı dosyalar doğrudan açılmasın
<FilesMatch "^(lib\.php|.*\.tpl|.*\.md)$">
  <IfModule mod_authz_core.c>
    Require all denied
  </IfModule>
  <IfModule !mod_authz_core.c>
    Order allow,deny
    Deny from all
  </IfModule>
</FilesMatch>

<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresByType text/css "access plus 1 hour"
  ExpiresByType application/javascript "access plus 1 hour"
  ExpiresByType text/javascript "access plus 1 hour"
</IfModule>
<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css application/javascript text/javascript application/json
</IfModule>
