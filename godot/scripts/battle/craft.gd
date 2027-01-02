class_name Craft
extends Node2D
## 두 번째 묶음의 스킬 형태 (2027-01-03 확장). 세 직업이 함께 쓴다.
## shout combo parry grab pillars chainbolt wall saw stake / cloud turret banner ally / jump sprint

const FIRE := ["shout", "combo", "parry", "grab", "pillars", "chainbolt", "wall", "saw", "stake"]
const AUTO := ["cloud", "turret", "banner", "ally"]
const MOVE := ["jump", "sprint"]

var b                               # Battle
var combo := {}                     # 스킬 id → {n, t}
var parry := {}
var walls: Array[Dictionary] = []
var saws: Array[Dictionary] = []
var stakes: Array[Dictionary] = []
var clouds: Array[Dictionary] = []
var turrets: Array[Dictionary] = []
var banners: Array[Dictionary] = []
var allies: Array[Dictionary] = []
var sprint := {}
var time := 0.0


func col(c: Dictionary) -> Color:
	return Color(c.p.get("col", "ffffff"))


func live(a: Array) -> Array:
	return a.filter(func(e): return is_instance_valid(e) and not e.dead)


# ---------- 직접 쓰는 스킬 ----------
func fire(c: Dictionary, dir: Vector2, aim: Vector2) -> void:
	var hp: Vector2 = b.hero_pos
	var k := col(c)
	match c.form:
		"shout":
			var n := int(c.p.get("n", 1))
			var all: Array = []
			for i in n:
				b.later(0.2 * i, func():
					var at: Vector2 = hp if c.p.has("stay") else b.hero_pos
					var r: float = c.range * c.area * ((i + 1.0) / n if c.p.has("grow") else 1.0)
					b.fx.add("ring", at, 0.34, {"r": r, "col": b._tint(c, k), "w": 10.0})
					b.fx.add("arc", at + Vector2(0, -4), 0.22, {"r": r, "angle": 340.0, "dir": randf() * TAU, "col": k})
					b._cracks(at, r * 0.8, k)
					b.shake(1.6 + 0.5 * i)
					Snd.play("hit", 0.7 + 0.1 * i, 0.7)
					for e in b.in_circle(at, r):
						if not all.has(e):
							all.append(e)
						b.strike(e, c.dmg, c, {"src": at, "kb": -140.0 if c.p.has("pull") else c.p.get("kb", 110.0)})
					if i == n - 1:
						b._after(c, live(all), at, dir))
		"combo": _combo(c, dir)
		"parry":
			parry = {"c": c, "t": c.p.dur, "n": 1 + int(c.p.get("multi", 0))}
			b.fx.add("arc", hp + Vector2(0, -6), 0.25, {"r": 30.0, "angle": 200.0, "dir": dir.angle(), "col": k})
			Snd.play("select", 1.4, 0.6)
			var hits: Array = b.in_arc(hp, c.range * c.area, dir, 120.0)
			for e in hits:
				b.strike(e, c.dmg, c, {"src": hp, "kb": 90.0})
			b._after(c, hits, hp, dir)
		"grab":
			var r2: float = c.range * c.area
			var hits2: Array = b.in_arc(hp, r2, dir, c.p.angle)
			for i in 5:
				var d: Vector2 = dir.rotated(deg_to_rad(c.p.angle) * ((i + 0.5) / 5.0 - 0.5))
				b.fx.add("lance", hp + Vector2(0, -7), 0.24, {"to": hp + d * r2, "w": 2.2, "col": k})
			Snd.play("slash", 0.6)
			for e in hits2:
				b.strike(e, c.dmg, c, {"src": hp, "kb": 0.0})
				if not e.boss and not e.dead:
					# 기다리는 사이 죽어 사라질 수 있으니 번호로 기억한다
					var eid: int = e.get_instance_id()
					for i in 8:
						b.later(0.02 * i, func():
							var g := alive(eid)
							if g != null:
								g.position = g.position.move_toward(b.hero_pos + d_to(g) * 24.0, r2 / 6.0 * (0.5 if g.elite else 1.0)))
			b._after(c, hits2, hp, dir)
		"pillars":
			var lines := 1 + int(c.p.get("m", 0))
			for l in lines:
				var d2 := dir.rotated(0.0 if l == 0 else 0.42 * (1 if l % 2 == 1 else -1) * ceilf(l / 2.0))
				var seen: Array = []
				var n2 := int(c.p.n)
				for i in n2:
					b.later(0.06 * i, func():
						var p: Vector2 = hp + d2 * c.p.gap * (i + 1)
						var r3: float = c.range * c.area * (1.0 + 0.06 * i)
						b.fx.add("spikes", p, 0.4, {"r": r3})
						b.fx.burst(p, k, 6, 120, 3.0)
						b.fx.add("ring", p, 0.25, {"r": r3, "col": k, "w": 5.0})
						Snd.play("hit", 0.9 + 0.05 * i, 0.4, 0.04)
						for e in b.in_circle(p, r3):
							if not seen.has(e):
								seen.append(e)
								b.strike(e, c.dmg * (1.0 if l == 0 else 0.6), c, {"src": p - d2 * 8, "kb": 60.0})
						if l == 0 and i == n2 - 1:
							b._after(c, live(seen), p, d2))
			b.shake(2.4)
		"chainbolt": _chain(c, dir, aim)
		"wall":
			var at2 := hp + (aim - hp).limit_length(c.p.reach)
			var half: float = c.range * c.area * 0.5
			for i in 1 + int(c.p.get("m", 0)):
				var a := dir.orthogonal().rotated(0.0 if i == 0 else PI / 2)
				walls.append({"c": c, "a": at2 - a * half, "z": at2 + a * half, "d": dir, "t": c.p.dur, "tick": 0.0, "first": i == 0})
			b.shake(1.4)
			Snd.play("slash", 0.5, 0.8)
		"saw":
			var n3 := int(c.p.get("n", 1))
			for i in n3:
				var d3 := dir.rotated((i - (n3 - 1) / 2.0) * 0.4)
				saws.append({"c": c, "pos": hp + d3 * 12, "vel": d3 * c.p.speed, "t": c.p.dur, "tick": 0.0, "first": i == 0, "back": false})
			Snd.play("slash", 0.55)
		"stake":
			var n4 := int(c.p.n)
			for i in n4:
				stakes.append({"c": c, "pos": hp + Vector2(0, -7), "vel": dir.rotated((i - (n4 - 1) / 2.0) * 0.22) * 360.0, "life": c.range / 360.0, "on": null, "t": c.p.delay, "main": i == 0, "gen": 0})
			Snd.play("slash", 1.4, 0.7)


func alive(id: int) -> Enemy:
	var o = instance_from_id(id) if is_instance_id_valid(id) else null
	return o if o != null and not o.dead else null


func d_to(e: Enemy) -> Vector2:
	return (e.position - b.hero_pos).normalized()


func _combo(c: Dictionary, dir: Vector2) -> void:
	var s: Dictionary = combo.get(c.id, {"n": 0, "t": 0.0})
	var n := int(c.p.n)
	s.n = s.n + 1
	s.t = 1.8
	combo[c.id] = s
	var last: bool = s.n % n == 0
	var r: float = c.range * c.area * (1.35 if last else 1.0)
	var ang: float = 360.0 if last and c.p.has("round") else c.p.angle * (1.25 if last else 1.0)
	b.fx.add("arc", b.hero_pos + Vector2(0, -4), 0.26 if last else 0.18, {"r": r, "angle": minf(340.0, ang), "dir": dir.angle(), "side": 1.0 if s.n % 2 == 0 else -1.0, "col": b._tint(c, col(c)) if not last else Color("ffe08a")})
	Snd.play("slash", 0.7 if last else 1.1 + 0.15 * (s.n % n), 0.9)
	var hits: Array = b.in_arc(b.hero_pos, r, dir, ang)
	for e in hits:
		b.strike(e, c.dmg * (c.p.big if last else 1.0), c, {"src": b.hero_pos, "kb": 200.0 if last else 40.0})
	if last and not hits.is_empty():
		b.shake(2.6)
		b.add_rage(c.p.get("fin", 0.0))
		if c.p.has("finstun"):
			for e in live(hits):
				b.inflict(e, "stun", c.dmg)
		if c.p.has("finheal"):
			b.heal(G.st.hpmax * c.p.finheal)
	b._after(c, hits, b.hero_pos, dir)


func _chain(c: Dictionary, dir: Vector2, aim: Vector2) -> void:
	var cur: Vector2 = b.hero_pos
	var e: Enemy = b.arts.near(aim, 70.0)
	if e == null or e.position.distance_to(cur) > c.range:
		e = b.arts.near(cur + dir * 40, c.range)
	var seen: Array = []
	var m := 1.0
	var start := cur
	for i in int(c.p.n):
		if e == null:
			break
		seen.append(e)
		var from := cur
		var to := e.position
		var tid: int = e.get_instance_id()
		var mm := m
		b.later(0.05 * i, func():
			if c.p.has("jump"):
				b.fx.add("lance", from + Vector2(0, -7), 0.25, {"to": to + Vector2(0, -7), "w": 6.0, "col": col(c)})
				b.fx.add("ghost", to + Vector2(0, -10), 0.3, {"tex": b.hero_spr.texture, "col": col(c)})
			else:
				b.fx.add("bolt", from, 0.24, {"pts": Fx.jag(from + Vector2(0, -7), to + Vector2(0, -7)), "col": col(c)})
			Snd.play("select", 1.5 + 0.08 * i, 0.35, 0.05)
			var tgt := alive(tid)
			if tgt != null:
				b.strike(tgt, c.dmg * mm, c, {"src": from, "kb": 10.0}))
		m *= c.p.get("fall", 0.92) + c.p.get("grow", 0.0)
		cur = to
		var nx: Enemy = b.arts.near(cur, 120.0 * c.area, seen)
		# 적이 모자라면 이미 맞은 적 사이를 오간다
		if nx == null and c.p.has("again"):
			nx = b.arts.near(cur, 120.0 * c.area, [e])
			if nx == null and not e.dead:
				nx = e
		e = nx
	if seen.is_empty():
		b.add_rage(c.cost)
		b.cds[c.id] = 0.25
		return
	if c.p.has("jump") and not c.has("clone"):
		b.iframe = maxf(b.iframe, 0.05 * seen.size() + 0.25)
		b.hero_pos = (start if c.p.has("home") else cur + (cur - start).normalized() * 16.0)
		b._push_hero()
	b.later(0.05 * seen.size() + 0.02, func(): b._after(c, live(seen), cur, dir))


# ---------- 받아치기 ----------
## 막았으면 true. 예고 공격도 막는다
func try_parry(src: Enemy) -> bool:
	if parry.is_empty():
		return false
	var c: Dictionary = parry.c
	parry.n -= 1
	if parry.n <= 0:
		parry = {}
	b.iframe = maxf(b.iframe, 0.45)
	var hp: Vector2 = b.hero_pos
	var r: float = c.range * c.area * 1.25
	b.fx.num(hp + Vector2(0, -28), "받아치기!", Color("ffe08a"), 12)
	b.fx.add("ring", hp, 0.35, {"r": r, "col": Color("ffe08a"), "w": 12.0})
	b.freeze = 0.06
	b.shake(3.4)
	Snd.play("hit", 1.5)
	b.add_rage(c.p.back)
	var hits: Array = b.in_circle(hp, r)
	if src != null and not src.dead and not hits.has(src) and c.p.has("far"):
		hits.append(src)
	for e in hits:
		b.strike(e, c.dmg * c.p.counter, c, {"src": hp, "kb": 220.0})
		if c.p.has("stun"):
			b.inflict(e, "stun", c.dmg)
	if c.p.has("heal"):
		b.heal(G.st.hpmax * c.p.heal)
	if c.p.has("buff"):
		b.bufs.dmg3 = {"v": c.p.buff, "t": 4.0}
	return true


# ---------- 자동 시전 ----------
func auto(c: Dictionary, _dir: Vector2) -> void:
	if c.cost > 0 and b.rage() < c.cost + b._reserve():
		return
	var hp: Vector2 = b.hero_pos
	if b.enemies.is_empty() or (c.form != "banner" and b.arts.near(hp, 260.0) == null):
		return
	var id: String = c.id
	match c.form:
		"cloud": clouds.append({"c": c, "t": c.p.dur, "tick": 0.2, "pos": hp})
		"turret":
			if turrets.size() >= int(c.p.get("max", 1)):
				return
			turrets.append({"c": c, "t": c.p.dur, "tick": 0.3, "pos": hp, "id": id})
		"banner":
			if b.in_circle(hp, c.range * 1.4).size() < 2 and b.boss == null:
				return
			banners.append({"c": c, "t": c.p.dur, "tick": 0.0, "pos": hp})
		"ally":
			for i in int(c.p.n):
				allies.append({"c": c, "t": c.p.dur, "tick": 0.0, "pos": hp + Vector2(-20 + 40 * i, -6), "flip": false, "hop": randf() * 6.0})
	b.add_rage(-c.cost)
	b.cds[id] = c.cd
	Snd.play("select", 0.7, 0.6)


# ---------- 기동기 ----------
func move(c: Dictionary, _go: Vector2, dir: Vector2) -> void:
	var hp: Vector2 = b.hero_pos
	if c.p.has("gain"):
		b.add_rage(c.p.gain)
	match c.form:
		"jump":
			if c.p.has("drop"):
				b._area_hit(hp, 46.0, c.dmg * c.p.drop, [], col(c))
			b.leap = {"c": c, "from": hp, "to": hp + (b.in_aim - hp).limit_length(c.p.reach), "t": 0.0, "dur": 0.4, "dir": dir}
		"sprint":
			sprint = {"c": c, "t": c.p.dur, "tick": 0.0}
			if c.p.has("evade"):
				b.evade_up("sprint", c.p.evade, c.p.dur)
			if c.p.has("speed"):
				b.bufs.speed2 = {"v": c.p.speed, "t": c.p.dur}
			b.iframe = maxf(b.iframe, 0.25)


# ---------- 매 프레임 ----------
func tick(dt: float) -> void:
	time += dt
	for k in combo.keys():
		combo[k].t -= dt
		if combo[k].t <= 0.0:
			combo.erase(k)
	if not parry.is_empty():
		parry.t -= dt
		if parry.t <= 0.0:
			parry = {}
	_walls(dt)
	_saws(dt)
	_stakes(dt)
	_clouds(dt)
	_turrets(dt)
	_banners(dt)
	_allies(dt)
	if not sprint.is_empty():
		sprint.t -= dt
		sprint.tick -= dt
		var c: Dictionary = sprint.c
		if randf() < 0.6:
			b.fx.add("disc", b.hero_pos + Vector2(0, -6), 0.25, {"r": 7.0, "col": Color(col(c), 0.45)})
		if sprint.tick <= 0.0:
			sprint.tick = 0.3
			for e in b.in_circle(b.hero_pos, c.range * c.area):
				b.strike(e, c.dmg, c, {"src": b.hero_pos, "kb": 120.0})
			if c.p.has("trail"):
				b.zones.append({"pos": b.hero_pos, "r": 20.0, "t": 2.0, "tick": 0.0, "dmg": c.dmg * c.p.trail, "k": "fire"})
		if sprint.t <= 0.0:
			if c.p.has("end"):
				b._area_hit(b.hero_pos, 64.0, c.dmg * c.p.end, [], col(c))
			sprint = {}
	queue_redraw()


func _walls(dt: float) -> void:
	for i in range(walls.size() - 1, -1, -1):
		var w := walls[i]
		var c: Dictionary = w.c
		w.t -= dt
		w.tick -= dt
		if c.p.has("walk"):
			w.a += w.d * c.p.walk * dt
			w.z += w.d * c.p.walk * dt
		var hits: Array = b.enemies.filter(func(e): return Geometry2D.get_closest_point_to_segment(e.position, w.a, w.z).distance_to(e.position) < e.r + 9)
		if c.p.has("block"):
			for e in hits:
				if not e.boss:
					var q := Geometry2D.get_closest_point_to_segment(e.position, w.a, w.z)
					e.position += (e.position - q).normalized() * c.p.block * dt
		if w.tick <= 0.0:
			w.tick = c.p.tick
			for e in hits:
				b.strike(e, c.dmg, c, {"src": e.position, "kb": 0.0})
			if w.first and not hits.is_empty():
				w.first = false
				b._after(c, live(hits), (w.a + w.z) * 0.5, w.d)
			if not hits.is_empty():
				Snd.play("hit", 1.3, 0.25, 0.1)
		if w.t <= 0.0:
			walls.remove_at(i)
			if c.p.has("end"):
				for j in 4:
					b._area_hit(w.a.lerp(w.z, (j + 0.5) / 4.0), 40.0, c.dmg * c.p.end, [], col(c))
				b.shake(2.0)


func _saws(dt: float) -> void:
	for i in range(saws.size() - 1, -1, -1):
		var s := saws[i]
		var c: Dictionary = s.c
		s.t -= dt
		s.tick -= dt
		if c.p.has("seek"):
			var t: Enemy = b.arts.near(s.pos, 160.0)
			if t != null:
				s.vel = s.vel.move_toward((t.position - s.pos).normalized() * c.p.speed, 260.0 * dt)
		if c.p.has("ret") and not s.back and s.t < c.p.dur * 0.5:
			s.back = true
			s.vel = -s.vel
		s.pos += s.vel * dt
		if s.pos.x < 10 or s.pos.x > Battle.W - 10:
			s.vel.x *= -1
		if s.pos.y < 10 or s.pos.y > Battle.H - 10:
			s.vel.y *= -1
		s.pos = s.pos.clamp(Vector2(10, 10), Vector2(Battle.W - 10, Battle.H - 10))
		var r: float = c.range * c.area
		if c.p.has("pull"):
			for e in b.in_circle(s.pos, r * 1.9):
				if not e.boss:
					e.position = e.position.move_toward(s.pos, c.p.pull * dt)
		if s.tick <= 0.0:
			s.tick = c.p.tick
			var hits: Array = b.in_circle(s.pos, r)
			for e in hits:
				b.strike(e, c.dmg, c, {"src": s.pos, "kb": 8.0})
			if s.first and not hits.is_empty():
				s.first = false
				b._after(c, live(hits), s.pos, s.vel.normalized())
			if not hits.is_empty():
				Snd.play("slash", 1.5, 0.25, 0.1)
		if s.t <= 0.0:
			saws.remove_at(i)
			if c.p.has("end"):
				b._area_hit(s.pos, r * 1.8, c.dmg * c.p.end, [], col(c))
				b.shake(2.2)


func _stakes(dt: float) -> void:
	for i in range(stakes.size() - 1, -1, -1):
		var s := stakes[i]
		var c: Dictionary = s.c
		if s.on == null:
			s.pos += s.vel * dt
			s.life -= dt
			for e in b.enemies:
				if e.position.distance_to(s.pos + Vector2(0, 6)) < e.r + 7:
					s.on = e
					b.strike(e, c.dmg, c, {"src": s.pos - s.vel * 0.1, "kb": 10.0})
					break
			if s.on == null and s.life > 0.0:
				continue
			if s.on == null:
				s.on = false
		var on_enemy: bool = typeof(s.on) == TYPE_OBJECT and is_instance_valid(s.on) and not s.on.dead
		if on_enemy:
			s.pos = s.on.position + Vector2(0, -8)
		s.t -= dt
		if s.t <= 0.0 or (not on_enemy and typeof(s.on) == TYPE_OBJECT):
			stakes.remove_at(i)
			var r: float = c.p.boom * c.area
			b.fx.add("ring", s.pos, 0.35, {"r": r, "col": col(c), "w": 10.0})
			b.fx.burst(s.pos, col(c), 14, 170, 3.5)
			Snd.play("hit", 0.7, 0.7)
			b.shake(1.5)
			var hits: Array = b.in_circle(s.pos, r)
			for e in hits:
				b.strike(e, c.dmg * c.p.blast, c, {"src": s.pos, "kb": 90.0})
			if s.main:
				b._after(c, live(hits), s.pos, Vector2.RIGHT)
			if s.gen < int(c.p.get("split", 0)) and stakes.size() < 24:
				for e in live(hits).slice(0, 3):
					stakes.append({"c": c, "pos": e.position, "vel": Vector2.ZERO, "life": 0.0, "on": e, "t": c.p.delay * 0.7, "main": false, "gen": s.gen + 1})


func _clouds(dt: float) -> void:
	for i in range(clouds.size() - 1, -1, -1):
		var q := clouds[i]
		var c: Dictionary = q.c
		q.t -= dt
		q.tick -= dt
		q.pos = q.pos.lerp(b.hero_pos + Vector2(0, -46), 1.0 - exp(-4.0 * dt))
		if q.tick <= 0.0:
			q.tick = c.p.tick
			var near: Array = b.in_circle(b.hero_pos, c.range * c.area)
			near.shuffle()
			for e in near.slice(0, int(c.p.n)):
				var to: Vector2 = e.position + Vector2(0, -6)
				if c.p.look == "crow":
					b.fx.add("lance", q.pos + Vector2(randf_range(-16, 16), 0), 0.2, {"to": to, "w": 5.0, "col": Color("3a3450")})
				else:
					b.fx.add("bolt", q.pos, 0.22, {"pts": Fx.jag(q.pos, to, 6.0), "col": col(c)})
				b.strike(e, c.dmg, c, {"src": q.pos, "kb": 0.0})
				if c.p.has("boom"):
					b._area_hit(e.position, 34.0 * c.area, c.dmg * c.p.boom, [], col(c), e)
				Snd.play("select", 1.7, 0.25, 0.08)
			if not near.is_empty() and c.p.has("res"):
				b.add_rage(c.p.res)
		if q.t <= 0.0:
			clouds.remove_at(i)


func _turrets(dt: float) -> void:
	for i in range(turrets.size() - 1, -1, -1):
		var q := turrets[i]
		var c: Dictionary = q.c
		q.t -= dt
		q.tick -= dt
		if q.tick <= 0.0:
			var e: Enemy = b.arts.near(q.pos, c.range * c.area)
			if e != null:
				q.tick = c.p.tick
				var d: Vector2 = (e.position - q.pos).normalized()
				var n := int(c.p.n)
				for j in n:
					b.arts.shoot(c, q.pos + Vector2(0, -16), d.rotated((j - (n - 1) / 2.0) * 0.2) * 300.0, {"pierce": int(c.p.get("pierce", 0)), "boom": c.p.get("boom", 0.0), "life": c.range / 300.0, "r": 6.0})
				Snd.play("slash", 1.7, 0.3, 0.1)
		if q.t <= 0.0:
			turrets.remove_at(i)
			if c.p.has("end"):
				b._area_hit(q.pos, 60.0, c.dmg * c.p.end, [], col(c))


func _banners(dt: float) -> void:
	for i in range(banners.size() - 1, -1, -1):
		var q := banners[i]
		var c: Dictionary = q.c
		var r: float = c.range * c.area
		q.t -= dt
		q.tick -= dt
		if q.tick <= 0.0:
			q.tick = 0.5
			for e in b.in_circle(q.pos, r):
				b.strike(e, c.dmg, c, {"src": q.pos, "kb": 0.0})
			if b.hero_pos.distance_to(q.pos) < r:
				b.bufs.dmg4 = {"v": c.p.power + 0.01 * (c.lv - 1), "t": 0.7}
				b.add_rage(c.p.get("res", 0.0) * 0.5)
				if c.p.has("heal"):
					b.heal(G.st.hpmax * c.p.heal * 0.5)
				if c.p.has("speed"):
					b.bufs.speed2 = {"v": c.p.speed, "t": 0.7}
		if q.t <= 0.0:
			banners.remove_at(i)


func _allies(dt: float) -> void:
	for i in range(allies.size() - 1, -1, -1):
		var q := allies[i]
		var c: Dictionary = q.c
		q.t -= dt
		q.tick -= dt
		var e: Enemy = b.arts.near(q.pos, 300.0)
		var r: float = c.range * c.area
		var to: Vector2 = b.hero_pos + Vector2(-26, 0) if e == null else e.position
		if q.pos.distance_to(to) > (r * 0.6 if e != null else 8.0):
			q.pos = q.pos.move_toward(to, c.p.speed * dt)
			q.flip = to.x < q.pos.x
			q.hop += dt * 14.0
		elif e != null and q.tick <= 0.0:
			q.tick = c.p.tick
			var hits: Array = b.in_circle(q.pos, r)
			b.fx.add("arc", q.pos + Vector2(0, -5), 0.2, {"r": r, "angle": 200.0, "dir": (e.position - q.pos).angle(), "col": col(c)})
			for x in hits:
				b.strike(x, c.dmg, c, {"src": q.pos, "kb": 40.0})
			if c.p.has("res"):
				b.add_rage(c.p.res)
			Snd.play("slash", 1.0, 0.35, 0.1)
		if q.t <= 0.0:
			allies.remove_at(i)
			b.fx.burst(q.pos, col(c), 12, 100, 3.0)
			if c.p.has("end"):
				b._area_hit(q.pos, 62.0, c.dmg * c.p.end, [], col(c))


# ---------- 그리기 ----------
func _draw() -> void:
	for q in banners:
		var r: float = q.c.range * q.c.area
		var k := col(q.c)
		draw_circle(q.pos, r, Color(k, 0.10))
		draw_arc(q.pos, r, 0, TAU, 44, Color(k, 0.6), 1.6)
		draw_line(q.pos, q.pos + Vector2(0, -42), Color("6a4a3a"), 3.0)
		var wv := sin(time * 6.0) * 3.0
		draw_colored_polygon(PackedVector2Array([q.pos + Vector2(1, -42), q.pos + Vector2(24, -38 + wv), q.pos + Vector2(20, -30 + wv), q.pos + Vector2(24, -23 + wv), q.pos + Vector2(1, -24)]), k)
	for w in walls:
		var c: Dictionary = w.c
		var k2 := col(c)
		var a := clampf(w.t * 2.0, 0, 1)
		draw_line(w.a, w.z, Color(k2, 0.28 * a), 16.0)
		var n := maxi(4, int(w.a.distance_to(w.z) / 9.0))
		for i in n + 1:
			var p: Vector2 = w.a.lerp(w.z, float(i) / n)
			match c.p.look:
				"fire":
					var h := 15.0 + 8.0 * sin(time * 11.0 + i * 2.1)
					draw_colored_polygon(PackedVector2Array([p + Vector2(-5, 2), p + Vector2(0, -h), p + Vector2(5, 2)]), Color(k2, 0.85 * a))
					draw_colored_polygon(PackedVector2Array([p + Vector2(-2.5, 2), p + Vector2(0, -h * 0.55), p + Vector2(2.5, 2)]), Color(1, 0.95, 0.6, 0.9 * a))
				"wire":
					draw_line(p + Vector2(-4, -8), p + Vector2(4, -2), Color(0.9, 0.95, 1.0, a), 1.4)
					draw_line(p + Vector2(4, -8), p + Vector2(-4, -2), Color(0.9, 0.95, 1.0, a), 1.4)
				_:
					draw_line(p + Vector2(0, 2), p + Vector2(0, -20), Color("8a6a4a", a), 2.4)
					draw_colored_polygon(PackedVector2Array([p + Vector2(-3.5, -18), p + Vector2(0, -28), p + Vector2(3.5, -18)]), Color(k2, a))
	for s in saws:
		var c2: Dictionary = s.c
		var r2: float = c2.range * c2.area
		var k3: Color = b._tint(c2, col(c2))
		match c2.p.look:
			"wind":
				for i in 6:
					var h2 := i * 7.0
					draw_arc(s.pos + Vector2(sin(time * 7 + i) * 3, -h2), r2 * (0.35 + 0.13 * i), time * 12 + i, time * 12 + i + 4.4, 18, Color(k3, 0.75 - 0.07 * i), 2.6)
			"rock":
				draw_circle(s.pos + Vector2(0, 3), r2, Color(0, 0, 0, 0.3))
				draw_circle(s.pos + Vector2(0, -r2 * 0.5), r2 * 0.85, k3.darkened(0.35))
				draw_circle(s.pos + Vector2(-2, -r2 * 0.6), r2 * 0.7, k3)
				for i in 3:
					var a2: float = time * 7.0 + i * 2.1
					draw_circle(s.pos + Vector2(cos(a2) * r2 * 0.4, -r2 * 0.5 + sin(a2) * r2 * 0.4), r2 * 0.14, k3.darkened(0.4))
			_:
				var pts := PackedVector2Array()
				for i in 20:
					pts.append(s.pos + Vector2(0, -6) + Vector2.from_angle(time * 20.0 + TAU * i / 20) * (r2 if i % 2 == 0 else r2 * 0.72))
				draw_colored_polygon(pts, k3)
				draw_circle(s.pos + Vector2(0, -6), r2 * 0.3, Color("2a2438"))
	for s2 in stakes:
		var k4 := col(s2.c)
		var blink := 0.5 + 0.5 * sin(time * (14.0 + 20.0 * (1.0 - s2.t)))
		draw_circle(s2.pos, 5.5, Color("2a2438"))
		draw_circle(s2.pos, 3.6, k4.lerp(Color.WHITE, blink))
		draw_line(s2.pos, s2.pos + Vector2(5, -8), Color("cbb8a0"), 1.6)
	for q2 in turrets:
		var k5 := col(q2.c)
		draw_circle(q2.pos, 9, Color(0, 0, 0, 0.3))
		if q2.c.p.look == "crystal":
			var y := sin(time * 3.0) * 2.0
			draw_colored_polygon(PackedVector2Array([q2.pos + Vector2(0, -30 + y), q2.pos + Vector2(8, -17 + y), q2.pos + Vector2(0, -3 + y), q2.pos + Vector2(-8, -17 + y)]), k5)
			draw_colored_polygon(PackedVector2Array([q2.pos + Vector2(0, -30 + y), q2.pos + Vector2(3, -17 + y), q2.pos + Vector2(0, -3 + y)]), k5.lightened(0.5))
		else:
			for x in [-7, 0, 7]:
				draw_line(q2.pos + Vector2(0, -12), q2.pos + Vector2(x, 1), Color("7a5a3a"), 2.4)
			var e: Enemy = b.arts.near(q2.pos, 260.0)
			var d: Vector2 = Vector2.RIGHT if e == null else (e.position - q2.pos).normalized()
			draw_line(q2.pos + Vector2(0, -14) - d * 6, q2.pos + Vector2(0, -14) + d * 11, Color("cfd3e6"), 3.0)
			draw_arc(q2.pos + Vector2(0, -14), 9, d.angle() - 1.1, d.angle() + 1.1, 10, Color("a5784a"), 2.6)
	for q3 in clouds:
		if q3.c.p.look == "crow":
			for i in 6:
				var p2: Vector2 = q3.pos + Vector2(cos(time * 3 + i * 1.05) * 24, sin(time * 4 + i * 1.7) * 9)
				var f := sin(time * 16 + i) * 5
				draw_polyline(PackedVector2Array([p2 + Vector2(-7, -f), p2, p2 + Vector2(7, -f)]), Color("16131f"), 3.0)
				draw_circle(p2, 2.4, Color("16131f"))
		else:
			for i in 6:
				draw_circle(q3.pos + Vector2(-20 + i * 8, sin(i * 2.0 + time * 2) * 2.5), 8.5 + (i % 3) * 2, Color(0.35, 0.36, 0.5, 0.85))
	for q4 in allies:
		var tx: Texture2D = b.hero_spr.texture if q4.c.p.look == "hero" else DB.tex("enemies/enemy_" + q4.c.p.look)
		var sz: Vector2 = tx.get_size() * (0.56 if q4.c.p.look == "hero" else 0.42) * q4.c.p.get("size", 1.0)
		var top: Vector2 = q4.pos + Vector2(-sz.x / 2, -sz.y * 0.92 - absf(sin(q4.hop)) * 4)
		draw_circle(q4.pos, sz.x * 0.25, Color(0, 0, 0, 0.25))
		draw_texture_rect(tx, Rect2(top + (Vector2(sz.x, 0) if q4.flip else Vector2.ZERO), Vector2(-sz.x if q4.flip else sz.x, sz.y)), false, Color(col(q4.c).lightened(0.15), 0.8 * minf(1.0, q4.t * 2.0)))
	if not parry.is_empty():
		var hp: Vector2 = b.hero_pos + Vector2(0, -8)
		draw_circle(hp, 19, Color(1, 0.9, 0.55, 0.16))
		draw_arc(hp, 19, -PI / 2, -PI / 2 + TAU * parry.t / parry.c.p.dur, 32, Color("ffe08a"), 2.6)
