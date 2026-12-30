// build.js: src의 조각을 합쳐 app/index.html 한 파일로 만든다
const fs = require('fs');
const path = require('path');
const read = n => { const f = path.join(__dirname, 'src', n); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') + '\n' : ''; };
const CSS = ['base', 'reco', 'report', 'store', 'map', 'wide'].map(n => read(n + '.css')).join('');
const JS = ['data', 'roads', 'rules', 'names', 'state', 'food', 'ui', 'share', 'find', 'ask', 'reco', 'report', 'store', 'map', 'wide', 'main'].map(n => read(n + '.js')).join('');
fs.mkdirSync(path.join(__dirname, 'app'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'app', 'index.html'), read('shell.html').replace('/*CSS*/', () => CSS).replace('/*JS*/', () => JS));
console.log('app/index.html을 만들었습니다');
