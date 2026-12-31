class_name Enemy
extends Node2D
## 몬스터 한 마리(보스 포함). 이동·상태이상·공격. battle이 매 프레임 tick을 부른다.

var b            # Battle
var def: Dictionary
var hp := 1.0
var hpmax := 1.0
var dmg := 1.0
var spd := 40.0
var r := 6.0
var xp := 1.0
var elite := false
var boss := false
var dead := false
var stolen := 0
var spr: Sprite2D
var base_scale := 1.0
var tint := Color.WHITE
var knock := Vector2.ZERO
var flash := 0.0
var atk_cd := 0.0
var act_cd := 1.0
var spawn_t := 0.6
var state := ""
var state_t := 0.0
var aim := Vector2.ZERO
var moving := true
var wob := randf() * TAU
var bar := false
# 상태이상: 이름 -> 남은 시간. dot은 초당 피해
var s := {}
var bleed_n := 0
var bleed_dps := 0.0
var burn_dps := 0.0
var poison_n := 0
var poison_dps := 0.0
var frost_n := 0
var frozen := 0.0
var dot_t := 0.0
var para_t := 0.0
# 보스
var pat := {}
var phase := 0
var last_pat := ""


func setup(battle, d: Dictionary, sc: Dictionary, is_elite := false, is_boss := false) -> void:
	b = battle
	def = d
	elite = is_elite
	boss = is_boss
	hpmax = d.hp * sc.hp * (DB.diff.eliteHp if elite else 1.0) * (DB.diff.bossHp if boss else 1.0)
	if boss:
		hpmax = d.hp * sc.hp / DB.balance.mob.hp * DB.balance.boss_hp * Story.boss_hp(d.id)
	hp = hpmax
	dmg = d.damage * sc.dmg * (DB.diff.eliteDmg if elite else 1.0)
	spd = d.speed * DB.balance.mob.speed * randf_range(0.92, 1.08)
	r = d.radius * (1.5 if elite else 1.0) * 1.15
	xp = d.xp * (6.0 if elite else 1.0)
	spr = Sprite2D.new()
	var t: Texture2D
	if boss:
		t = DB.tex("bosses/" + {"boss_1": "boss_skeleton_king", "boss_2": "boss_necromancer_boss", "boss_3": "boss_great_demon", "boss_final": "boss_demon_king"}[d.id])
	else:
		t = DB.tex("enemies/enemy_" + str(d.id))
		if t == null:
			t = DB.tex("enemies/enemy_goblin")
	spr.texture = t
	base_scale = 1.0 / 3.0 * (1.35 if boss else 1.0)
	if not boss:
		base_scale *= clampf(d.radius / 6.0, 0.8, 1.5) * (1.45 if elite else 1.0)
	spr.scale = Vector2.ONE * base_scale
	spr.offset.y = -t.get_height() * 0.42
	add_child(spr)
	if boss:
		pat = DB.patterns[d.id]
		act_cd = 2.0
		spawn_t = 1.2


func height() -> float:
	return spr.texture.get_height() * base_scale


func stopped() -> bool:
	return frozen > 0.0 or s.has("stun") or (s.has("para") and para_t < 0.4)


func has_status(n: String) -> bool:
	if n == "any":
		return not s.is_empty()
	return s.has(n)


func tick(dt: float) -> void:
	flash = maxf(0.0, flash - dt)
	atk_cd -= dt
	_status(dt)
	if dead:
		return
	if spawn_t > 0.0:
		spawn_t -= dt
		modulate.a = 1.0 - clampf(spawn_t, 0, 0.6)
		if spawn_t <= 0.0:
			modulate.a = 1.0
	position += knock * dt
	knock *= maxf(0.0, 1.0 - 9.0 * dt)
	moving = false
	if spawn_t <= 0.0 and not stopped():
		if boss:
			_boss(dt)
		else:
			_think(dt)
	b.collide(self, dt)
	_look(dt)


func slow_mult() -> float:
	var m := 1.0
	if s.has("slow"):
		m *= 1.0 - 0.4 * (0.5 if boss else 1.0)
	if s.has("frost"):
		m *= 1.0 - 0.09 * frost_n * (0.5 if boss else 1.0)
	return m


func _go(dir: Vector2, k: float, dt: float) -> void:
	moving = true
	position += dir * spd * k * slow_mult() * dt
	if absf(dir.x) > 0.1:
		spr.flip_h = dir.x < 0


func _think(dt: float) -> void:
	var to: Vector2 = b.lure - position
	var dist := to.length()
	var dir := to / maxf(dist, 0.01)
	act_cd -= dt
	if state == "windup":
		state_t -= dt
		if state_t <= 0.0:
			state = "rush"
			state_t = 0.45
		return
	if state == "rush":
		state_t -= dt
		moving = true
		position += aim * def.charge.speed * slow_mult() * dt
		_touch(dist)
		if state_t <= 0.0:
			state = ""
			act_cd = def.charge.cd
		return
	if state == "flee":
		state_t -= dt
		_go(-dir, 2.2, dt)
		if state_t <= 0.0:
			b.remove_enemy(self)
		return
	match def.behavior:
		"charge":
			if act_cd <= 0.0 and dist < def.charge.range:
				state = "windup"
				state_t = 0.55
				aim = dir
				return
		"ranged":
			var rg: float = def.ranged.range
			if act_cd <= 0.0 and dist < rg * 1.15:
				act_cd = def.ranged.cd * randf_range(0.9, 1.3)
				b.enemy_shot(position + Vector2(0, -8), dir * def.ranged.speed, dmg, def.ranged.proj)
			if dist < rg * 0.55:
				_go(-dir, 0.7, dt)
			elif dist > rg * 0.9:
				_go(b.steer(self, dir), 1.0, dt)
			return
	_go(b.steer(self, dir), 1.0, dt)
	_touch(dist)


func _touch(dist: float) -> void:
	if dist < r + 8.0 and atk_cd <= 0.0:
		atk_cd = 0.9
		if b.hero_hit(dmg, self) and def.get("behavior", "") == "thief" and state != "flee" and int(G.run.hero.gold) > 0:
			stolen = mini(int(G.run.hero.gold), 5 + 3 * int(G.run.map.floor))
			G.run.hero.gold = int(G.run.hero.gold) - stolen
			state = "flee"
			state_t = 5.0
			b.fx.num(position, "금화 도둑!", Color("ffd24a"), 9)


# ---------- 상태이상 ----------
func add_status(n: String, hit: float, stacks := 1, power := 1.0) -> bool:
	var pw: float = power + b.status_power(n)
	var had := s.has(n)
	match n:
		"bleed":
			bleed_n = mini(8, bleed_n + stacks)
			var one = hit * 0.14 * pw * G.st.status_dmg
			bleed_dps = minf(maxf(bleed_dps, one * 8.0), bleed_dps + one * stacks)
			s.bleed = 4.0
		"burn":
			burn_dps = maxf(burn_dps, hit * 0.34 * pw * G.st.status_dmg)
			s.burn = 4.0
		"poison":
			poison_n = mini(12, poison_n + stacks)
			var pone: float = hit * 0.11 * pw * G.st.status_dmg
			poison_dps = minf(maxf(poison_dps, pone * 12.0), poison_dps + pone * stacks)
			s.poison = 6.0
		"mark": s.mark = 8.0
		"para":
			s.para = 4.0 * (0.5 if boss else 1.0) * pw
			if not had:
				para_t = 0.0
		"stun":
			if boss and act_cd > 100.0:
				return false
			s.stun = maxf(s.get("stun", 0.0), 1.0 * pw * (0.25 if boss else 0.6 if elite else 1.0))
		"slow": s.slow = 2.5 * pw
		"frost":
			if frozen > 0.0:
				return false
			frost_n += stacks
			s.frost = 5.0
			if frost_n >= 5:
				frost_n = 0
				frozen = 1.6 * pw * (0.3 if boss else 1.0)
				b.fx.burst(position + Vector2(0, -8), DB.STATUS.frost.color, 8, 70)
		"vuln": s.vuln = 4.0 * pw
	return not had


func clear_bleed() -> float:
	var left: float = bleed_dps * s.get("bleed", 0.0)
	s.erase("bleed")
	bleed_n = 0
	bleed_dps = 0.0
	return left


func _status(dt: float) -> void:
	if frozen > 0.0:
		frozen -= dt
	if s.is_empty():
		return
	para_t = fmod(para_t + dt, 1.1)
	dot_t += dt
	for k in s.keys():
		s[k] -= dt
		if s[k] <= 0.0:
			s.erase(k)
			match k:
				"bleed":
					bleed_n = 0
					bleed_dps = 0.0
				"burn": burn_dps = 0.0
				"poison":
					poison_n = 0
					poison_dps = 0.0
				"frost": frost_n = 0
	if dot_t >= 0.5:
		dot_t -= 0.5
		if s.has("bleed"):
			b.dot(self, bleed_dps * 0.5 * (1.5 if moving else 1.0), "bleed")
		if s.has("burn") and not dead:
			b.dot(self, burn_dps * 0.5, "burn")
		if s.has("poison") and not dead:
			b.dot(self, poison_dps * 0.5, "poison")


# ---------- 보스 ----------
func _boss(dt: float) -> void:
	var to: Vector2 = b.lure - position
	var dist := to.length()
	var dir := to / maxf(dist, 0.01)
	if phase == 0 and hp < hpmax * pat.phase2At:
		phase = 1
		b.fx.add("ring", position, 0.6, {"r": 130.0, "col": Color("ff4a4a"), "w": 10.0})
		b.shake(4.0)
		Snd.play("hurt", 0.5)
	if state == "windup":
		state_t -= dt
		if state_t <= 0.0:
			state = "rush"
			state_t = 0.55
		return
	if state == "rush":
		state_t -= dt
		moving = true
		position += aim * 330.0 * dt
		_touch(dist)
		if state_t <= 0.0:
			state = ""
		return
	if state == "hold":
		state_t -= dt
		if state_t <= 0.0:
			state = ""
		return
	act_cd -= dt
	if act_cd <= 0.0:
		act_cd = pat.interval[phase]
		_pattern(dist, dir)
		return
	if dist > r + 6:
		_go(dir, 1.25 if phase == 1 else 1.0, dt)
	_touch(dist)


func _pattern(dist: float, dir: Vector2) -> void:
	var w := {}
	var tot := 0.0
	for k in pat.weights:
		var v: float = pat.weights[k]
		if v <= 0 or (phase == 0 and pat.phase2Only.has(k)) or k == last_pat:
			continue
		if k == "summon" and b.enemies.size() > int(DB.balance.boss_minions):
			continue
		if k == "slam":
			v *= 3.0 if dist < 70 else 0.1
		if k == "charge" and dist > 110:
			v *= 2.0
		w[k] = v
		tot += v
	var x := randf() * tot
	var pick := "ring"
	for k in w:
		x -= w[k]
		if x <= 0:
			pick = k
			break
	last_pat = pick
	var here := position
	match pick:
		"charge":
			state = "windup"
			state_t = pat.telegraph[phase]
			aim = dir
			b.ground.add("warnline", here, state_t, {"to": here + dir * 185.0, "w": r * 2.2})
		"summon":
			state = "hold"
			state_t = 0.6
			var id: String = pat.minion if pat.minion != "" else DB.spawns[str(mini(4, int(G.run.map.floor)))][0][0]
			for i in int(pat.summon[phase]):
				b.spawn(id, here + Vector2.from_angle(TAU * i / pat.summon[phase]) * 46.0)
		"ring":
			state = "hold"
			state_t = 0.5
			for wv in int(pat.waves[phase]):
				b.later(0.25 + wv * 0.35, func():
					if dead: return
					var n := int(pat.bullets[phase])
					for i in n:
						b.enemy_shot(position + Vector2(0, -14), Vector2.from_angle(TAU * (i + wv * 0.5) / n) * 95.0, dmg * 0.7, "proj_fire" if def.id != "boss_1" else "proj_bone"))
		"zone":
			for i in int(pat.zones[phase]):
				var p: Vector2 = b.lure if i == 0 else b.lure + Vector2.from_angle(randf() * TAU) * randf_range(35, 120)
				b.enemy_blast(p, 30.0, 1.0 + i * 0.1, dmg)
		"slam":
			state = "hold"
			state_t = 0.75
			b.enemy_blast(here, 66.0, 0.7, dmg * 1.2)
		"cross":
			state = "hold"
			state_t = 1.0
			var n2 := 4 if phase == 0 else 8
			var off := randf() * TAU
			for i in n2:
				b.enemy_beam(here, here + Vector2.from_angle(off + TAU * i / n2) * 330.0, 16.0, 0.9, dmg)


# ---------- 그리기 ----------
func _look(dt: float) -> void:
	wob += dt * (11.0 if moving else 3.0)
	var h := absf(sin(wob)) * (2.0 if moving else 0.0)
	var sq := 1.0 + sin(wob * 2.0) * (0.05 if moving else 0.02)
	spr.position.y = -h
	spr.rotation = sin(wob) * (0.07 if moving else 0.0)
	spr.scale = Vector2(base_scale * (2.0 - sq), base_scale * sq)
	var c := Color.WHITE
	if elite:
		c = Color(1.0, 0.86, 0.7)
	if def.has("tint") and not boss:
		c = Color.hex((int(def.tint) << 8) | 0xff)
	if frozen > 0.0:
		c = Color(0.45, 0.8, 1.3)
	elif s.has("frost"):
		c = c.lerp(Color(0.6, 0.88, 1.15), 0.2 * frost_n)
	elif s.has("poison"):
		c = c.lerp(Color(0.6, 1.15, 0.5), 0.3 + 0.03 * poison_n)
	elif s.has("burn"):
		c = c.lerp(Color(1.4, 0.75, 0.45), 0.35 + 0.15 * sin(wob * 3.0))
	if s.has("para") and para_t < 0.4:
		c = Color(1.4, 1.35, 0.6)
		spr.position.x = randf_range(-1, 1)
	else:
		spr.position.x = 0
	if state == "windup":
		c = Color(1.7, 0.6, 0.6)
	if flash > 0.0:
		c = Color(2.6, 2.6, 2.6)
	spr.modulate = c
	if bar or not s.is_empty() or frozen > 0.0 or elite:
		bar = true
		queue_redraw()


func _draw() -> void:
	draw_circle(Vector2(0, 0), r * 0.9, Color(0, 0, 0, 0.22))
	if boss:
		return
	var y := -height() * 0.92 - 5.0
	if hp < hpmax or elite:
		var w := maxf(14.0, r * 2.4)
		draw_rect(Rect2(-w / 2 - 1, y - 1, w + 2, 4), Color(0.05, 0.03, 0.08, 0.85))
		draw_rect(Rect2(-w / 2, y, w * clampf(hp / hpmax, 0, 1), 2), Color("ffb02e") if elite else Color("e0384a"))
	if s.has("mark"):
		draw_arc(Vector2(0, y - 12), 5.0, 0, TAU, 14, DB.STATUS.mark.color, 1.6)
		draw_circle(Vector2(0, y - 12), 1.5, DB.STATUS.mark.color)
	var i := 0
	var n := s.size()
	for k in s:
		draw_rect(Rect2(-n * 2.0 + i * 4.0, y - 5, 3, 3), DB.STATUS[k].color)
		i += 1
	if s.has("stun"):
		for j in 3:
			var a := wob * 1.2 + TAU * j / 3
			draw_circle(Vector2(cos(a) * 7, y + 2 + sin(a) * 2), 1.4, Color("ffe14a"))
