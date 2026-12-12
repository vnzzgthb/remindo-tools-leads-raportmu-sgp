// Auto-backup script - jalankan sebelum edit file penting
// Usage: node backup.cjs [file1] [file2] ...
const { copyFileSync, mkdirSync, existsSync, readdirSync, statSync, unlinkSync } = require('fs');
const { join } = require('path');

const BACKUP_DIR = join(__dirname, 'backups');

function backup(file) {
  const src = join(__dirname, file);
  if (!existsSync(src)) {
    console.log(`SKIP (tidak ada): ${file}`);
    return;
  }
  mkdirSync(BACKUP_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const name = file.replace(/[\\/]/g, '__') + '.' + ts + '.bak';
  copyFileSync(src, join(BACKUP_DIR, name));
  console.log(`BACKUP OK: ${file} -> backups/${name}`);
}

// keep only last 20 backups per file
function prune() {
  if (!existsSync(BACKUP_DIR)) return;
  const groups = {};
  for (const f of readdirSync(BACKUP_DIR)) {
    const base = f.split('.202')[0]; // timestamp separator
    (groups[base] = groups[base] || []).push(f);
  }
  for (const [base, files] of Object.entries(groups)) {
    files.sort();
    while (files.length > 20) {
      const old = files.shift();
      unlinkSync(join(BACKUP_DIR, old));
      console.log(`PRUNED: ${old}`);
    }
  }
}

const files = process.argv.slice(2);
if (!files.length) {
  console.log('Usage: node backup.cjs <relative-file-path> [...]');
  console.log('Contoh: node backup.cjs public/index.html server.cjs');
} else {
  files.forEach(backup);
  prune();
}
