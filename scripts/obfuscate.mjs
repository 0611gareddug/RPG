// 빌드된 dist/assets/*.js 를 난독화한다. 원본은 src/ 에 그대로 남는다.
import fs from 'node:fs';
import path from 'node:path';
import JavaScriptObfuscator from 'javascript-obfuscator';

const dir = path.resolve('dist/assets');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
for (const f of files) {
  const p = path.join(dir, f);
  const code = fs.readFileSync(p, 'utf8');
  const out = JavaScriptObfuscator.obfuscate(code, {
    compact: true,
    controlFlowFlattening: false, // 성능 유지를 위해 끔 (게임 루프가 느려지지 않도록)
    deadCodeInjection: false,
    identifierNamesGenerator: 'hexadecimal',
    renameGlobals: false,
    selfDefending: false,
    stringArray: true,
    stringArrayEncoding: ['base64'],
    stringArrayThreshold: 0.6,
    stringArrayRotate: true,
    stringArrayShuffle: true,
    splitStrings: false,
    transformObjectKeys: false,
    unicodeEscapeSequence: false,
    target: 'browser',
  });
  fs.writeFileSync(p, out.getObfuscatedCode());
  console.log('obfuscated', f, (fs.statSync(p).size / 1024).toFixed(0) + 'KB');
}
