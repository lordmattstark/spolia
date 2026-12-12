// Vérifie la syntaxe de tous les fichiers JavaScript du projet (utilisé par la CI).
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const racine = path.join(__dirname, '..');
const fichiers = [];
(function parcourir(d) {
  for (const n of fs.readdirSync(d)) {
    if (['node_modules', 'dist', '.git'].includes(n)) continue;
    const p = path.join(d, n);
    if (fs.statSync(p).isDirectory()) parcourir(p);
    else if (n.endsWith('.js')) fichiers.push(p);
  }
})(racine);
for (const f of fichiers) execFileSync(process.execPath, ['--check', f], { stdio: 'inherit' });
console.log(fichiers.length + ' fichiers JavaScript OK');
