// watch-link.js: 만든 사람만 쓰는 모니터링 링크를 새로 만든다. 사용법: node tools/watch-link.js <링크를 적을 파일>
// 링크는 그 파일에만 적고 화면에는 보이지 않는다. 저장소에는 되돌릴 수 없게 바꾼 값(server/watch-lock.js)만 남는다
// 다시 실행하고 배포하면 전에 쓰던 링크는 열리지 않는다
const crypto = require('node:crypto'), fs = require('fs'), path = require('path');
const file = process.argv[2], root = path.resolve(__dirname, '..');
if (!file) { console.error('링크를 적을 파일을 정해 주세요. 저장소 밖에 있어야 합니다'); process.exit(1); }
if (!path.relative(root, path.resolve(file)).startsWith('..')) { console.error('저장소 안에는 링크를 적을 수 없습니다'); process.exit(1); }
const key = crypto.randomBytes(24).toString('base64url');
fs.writeFileSync(file, `https://meal-ticket-opal.vercel.app/watch/#${key}\n`, { mode: 0o600 });
fs.chmodSync(file, 0o600);
fs.writeFileSync(path.join(root, 'server/watch-lock.js'), `// 모니터링 링크에 든 열쇠를 되돌릴 수 없게 바꾼 값. node tools/watch-link.js가 만든다\nmodule.exports = '${crypto.createHash('sha256').update(key).digest('hex')}';\n`);
console.log('새 링크를 적었습니다. 배포해야 열립니다:', path.basename(file));
