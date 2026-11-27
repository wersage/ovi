// Makes a folder with the published site that needs no Node.js on the hosting: the built pages, the published
// projects as JSON files (what /api/projects and /api/projects/<slug> answer), the pictures they use and the
// .htaccess that ties them together. Run `ng build` first. Usage: node scripts/export-static.cjs [output folder]
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const out = path.resolve(process.argv.slice(2).find(arg => !arg.startsWith('--')) || path.join(root, '../concept-static'));
const built = path.join(root, 'dist/concept/browser');
const uploads = path.join(root, 'data/uploads');

if (!fs.existsSync(path.join(built, 'index.html'))) throw new Error('Run `ng build` first.');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(built, out, { recursive: true });

const published = JSON.parse(fs.readFileSync(path.join(root, 'data/portfolio.json'), 'utf8'))
  .projects.filter(project => project.published)
  .map(project => ({ id: project.id, ...project.published }));

const write = (file, value) => {
  fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
  fs.writeFileSync(path.join(out, file), JSON.stringify(value));
};
write('api/projects.json', published);
for (const project of published) write(`api/projects/${project.slug}.json`, project);

// Only the pictures the published projects use are copied.
const names = new Set(JSON.stringify(published).match(/[a-f0-9-]{36}\.(?:png|jpg|webp|svg)/g) || []);
fs.mkdirSync(path.join(out, 'media'), { recursive: true });
let missing = 0;
for (const name of names) {
  if (fs.existsSync(path.join(uploads, name))) fs.copyFileSync(path.join(uploads, name), path.join(out, 'media', name));
  else missing++;
}

fs.writeFileSync(
  path.join(out, '.htaccess'),
  `# api/projects is a folder: without this Apache redirects /api/projects to http://.../api/projects/ and the browser
# on https blocks it.
DirectorySlash Off

RewriteEngine On

# The editor stays on your computer: its addresses lead to the home page.
RewriteRule ^admin(/.*)?$ / [R=302,L]

# What the server answered, now ready files.
RewriteRule ^api/projects/?$ api/projects.json [L]
RewriteRule ^api/projects/([^/.]+)$ api/projects/$1.json [L]

# Every other address without a file is a page of the site.
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^ index.html [L]

AddType application/json .json
AddType font/woff2 .woff2
<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresByType image/png "access plus 1 year"
  ExpiresByType image/jpeg "access plus 1 year"
  ExpiresByType image/webp "access plus 1 year"
  ExpiresByType font/woff2 "access plus 1 year"
  ExpiresByType text/css "access plus 1 year"
  ExpiresByType text/javascript "access plus 1 year"
  ExpiresByType application/javascript "access plus 1 year"
  ExpiresByType application/json "access plus 0 seconds"
  ExpiresByType text/html "access plus 0 seconds"
</IfModule>
`
);

// --portable: for handing over as an archive. START.bat runs a tiny local server, so no hosting is needed.
if (process.argv.includes('--portable')) {
  fs.rmSync(path.join(out, '.htaccess'));
  fs.cpSync(path.join(__dirname, 'portable'), out, { recursive: true });
}

console.log(`Projects: ${published.length}, pictures: ${names.size}${missing ? `, missing: ${missing}` : ''}\n${out}`);
