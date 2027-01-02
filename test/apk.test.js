/* Checks the built dist/Kadanarangam.apk. It never builds and never writes anything.
 *   node test/apk.test.js            tools are looked for in %USERPROFILE%\android-build
 *   ANDROID_BUILD=D:\tools node test/apk.test.js   ...or somewhere else
 */
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), APK = path.join(ROOT, 'dist', 'Kadanarangam.apk'), WWW = path.join(ROOT, 'www');
const TOOLS = process.env.ANDROID_BUILD || path.join(os.homedir(), 'android-build');
let bad = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log('FAIL', m); } return !!c; };
const done = () => { console.log(bad ? `${bad} of ${checks} APK checks failed` : `apk: ok (${checks} checks)`); process.exit(bad ? 1 : 0); };
if (!ok(fs.existsSync(APK), 'dist/Kadanarangam.apk does not exist, run build.ps1')) done();

// ---- tools ----
const first = d => { try { return path.join(TOOLS, d, fs.readdirSync(path.join(TOOLS, d))[0]); } catch (e) { return path.join(TOOLS, d, 'missing'); } };
const bt = first('build-tools'), bin = path.join(first('jdk'), 'bin'), exe = process.platform === 'win32' ? '.exe' : '';
function run(file, args) {
  const r = spawnSync(file, args, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 20000 });
  if (r.error) { ok(false, `cannot run ${path.basename(file)}: ${r.error.code}`); return { code: -1, out: '' }; }
  return { code: r.status, out: r.stdout + r.stderr };
}

// ---- the zip, read by hand so that names are seen exactly as Android sees them ----
const apk = fs.readFileSync(APK), entries = [], byName = new Map();
{
  const end = apk.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')); let p = apk.readUInt32LE(end + 16);
  for (let i = apk.readUInt16LE(end + 10); i > 0; i--) {
    const nl = apk.readUInt16LE(p + 28), name = apk.toString('utf8', p + 46, p + 46 + nl), method = apk.readUInt16LE(p + 10), size = apk.readUInt32LE(p + 20), lo = apk.readUInt32LE(p + 42);
    const at = lo + 30 + apk.readUInt16LE(lo + 26) + apk.readUInt16LE(lo + 28), raw = apk.subarray(at, at + size);
    let data = raw; try { if (method) data = zlib.inflateRawSync(raw); } catch (x) { data = Buffer.alloc(0); ok(false, 'damaged entry ' + name); }
    const e = { name, method, at, data };
    ok(!byName.has(name), 'two entries are called ' + name);
    entries.push(e); byName.set(name, e);
    p += 46 + nl + apk.readUInt16LE(p + 30) + apk.readUInt16LE(p + 32);
  }
}
const data = n => byName.has(n) ? byName.get(n).data : Buffer.alloc(0);

// ---- signature ----
{
  const v = run(path.join(bin, 'java' + exe), ['-jar', path.join(bt, 'lib', 'apksigner.jar'), 'verify', '--verbose', '--print-certs', APK]);
  ok(v.code === 0 && /^Verifies/m.test(v.out), 'signature does not verify: ' + v.out.slice(0, 300));
  ok(/v2 scheme[^\n]*: true/.test(v.out), 'no v2 signature (Android 7 and 8 need it)');
  ok(/Number of signers: 1\b/.test(v.out), 'expected exactly one signer');
  const ks = path.join(ROOT, 'signing', 'kadanarangam.p12'), pw = path.join(ROOT, 'signing', 'password.txt');
  if (fs.existsSync(ks) && fs.existsSync(pw)) { // updates only install when the key stays the same
    const k = run(path.join(bin, 'keytool' + exe), ['-J-Duser.language=en', '-list', '-v', '-keystore', ks, '-storetype', 'PKCS12', '-storepass:file', pw]);
    const want = (/SHA256: ([0-9A-F:]+)/.exec(k.out) || [, ''])[1].replace(/:/g, '').toLowerCase(), got = (/certificate SHA-256 digest: (\w+)/.exec(v.out) || [])[1];
    ok(want && want === got, 'the APK is not signed with signing/kadanarangam.p12');
    const secret = fs.readFileSync(pw), key = fs.readFileSync(ks);
    ok(!entries.some(e => e.data.includes(secret)) && !apk.includes(secret), 'the signing password is inside the APK');
    ok(!entries.some(e => e.data.includes(key.subarray(0, 256))), 'the signing key is inside the APK');
  }
}

// ---- manifest ----
{
  const m = run(path.join(bt, 'aapt2' + exe), ['dump', 'xmltree', '--file', 'AndroidManifest.xml', APK]).out, b = run(path.join(bt, 'aapt2' + exe), ['dump', 'badging', APK]).out;
  const attr = (name, v) => new RegExp(':' + name + '\\(0x[0-9a-f]+\\)=' + v).test(m);
  ok(/E: manifest/.test(m), 'cannot read the manifest');
  ok(!/permission/i.test(m) && !/permission/i.test(b), 'the manifest mentions a permission: ' + (m.match(/.*permission.*/i) || b.match(/.*permission.*/i) || [''])[0].trim());
  ok(attr('minSdkVersion', '24\\b'), 'minSdkVersion is not 24');
  ok(attr('targetSdkVersion', '35\\b'), 'targetSdkVersion is not 35');
  ok(/^package: name='app\.kadanarangam\.chess' versionCode='[1-9]\d*'/m.test(b), 'package name or versionCode');
  const rel = /^var RELEASE = \{ version: '([0-9.]+)', date: '\d{4}-\d\d-\d\d' \};$/m.exec(data('assets/www/js/version.js').toString()) || [];
  ok(rel[1] && b.includes(`versionName='${rel[1]}'`), 'the version shown in the game is not the version of the APK');
  ok(/^launchable-activity: name='app\.kadanarangam\.chess\.MainActivity'/m.test(b), 'no launcher activity');
  ok(/^application-label:'Kadanarangam'/m.test(b), 'app name');
  ok((m.match(/E: activity /g) || []).length === 1 && !/E: (service|receiver|provider|activity-alias|uses-library|queries)\b/.test(m), 'unexpected component in the manifest');
  ok(attr('exported', 'true'), 'launcher activity must be exported (Android 12+ refuses to install otherwise)');
  ok(!attr('debuggable', 'true') && !attr('testOnly', 'true'), 'debuggable or testOnly build');
  ok(attr('usesCleartextTraffic', 'false'), 'usesCleartextTraffic is not false');
  ok(attr('enableOnBackInvokedCallback', 'false'), 'enableOnBackInvokedCallback must stay false while the app uses onBackPressed');
  ok(/MetricsOptOut"[\s\S]{0,120}?:value\(0x[0-9a-f]+\)=true/.test(m), 'WebView metrics are not switched off');
  ok(/EnableSafeBrowsing"[\s\S]{0,120}?:value\(0x[0-9a-f]+\)=false/.test(m), 'WebView Safe Browsing look-ups are not switched off');
}

// ---- icons ----
for (const [d, px] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
  const f = data(`res/mipmap-${d}-v4/ic_launcher.png`);
  if (ok(f.length > 24 && f.toString('latin1', 1, 4) === 'PNG', 'no icon for ' + d)) ok(f.readUInt32BE(16) === px && f.readUInt32BE(20) === px, `${d} icon is ${f.readUInt32BE(16)} px, expected ${px}`);
}
ok(byName.has('res/mipmap-anydpi-v26/ic_launcher.xml') && byName.has('res/mipmap-xxxhdpi-v4/ic_foreground.png'), 'no adaptive icon');

// ---- files ----
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]);
const www = walk(WWW).map(f => ({ file: f, name: 'assets/www/' + path.relative(WWW, f).split(path.sep).join('/') }));
{
  for (const f of www) if (ok(byName.has(f.name), 'missing from the APK: ' + f.name)) ok(data(f.name).equals(fs.readFileSync(f.file)), f.name + ' differs from www, rebuild the APK');
  const want = new Set(www.map(f => f.name));
  for (const e of entries) {
    ok(!e.name.includes('\\'), 'backslash in a file name, Android cannot open it: ' + e.name);
    if (e.name.startsWith('assets/') && !e.name.endsWith('/')) ok(want.has(e.name), 'not in www: ' + e.name);
    ok(/^(AndroidManifest\.xml|classes\.dex|resources\.arsc|assets\/.*|res\/.*|META-INF\/(MANIFEST\.MF|GAME\.(SF|RSA)))$/.test(e.name), 'unexpected file: ' + e.name);
    ok(!/^lib\/|\.(so|jar|apk|dex|aar|p12|jks|keystore)$/i.test(e.name.replace(/^classes\.dex$/, '')), 'native code, hidden code or a key: ' + e.name);
    ok(!/[A-Z]:\\Users|OneDrive/i.test(e.data.toString('latin1')), 'a path from the build PC is inside ' + e.name);
  }
}

// ---- nothing in the page can load from, or send to, the outside ----
// Two ways out are wanted, both after a grown-up has answered a sum: the author's page from the ribbon, and the game's website
// from the monthly message. The page cannot name the website: that address is only in the dex.
const WAY_OUT = "grownUp(function () {\n        try { if (window.Native && Native.author) Native.author(); else window.open('https://www.' + AUTHOR.page + '/', '_blank', 'noopener'); } catch (e) { /* no browser */ }";
const WEBSITE = "grownUp(function () { try { Native.website(); } catch (e) { /* no browser */ } }, 'This opens the game\\'s website, outside the game.');";
for (const f of www) {
  if (f.name.endsWith('/OFL.txt')) continue; // the font licence is plain text that nothing opens
  const s = fs.readFileSync(f.file, 'utf8').replace(/data:font\/ttf;base64,[A-Za-z0-9+/=]+/g, 'data:font').replace(/http:\/\/www\.w3\.org\/(2000\/svg|1999\/xhtml|1999\/xlink)/g, 'xmlns').replace(/\r\n/g, '\n').replace(WAY_OUT, '');
  if (f.name.endsWith('/app.js')) ok(fs.readFileSync(f.file, 'utf8').replace(/\r\n/g, '\n').split(WAY_OUT).length === 2 && s.includes("page: 'linkedin.com/in/shivtumma' }"), 'the author link is not behind the grown-up question, or points elsewhere');
  if (f.name.endsWith('/app.js')) ok(s.split('Native.website').length === 2 && s.includes(WEBSITE), 'the website link is not behind the grown-up question');
  for (const [re, what] of [[/\b(https?|wss?|ftp|intent|market|mailto|tel|sms):(\/\/|[a-z0-9+])/i, 'address'], [/["'`(=]\s*\/\/[a-z0-9-]+(\.[a-z0-9-]+)+/i, 'address without a scheme'],
    [/\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection|WebTransport|importScripts|serviceWorker)\b|\bfetch\s*\(|\bimport\s*\(/, 'network call'],
    [/window\.open|location\s*(=[^=]|\.(href|assign|replace))|<\s*(a|iframe|form|embed|object)\b|navigator\.(share|clipboard|geolocation|mediaDevices)|OFL\.txt["']/i, 'way out of the page'], [/\beval\s*\(|new\s+Function\b/, 'code made from text']]) {
    const hit = re.exec(s); ok(!hit, `${what} in ${f.name}: ${hit && s.slice(Math.max(0, hit.index - 20), hit.index + 60).replace(/\s+/g, ' ')}`);
  }
}
{
  const csp = (/Content-Security-Policy" content="([^"]+)"/.exec(data('assets/www/index.html').toString()) || [, ''])[1];
  ok(/default-src 'none'/.test(csp) && /connect-src 'none'/.test(csp) && /form-action 'none'/.test(csp), 'the page policy no longer blocks everything by default');
  ok(!/https?:|wss?:|\*/.test(csp), 'the page policy allows an outside address');
}

// ---- the dex: only our own classes, no network classes, no addresses but the author's and the website's ----
{
  const x = data('classes.dex');
  if (ok(x.toString('latin1', 0, 3) === 'dex', 'no classes.dex')) {
    const u = o => x.readUInt32LE(o), str = i => { let p = u(u(0x3c) + 4 * i); while (x[p++] & 128); return x.toString('utf8', p, x.indexOf(0, p)); };
    const all = n => [...Array(n).keys()], strings = all(u(0x38)).map(str), type = i => str(u(u(0x44) + 4 * i));
    const types = all(u(0x40)).map(type).map(t => t.replace(/^\[+/, '')).filter(t => t[0] === 'L'), defs = all(u(0x60)).map(i => type(u(u(0x64) + 32 * i)));
    ok(defs.length > 0 && defs.every(t => t.startsWith('Lapp/kadanarangam/chess/')), 'code that is not ours: ' + defs.filter(t => !t.startsWith('Lapp/kadanarangam/chess/')));
    const odd = types.filter(t => !/^L(app\/kadanarangam\/chess|android|java|dalvik\/annotation)\//.test(t)); ok(!odd.length, 'classes from elsewhere: ' + odd);
    const net = types.filter(t => t !== 'Landroid/net/Uri;' && t !== 'Landroid/content/Intent;' && /^L(java\/net|javax\/net|android\/net|dalvik\/system|android\/content\/Intent|android\/accounts|android\/telephony|android\/location)\b/.test(t)); ok(!net.length, 'classes this app should not need: ' + net);
    const url = strings.filter(s => /:\/\/|^\/\/|www\.|\.(com|net|org|io)\b/i.test(s) && s !== 'file:///android_asset/www/index.html' && s !== 'https://www.linkedin.com/in/shivtumma/' && s !== 'https://shiv-kt.github.io/Chess_Kadanarangam/'); ok(!url.length, 'addresses in the dex: ' + url);
    ok(strings.includes('file:///android_asset/www/index.html'), 'the start page is not the bundled one');
  }
}

// ---- alignment (Android 11+ refuses an APK whose resources.arsc is packed or misaligned) ----
{
  const z = run(path.join(bt, 'zipalign' + exe), ['-c', '-p', '4', APK]); ok(z.code === 0, 'zipalign: ' + z.out.slice(0, 200));
  const r = byName.get('resources.arsc'); ok(r && r.method === 0 && r.at % 4 === 0, 'resources.arsc must be stored and aligned to 4 bytes');
}
done();
