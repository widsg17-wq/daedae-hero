import Phaser from 'phaser';
import { SKILL_BY_ID } from '../data/skills';
import { BUFFS, PACT_DMG, legacySkillState, type Derived, type Run } from '../logic/lineage';
import { genKey } from '../data/genAssets';
import { skillIcon } from './genArt';
import { xpForNextLevel } from '../logic/stats';
import { activeRunMods } from '../logic/events';
import { state } from '../state';
import { COLORS, txt, W } from './ui';
import { drawTraitBar } from './traitBar';

export interface Hud {
  update(run: Run, d: Derived, extra?: string, o?: { shield?: number; gold?: number }): void;
  container: Phaser.GameObjects.Container;
}

/** 상단 HUD: 이름·레벨, HP바, 경험치바(수치), 금화/영혼, 스킬 아이콘, 이벤트 버프(남은 전투 수) */
export function drawHud(scene: Phaser.Scene, run: Run, d: Derived): Hud {
  const c = scene.add.container(0, 0).setScrollFactor(0).setDepth(1000);
  c.add(scene.add.rectangle(W / 2, 16, W, 32, 0x000000, 0.55));
  const name = txt(scene, 8, 4, '', 10).setOrigin(0, 0);
  const hpBg = scene.add.rectangle(8, 22, 140, 6, 0x3b1f2b).setOrigin(0, 0.5);
  const hp = scene.add.rectangle(8, 22, 140, 6, 0xff5370).setOrigin(0, 0.5);
  const hpTxt = txt(scene, 152, 22, '', 8).setOrigin(0, 0.5);
  // 경험치 바는 체력 바 바로 밑 (오너 2026-12-14)
  const xpBg = scene.add.rectangle(8, 28, 140, 3, 0x1a2b3a).setOrigin(0, 0.5);
  const xp = scene.add.rectangle(8, 28, 0, 3, 0x4fc3f7).setOrigin(0, 0.5);
  // 실드: 체력 바 위 얇은 푸른 바, 길이 = 실드/최대 체력 (체력의 절반이면 바의 절반) (오너 2026-12-14)
  const shieldBar = scene.add.rectangle(8, 17.5, 0, 2, 0x4fc3f7).setOrigin(0, 0.5).setVisible(false);
  const xpTxt = txt(scene, 200, 22, '', 8, COLORS.soul).setOrigin(0, 0.5);
  const buffs = scene.add.container(8, 54);
  // 금화·영혼: 생성 아이콘(gen:icon_gold/icon_soul) 있으면 글자 대신 아이콘 (오너 2026-12-14)
  const goldIc = scene.textures.exists(genKey('icon_gold')) ? scene.add.image(0, 10, genKey('icon_gold')).setDisplaySize(11, 11) : null;
  const soulIc = scene.textures.exists(genKey('icon_soul')) ? scene.add.image(0, 10, genKey('icon_soul')).setDisplaySize(11, 11) : null;
  const soulTxt = txt(scene, W - 8, 4, '', 10, COLORS.soul).setOrigin(1, 0);
  const res = txt(scene, W - 8, 4, '', 10, COLORS.gold).setOrigin(1, 0);
  const extraTxt = txt(scene, W / 2, 8, '', 12).setOrigin(0.5, 0);
  const skills = scene.add.container(W - 8, 22);
  c.add([name, hpBg, hp, hpTxt, xpBg, xp, xpTxt, shieldBar, res, soulTxt, extraTxt, skills, buffs, ...[goldIc, soulIc].filter((x): x is Phaser.GameObjects.Image => !!x)]);

  let lastSkillKey = '';
  let lastBuffKey = '';
  const update = (r: Run, dd: Derived, extra = '', o: { shield?: number; gold?: number } = {}) => {
    const h = r.hero;
    name.setText(`${h.name} (${h.generation}대) Lv.${h.level}`);
    hp.width = 140 * Phaser.Math.Clamp(h.hp / dd.maxHp, 0, 1);
    hpTxt.setText(`${Math.ceil(h.hp)}/${dd.maxHp}`);
    // 체력 30% 미만: HP바 깜빡임 (위험 경고)
    const low = h.hp > 0 && h.hp / dd.maxHp < 0.3;
    hp.setFillStyle(low && Math.floor(scene.time.now / 250) % 2 ? 0xffcdd2 : 0xff5370);
    const need = xpForNextLevel(h.level);
    xp.width = 140 * Phaser.Math.Clamp(h.xp / need, 0, 1);
    const sh = o.shield ?? 0;
    shieldBar.setVisible(sh > 0).width = 140 * Phaser.Math.Clamp(sh / dd.maxHp, 0, 1);
    xpTxt.setX(hpTxt.x + hpTxt.width + 10).setText(`경험치 ${Math.floor(h.xp)}/${need}${sh > 0 ? `   실드 ${Math.ceil(sh)}` : ''}`);
    // 이벤트 버프/약화 (남은 전투 수)
    const bl = (h.buffs ?? []).filter((b) => BUFFS[b.id]);
    const mods = activeRunMods(r);
    const bkey = bl.map((b) => `${b.id}:${b.battles}`).join(',') + (h.fairy ? ',fairy' : '') + (h.pact ? ',pact' : '') + mods.map((m) => `,${m.key}:${m.value}`).join('') + `,banner:${state.legacy.bannerGold ?? 0}`;
    if (bkey !== lastBuffKey) {
      lastBuffKey = bkey;
      buffs.removeAll(true);
      let x = 0;
      for (const b of bl) {
        const def = BUFFS[b.id];
        const label = txt(scene, 0, 0, `${def.name} ${b.battles}전`, 8, def.good ? '#b9f6ca' : '#ff8a80').setOrigin(0, 0.5);
        const gk = genKey(`icon_buff_${b.id}`);
        const icon = scene.textures.exists(gk) ? scene.add.image(x + 6, 0, gk).setDisplaySize(10, 10) : null;
        const lx = x + (icon ? 13 : 4);
        const w = lx - x + label.width + 4;
        const bg = scene.add.rectangle(x, 0, w, 13, def.good ? 0x14301f : 0x3a1420, 0.9).setOrigin(0, 0.5).setStrokeStyle(1, def.good ? 0x3fae6a : 0xb23a48);
        label.setX(lx);
        buffs.add(icon ? [bg, icon, label] : [bg, label]);
        x += w + 4;
      }
      // 이번 판 효과 (요정의 병·영혼 등불·마력 공명·가보 보호·상점 할인) — 금색 칸
      const perks = [...(h.fairy ? ['요정의 병'] : []), ...(h.pact ? [`악마의 계약 피해 +${Math.round((PACT_DMG - 1) * 100)}%`] : []), ...(state.legacy.bannerGold ? [`가문 깃발 금화 ${state.legacy.bannerGold}`] : []), ...mods.map((m) => (m.key === 'shopDiscount' ? `상점 −${Math.round(m.value * 100)}%` : m.key === 'heirloomGuard' ? `${m.name} −${Math.round(m.value * 100)}%p` : `${m.name} ${m.key === 'cdBonus' ? '−' : '+'}${Math.round(m.value * 100)}%`))];
      for (const p of perks) {
        const label = txt(scene, x + 4, 0, p, 8, '#fff59d').setOrigin(0, 0.5);
        const bg = scene.add.rectangle(x, 0, label.width + 8, 13, 0x3a3410, 0.9).setOrigin(0, 0.5).setStrokeStyle(1, 0xd4c04a);
        buffs.add([bg, label]);
        x += label.width + 12;
      }
      // 저주·축복 줄과 겹치지 않게 한 줄 아래 (가문 혈통이 없으면 그 자리)
      buffs.setY(state.legacy.traits.length ? 54 : 40);
    }
    if (goldIc && soulIc) {
      // 영혼은 하나로 (오너 2026-12-14: '123 (보유 12)' 헷갈림) — 가문 보유 + 이번 판에 모은 것
      soulTxt.setText(`${state.legacy.souls + r.soulsThisRun}`);
      soulIc.setX(soulTxt.x - soulTxt.width - 8);
      res.setText(`${o.gold ?? r.gold}`).setX(soulIc.x - 14);
      goldIc.setX(res.x - res.width - 8);
    } else res.setText(`금화 ${o.gold ?? r.gold}   영혼 ${state.legacy.souls + r.soulsThisRun}`);
    extraTxt.setText(extra);
    const shown = Object.entries(h.skills).filter(([id]) => h.equipped.includes(id) || SKILL_BY_ID[id]?.kind === 'passive');
    const key = JSON.stringify(shown) + (h.legacySkill?.awakened ? h.legacySkill.id : '');
    if (key !== lastSkillKey) {
      lastSkillKey = key;
      skills.removeAll(true);
      shown.forEach(([id, lv], i) => {
        const def = SKILL_BY_ID[id];
        if (!def) return;
        const x = -i * 18 - 8;
        // 이어받은 가문 비전은 금색 테두리 (T083)
        const heir = legacySkillState(h, id) === 'awakened';
        skills.add(scene.add.rectangle(x, 2, 16, 12, 0x241c31).setStrokeStyle(1, heir ? 0xffd54f : 0x6b5a8a));
        skills.add(skillIcon(scene, x, 2, def, 11));
        skills.add(txt(scene, x + 6, 8, String(lv), 7, COLORS.gold).setOrigin(1, 1));
      });
    }
  };
  drawTraitBar(scene, state.legacy, 40);
  update(run, d);
  return { update, container: c };
}
