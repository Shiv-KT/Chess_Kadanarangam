// Runs every *.test.js, a few at a time, and sums up.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')), queue = files.slice(); let bad = 0;
const one = f => new Promise(r => { const t = Date.now(), p = spawn(process.execPath, [path.join(__dirname, f)]); let out = '';
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', c => { if (c) bad++; console.log(`${c ? 'FAIL' : 'ok  '} ${f} (${Math.round((Date.now() - t) / 1000)} s)  ${c ? '\n' + out : out.trim().split('\n').pop()}`); r(); }); });
(async () => { await Promise.all([1, 2, 3].map(async () => { while (queue.length) await one(queue.shift()); })); console.log(bad ? bad + ' of ' + files.length + ' test files failed' : 'all ' + files.length + ' test files passed'); process.exit(bad ? 1 : 0); })();
