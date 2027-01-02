class_name Arts
extends Node2D
## 도적·마법사의 스킬 형태. Battle이 모르는 form은 모두 여기로 온다.
## 투사체(pr)·장판(zn)·지속 효과(분신·구슬·정령 등)를 스스로 움직이고 그린다.

const CHANNEL := ["breath", "beam"]

var b                               # Battle
var pr: Array[Dictionary] = []      # 투사체
var zn: Array[Dictionary] = []      # 비·독안개·얼음길·구멍
var traps: Array[Dictionary] = []
var clones: Array[Dictionary] = []
var orbs: Array[Dictionary] = []    # 수호 구슬 묶음
var fams: Array[Dictionary] = []
var storm := {}                     # 칼날 폭풍
var chan := {}                      # 누르고 있는 스킬
var beam_t := 0.0                   # 광선을 이어 쏜 시간
var beam_draw: Array = []
var guard := 0.0
var stealth := 0.0
var stealth_c := {}
var phase := 0.0
var phase_c := {}
var phase_hit: Array = []
var halt := 0.0                     # 시간 정지
var free := false
var halt_c := {}
var time := 0.0


func col(c: Dictionary) -> Color:
	return Color(c.p.get("col", "ffffff"))


func line_hits(a: Vector2, d: Vector2, length: float, w: float) -> Array:
	var z := a + d * length
	return b.enemies.filter(func(e): return Geometry2D.get_closest_point_to_segment(e.position, a, z).distance_to(e.position) < w + e.r)


func shoot(c: Dictionary, p: Vector2, v: Vector2, o := {}) -> Dictionary:
	var q := {"c": c, "pos": p, "vel": v, "m": 1.0, "life": c.range / maxf(1.0, v.length()), "r": 6.0, "pierce": 0, "hit": [], "shape": c.p.get("shape", "orb"), "col": col(c), "home": 0.0, "boom": 0.0, "after": false}
	q.merge(o, true)
	if pr.size() < 220:
		pr.append(q)
	return q


func near(p: Vector2, r: float, skip: Array = []) -> Enemy:
	var best: Enemy = null
	var bd := r
	for e in b.enemies:
		var d: float = e.position.distance_to(p)
		if d < bd and not skip.has(e):
			bd = d
			best = e
	return best


# ---------- 직접 쓰는 스킬 ----------
func fire(c: Dictionary, dir: Vector2, aim: Vector2) -> void:
	if Craft.FIRE.has(c.form):
		b.craft.fire(c, dir, aim)
		return
	var hp: Vector2 = b.hero_pos
	var up := Vector2(0, -7)
	match c.form:
		"thrust":
			for i in int(c.p.n):
				b.later(0.09 * i, func(): _thrust(c, dir, 1.0 if i == 0 else 0.6))
		"volley":
			var n := int(c.p.n)
			var got: Array = []
			for i in n:
				var d := dir.rotated((i - (n - 1) / 2.0) * c.p.spread)
				shoot(c, hp + up + d * 6, d * c.p.speed, {"pierce": int(c.p.get("pierce", 0)), "ret": c.p.has("ret"), "r": 6.0 * minf(1.6, c.area), "group": got})
			b.later(0.35, func(): b._after(c, got.filter(func(e): return is_instance_valid(e)), b.hero_pos, dir))
			Snd.play("slash", 1.35, 0.8)
		"bounce":
			for i in int(c.p.m):
				var d2 := dir.rotated((i - (c.p.m - 1) / 2.0) * 0.5)
				shoot(c, hp + up, d2 * 300.0, {"bounce": int(c.p.n), "shape": "star", "life": 1.4, "r": 8.0, "ramp": 0.0})
			Snd.play("slash", 1.5, 0.8)
		"flurry":
			var n2 := int(c.p.n)
			var all: Array = []
			for i in n2:
				b.later(0.055 * i, func():
					var r: float = c.range * c.area
					var a := dir.angle() + randf_range(-0.55, 0.55)
					b.fx.add("arc", b.hero_pos + up + dir * randf_range(0, 14), 0.13, {"r": r * randf_range(0.7, 1.05), "angle": 85.0, "dir": a, "side": 1.0 if i % 2 == 0 else -1.0, "col": col(c)})
					Snd.play("slash", 1.3 + 0.05 * i, 0.5, 0.03)
					for e in b.in_arc(b.hero_pos, r, dir, c.p.angle):
						if not all.has(e):
							all.append(e)
						b.strike(e, c.dmg, c, {"src": b.hero_pos, "kb": 12.0})
					if i == n2 - 1:
						b._after(c, all.filter(func(e): return is_instance_valid(e)), b.hero_pos, dir))
		"rain":
			var p := hp + (aim - hp).limit_length(c.p.reach)
			zn.append({"k": "rain", "c": c, "pos": p, "r": c.range * c.area, "t": c.p.dur, "tick": 0.0, "first": true})
		"assassinate": _assassinate(c, dir, aim)
		"flask":
			for i in int(c.p.n):
				var p2 := hp + (aim - hp).limit_length(200) + (Vector2.ZERO if i == 0 else Vector2.from_angle(randf() * TAU) * 60.0)
				b.fx.add("lob", hp, 0.34, {"to": p2, "col": col(c)})
				b.later(0.34, func():
					zn.append({"k": "cloud", "c": c, "pos": p2, "r": c.range * c.area, "t": c.p.dur, "tick": 0.0, "first": true})
					b.fx.burst(p2, col(c), 14, 120, 3.0)
					Snd.play("hit", 1.4, 0.6))
		"lance":
			var n3 := int(c.p.n)
			for i in n3:
				var d3 := dir.rotated(0.0 if i == 0 else 0.24 * (1 if i % 2 == 1 else -1))
				var hits := line_hits(hp, d3, c.range, c.p.w * c.area)
				hits.sort_custom(func(x, y): return x.position.distance_squared_to(hp) < y.position.distance_squared_to(hp))
				var m := 1.0 if i == 0 else 0.5
				for e in hits:
					var cc := c
					if c.p.has("far"):
						cc = c.duplicate()
						cc.critdmg += c.p.far * clampf(e.position.distance_to(hp) / 260.0, 0, 1)
					b.strike(e, c.dmg * m, cc, {"src": hp, "kb": 70.0})
					m *= 1.06
				b.fx.add("lance", hp + up, 0.3, {"to": hp + up + d3 * c.range, "w": c.p.w * c.area, "col": col(c)})
				if i == 0:
					b._after(c, hits, hp, dir)
			b.shake(3.0)
			Snd.play("hit", 0.8)
			Snd.play("slash", 0.6)
		"barrage":
			storm = {"c": c, "t": c.p.dur, "tick": 0.0, "a": 0.0}
			if c.p.has("evade"):
				b.evade_up("storm", c.p.evade, c.p.dur)
			Snd.play("levelup", 0.8, 0.6)
		"homing":
			var n4 := int(c.p.n)
			for i in n4:
				var d4 := dir.rotated((i - (n4 - 1) / 2.0) * 0.35)
				shoot(c, hp + up, d4 * c.p.speed, {"home": 5.0, "boom": c.p.get("boom", 0.0), "m": 1.0 if i == 0 else 0.6, "after": i == 0, "r": 7.0, "life": 1.3})
			Snd.play("select", 1.5, 0.5)
		"orb":
			shoot(c, hp + up, dir * c.p.speed, {"life": c.p.dur, "shape": "zap", "tick": 0.0, "r": 9.0, "ghost": true})
			Snd.play("select", 0.7, 0.6)
		"fireball":
			var n5 := int(c.p.n)
			for i in n5:
				shoot(c, hp + up, dir.rotated((i - (n5 - 1) / 2.0) * 0.3) * c.p.speed, {"boom": c.p.boom * c.area, "m": 1.0 if i == 0 else 0.6, "after": i == 0, "r": 9.0, "shape": "fire"})
			Snd.play("slash", 0.6, 0.8)
		"strikes":
			var at := hp + (aim - hp).limit_length(c.range)
			var pool: Array = b.in_circle(at, c.p.spread * c.area)
			pool.shuffle()
			for i in int(c.p.n):
				var q: Vector2 = pool[i % pool.size()].position if not pool.is_empty() else at + Vector2.from_angle(randf() * TAU) * randf() * c.p.spread
				b.later(0.07 * i, func():
					b.fx.add("bolt", q, 0.28, {"pts": Fx.jag(q + Vector2(randf_range(-20, 20), -190), q, 9.0), "col": col(c)})
					var hits: Array = b._blast(c, q, c.p.boom * c.area, 1.0, dir, false)
					b._after(c, hits, q, dir)
					Snd.play("hit", 1.1, 0.6, 0.03))
		"meteor":
			var p3 := hp + (aim - hp).limit_length(c.p.reach)
			var r3: float = c.range * c.area
			b.ground.add("disc", p3, c.p.delay, {"r": r3, "col": Color(1, 0.4, 0.1, 0.25)})
			b.fx.add("fall", p3, c.p.delay / 0.72, {"tex": DB.tex(c.p.get("tex", "projectile/proj_meteor")), "size": r3 * 1.5, "h": 330.0, "rot": 0.0})
			b.later(c.p.delay, func():
				b._blast(c, p3, r3, 1.0, dir)
				b._cracks(p3, r3, Color("ff8a3a"))
				b.fx.burst(p3, Color("ff8a3a"), 30, 260, 4.0)
				b.shake(7.0)
				b.freeze = 0.05
				Snd.play("hit", 0.4, 1.0))
		"gravity":
			_hole(c, hp + (aim - hp).limit_length(c.p.reach), 1.0, true)
			Snd.play("select", 0.5, 0.8)
		"timestop":
			halt = c.p.dur + 0.1 * (c.lv - 1)
			halt_c = c
			free = c.p.has("free")
			for e in b.enemies:
				e.frozen = maxf(e.frozen, halt * (0.35 if e.boss else 1.0))
				if c.p.has("slow"):
					e.s.slow = halt + 4.0
			b.fx.add("ring", hp, 0.8, {"r": 420.0, "col": Color("cbb4ff"), "w": 14.0})
			if c.p.has("heal"):
				b.heal(G.st.hpmax * c.p.heal)
			if c.p.has("cds"):
				for k in b.cds:
					if k != c.id:
						b.cds[k] = 0.0
			Snd.play("levelup", 0.45)


func _thrust(c: Dictionary, dir: Vector2, m: float) -> void:
	var hp: Vector2 = b.hero_pos
	var l: float = c.range * c.area
	var hits := line_hits(hp, dir, l, c.p.w)
	b.fx.add("lance", hp + Vector2(0, -7) + dir * 6, 0.14, {"to": hp + Vector2(0, -7) + dir * l, "w": c.p.w, "col": col(c)})
	Snd.play("slash", 1.5, 0.7)
	for e in hits:
		b.strike(e, c.dmg * m, c, {"src": hp, "kb": 35.0})
	if m == 1.0:
		b._after(c, hits, hp, dir)
		if c.fx.has("wind"):
			shoot(c, hp + dir * l * 0.6, dir * 260.0, {"m": c.fx.wind.dmg, "pierce": 99, "r": 9.0, "life": 0.6, "shape": "knife"})


func _assassinate(c: Dictionary, dir: Vector2, aim: Vector2) -> void:
	var hp: Vector2 = b.hero_pos
	var e := near(aim, 90.0)
	if e == null:
		e = near(hp + dir * 60, 150.0)
	if e == null or e.position.distance_to(hp) > c.range + 60:
		b.add_rage(c.cost)
		b.cds[c.id] = 0.3
		return
	var d: Vector2 = (e.position - hp).normalized()
	b.fx.add("ghost", hp, 0.4, {"tex": b.hero_spr.texture, "col": col(c)})
	if not c.has("clone"):
		b.hero_pos = e.position + d * (e.r + 12)
		b._push_hero()
		b.iframe = maxf(b.iframe, 0.4)
	b.fx.add("lance", e.position + Vector2(0, -8) + d * 26, 0.22, {"to": e.position + Vector2(0, -8) - d * 34, "w": 9.0, "col": col(c)})
	b.fx.add("ring", e.position, 0.25, {"r": 30.0, "col": col(c), "w": 5.0})
	Snd.play("slash", 0.7)
	b.shake(2.6)
	b.freeze = 0.03
	b.strike(e, c.dmg, c, {"src": b.hero_pos, "kb": 40.0})
	var hits: Array = [e]
	if c.p.has("splash"):
		b._area_hit(e.position, 58.0 * c.area, c.dmg * c.p.splash, [], col(c), e)
	b._after(c, hits, e.position, d)
	if c.fx.has("reset_kill") and e.dead:
		b.cds[c.id] = 0.0


func _hole(c: Dictionary, p: Vector2, m: float, main_one: bool) -> void:
	zn.append({"k": "hole", "c": c, "pos": p, "r": c.range * c.area * (1.0 if main_one else 0.55), "t": c.p.dur if main_one else 1.2, "tick": 0.0, "m": m, "main": main_one})


# ---------- 누르고 있는 스킬 ----------
func channel(c: Dictionary, dir: Vector2, dt: float) -> void:
	if chan.get("id", "") != c.id:
		chan = {"id": c.id, "t": 0.0}
		beam_t = 0.0
	chan.on = true
	chan.t -= dt * c.speed * b.speed_mult()
	var hp: Vector2 = b.hero_pos
	if c.form == "breath":
		guard = c.p.get("guard", 0.0)
		var r: float = c.range * c.area * (1.0 + c.p.get("long", 0.0))
		for i in 2:
			var a := dir.angle() + deg_to_rad(randf_range(-0.5, 0.5) * c.p.angle)
			b.fx.sparks.append({"pos": hp + Vector2(0, -6) + dir * 8, "vel": Vector2.from_angle(a) * r * 4.2, "col": col(c).lerp(Color.WHITE, randf() * 0.6), "t": 0.0, "dur": 0.42, "s": randf_range(3, 6)})
		if chan.t > 0.0:
			return
		chan.t = c.p.tick
		var hits: Array = b.in_arc(hp, r, dir, c.p.angle)
		for e in hits:
			b.strike(e, c.dmg, c, {"src": hp, "kb": 6.0})
			if randf() < c.p.frost:
				b.inflict(e, "frost", c.dmg)
		b._after(c, hits, hp, dir)
		if c.p.has("shard") and randf() < 0.5:
			shoot(c, hp + Vector2(0, -7), dir.rotated(randf_range(-0.25, 0.25)) * 320.0, {"m": 1.5, "shape": "ice", "pierce": 1, "life": 0.6})
		Snd.play("slash", 0.5, 0.25, 0.2)
	else:
		beam_t = minf(2.0, beam_t + dt)
		var pow2 := 1.0 + beam_t * 0.5
		var w: float = c.p.w * c.area * (0.8 + 0.3 * beam_t)
		beam_draw = []
		var n := int(c.p.n)
		for i in n:
			var d := dir.rotated(0.0 if i == 0 else 0.3 * (1 if i % 2 == 1 else -1))
			beam_draw.append([hp + Vector2(0, -7) + d * 20, hp + Vector2(0, -7) + d * c.range, w * (1.0 if i == 0 else 0.6), col(c)])
		if chan.t > 0.0:
			return
		if not free or halt <= 0.0:
			if b.rage() < c.cost:
				beam_draw = []
				return
			b.add_rage(-c.cost)
		chan.t = c.p.tick
		var cc := c
		if c.p.has("focus"):
			cc = c.duplicate()
			cc.crit += c.p.focus * beam_t / 2.0
		for i in n:
			var d2 := dir.rotated(0.0 if i == 0 else 0.3 * (1 if i % 2 == 1 else -1))
			var hits2 := line_hits(hp, d2, c.range, w * (1.0 if i == 0 else 0.6))
			for e in hits2:
				b.strike(e, c.dmg * pow2 * (1.0 if i == 0 else 0.4), cc, {"src": hp, "kb": 5.0})
			if i == 0:
				b._after(c, hits2, hp, dir)
		Snd.play("select", 0.6 + beam_t * 0.3, 0.25, 0.12)


# ---------- 자동 시전 ----------
func auto(c: Dictionary, dir: Vector2) -> void:
	var hp: Vector2 = b.hero_pos
	var id: String = c.id
	if c.cost > 0 and b.rage() < c.cost + b._reserve():
		return
	match c.form:
		"smoke":
			var r: float = c.range * c.area
			# 둘러싸이거나, 예고 범위 안에 서 있으면
			if b.in_circle(hp, r).size() < 3 and not b.moves.tele.any(func(o): return Moves.inside(o, hp)):
				return
			b.cds[id] = c.cd
			var t: float = c.p.dur + 0.1 * (c.lv - 1)
			b.evade_up("smoke", c.p.evade, t)
			if c.p.has("cd"):
				b.bufs.critdmg = {"v": c.p.cd, "t": t}
			if c.p.has("gain"):
				b.add_rage(c.p.gain)
			zn.append({"k": "smoke", "c": c, "pos": hp, "r": r, "t": t, "tick": 0.0})
			b.fx.burst(hp, Color("9aa0b0"), 24, 150, 5.0)
			Snd.play("slash", 0.4, 0.8)
		"mark":
			var c2: Array = b.enemies.filter(func(e): return e.position.distance_to(hp) < c.range and not e.s.has("mark"))
			if c2.is_empty():
				return
			b.cds[id] = c.cd
			c2.sort_custom(func(x, y): return x.hp > y.hp)
			for e in c2.slice(0, int(c.p.n)):
				b.inflict(e, "mark", 1.0)
				e.s.mark = c.p.dur + 0.3 * (c.lv - 1)
				if c.p.has("vuln"):
					b.inflict(e, "vuln", 1.0)
				b.fx.add("ring", e.position, 0.4, {"r": 24.0, "col": Color("ff5a8a"), "w": 4.0})
		"clone":
			if b.enemies.size() < 3 and b.room != "boss":
				return
			b.add_rage(-c.cost)
			b.cds[id] = c.cd
			for i in int(c.p.n):
				clones.append({"c": c, "t": c.p.dur, "pos": hp, "off": Vector2(-34, -14) if i == 0 else Vector2(34, 14)})
			Snd.play("select", 0.6, 0.7)
		"trap":
			if traps.size() >= int(c.p.max) or b.in_circle(hp, 150).is_empty() or traps.any(func(t): return t.pos.distance_to(hp) < 36):
				return
			b.add_rage(-c.cost)
			b.cds[id] = c.cd
			traps.append({"c": c, "pos": hp, "t": 14.0, "arm": 0.35})
		"siphon":
			var r2: float = c.range * c.area * (1.0 + c.p.get("long", 0.0))
			var hits: Array = b.in_circle(hp, r2)
			if hits.is_empty() or b.rage() > 92:
				return
			b.cds[id] = c.cd
			b.fx.add("ring", hp, 0.45, {"r0": r2, "r": 6.0, "col": col(c), "w": 6.0})
			for e in hits:
				b.fx.add("bolt", e.position, 0.3, {"pts": Fx.jag(e.position + Vector2(0, -8), hp + Vector2(0, -8), 5.0), "col": col(c)})
				b.strike(e, c.dmg, c, {"src": hp, "kb": -60.0})
			b.add_rage(minf(c.p.cap, c.p.per * hits.size()))
			b._after(c, hits, hp, dir)
			Snd.play("heal", 1.3, 0.5)
		"orbit":
			if b.in_circle(hp, 140).is_empty():
				return
			b.add_rage(-c.cost)
			b.cds[id] = c.cd
			orbs.append({"c": c, "t": c.p.dur, "a": 0.0, "gate": {}})
			if c.fx.has("evade_up"):
				b.evade_up("orbit", c.fx.evade_up.v, c.p.dur)
		"familiar":
			if b.enemies.is_empty():
				return
			b.add_rage(-c.cost)
			b.cds[id] = c.cd
			for i in int(c.p.n):
				fams.append({"c": c, "t": c.p.dur, "tick": 0.3 * i, "pos": hp, "i": i, "e": i})


## 분신이 내 공격을 따라 한다
func mimic(c: Dictionary, dir: Vector2, aim: Vector2) -> void:
	if clones.is_empty() or c.kind == "move" or c.has("clone") or c.form in ["barrage", "timestop", "parry"]:
		return
	for cl in clones:
		var c2 := c.duplicate()
		c2.dmg *= minf(1.0, cl.c.p.mult + 0.02 * (cl.c.lv - 1))
		c2.clone = true
		c2.gain = 0
		b.later(0.12, func():
			var keep: Vector2 = b.hero_pos
			b.hero_pos = cl.pos
			var d := (aim - cl.pos as Vector2).normalized()
			fire(c2, d if d != Vector2.ZERO else dir, aim)
			b.hero_pos = keep)


# ---------- 기동기 ----------
## true를 돌려주면 미끄러지는 이동(glide)으로 처리한다
func move(c: Dictionary, in_dir: Vector2, dir: Vector2) -> bool:
	var hp: Vector2 = b.hero_pos
	if c.p.has("gain") and c.form != "phase":
		b.add_rage(c.p.gain)
	match c.form:
		"tumble":
			var n := int(c.p.n)
			for i in n:
				shoot(c, hp + Vector2(0, -7), dir.rotated((i - (n - 1) / 2.0) * 0.2) * 330.0, {"shape": "knife", "life": 0.5, "col": Color("d8f5e0")})
			if c.p.has("cloud"):
				zn.append({"k": "cloud", "c": c, "pos": hp, "r": 48.0, "t": 2.5, "tick": 0.0})
			return true
		"hook", "slide":
			return true
		"vanish":
			stealth = c.p.dur
			stealth_c = c
			b.lure = hp
			b.fx.burst(hp, Color("5a5470"), 18, 110, 4.0)
			if c.p.has("heal"):
				b.heal(G.st.hpmax * c.p.heal)
			if c.p.has("stun"):
				b.fx.add("ring", hp, 0.35, {"r": 66.0, "col": Color("fff3c4"), "w": 6.0})
				for e in b.in_circle(hp, 66.0):
					b.inflict(e, "stun", 1.0)
		"phase":
			phase = c.p.dur
			phase_c = c
			phase_hit = []
			b.iframe = maxf(b.iframe, phase)
			b.fx.add("ring", hp, 0.3, {"r": 26.0, "col": Color("cbb4ff"), "w": 5.0})
		"swap": _swap(c, dir)
	return false


func _swap(c: Dictionary, dir: Vector2) -> void:
	var hp: Vector2 = b.hero_pos
	var aim: Vector2 = b.in_aim
	var e := near(aim, 80.0)
	b.iframe = maxf(b.iframe, 0.35)
	if e == null or e.boss or e.position.distance_to(hp) > c.range * c.area:
		b._blink_to(c, hp + (aim - hp).limit_length(130))
	else:
		var to: Vector2 = e.position
		var grp: Array = [e]
		if c.p.has("group"):
			grp = b.in_circle(to, 46.0).filter(func(x): return not x.boss)
		for g in grp:
			g.position = hp + (g.position - to)
		b.hero_pos = to
		b._push_hero()
		b.fx.add("bolt", hp, 0.25, {"pts": PackedVector2Array([hp + Vector2(0, -8), to + Vector2(0, -8)]), "col": Color("cbb4ff")})
		b.fx.burst(hp, Color("cbb4ff"), 10, 120, 3.0)
		for g in grp:
			b.strike(g, c.dmg, c, {"src": hp, "kb": 0.0, "status": ["stun", 1.0]})
	if c.p.has("boom"):
		b.later(0.25, func(): b._area_hit(hp, 62.0, c.dmg * 1.6, [], Color("b99aff")))
	if c.p.has("crit"):
		b.bufs.crit = {"v": c.p.crit, "t": 2.0}
	b._after(c, [], b.hero_pos, dir)


func reveal() -> void:
	# 은신이 풀리는 첫 공격: 반드시 치명타
	stealth = 0.0


# ---------- 매 프레임 ----------
func tick(dt: float) -> void:
	time += dt
	guard = 0.0 if not chan.get("on", false) else guard
	if not chan.get("on", false):
		beam_draw = []
		beam_t = 0.0
		chan = {}
	else:
		chan.on = false
	if halt > 0.0:
		halt -= dt
		if halt <= 0.0:
			free = false
	if stealth > 0.0:
		stealth -= dt
	_phase(dt)
	_storm(dt)
	_pr(dt)
	_zn(dt)
	_traps(dt)
	for i in range(clones.size() - 1, -1, -1):
		var cl := clones[i]
		cl.t -= dt
		cl.pos = cl.pos.lerp(b.hero_pos + cl.off, 1.0 - exp(-7.0 * dt))
		if cl.t <= 0.0:
			if cl.c.p.has("boom"):
				b._area_hit(cl.pos, 64.0, b._raw(cl.c.p.boom), [], Color("8a6ad8"))
			b.fx.burst(cl.pos, Color("5a5470"), 10, 90, 3.0)
			clones.remove_at(i)
	_orbs(dt)
	_fams(dt)
	queue_redraw()


func _phase(dt: float) -> void:
	if phase <= 0.0:
		return
	phase -= dt
	if phase_c.p.has("gain"):
		b.add_rage(phase_c.p.gain * dt / phase_c.p.dur)
	if phase_c.p.has("vuln"):
		for e in b.in_circle(b.hero_pos, 16.0):
			if not phase_hit.has(e):
				phase_hit.append(e)
				b.inflict(e, "vuln", 1.0)
	if phase <= 0.0:
		b.fx.add("ring", b.hero_pos, 0.3, {"r": 30.0, "col": Color("cbb4ff"), "w": 5.0})
		if phase_c.p.has("boom"):
			b._area_hit(b.hero_pos, phase_c.range * phase_c.area, phase_c.dmg * 1.6, [], Color("b99aff"))
			b.shake(2.0)


func _storm(dt: float) -> void:
	if storm.is_empty():
		return
	storm.t -= dt
	storm.tick -= dt
	var c: Dictionary = storm.c
	if storm.tick <= 0.0:
		storm.tick = 0.09
		storm.a += 0.55
		var k := 2 * int(c.p.rate)
		for i in k:
			var d := Vector2.from_angle(storm.a + TAU * i / k)
			shoot(c, b.hero_pos + Vector2(0, -7) + d * 8, d * 270.0, {"pierce": 1, "home": 2.5 if c.p.has("home") else 0.0, "life": 0.75})
		Snd.play("slash", 1.6, 0.3, 0.08)
	if storm.t <= 0.0:
		storm = {}


func _pr(dt: float) -> void:
	for i in range(pr.size() - 1, -1, -1):
		var p := pr[i]
		p.life -= dt
		if p.home > 0.0:
			var t := near(p.pos, 170.0, p.hit)
			if t != null:
				var want: float = (t.position + Vector2(0, -6) - p.pos).angle()
				p.vel = Vector2.from_angle(rotate_toward(p.vel.angle(), want, p.home * dt)) * p.vel.length()
				p.home += dt * 9.0
		p.pos += p.vel * dt
		var c: Dictionary = p.c
		if p.shape == "zap":
			_zap(p, dt)
			if p.life <= 0.0:
				if c.p.has("boom"):
					b._area_hit(p.pos, 70.0 * c.area, c.dmg * c.p.boom, ["para", 0.5], col(c))
					b.shake(2.0)
				pr.remove_at(i)
			continue
		var gone: bool = p.life <= 0.0
		if gone and p.get("ret", false):
			p.ret = false
			p.back = true
			p.hit = []
			p.life = 0.8
			gone = false
		if p.has("back"):
			p.vel = (b.hero_pos + Vector2(0, -7) - p.pos).normalized() * 340.0
			if p.pos.distance_to(b.hero_pos) < 16:
				gone = true
		if not gone:
			for e in b.enemies:
				if p.hit.has(e) or e.position.distance_squared_to(p.pos + Vector2(0, 5)) > pow(p.r + e.r, 2):
					continue
				p.hit.append(e)
				if p.has("group") and not p.group.has(e):
					p.group.append(e)
				if p.boom > 0.0:
					gone = true
					break
				var cc := c
				if p.get("ramp", -1.0) >= 0.0:
					cc = c.duplicate()
					cc.crit += p.ramp
					p.ramp += c.p.ramp
				b.strike(e, c.dmg * p.m, cc, {"src": p.pos - p.vel * 0.1, "kb": 30.0})
				if p.after:
					b._after(c, [e], e.position, p.vel.normalized())
				if p.has("bounce"):
					p.bounce -= 1
					var nx := near(e.position, 150.0, p.hit)
					if nx == null and p.hit.size() > 1:
						p.hit = [e]
						nx = near(e.position, 150.0, p.hit)
					if p.bounce <= 0 or nx == null:
						gone = true
						if c.p.has("back"):
							b.add_rage(c.p.back)
					else:
						p.vel = (nx.position - p.pos).normalized() * 300.0
						p.life = 1.0
						p.home = 8.0
					break
				p.pierce -= 1
				if p.pierce < 0 and not p.has("back"):
					gone = true
					break
			if not gone and b.blocks.any(func(o): return not o.low and o.pos.distance_to(p.pos + Vector2(0, 6)) < o.r):
				gone = p.shape not in ["star"]
		if gone:
			if p.boom > 0.0:
				var hits: Array = b.in_circle(p.pos, p.boom)
				b.fx.add("ring", p.pos, 0.32, {"r": p.boom, "col": p.col, "w": 9.0})
				b.fx.burst(p.pos, p.col, 12, 160, 3.5)
				for e in hits:
					b.strike(e, c.dmg * p.m, c, {"src": p.pos, "kb": 90.0 if p.shape == "fire" else 40.0})
				if p.after:
					b._after(c, hits, p.pos, p.vel.normalized())
				if p.shape == "fire":
					b.shake(1.8)
					Snd.play("hit", 0.7, 0.8)
			pr.remove_at(i)


func _zap(p: Dictionary, dt: float) -> void:
	var c: Dictionary = p.c
	var r: float = c.range * c.area
	if c.p.has("pull"):
		for e in b.in_circle(p.pos, r):
			if not e.boss:
				e.position = e.position.move_toward(p.pos, 45.0 * dt)
	p.tick -= dt
	if p.tick > 0.0:
		return
	p.tick = c.p.tick
	var hits: Array = b.in_circle(p.pos, r)
	hits.shuffle()
	hits = hits.slice(0, int(c.p.n))
	for e in hits:
		b.fx.add("bolt", p.pos, 0.16, {"pts": Fx.jag(p.pos, e.position + Vector2(0, -7), 6.0), "col": p.col})
		b.strike(e, c.dmg, c, {"src": p.pos, "kb": 0.0})
	if not hits.is_empty():
		b.add_rage(c.gain * 0.5)
		Snd.play("select", 2.0, 0.2, 0.1)


func _zn(dt: float) -> void:
	for i in range(zn.size() - 1, -1, -1):
		var z := zn[i]
		var c: Dictionary = z.c
		z.t -= dt
		z.tick -= dt
		match z.k:
			"rain":
				if c.p.has("follow"):
					z.pos = z.pos.move_toward(b.in_aim, 90.0 * dt)
				var ice: bool = c.p.get("shape", "") == "ice"
				if randf() < dt * 60.0:
					var q: Vector2 = z.pos + Vector2.from_angle(randf() * TAU) * sqrt(randf()) * z.r
					b.fx.add("drop", q, 0.22, {"col": col(c), "ice": ice})
				if z.tick <= 0.0:
					z.tick = c.p.tick
					var hits: Array = b.in_circle(z.pos, z.r)
					for e in hits:
						b.strike(e, c.dmg, c, {"src": z.pos, "kb": 4.0})
						if c.p.has("frost") and randf() < c.p.frost:
							b.inflict(e, "frost", c.dmg)
					if z.get("first", false) and not hits.is_empty():
						z.first = false
						b._after(c, hits, z.pos, Vector2.RIGHT)
					Snd.play("hit", 1.6, 0.25, 0.1)
				if z.t <= 0.0 and c.p.has("final"):
					var p: Vector2 = z.pos
					b.fx.add("fall", p, 0.5, {"tex": DB.tex("items/item_dagger" if not ice else "projectile/proj_bone"), "size": z.r * 1.2, "h": 220.0, "rot": 0.78, "col": col(c)})
					b.later(0.36, func():
						b._blast(c, p, z.r * 0.9, c.p.final, Vector2.RIGHT, false)
						b.shake(3.5)
						Snd.play("hit", 0.6))
			"cloud":
				if z.tick <= 0.0:
					z.tick = 0.5
					for e in b.in_circle(z.pos, z.r):
						b.inflict(e, "poison", c.dmg * 1.6)
						b.damage(e, c.dmg * 0.35 * b.dmg_mult(), c)
						if c.p.has("slow") and not e.dead:
							b.inflict(e, "slow", 0.0)
				if z.t <= 0.0 and c.p.has("boom"):
					b._area_hit(z.pos, z.r * 1.1, c.dmg * c.p.boom, ["burn", 1.0], Color("ff9a3a"))
					b.shake(2.4)
			"smoke":
				if z.tick <= 0.0:
					z.tick = 0.4
					for e in b.in_circle(z.pos, z.r):
						b.inflict(e, "slow", 0.0)
						if c.p.has("poison"):
							b.inflict(e, "poison", b._raw(1.2))
			"ice":
				if z.tick <= 0.0:
					z.tick = 0.45
					for e in b.in_circle(z.pos, z.r):
						b.inflict(e, "frost", c.dmg)
						b.strike(e, c.dmg * 0.6, {}, {"src": z.pos, "kb": 0.0})
				if z.t <= 0.0 and c.p.has("spike"):
					b._area_hit(z.pos, z.r * 1.5, c.dmg * c.p.spike, ["frost", 1.0], Color("9fe6ff"))
			"hole":
				for e in b.in_circle(z.pos, z.r):
					if not e.boss:
						e.position = e.position.move_toward(z.pos, (c.p.pull + 40.0 * (1.0 - e.position.distance_to(z.pos) / (z.r + 20))) * dt * (0.5 if e.elite else 1.0))
				if z.tick <= 0.0:
					z.tick = 0.3
					for e in b.in_circle(z.pos, z.r * 0.7):
						b.strike(e, c.dmg * z.m, c, {"src": z.pos, "kb": 0.0})
				if z.t <= 0.0:
					var hits2: Array = b._blast(c, z.pos, z.r * 0.95, c.p.end * z.m, Vector2.RIGHT, z.main)
					b.shake(4.0 if z.main else 1.5)
					Snd.play("hit", 0.45)
					if z.main and c.p.has("split") and hits2.size() >= 0:
						for k in int(c.p.split):
							_hole(c, z.pos + Vector2.from_angle(randf() * TAU) * 70.0, 0.5, false)
		if z.t <= 0.0:
			zn.remove_at(i)


func _traps(dt: float) -> void:
	for i in range(traps.size() - 1, -1, -1):
		var t := traps[i]
		t.t -= dt
		t.arm -= dt
		if t.t <= 0.0 or (t.arm <= 0.0 and not b.in_circle(t.pos, 12.0).is_empty()):
			traps.remove_at(i)
			if t.t > 0.0:
				b._blast(t.c, t.pos, t.c.range * t.c.area, 1.0, Vector2.RIGHT)
				b.fx.add("spikes", t.pos, 0.35, {"r": t.c.range * t.c.area})
				b.shake(2.0)
				Snd.play("hit", 0.9, 0.8)


func _orbs(dt: float) -> void:
	for i in range(orbs.size() - 1, -1, -1):
		var o := orbs[i]
		var c: Dictionary = o.c
		o.t -= dt
		o.a += dt * 3.6
		for k in o.gate.keys():
			o.gate[k] -= dt
			if o.gate[k] <= 0.0:
				o.gate.erase(k)
		for j in int(c.p.n):
			var q: Vector2 = b.hero_pos + Vector2(0, -6) + Vector2.from_angle(o.a + TAU * j / c.p.n) * c.range * c.area
			for e in b.in_circle(q, 9.0):
				var key: int = e.get_instance_id()
				if not o.gate.has(key):
					o.gate[key] = 0.4
					b.strike(e, c.dmg, c, {"src": b.hero_pos, "kb": 40.0})
		if o.t <= 0.0:
			if c.p.has("launch"):
				for j in int(c.p.n):
					var d := Vector2.from_angle(o.a + TAU * j / c.p.n)
					shoot(c, b.hero_pos + d * c.range, d * 220.0, {"home": 7.0, "boom": 44.0, "m": c.p.launch, "life": 1.4, "r": 8.0})
			orbs.remove_at(i)


func _fams(dt: float) -> void:
	for i in range(fams.size() - 1, -1, -1):
		var f := fams[i]
		var c: Dictionary = f.c
		f.t -= dt
		f.tick -= dt
		var want: Vector2 = b.hero_pos + Vector2(-24 if f.i == 0 else 24, -30 + sin(time * 3.0 + f.i) * 4.0)
		f.pos = f.pos.lerp(want, 1.0 - exp(-6.0 * dt))
		if f.tick <= 0.0:
			var t := near(b.hero_pos, c.range)
			if t != null:
				f.tick = 0.75 * (1.0 - c.p.get("fast", 0.0))
				var el: Array = [["burn", "ff8a3a", "fire"], ["frost", "9fe6ff", "ice"], ["para", "ffe14a", "orb"]][f.e % 3]
				f.e += 1
				var c2 := c.duplicate()
				c2.status = c.status.duplicate()
				c2.status.append([el[0], 0.7, 1])
				shoot(c2, f.pos, (t.position - f.pos).normalized() * 260.0, {"home": 6.0, "boom": c.p.get("boom", 0.0), "shape": el[2], "col": Color(el[1]), "life": 1.2})
				Snd.play("select", 1.8, 0.25, 0.1)
		if f.t <= 0.0:
			b.fx.burst(f.pos, col(c), 8, 80, 3.0)
			fams.remove_at(i)


# ---------- 그리기 ----------
func _draw() -> void:
	for z in zn:
		var c: Dictionary = z.c
		var a: float = clampf(z.t * 2.0, 0, 1)
		match z.k:
			"rain":
				draw_circle(z.pos, z.r, Color(col(c), 0.10 * a))
				draw_arc(z.pos, z.r, 0, TAU, 40, Color(col(c), 0.55 * a), 1.4)
			"cloud":
				for i in 9:
					var s := hash(i * 7 + int(z.pos.x)) % 628 / 100.0
					var q: Vector2 = z.pos + Vector2.from_angle(s + time * 0.25) * z.r * (0.15 + 0.6 * fmod(i * 0.618, 1.0))
					draw_circle(q, z.r * (0.36 + 0.05 * sin(time * 2.0 + i)), Color(0.42, 0.75, 0.25, 0.13 * a))
			"smoke":
				draw_circle(z.pos, z.r, Color(0.62, 0.64, 0.72, 0.10 * a))
				for i in 26:
					var s2 := hash(i * 13 + int(z.pos.y)) % 628 / 100.0
					draw_circle(z.pos + Vector2.from_angle(s2 - time * 0.2) * z.r * sqrt(fmod(i * 0.618, 1.0)), z.r * (0.14 + 0.05 * (i % 3)), Color(0.70, 0.72, 0.80, 0.17 * a))
			"ice":
				draw_circle(z.pos, z.r, Color(0.6, 0.9, 1.0, 0.22 * a))
				draw_arc(z.pos, z.r * 0.7, 0.5, 2.4, 8, Color(1, 1, 1, 0.4 * a), 1.0)
			"hole":
				draw_circle(z.pos, z.r, Color(0.3, 0.12, 0.5, 0.18 * a))
				for i in 5:
					var r: float = z.r * fmod(1.0 - time * 0.9 + i * 0.2, 1.0)
					draw_arc(z.pos, absf(r), time * 5.0 + i, time * 5.0 + i + 4.2, 26, Color(0.7, 0.45, 1.0, 0.6 * a), 1.6)
				draw_circle(z.pos, 9.0, Color("120820"))
	for t in traps:
		draw_circle(t.pos, 9.0, Color(0.1, 0.08, 0.14, 0.75))
		for i in 6:
			var d := Vector2.from_angle(TAU * i / 6)
			draw_line(t.pos + d * 4, t.pos + d * 9, Color("cfd3e6") if t.arm <= 0 else Color("6a6480"), 1.6)
	for cl in clones:
		var tx: Texture2D = b.hero_spr.texture
		var sz := tx.get_size() * 0.56
		draw_texture_rect(tx, Rect2(cl.pos - Vector2(sz.x / 2, sz.y * 0.92), sz), false, Color(0.35, 0.3, 0.6, 0.62 * minf(1.0, cl.t * 3.0)))
	for o in orbs:
		var c2: Dictionary = o.c
		for j in int(c2.p.n):
			var q2: Vector2 = b.hero_pos + Vector2(0, -6) + Vector2.from_angle(o.a + TAU * j / c2.p.n) * c2.range * c2.area
			_ball(q2, 6.0, b._tint(c2, col(c2)))
	for f in fams:
		var k: Color = [Color("ff8a3a"), Color("9fe6ff"), Color("ffe14a")][f.e % 3]
		_ball(f.pos, 6.5, k)
		draw_circle(f.pos + Vector2(-2, -1), 1.1, Color("16131f"))
		draw_circle(f.pos + Vector2(2, -1), 1.1, Color("16131f"))
	for bd in beam_draw:
		var w: float = bd[2] * (1.0 + 0.12 * sin(time * 50.0))
		draw_line(bd[0], bd[1], Color(bd[3], 0.28), w * 2.0)
		draw_line(bd[0], bd[1], Color(bd[3], 0.75), w * 1.1)
		draw_line(bd[0], bd[1], Color(1, 1, 1, 0.95), w * 0.45)
		draw_circle(bd[0], minf(7.0, w * 0.5), Color(1, 1, 1, 0.9))
	for p in pr:
		_shape(p)


func _ball(q: Vector2, r: float, k: Color) -> void:
	draw_circle(q, r * 1.7, Color(k, 0.22))
	draw_circle(q, r, k)
	draw_circle(q + Vector2(-r * 0.3, -r * 0.3), r * 0.42, Color(1, 1, 1, 0.85))


func _shape(p: Dictionary) -> void:
	var d: Vector2 = p.vel.normalized()
	var n := d.orthogonal()
	var k: Color = b._tint(p.c, p.col)
	match p.shape:
		"knife":
			var s: float = p.r / 6.0
			draw_colored_polygon(PackedVector2Array([p.pos + d * 9 * s, p.pos + n * 2.4 * s, p.pos - d * 3 * s, p.pos - n * 2.4 * s]), k)
			draw_line(p.pos - d * 3 * s, p.pos - d * 8 * s, Color("7a4a3a"), 2.2 * s)
			draw_line(p.pos - d * 6 * s, p.pos - d * 16 * s, Color(k, 0.25), 1.2)
		"star":
			var pts := PackedVector2Array()
			for i in 8:
				pts.append(p.pos + Vector2.from_angle(time * 22.0 + TAU * i / 8) * (9.0 if i % 2 == 0 else 3.4))
			draw_colored_polygon(pts, k)
			draw_circle(p.pos, 1.8, Color("16131f"))
		"ice":
			draw_colored_polygon(PackedVector2Array([p.pos + d * 10, p.pos + n * 3.2, p.pos - d * 6, p.pos - n * 3.2]), k)
			draw_line(p.pos + d * 7, p.pos - d * 3, Color(1, 1, 1, 0.8), 1.0)
		"fire":
			for i in 5:
				draw_circle(p.pos - d * i * 4.0 + n * sin(time * 30.0 + i) * 1.5, p.r * (1.0 - i * 0.17), Color(1.0, 0.35 + 0.1 * i, 0.1, 0.55 - i * 0.08))
			_ball(p.pos, p.r * 0.75, k)
		"zap":
			_ball(p.pos, p.r * (1.0 + 0.1 * sin(time * 40.0)), k)
			for i in 3:
				var a := time * 9.0 + TAU * i / 3
				draw_line(p.pos + Vector2.from_angle(a) * 8, p.pos + Vector2.from_angle(a + 0.5) * 15, Color(k, 0.8), 1.4)
		_:
			draw_line(p.pos, p.pos - d * 14, Color(k, 0.35), p.r)
			_ball(p.pos, p.r * 0.7, k)
