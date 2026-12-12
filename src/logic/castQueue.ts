import type { SkillDef } from '../data/skills';

/**
 * 스킬 발동 구조 (GDD 4.1.1)
 * - 몸 기술(body): 한 번에 하나. 쿨다운이 끝나면 큐에 들어가 순서대로 발동.
 *   발동 순간 효과가 나가고, 동작 시간(castTime ÷ 시전 속도) 동안 다음 몸 기술은 대기.
 *   큐에서 기다리는 동안에는 쿨다운이 다시 돌지 않음.
 * - 주문(spell): 쿨다운이 끝나면 캐스팅 시간(÷ 시전 속도) 후 발사. 몸 기술 큐와 별개, 주문끼리 동시 캐스팅 가능.
 * 쿨다운은 모두 쿨다운 회복 속도(지능)로 나눈다.
 */
export class CastSystem {
  /** 남은 쿨다운(초) */
  cd: Record<string, number> = {};
  /** 마지막으로 걸린 쿨다운 전체 길이 (HUD 표시용) */
  cdTotal: Record<string, number> = {};
  /** 액션 스킬이 큐에서 밀려 기다린 시간 (HUD 표시용) */
  waited: Record<string, number> = {};
  queue: string[] = [];
  /** 진행 중인 몸 기술 동작 */
  action: { id: string; remaining: number; total: number } | null = null;
  /** 캐스팅 중인 주문: id → 남은 시간 */
  casting: Record<string, number> = {};

  /** 매 프레임 호출. 이번 프레임에 효과가 나가야 할 스킬 id 목록을 반환 */
  update(dt: number, skills: SkillDef[], castSpeed: number, cdSpeed: number): string[] {
    const fired: string[] = [];
    const active = new Set(skills.map((s) => s.id));
    // 해제된 스킬 정리
    this.queue = this.queue.filter((id) => active.has(id));
    for (const id of Object.keys(this.casting)) if (!active.has(id)) delete this.casting[id];

    for (const s of skills) {
      if (s.kind === 'passive') continue;
      const queued = this.queue.includes(s.id) || this.action?.id === s.id || s.id in this.casting;
      if (!queued) this.cd[s.id] = (this.cd[s.id] ?? 0) - dt;
      if ((this.cd[s.id] ?? 0) > 0 || queued) continue;
      if (s.kind === 'body') {
        this.queue.push(s.id);
        this.waited[s.id] = 0;
      }
      else if (s.kind === 'spell') this.casting[s.id] = s.castTime / castSpeed;
      else {
        fired.push(s.id);
        this.setCd(s.id, s.cooldown / cdSpeed);
      }
    }

    // 주문 캐스팅
    for (const [id, t] of Object.entries(this.casting)) {
      const left = t - dt;
      if (left <= 0) {
        delete this.casting[id];
        fired.push(id);
        const def = skills.find((s) => s.id === id)!;
        this.setCd(id, def.cooldown / cdSpeed);
      } else this.casting[id] = left;
    }

    // 몸 기술 동작
    for (const id of this.queue) this.waited[id] = (this.waited[id] ?? 0) + dt;
    if (this.action) {
      this.action.remaining -= dt;
      if (this.action.remaining <= 0) this.action = null;
    }
    if (!this.action && this.queue.length) {
      const id = this.queue.shift()!;
      const def = skills.find((s) => s.id === id)!;
      const t = def.castTime / castSpeed;
      this.action = { id, remaining: t, total: t };
      this.setCd(id, def.cooldown / cdSpeed);
      delete this.waited[id];
      fired.push(id);
    }
    return fired;
  }

  private setCd(id: string, t: number): void {
    this.cd[id] = t;
    this.cdTotal[id] = t;
  }

  /** 다른 스킬들의 남은 쿨다운을 줄임 (추가 효과: 시전 시 쿨다운 감소) */
  reduceOthers(exceptId: string, seconds: number): void {
    for (const id of Object.keys(this.cd)) if (id !== exceptId) this.cd[id] -= seconds;
  }

  get busy(): boolean {
    return this.action !== null;
  }
}
