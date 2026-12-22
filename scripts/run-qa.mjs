import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const SRC_DIR = path.join(ROOT_DIR, 'src');

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile() && /\.(ts|tsx|js|jsx|css|html)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

function checkForbiddenNativeInputs() {
  const rules = [
    { label: 'native <select>', regex: /<select\b/g },
    { label: 'native <input type="date">', regex: /type\s*=\s*["']date["']/g },
    { label: 'native <input type="color">', regex: /type\s*=\s*["']color["']/g },
  ];

  const files = walkFiles(SRC_DIR);
  const violations = [];

  for (const filePath of files) {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/);
    for (const rule of rules) {
      lines.forEach((line, idx) => {
        if (rule.regex.test(line)) {
          const rel = path.relative(ROOT_DIR, filePath);
          violations.push(`${rule.label} found at ${rel}:${idx + 1}`);
        }
        rule.regex.lastIndex = 0;
      });
    }
  }

  if (violations.length > 0) {
    console.error('❌ QA native input check failed:');
    for (const v of violations) console.error(`  - ${v}`);
    process.exit(1);
  }
  console.log('✅ Zero native <select>, type="date", and type="color" found in src/');
}

function runNpmStep(label, args) {
  console.log(`\n▶ ${label}`);
  const result = spawnSync('npm', args, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`❌ Step failed: ${label}`);
    process.exit(result.status ?? 1);
  }
}

checkForbiddenNativeInputs();
runNpmStep('npm run lint', ['run', 'lint']);
runNpmStep('npm test', ['test']);
runNpmStep('npm run build', ['run', 'build']);
console.log('\n✅ QA passed 100%!');
