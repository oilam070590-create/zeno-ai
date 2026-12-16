const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..'));
const GENERATED_DIR = path.join(DATA_DIR, 'generated');
const LEGACY_GENERATED_DIR = path.join(__dirname, '..', 'public', 'generated');

fs.mkdirSync(GENERATED_DIR, { recursive: true });

module.exports = { DATA_DIR, GENERATED_DIR, LEGACY_GENERATED_DIR };
