# 대대손손 용사 (Daedae Hero)

용사가 쓰러지면 드워프들이 수레로 실어 가고, 그 자손이 가보와 저주·축복을 물려받아 마왕성에 다시 도전하는 2D 액션 로그라이크.

- 플레이(웹 빌드): https://widsg17-wq.github.io/daedae-hero/
- 조작: WASD/방향키 이동(마우스 누르고 있어도 이동), 공격은 자동, 선택은 클릭 또는 숫자키

## 개발
```bash
npm ci
npm run dev     # 개발 서버
npm test        # 단위 테스트
npm run build   # 타입 체크 + 빌드
npm run smoke   # 헤드리스 크롬 자동 플레이 + 스크린샷(.smoke/)
```
Phaser 3 + TypeScript + Vite. 에셋 출처는 [CREDITS.md](CREDITS.md).

## Godot 버전 (개발 중)
- 플레이: https://widsg17-wq.github.io/daedae-hero/godot/
- 열기: Godot 4.5.1에서 `godot/project.godot`
- 조작: WASD 이동 · 마우스 조준 · 좌/우클릭 스킬 · Space 기동기 · Q 무기 교체 · K 스킬 · I 장비 · ESC 설정
