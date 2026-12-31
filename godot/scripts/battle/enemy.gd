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
var kit := false             # 기술을 쓰는 적(보스·엘리트)
var col := Color("ff5a3a")
var phase := 0
var last_move := ""
var cds := {}
var casting := 0.0
var cast_dur := 1.0
var cast_name := ""
var rush := {}
var spin := {}
var ult := {}
var guard := 0.0
var guard_max := 1.0
var air := 0.0
var air_dur := 1.0
var rage_t := 0.0
var rage_v := 0.0


func setup(battle, d: Dictionary, sc: Dictionary, is_elite := false, is_boss := false) -> void:
	b = battle
	def = d
	elite = is_elite
	boss = is_boss
	kit = d.has("moves")
	if kit:
		col = Color(d.col)
	hpmax = d.hp * sc.hp * (DB.diff.eliteHp if elite else 1.0) * (DB.diff.bossHp if boss else 1.0)
	if boss:
		hpmax = d.hp * sc.hp / DB.balance.mob.hp * DB.balance.boss_hp * Story.boss_hp(d.id)
	hp = hpmax
	dmg = d.damage * sc.dmg * (DB.diff.eliteDmg if elite else 1.0)
	spd = d.speed * DB.balance.mob.speed * randf_range(0.92, 1.08)
	r = d.radius * (1.5 if elite and not kit else 1.0) * 1.15
	xp = d.xp * (6.0 if elite else 1.0)
	spr = Sprite2D.new()
	var t: Texture2D
	if kit:
		t = DB.tex(d.art)
	else:
		t = DB.tex("enemies/enemy_" + str(d.id))
		if t == null:
			t = DB.tex("enemies/enemy_goblin")
	spr.texture = t
	base_scale = 1.0 / 3.0 * (d.scale if kit else 1.0)
	if not kit:
		base_scale *= clampf(d.radius / 6.0, 0.8, 1.5) * (1.45 if elite else 1.0)
	spr.scale = Vector2.ONE * base_scale
	spr.offset.y = -t.get_height() * 0.42
	add_child(spr)
	if boss:
		act_cd = 1.6
		spawn_t = 1.2


func height() -> float:
	return spr.texture.get_height() * base_scale


func stopped() -> bool:
	if guard > 0.0 or air > 0.0:
		return false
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
		if kit:
			_brain(dt)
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
			if air > 0.0 or guard > 0.0:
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


# ---------- 보스·엘리트 ----------
## 용사를 쫓아다니다가, 쓸 수 있는 기술 중 하나를 골라 시전한다
func _brain(dt: float) -> void:
	var to: Vector2 = b.lure - position
	var dist := to.length()
	var dir := to / maxf(dist, 0.01)
	for k in cds:
		cds[k] -= dt
	if rage_t > 0.0:
		rage_t -= dt
	if boss and phase == 0 and hp < hpmax * 0.5:
		phase = 1
		b.fx.add("ring", position, 0.6, {"r": 130.0, "col": Color("ff4a4a"), "w": 10.0})
		b.shake(4.0)
		Snd.play("hurt", 0.5)
	if not ult.is_empty():
		_ult(dt)
		return
	if not rush.is_empty():
		_rush(dt)
		return
	if not spin.is_empty():
		_spinning(dt, dir, dist)
		return
	if casting > 0.0:
		casting -= dt
		if absf(dir.x) > 0.1 and air <= 0.0 and casting > cast_dur - 0.2:
			spr.flip_h = dir.x < 0
		return
	cast_name = ""
	act_cd -= dt
	if act_cd <= 0.0:
		var mv := _choose(dist)
		if not mv.is_empty():
			cds[mv.name] = mv.cd * (0.8 if phase == 1 else 1.0)
			last_move = mv.name
			cast_name = mv.name
			casting = b.moves.cast(self, mv)
			cast_dur = casting
			var g: float = DB.foes.gap.boss[phase] if boss else DB.foes.gap.elite
			act_cd = g * (0.55 if mv.get("basic", false) else 1.0) * (1.0 - (rage_v if rage_t > 0.0 else 0.0)) * randf_range(0.85, 1.15)
			Snd.play("select", 0.5, 0.4, 0.2)
			return
	if dist > r + 14:
		_go(b.steer(self, dir), (1.25 if phase == 1 else 1.0) * (1.0 + (rage_v if rage_t > 0.0 else 0.0)), dt)


func _choose(dist: float) -> Dictionary:
	var c: Array = []
	var tot := 0.0
	for mv in def.moves:
		if cds.get(mv.name, 0.0) > 0.0 or (mv.get("p2", false) and phase == 0) or dist < mv.get("lo", 0) or dist > mv.get("hi", 9999):
			continue
		if mv.name == last_move and not mv.get("basic", false):
			continue
		if mv.steps[0].op == "summon" and b.enemies.size() > int(DB.balance.boss_minions):
			continue
		c.append(mv)
		tot += mv.w
	var x := randf() * tot
	for mv in c:
		x -= mv.w
		if x <= 0.0:
			return mv
	return {}


func _rush(dt: float) -> void:
	moving = true
	var s2: Dictionary = rush.s
	var stp := minf(rush.left, s2.sp * dt)
	position += rush.dir * stp
	rush.left -= stp
	spr.flip_h = rush.dir.x < 0
	if not rush.hit and position.distance_to(b.hero_pos) < s2.w * 0.5 + 7:
		rush.hit = true
		b.moves._hit(self, s2, position - rush.dir * 10)
	rush.drop -= stp
	if s2.has("leave") and rush.drop <= 0.0:
		rush.drop = 30.0
		b.moves.leave(position, 22.0, s2.leave, dmg)
	if randf() < 0.7:
		b.fx.add("ghost", position + Vector2(0, -height() * 0.42), 0.22, {"tex": spr.texture, "col": col}) if not boss else b.fx.burst(position, col, 2, 60, 3.0)
	if rush.left <= 0.0:
		rush = {}
		b.shake(2.0)


func _spinning(dt: float, dir: Vector2, dist: float) -> void:
	spin.t -= dt
	spin.tick -= dt
	if dist > 8:
		_go(dir, 1.75, dt)
	if spin.tick <= 0.0:
		spin.tick = 0.22
		b.fx.add("arc", position + Vector2(0, -6), 0.22, {"r": spin.r, "angle": 200.0, "dir": randf() * TAU, "col": col})
		Snd.play("slash", 0.7, 0.4, 0.05)
		if dist < spin.r + 3 and b.iframe <= 0.0:
			b.moves._hit(self, spin.s, position)
			spin.tick = 0.4
	if spin.t <= 0.0:
		spin = {}
		casting = 0.7


## 대기술: 시간 안에 방어막을 깨지 못하면 전장 전체가 터진다
func _ult(dt: float) -> void:
	ult.t -= dt
	if randf() < dt * 30:
		var a := randf() * TAU
		b.fx.burst(position + Vector2.from_angle(a) * 40, col, 1, 30, 3.0)
	if guard <= 0.0:
		ult = {}
		casting = 0.3
		cast_dur = 0.3
		cast_name = "무너짐"
		s.stun = 3.0
		s.vuln = 4.0
		b.fx.num(position + Vector2(0, -height()), "무너짐!", Color("ffd24a"), 16)
		b.fx.add("ring", position, 0.5, {"r": 90.0, "col": Color("ffd24a"), "w": 10.0})
		b.shake(6.0)
		Snd.play("hit", 0.4)
	elif ult.t <= 0.0:
		var d: float = ult.dmg
		ult = {}
		guard = 0.0
		casting = 1.0
		cast_dur = 1.0
		b.fx.add("ring", position, 0.6, {"r": 420.0, "col": col, "w": 26.0})
		b.shake(9.0)
		Snd.play("hit", 0.35)
		b.moves._hit(self, {"dmg": d}, position)


# ---------- 그리기 ----------
func _look(dt: float) -> void:
	wob += dt * (11.0 if moving else 3.0)
	var h := absf(sin(wob)) * (2.0 if moving else 0.0)
	var sq := 1.0 + sin(wob * 2.0) * (0.05 if moving else 0.02)
	if air > 0.0:
		air = maxf(0.001, air - dt)
		h = sin(clampf(1.0 - air / air_dur, 0, 1) * PI) * 210.0
	spr.position.y = -h
	spr.rotation = sin(wob) * (0.07 if moving else 0.0)
	spr.scale = Vector2(base_scale * (2.0 - sq), base_scale * sq)
	var c := Color.WHITE
	if elite and not kit:
		c = Color(1.0, 0.86, 0.7)
	if rage_t > 0.0:
		c = Color(1.35, 0.75, 0.6)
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
	if state == "windup" or (kit and casting > 0.0 and cast_name != "무너짐" and fmod(casting, 0.3) < 0.1):
		c = Color(1.7, 0.6, 0.6)
	if flash > 0.0:
		c = Color(2.6, 2.6, 2.6)
	spr.modulate = c
	if bar or not s.is_empty() or frozen > 0.0 or elite:
		bar = true
		queue_redraw()


func _draw() -> void:
	draw_circle(Vector2(0, 0), r * 0.9, Color(0, 0, 0, 0.22))
	if elite and kit:
		draw_arc(Vector2.ZERO, r * 1.25, 0, TAU, 28, Color(col, 0.7), 1.6)
	if guard > 0.0:
		draw_arc(Vector2(0, -height() * 0.4), height() * 0.55, 0, TAU, 40, Color(0.6, 0.85, 1.0, 0.8), 2.5)
		draw_circle(Vector2(0, -height() * 0.4), height() * 0.55, Color(0.5, 0.8, 1.0, 0.13))
	if boss:
		return
	var y := -height() * 0.92 - 5.0
	if hp < hpmax or elite:
		var w := maxf(14.0, r * (4.0 if kit else 2.4))
		draw_rect(Rect2(-w / 2 - 1, y - 1, w + 2, 4), Color(0.05, 0.03, 0.08, 0.85))
		draw_rect(Rect2(-w / 2, y, w * clampf(hp / hpmax, 0, 1), 2), Color("ffb02e") if elite else Color("e0384a"))
	if s.has("mark"):
		draw_arc(Vector2(0, y - 12), 5.0, 0, TAU, 14, DB.STATUS.mark.color, 1.6)
		draw_circle(Vector2(0, y - 12), 1.5, DB.STATUS.mark.color)
	if elite and kit:
		var f: Font = b.fx.font
		var cs: bool = cast_name != "" and casting > 0.0
		var nm: String = cast_name if cs else def.name
		var nw := f.get_string_size(nm, HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x
		draw_string_outline(f, Vector2(-nw / 2, y - 9), nm, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, 4, Color("16131f"))
		draw_string(f, Vector2(-nw / 2, y - 9), nm, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("ff9a7a") if cs else Color("ffd98a"))
	var i := 0
	var n := s.size()
	for k in s:
		draw_rect(Rect2(-n * 2.0 + i * 4.0, y - 5, 3, 3), DB.STATUS[k].color)
		i += 1
	if s.has("stun"):
		for j in 3:
			var a := wob * 1.2 + TAU * j / 3
			draw_circle(Vector2(cos(a) * 7, y + 2 + sin(a) * 2), 1.4, Color("ffe14a"))
