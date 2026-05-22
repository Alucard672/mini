const fs = require('fs');
const path = require('path');

const files = [
  'cloudfunctions/shared/mock-data.js',
  'mini-program/app.js',
  'admin-web/app.js'
];

const missing = files.filter((file) => !fs.existsSync(path.join(__dirname, '..', file)));

if (missing.length) {
  console.error('Missing files:\n' + missing.join('\n'));
  process.exit(1);
}

console.log('Project skeleton looks complete.');
