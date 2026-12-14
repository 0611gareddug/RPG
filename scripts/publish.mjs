// 빌드 결과(dist)를 저장소 루트로 복사한다.
// GitHub Pages가 '브랜치에서 배포(main / root)'로 설정되어 있어도 바로 동작하게 하기 위함.
import fs from 'node:fs';
const rm = (p) => fs.rmSync(p, { recursive: true, force: true });
rm('assets'); rm('fonts');
fs.cpSync('dist/assets', 'assets', { recursive: true });
fs.cpSync('dist/fonts', 'fonts', { recursive: true });
fs.copyFileSync('dist/dev.html', 'index.html');
fs.writeFileSync('.nojekyll', '');
console.log('published to repo root: index.html, assets/, fonts/');
