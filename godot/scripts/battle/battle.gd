class_name Battle
extends Node2D
## 전투 한 판. 용사 조작, 스킬 실행(형태별), 가지의 추가 효과, 웨이브, 투사체·장판.

signal finished(won: bool)

const W := 960.0
const H := 560.0

var room := "battle"         # battle / elite / duel / boss
var enemies: Array[Enemy] = []
var hero: Node2D
var hero_spr: Sprite2D
var hero_pos := Vector2(W / 2, H / 2)
var lure := Vector2(W / 2, H / 2)     # 몬스터가 쫓는 자리 (은신 중에는 사라진 자리)
var arts: Arts
var craft: Craft
var moves: Moves                        # 보스·엘리트의 기술과 땅의 예고
var shove := Vector2.ZERO              # 밀리거나 끌려가는 속도
var h_slow := 0.0
var sucks: Array[Dictionary] = []
var fx: Fx
var ground: Fx
var ents: Node2D
var shots: Node2D
var cam: Camera2D
var over := false
var started := false

var time_left := 0.0
var wave := 0
var queue: Array = []
var spawn_cd := 0.0
var scale_now := {}
var boss: Enemy
var want_elite := ""        # 시험용: 이 엘리트를 부른다
var earned_gold := 0
var xp_mult := 1.0

var cds := {}                # 스킬 id -> 남은 재사용 대기
var casting := {}
var dash := {}
var glide := {}              # 구르기·방패 돌파 중
var stock := {}              # 기동기 남은 횟수
var blink_from := {}         # 되돌아갈 자리
var leap := {}
var iframe := 0.0
var rage_gap := 0.0
var face := 1.0
var side := 1.0
var bufs := {}               # 이름 -> {v, t}
var shield := 0.0
var shield_t := 0.0
var shield_c := {}
var berserk := 0.0
var berserk_ext := 0.0
var berserk_c := {}
var counts := {}             # 세 박자 같은 횟수 세기
var spin_t := 0.0
var spin_a := 0.0
var spinning := false
var counter_cd := 0.0
var free_msg := 0.0
var crit_gate := 0.0
var dodge_gate := 0.0
var crit_n := 0
var crit_t := 0.0
var sure_crit := false
var spent := 0.0
var regen_acc := 0.0

var projs: Array[Dictionary] = []
var eshots: Array[Dictionary] = []
var zones: Array[Dictionary] = []
var timers: Array[Dictionary] = []
var totems: Array[Dictionary] = []
var blocks: Array[Dictionary] = []    # 기둥·구멍 (원)
var spikes: Array[Rect2] = []
var spike_t := 0.0
var spike_cd := 0.0
var grid := {}
var status_gate := {}
var shake_v := 0.0
var freeze := 0.0
var heal_acc := 0.0
var depth := 0
var stats := {"dmg": 0.0, "hits": 0, "taken": 0.0}

# 입력. 봇이나 화면이 바꿔 넣을 수 있다
var in_move := Vector2.ZERO
var in_aim := Vector2.ZERO
var in_l := false
var in_r := false
var in_space := false
var space_was := false
var bot := false


func _ready() -> void:
	y_sort_enabled = false
	var f := _Floor.new()
	f.b = self
	add_child(f)
	var f2 := _Floor.new()
	f2.b = self
	f2.dyn = true
	add_child(f2)
	ground = Fx.new()
	add_child(ground)
	moves = Moves.new()
	moves.b = self
	add_child(moves)
	ents = Node2D.new()
	ents.y_sort_enabled = true
	add_child(ents)
	shots = _Shots.new()
	shots.b = self
	add_child(shots)
	arts = Arts.new()
	arts.b = self
	add_child(arts)
	craft = Craft.new()
	craft.b = self
	add_child(craft)
	fx = Fx.new()
	add_child(fx)
	hero = _HeroNode.new()
	hero.b = self
	ents.add_child(hero)
	hero_spr = Sprite2D.new()
	hero_spr.texture = DB.hero_tex(G.run.hero.gender)
	hero_spr.scale = Vector2.ONE * 0.56
	hero_spr.offset.y = -(hero_spr.texture.get_height() / 2.0 - 16.0)
	hero.add_child(hero_spr)
	cam = Camera2D.new()
	cam.zoom = Vector2(2, 2)
	cam.limit_left = -20
	cam.limit_top = -44
	cam.limit_right = int(W) + 20
	cam.limit_bottom = int(H) + 60
	cam.position_smoothing_enabled = true
	cam.position_smoothing_speed = 9.0
	add_child(cam)
	cam.position = hero_pos
	cam.make_current()
	_arena()
	scale_now = Calc.mob_scale(int(G.run.map.floor), int(G.run.map.col), int(G.run.hero.level))
	scale_now.hp *= G.st.enemy
	xp_mult = DB.balance.xp.floor[mini(3, int(G.run.map.floor) - 1)]
	match room:
		"battle":
			time_left = DB.balance.battle_time
			_next_wave()
		"elite", "duel":
			var fl := int(G.run.map.floor)
			var pool: Array = DB.foes.elites.filter(func(x): return int(x.floor) == mini(4, fl)).map(func(x): return x.id)
			if fl > 3:
				pool += DB.foes.elites.filter(func(x): return int(x.floor) == 3).map(func(x): return x.id)
			pool.shuffle()
			if want_elite != "":
				pool.push_front(want_elite)
			# 이름 있는 엘리트: 1·2층은 하나, 그 위로는 둘
			for i in 1 if room == "duel" or fl < 3 else 2:
				queue.append([pool[i], true])
			for i in 0 if room == "duel" else 16 + 3 * int(G.run.map.floor):
				queue.append([_pick_mob(), false])
		"boss":
			var bid := Calc.map_boss(G.run.map)
			if not G.legacy.has("bosses"):
				G.legacy.bosses = {}
			G.legacy.bosses[bid] = int(G.legacy.bosses.get(bid, 0)) + 1
			boss = _make(DB.bosses[bid], Vector2(W / 2, H * 0.24), false, true)
	if not bot:
		for id in G.compiled:
			cds[id] = 0.0
	started = true


func _arena() -> void:
	var tries := 0
	var n := 2 if room == "boss" else randi_range(5, 9)
	while blocks.size() < n and tries < 200:
		tries += 1
		var p := Vector2(randf_range(60, W - 60), randf_range(60, H - 50))
		if p.distance_to(hero_pos) < 110 or (room == "boss" and p.distance_to(Vector2(W / 2, H * 0.24)) < 110):
			continue
		if blocks.any(func(o): return o.pos.distance_to(p) < 95):
			continue
		var kind: String = ["pillar", "pillar", "crate", "pit"].pick_random()
		var o := {"pos": p, "r": {"pillar": 12.0, "crate": 10.0, "pit": randf_range(20, 30)}[kind], "k": kind, "low": kind == "pit"}
		blocks.append(o)
		if kind != "pit":
			var nd := _Block.new()
			nd.o = o
			nd.position = p
			ents.add_child(nd)
	if room != "boss":
		for i in randi_range(1, 3):
			var p := Vector2(randf_range(80, W - 140), randf_range(80, H - 110))
			var rc := Rect2(p, Vector2(48, 32))
			if not rc.grow(50).has_point(hero_pos) and not blocks.any(func(o): return rc.grow(o.r).has_point(o.pos)):
				spikes.append(rc)


# ---------- 몬스터 등장 ----------
func _pick_mob() -> String:
	var pool: Array = DB.spawns[str(mini(4, int(G.run.map.floor)))]
	var tot := 0.0
	for p in pool:
		tot += p[1]
	var x := randf() * tot
	for p in pool:
		x -= p[1]
		if x <= 0:
			return p[0]
	return pool[0][0]


func _next_wave() -> void:
	wave += 1
	if wave > 1:
		scale_now.hp *= 1.0 + DB.diff.waveHp
	var n := int(DB.diff.waveBase + DB.diff.waveGrow * (wave - 1)) + int(int(G.run.map.col) / 3.0) + 2 * (int(G.run.map.floor) - 1)
	for i in n:
		queue.append([_pick_mob(), false])
	spawn_cd = 0.0


func _spawn_tick(dt: float) -> void:
	spawn_cd -= dt
	if spawn_cd > 0.0 or queue.is_empty() or enemies.size() >= int(DB.balance.mob.max_alive):
		return
	spawn_cd = 0.22
	# 한 번에 한 무리씩, 화면 가장자리 쪽에서
	var a := randf() * TAU
	var c := hero_pos + Vector2(cos(a) * 250.0, sin(a) * 165.0)
	if not Rect2(20, 20, W - 40, H - 40).has_point(c):
		c = hero_pos - (c - hero_pos)
	for i in 4:
		if queue.is_empty():
			return
		var q: Array = queue.pop_front()
		spawn(q[0], c + Vector2(randf_range(-30, 30), randf_range(-24, 24)), q[1])


func spawn(id: String, p: Vector2, elite := false) -> Enemy:
	return _make(DB.elites[id] if DB.elites.has(id) else DB.monsters[id], p, elite, false)


func _make(d: Dictionary, p: Vector2, elite: bool, is_boss: bool) -> Enemy:
	var e := Enemy.new()
	e.setup(self, d, scale_now, elite, is_boss)
	e.position = p.clamp(Vector2(16, 16), Vector2(W - 16, H - 12))
	ents.add_child(e)
	enemies.append(e)
	ground.add("ring", e.position, 0.45, {"r": e.r * 2.2, "r0": 1.0, "col": Color("ff5a4a") if elite or is_boss else Color("8a6ad8"), "w": 2.0})
	return e


func remove_enemy(e: Enemy) -> void:
	e.dead = true
	enemies.erase(e)
	e.queue_free()


# ---------- 매 프레임 ----------
func _process(dt: float) -> void:
	step(minf(dt, 0.05))


func step(dt: float) -> void:
	if freeze > 0.0:
		freeze -= dt
		return
	fx.step(dt)
	ground.step(dt)
	shake_v = maxf(0.0, shake_v - dt * 14.0)
	cam.offset = Vector2(randf_range(-1, 1), randf_range(-1, 1)) * shake_v if G.opt.shake else Vector2.ZERO
	if over:
		return
	G.run.time += dt
	if not bot:
		_read_input()
	for i in range(timers.size() - 1, -1, -1):
		timers[i].t -= dt
		if timers[i].t <= 0.0:
			var fn: Callable = timers[i].fn
			timers.remove_at(i)
			fn.call()
	_hero(dt)
	if arts.stealth <= 0.0:
		lure = hero_pos
	arts.tick(dt)
	craft.tick(dt)
	grid.clear()
	for e in enemies:
		var k := Vector2i(e.position / 20.0)
		if grid.has(k):
			grid[k].append(e)
		else:
			grid[k] = [e]
	for e in enemies.duplicate():
		if not e.dead:
			e.tick(dt)
	moves.tick(dt)
	if over:
		return
	_projectiles(dt)
	_zones(dt)
	_spikes(dt)
	shots.queue_redraw()
	cam.position = hero_pos + (in_aim - hero_pos).limit_length(120) * 0.18
	_flow(dt)


func _flow(dt: float) -> void:
	_spawn_tick(dt)
	if room == "battle":
		time_left -= dt
		if time_left <= 0.0:
			for e in enemies.duplicate():
				fx.burst(e.position, Color("8a6ad8"), 5, 60)
				remove_enemy(e)
			_end(true)
		elif queue.is_empty() and enemies.is_empty():
			_next_wave()
			fx.num(hero_pos + Vector2(0, -46), "웨이브 %d" % wave, Color("ffd24a"), 13)
			Snd.play("select", 0.8)
	elif room == "boss":
		if boss == null or boss.dead:
			for e in enemies.duplicate():
				fx.burst(e.position, Color("8a6ad8"), 5, 60)
				remove_enemy(e)
			_end(true)
	elif queue.is_empty() and enemies.is_empty():
		_end(true)


func _end(won: bool) -> void:
	if over:
		return
	over = true
	G.run.hero.rage = minf(100.0, G.run.hero.rage)
	finished.emit(won)


func _read_input() -> void:
	in_move = Vector2(
		int(Input.is_physical_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT)) - int(Input.is_physical_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT)),
		int(Input.is_physical_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN)) - int(Input.is_physical_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP))).normalized()
	in_aim = get_global_mouse_position()
	in_l = Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT)
	in_r = Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT)
	in_space = Input.is_physical_key_pressed(KEY_SPACE)


func later(t: float, fn: Callable) -> void:
	timers.append({"t": t, "fn": fn})


func shake(v: float) -> void:
	shake_v = maxf(shake_v, v)


# ---------- 용사 ----------
func rage() -> float:
	return G.run.hero.rage


func add_rage(v: float) -> void:
	if v < 0.0:
		_spent(-v)
	G.run.hero.rage = clampf(G.run.hero.rage + v, 0.0, DB.balance.rage.max)


## 자원을 100 쓸 때마다 생기는 효과
func _spent(v: float) -> void:
	spent += v
	if spent < 100.0:
		return
	spent -= 100.0
	var cy := passive("cycle")
	if not cy.is_empty():
		heal(G.st.hpmax * cy.v)
	var cs := item_v("cast_shield")
	if cs > 0.0:
		_give_shield(G.st.hpmax * cs, 5.0)


func _give_shield(v: float, t: float) -> void:
	if shield < v:
		shield = v
		shield_t = t
		shield_c = {"fx": {}}


func passive(op: String) -> Dictionary:
	# 패시브 스킬에 붙은 효과 하나를 찾는다
	for id in G.compiled:
		if G.compiled[id].kind == "passive" and G.compiled[id].fx.has(op):
			return G.compiled[id].fx[op]
	return {}


func item_v(op: String, key := "", want := "") -> float:
	var v := 0.0
	for e in G.st.fx:
		if e[0].op == op and (key == "" or e[0][key] == want):
			v += e[0].v * e[1]
	return v


func status_power(n: String) -> float:
	var v := item_v("status_power", "s", n)
	for id in G.compiled:
		v += G.compiled[id].fx.get("status_power_" + n, {"v": 0.0}).v
	return v


func speed_mult() -> float:
	var m := 1.0
	if bufs.has("speed"):
		m += bufs.speed.v
	if bufs.has("speed2"):
		m += bufs.speed2.v
	if berserk > 0.0:
		m += 0.3
	var hr := passive("highrage")
	if not hr.is_empty() and rage() >= hr.at:
		m += hr.speed
	return m


func dmg_mult() -> float:
	var m: float = G.st.dmg
	for bk in ["dmg", "dmg2", "dmg3", "dmg4"]:
		if bufs.has(bk):
			m *= 1.0 + bufs[bk].v
	if berserk > 0.0:
		m *= 1.5 + 0.05 * (berserk_c.lv - 1)
	var lh := passive("lowhp")
	if not lh.is_empty() and G.run.hero.hp < G.st.hpmax * lh.at:
		m *= 1.0 + lh.dmg
	var fr := passive("fullres")
	if not fr.is_empty() and rage() >= fr.at:
		m *= 1.0 + fr.v
	if crit_n > 0:
		m *= 1.0 + crit_n * passive("crit_stack").get("v", 0.0)
	return m


func heal(v: float) -> void:
	var h: Dictionary = G.run.hero
	var before: float = h.hp
	h.hp = minf(G.st.hpmax, h.hp + v)
	heal_acc += h.hp - before
	if heal_acc >= 3.0:
		fx.num(hero_pos + Vector2(0, -26), "+%d" % int(heal_acc), Color("7dff9a"), 9)
		heal_acc = 0.0


func _hero(dt: float) -> void:
	for id in cds:
		cds[id] = maxf(0.0, cds[id] - dt * G.st.cdspeed)
	iframe = maxf(0.0, iframe - dt)
	h_slow = maxf(0.0, h_slow - dt)
	for i in range(sucks.size() - 1, -1, -1):
		var sk := sucks[i]
		sk.t -= dt
		if sk.t <= 0.0 or not is_instance_valid(sk.e) or sk.e.dead:
			sucks.remove_at(i)
		elif hero_pos.distance_to(sk.e.position) > 14:
			hero_pos = hero_pos.move_toward(sk.e.position, sk.f * dt)
			if randf() < 0.5:
				fx.add("lance", hero_pos + Vector2.from_angle(randf() * TAU) * 60, 0.2, {"to": sk.e.position, "w": 1.5, "col": Color(sk.e.col, 0.5)})
	if shove != Vector2.ZERO:
		hero_pos += shove * dt
		shove *= maxf(0.0, 1.0 - 6.0 * dt)
		if shove.length() < 12.0:
			shove = Vector2.ZERO
		_push_hero()
	rage_gap -= dt
	crit_gate -= dt
	dodge_gate -= dt
	if crit_t > 0.0:
		crit_t -= dt
		if crit_t <= 0.0:
			crit_n = 0
	# 마나처럼 저절로 차는 자원
	if G.st.res_regen > 0.0:
		var rg: float = G.st.res_regen
		var stl := passive("still")
		if not stl.is_empty() and in_move == Vector2.ZERO:
			rg *= 1.0 + stl.v
		add_rage(rg * dt)
		var sh2 := passive("ward_shell")
		if not sh2.is_empty() and rage() >= 99.5 and shield <= 0.0:
			_give_shield(G.st.hpmax * sh2.v, 4.0)
	counter_cd -= dt
	for k in status_gate.keys():
		status_gate[k] -= dt
		if status_gate[k] <= 0:
			status_gate.erase(k)
	for k in bufs.keys():
		bufs[k].t -= dt
		if bufs[k].t <= 0.0:
			bufs.erase(k)
	if shield > 0.0:
		shield_t -= dt
		if shield_t <= 0.0:
			_shield_end()
	if berserk > 0.0:
		berserk -= dt
		if berserk_c.fx.has("b_regen"):
			add_rage(berserk_c.fx.b_regen.v * dt)
		if randf() < dt * 20:
			fx.burst(hero_pos + Vector2(randf_range(-7, 7), -6), Color("ff5a2a"), 1, 40, 2.5)
	in_aim = in_aim if in_aim != Vector2.ZERO else hero_pos + Vector2.RIGHT
	var dir := (in_aim - hero_pos).normalized()
	if dir == Vector2.ZERO:
		dir = Vector2.RIGHT
	_move_key(dir, dt)
	# 돌진·도약 중에는 다른 행동을 하지 않는다
	if not glide.is_empty():
		_glide(dt)
	elif not dash.is_empty():
		_dash(dt)
	elif not leap.is_empty():
		_leap(dt)
	else:
		var mv: float = G.st.movespd
		var hr := passive("highrage")
		if not hr.is_empty() and rage() >= hr.at:
			mv *= 1.0 + hr.move
		if h_slow > 0.0:
			mv *= 0.6
		if arts.stealth > 0.0:
			mv *= 1.15 + arts.stealth_c.p.get("move", 0.0)
		if not craft.sprint.is_empty():
			mv *= 1.0 + craft.sprint.c.p.move
		if arts.phase > 0.0:
			mv *= 1.0 + arts.phase_c.p.move
		if not arts.chan.is_empty():
			mv *= 0.6
		if not casting.is_empty():
			mv *= 0.6
			casting.t += dt * speed_mult()
			if not casting.fired and casting.t >= casting.dur * 0.55:
				casting.fired = true
				var d2: Vector2 = dir if casting.c.role == "gen" else casting.dir
				var cf: Dictionary = casting.c
				if arts.stealth > 0.0:
					# 은신을 깨는 첫 공격은 반드시 치명타
					cf = cf.duplicate()
					cf.crit = 1.0
					cf.critdmg += arts.stealth_c.p.get("cd", 0.0)
					arts.reveal()
				_fire(cf, d2, casting.aim)
				arts.mimic(cf, d2, casting.aim)
			if casting.t >= casting.dur:
				casting = {}
		hero_pos += in_move * mv * dt
		spinning = false
		if casting.is_empty() and dash.is_empty() and leap.is_empty() and arts.phase <= 0.0:
			var act: Array = G.run.hero.act
			if in_r and act[1] != "" and use(act[1], dir, dt):
				pass
			elif in_l and act[0] != "":
				use(act[0], dir, dt)
		if spinning:
			_spin(dt)
	_push_hero()
	for id in G.run.hero.auto:
		if cds.get(id, 0.0) <= 0.0 and not enemies.is_empty():
			_auto(id, dir)
	_totems(dt)
	hero.position = hero_pos
	face = 1.0 if (dir.x if casting or spinning else (in_move.x if in_move.x != 0 else dir.x)) >= 0 else -1.0
	hero.queue_redraw()


func _push_hero() -> void:
	hero_pos = hero_pos.clamp(Vector2(10, 14), Vector2(W - 10, H - 6))
	if not leap.is_empty():
		return
	for o in blocks:
		var d: Vector2 = hero_pos - o.pos
		var m: float = o.r + 6.0
		if d.length() < m:
			hero_pos = o.pos + (d.normalized() if d != Vector2.ZERO else Vector2.RIGHT) * m


func use(id: String, dir: Vector2, dt := 0.0) -> bool:
	if not G.compiled.has(id):
		return false
	var c: Dictionary = G.compiled[id]
	if c.form == "spin":
		if rage() < c.cost and not (spin_t > 0.0):
			_no_rage()
			return false
		spinning = true
		return true
	if Arts.CHANNEL.has(c.form):
		if rage() < c.cost:
			_no_rage()
			return false
		if arts.stealth > 0.0:
			arts.reveal()
		arts.channel(c, dir, dt)
		return true
	if cds.get(id, 0.0) > 0.0:
		return false
	if rage() < c.cost and not arts.free:
		_no_rage()
		return false
	c = _pay(c)
	cds[id] = c.cd
	casting = {"c": c, "t": 0.0, "dur": maxf(0.08, c.cast / c.speed), "aim": in_aim, "dir": dir, "fired": false}
	return true


# ---------- 기동기 (Space) ----------
func _move_key(dir: Vector2, dt: float) -> void:
	for id in stock.keys():
		var c0: Dictionary = G.compiled.get(id, {})
		if c0.is_empty():
			continue
		var cap := 1 + int(c0.fx.get("charges", {"n": 0}).n)
		if stock[id].n < cap:
			stock[id].t -= dt * G.st.cdspeed
			if stock[id].t <= 0.0:
				stock[id].n += 1
				stock[id].t = c0.cd
	if not blink_from.is_empty():
		blink_from.t -= dt
		if blink_from.t <= 0.0:
			blink_from = {}
	var press := in_space and not space_was
	space_was = in_space
	var id: String = G.run.hero.get("move", "")
	if not press or id == "" or not G.compiled.has(id) or not dash.is_empty() or not leap.is_empty() or not glide.is_empty():
		return
	var c: Dictionary = G.compiled[id]
	# 돌진 베기·도약 강타도 Space에 둘 수 있다
	if c.kind != "move":
		if casting.is_empty():
			use(id, dir)
		return
	if c.form == "blink" and not blink_from.is_empty():
		var back: Vector2 = blink_from.pos
		blink_from = {}
		_blink_to(c, back)
		heal(G.st.hpmax * c.fx.m_return.v)
		return
	if not stock.has(id):
		stock[id] = {"n": 1 + int(c.fx.get("charges", {"n": 0}).n), "t": c.cd}
	if stock[id].n <= 0:
		return
	if stock[id].n == 1 + int(c.fx.get("charges", {"n": 0}).n):
		stock[id].t = c.cd
	stock[id].n -= 1
	# 아직 휘두르기 전이면 공격을 거두고(자원도 돌려받고) 피한다
	if not casting.is_empty() and not casting.fired:
		add_rage(casting.c.cost)
		cds[casting.c.id] = 0.0
	casting = {}
	spinning = false
	var go := in_move if in_move != Vector2.ZERO and c.form in ["roll", "slide"] else -dir if c.form == "tumble" else dir
	Snd.play("slash", 1.6, 0.6)
	if c.fx.has("m_cloud"):
		_cloud(c, hero_pos)
	if c.fx.has("m_buff"):
		bufs[c.fx.m_buff.key] = {"v": c.fx.m_buff.v, "t": c.fx.m_buff.t}
	if c.fx.has("evade_up"):
		evade_up("move", c.fx.evade_up.v, c.fx.evade_up.t)
	var me := item_v("move_evade")
	if me > 0.0:
		evade_up("item", me, 2.5)
	if Craft.MOVE.has(c.form):
		craft.move(c, go, dir)
		return
	if c.form in ["tumble", "hook", "slide", "vanish", "phase", "swap"] and not arts.move(c, go, dir):
		return
	if c.form == "blink":
		var from := hero_pos
		_blink_to(c, hero_pos + (in_aim - hero_pos).limit_length(c.range * minf(1.5, c.area)))
		if c.fx.has("m_decoy"):
			var f: Dictionary = c.fx.m_decoy
			fx.add("ghost", from, 0.8, {"tex": hero_spr.texture, "col": Color(0.45, 0.35, 0.8)})
			for i in 7:
				later(0.1 * i, func():
					for e in in_circle(from, f.r * 1.7):
						if not e.boss:
							e.position = e.position.move_toward(from, 9.0))
			later(0.8, func():
				_area_hit(from, f.r, c.dmg * f.dmg, [], Color("8a6ad8"))
				fx.burst(from, Color("8a6ad8"), 16, 160, 3.0)
				Snd.play("hit", 0.7, 0.8))
		if c.fx.has("m_return"):
			blink_from = {"pos": from, "t": c.fx.m_return.t}
	else:
		var len: float = c.range * minf(1.5, c.area) * (1.0 + c.p.get("long", 0.0))
		if c.form == "hook":
			len = clampf(hero_pos.distance_to(in_aim), 40.0, len)
			fx.add("lance", hero_pos + Vector2(0, -7), 0.25, {"to": hero_pos + go * len, "w": 2.0, "col": Color("cbb8a0")})
		glide = {"c": c, "dir": go, "left": len, "sp": {"roll": 330.0, "tumble": 340.0, "hook": 640.0, "slide": 380.0}.get(c.form, 400.0), "len": len, "hit": []}
		iframe = maxf(iframe, len / glide.sp + 0.08)
		fx.burst(hero_pos, Color("cbb8a0"), 6, 70)


func _cloud(c: Dictionary, p: Vector2) -> void:
	var f: Dictionary = c.fx.m_cloud
	fx.add("ring", p, 0.35, {"r": f.r, "col": DB.STATUS[f.s].color, "w": 5.0})
	for e in in_circle(p, f.r):
		inflict(e, f.s, c.dmg, int(f.n))


func _blink_to(c: Dictionary, to: Vector2) -> void:
	var from := hero_pos
	hero_pos = to
	_push_hero()
	iframe = maxf(iframe, 0.3)
	fx.add("bolt", from, 0.25, {"pts": PackedVector2Array([from + Vector2(0, -8), hero_pos + Vector2(0, -8)]), "col": Color("8a6ad8")})
	fx.burst(from, Color("8a6ad8"), 10, 120, 3.0)
	fx.burst(hero_pos, Color("cbb4ff"), 10, 120, 3.0)
	if c.fx.has("m_cut"):
		for e in enemies.duplicate():
			if Geometry2D.get_closest_point_to_segment(e.position, from, hero_pos).distance_to(e.position) < e.r + 14:
				strike(e, c.dmg * c.fx.m_cut.dmg, c, {"src": from, "kb": 20.0, "status": ["bleed", 1.0]})
	if c.fx.has("m_cloud") and c.fx.m_cloud.get("both", false):
		_cloud(c, hero_pos)


func _glide(dt: float) -> void:
	var c: Dictionary = glide.c
	var stp := minf(glide.left, glide.sp * dt)
	hero_pos += glide.dir * stp
	glide.left -= stp
	if randf() < 0.6:
		fx.add("disc", hero_pos + Vector2(0, -7), 0.2, {"r": 8.0, "col": Color(0.85, 0.8, 0.7, 0.35)})
	if c.form == "slide":
		if glide.get("ice", 0.0) <= 0.0:
			glide.ice = 0.05
			arts.zn.append({"k": "ice", "c": c, "pos": hero_pos, "r": 20.0 * minf(1.6, c.area), "t": c.p.dur, "tick": 0.1})
		glide.ice -= dt
	if c.form == "hook" and c.p.has("drag"):
		for e in glide.hit:
			if is_instance_valid(e) and not e.dead and not e.boss:
				e.position = hero_pos + glide.dir * 14
	if c.form in ["rush", "hook"]:
		for e in in_circle(hero_pos + glide.dir * 10, c.p.w):
			if not glide.hit.has(e):
				glide.hit.append(e)
				strike(e, c.dmg, c, {"src": hero_pos - glide.dir * 14, "kb": 300.0 if c.form == "rush" else 10.0})
				shake(1.6)
	if glide.left <= 0.0:
		var g := glide
		glide = {}
		if c.form in ["rush", "hook"]:
			g.hit = g.hit.filter(func(e): return is_instance_valid(e))
			_after(c, g.hit, hero_pos, g.dir)
			if g.hit.is_empty():
				for t in c.trig:
					_trigger(t, c, hero_pos, g.dir, [])
			if c.fx.has("m_shield"):
				_give_shield(G.st.hpmax * c.fx.m_shield.v, c.fx.m_shield.t)


func _no_rage() -> void:
	if free_msg <= G.run.time:
		free_msg = G.run.time + 1.2
		fx.num(hero_pos + Vector2(0, -28), DB.res() + " 부족", Color("ff8a7a"), 8)


## 자원을 내고, 과충전 가지가 있으면 더 태워 강하게
func _pay(c0: Dictionary) -> Dictionary:
	var c := c0
	if randf() < psum("lucky"):
		fx.num(hero_pos + Vector2(0, -30), "공짜!", Color("ffe08a"), 10)
	elif not arts.free:
		add_rage(-c.cost)
	if c.fx.has("over") and rage() >= c.fx.over.cost:
		c = c0.duplicate()
		add_rage(-c.fx.over.cost)
		c.dmg *= 1.0 + c.fx.over.dmg
		c.area += c.fx.over.area
		c.big = true
		if c.fx.over.has("p"):
			c.p = c.p.duplicate()
			c.p[c.fx.over.p[0]] += c.fx.over.p[1]
		if c.fx.over.has("trig"):
			c.trig = c.trig.duplicate()
			c.trig.append(c.fx.over.trig)
	if c.fx.has("overall") and rage() > 0:
		c = c.duplicate()
		c.dmg *= 1.0 + rage() * c.fx.overall
		c.big = true
		G.run.hero.rage = 0.0
	return c


# ---------- 범위 찾기 ----------
func in_circle(p: Vector2, r: float) -> Array:
	var out: Array = []
	for e in enemies:
		if e.position.distance_squared_to(p) < (r + e.r) * (r + e.r):
			out.append(e)
	return out


func in_arc(p: Vector2, r: float, dir: Vector2, ang: float) -> Array:
	var half := deg_to_rad(ang) * 0.5
	return in_circle(p, r).filter(func(e): return e.position.distance_to(p) < e.r + 10 or absf(dir.angle_to(e.position - p)) < half + 0.12)


func densest(rad: float, avoid := Vector2.INF, maxd := 260.0) -> Vector2:
	var best := Vector2.INF
	var bn := 0
	for i in mini(14, enemies.size()):
		var e: Enemy = enemies[randi() % enemies.size()]
		if e.position.distance_to(hero_pos) > maxd or (avoid != Vector2.INF and e.position.distance_to(avoid) < rad * 1.5):
			continue
		var n := in_circle(e.position, rad).size() + (4 if e.boss else 0)
		if n > bn:
			bn = n
			best = e.position
	return best


# ---------- 스킬 실행 ----------
func _fire(c: Dictionary, dir: Vector2, aim: Vector2) -> void:
	var big: bool = c.get("big", false)
	if Craft.FIRE.has(c.form):
		craft.fire(c, dir, aim)
		return
	match c.form:
		"arc": _arc(c, dir, 1.0)
		"dash":
			dash = {"c": c, "dir": dir, "left": c.range * c.area, "hit": []}
			iframe = maxf(iframe, 0.3)
			Snd.play("slash", 1.3)
		"throw":
			var n: int = 1 + c.proj
			for i in n:
				var d2 := dir.rotated((i - (n - 1) / 2.0) * 0.26)
				projs.append({"k": "axe", "pos": hero_pos, "vel": d2 * 300.0, "dist": c.range * minf(1.4, c.area), "back": false, "r": 9.0 * c.area, "c": c, "m": 1.0 if i == n / 2 else 0.6, "hit": [], "rot": 0.0, "main": i == n / 2})
			Snd.play("slash", 0.8)
		"slam":
			var p := hero_pos + dir * clampf(hero_pos.distance_to(aim), 12, 46)
			_blast(c, p, c.range * c.area, 1.0, dir)
			_cracks(p, c.range * c.area, Color("ffb050") if big else Color("d8b48a"))
			shake(4.0 if big else 2.4)
			freeze = 0.03
			Snd.play("hit", 0.55, 1.0)
		"leap":
			var to := hero_pos + (aim - hero_pos).limit_length(170)
			leap = {"c": c, "from": hero_pos, "to": to, "t": 0.0, "dur": 0.42, "dir": dir}
			Snd.play("slash", 0.7)
		"fissure": _fissure(c, dir)
		"rupture": _rupture(c)
		"thrust", "volley", "bounce", "flurry", "rain", "assassinate", "flask", "lance", "barrage", "homing", "orb", "fireball", "strikes", "meteor", "gravity", "timestop":
			arts.fire(c, dir, aim)
		"berserk":
			berserk = 8.0
			berserk_ext = 0.0
			berserk_c = c
			fx.add("ring", hero_pos, 0.5, {"r": 60.0, "col": Color("ff5a2a"), "w": 8.0})
			Snd.play("levelup", 0.6)
			if c.fx.has("b_nova"):
				var f: Dictionary = c.fx.b_nova
				_area_hit(hero_pos, f.r, _raw(f.dmg), f.status, Color("ff7a2a"))
		"god":
			var p2 := hero_pos + (aim - hero_pos).limit_length(150)
			var r2: float = c.range * c.area
			ground.add("disc", p2, 0.5, {"r": r2, "col": Color(1, 0.85, 0.4, 0.25)})
			fx.add("fall", p2, 0.62, {"tex": DB.tex("items/item_warhammer"), "size": r2 * 1.5, "h": 260.0, "col": Color(1.3, 1.15, 0.8)})
			later(0.44, func():
				var hits := in_circle(p2, r2)
				for e in hits:
					var fall := lerpf(1.6, 0.8, clampf(e.position.distance_to(p2) / r2, 0, 1))
					strike(e, c.dmg * fall, c, {"src": p2, "kb": 180.0})
				_after(c, hits, p2, dir)
				_cracks(p2, r2, Color("ffd24a"))
				fx.add("ring", p2, 0.5, {"r": r2 * 1.1, "col": Color("ffe08a"), "w": 14.0})
				fx.burst(p2, Color("ffe08a"), 26, 260, 3.5)
				shake(7.0)
				freeze = 0.06
				Snd.play("hit", 0.4, 1.0))


## 분노·주스탯과 무관하게 장비·패시브가 주는 피해의 기준
func _raw(k: float) -> float:
	return (6.0 + (G.st[G.st.main] + G.st.atk) * 1.2) * k


func _arc(c: Dictionary, dir: Vector2, mult: float, echo := false) -> void:
	var r: float = c.range * c.area
	var hits := in_arc(hero_pos, r, dir, c.p.angle)
	side = -side
	var strong: bool = c.role == "spend"
	fx.add("arc", hero_pos + Vector2(0, -4), 0.22 if strong else 0.2, {"r": r, "angle": c.p.angle, "dir": dir.angle(), "side": side, "col": Color("ff7a3a") if strong else _tint(c, Color("cfe6ff"))})
	Snd.play("slash", 0.75 if strong else 1.05, 0.9)
	for e in hits:
		strike(e, c.dmg * mult, c, {"src": hero_pos, "kb": 120.0 if strong else 60.0})
	if strong and hits.size() > 0:
		shake(2.0 if not c.get("big", false) else 3.4)
	_after(c, hits, hero_pos, dir, echo)
	if c.wave > 0 and not echo:
		for i in c.wave:
			var d2 := dir.rotated((i - (c.wave - 1) / 2.0) * 0.36)
			projs.append({"k": "wave", "pos": hero_pos + d2 * r * 0.5, "vel": d2 * 240.0, "dist": 190.0, "r": r * 0.5, "c": c, "m": c.wave_dmg, "hit": [], "col": _tint(c, Color("cfe6ff"))})
	if c.fx.has("echo") and not echo:
		later(c.fx.echo.delay, func(): _arc(c, dir, mult * c.fx.echo.dmg, true))


func _tint(c: Dictionary, base: Color) -> Color:
	for x in c.status:
		if x[1] >= 0.3:
			return DB.STATUS[x[0]].color.lerp(Color.WHITE, 0.2)
	return base


func _blast(c: Dictionary, p: Vector2, r: float, mult: float, dir: Vector2, after := true) -> Array:
	var hits := in_circle(p, r)
	fx.add("ring", p, 0.32, {"r": r, "col": _tint(c, Color("ffd9a0")), "w": 9.0})
	fx.burst(p, Color("c9a27a"), 12, 170, 3.0)
	for e in hits:
		strike(e, c.dmg * mult, c, {"src": p, "kb": 110.0})
	if after:
		_after(c, hits, p, dir)
	return hits


func _cracks(p: Vector2, r: float, col: Color) -> void:
	for i in 7:
		var a := TAU * i / 7 + randf() * 0.5
		ground.add("crack", p, 1.1, {"pts": Fx.jag(p, p + Vector2.from_angle(a) * r * randf_range(0.6, 0.95)), "col": col, "w": 4.0})


func _dash(dt: float) -> void:
	var c: Dictionary = dash.c
	var stp := minf(dash.left, 620.0 * dt)
	hero_pos += dash.dir * stp
	dash.left -= stp
	fx.add("disc", hero_pos + Vector2(0, -8), 0.18, {"r": 9.0, "col": Color(0.8, 0.9, 1.0, 0.5)})
	for e in in_circle(hero_pos, c.p.w):
		if not dash.hit.has(e):
			dash.hit.append(e)
			strike(e, c.dmg, c, {"src": hero_pos - dash.dir * 10, "kb": 40.0})
	if dash.left <= 0.0:
		var hits: Array = dash.hit
		var d: Vector2 = dash.dir
		dash = {}
		fx.add("arc", hero_pos, 0.2, {"r": 34.0, "angle": 200.0, "dir": d.angle(), "col": _tint(c, Color("cfe6ff"))})
		_after(c, hits, hero_pos, d)
		if c.fx.has("reset") and randf() < c.fx.reset.chance:
			cds[c.id] = 0.0


func _leap(dt: float) -> void:
	leap.t += dt
	iframe = maxf(iframe, 0.15)
	var p: float = minf(1.0, leap.t / leap.dur)
	hero_pos = leap.from.lerp(leap.to, p)
	if p >= 1.0:
		var c: Dictionary = leap.c
		var d: Vector2 = leap.dir
		leap = {}
		_push_hero()
		var hits := _blast(c, hero_pos, c.range * c.area, 1.0, d)
		_cracks(hero_pos, c.range * c.area, _tint(c, Color("d8b48a")))
		shake(3.0)
		Snd.play("hit", 0.6)
		if c.fx.has("reset_kill") and hits.any(func(e): return e.dead):
			cds[c.id] = 0.0


func _spin(dt: float) -> void:
	var id: String = G.run.hero.act[1] if G.run.hero.act[1] != "" and G.compiled[G.run.hero.act[1]].form == "spin" and in_r else G.run.hero.act[0]
	var c: Dictionary = G.compiled[id]
	spin_t -= dt * c.speed * speed_mult()
	spin_a += dt * 16.0
	var r: float = c.range * c.area
	if c.fx.has("pull"):
		for e in in_circle(hero_pos, r * 1.9):
			if not e.boss:
				e.position = e.position.move_toward(hero_pos, c.fx.pull.v * dt)
	if spin_t > 0.0:
		return
	if rage() < c.cost:
		spin_t = 0.0
		return
	add_rage(-c.cost)
	spin_t = 0.25
	fx.add("arc", hero_pos + Vector2(0, -3), 0.26, {"r": r, "angle": 300.0, "dir": spin_a, "col": _tint(c, Color("cfe6ff"))})
	Snd.play("slash", 1.2, 0.6)
	var hits := in_circle(hero_pos, r)
	for e in hits:
		strike(e, c.dmg, c, {"src": hero_pos, "kb": 14.0})
	_after(c, hits, hero_pos, Vector2.from_angle(spin_a))


func _fissure(c: Dictionary, dir: Vector2) -> void:
	var length: float = c.range * minf(1.6, c.area)
	var w: float = c.p.w * minf(2.0, c.area)
	var n := int(length / 26.0)
	Snd.play("hit", 0.5)
	shake(3.0)
	for l in 1 + c.lines:
		var a: float = 0.0 if l == 0 else ceilf(l / 2.0) * 0.38 * (1 if l % 2 == 1 else -1)
		var d := dir.rotated(a)
		var m := 1.0 if l == 0 else 0.6
		var from := hero_pos
		ground.add("crack", from, 1.6, {"pts": Fx.jag(from, from + d * length, 6.0), "col": _tint(c, Color("ffb050")), "w": 9.0})
		var seen: Array = []
		for i in n:
			later(0.035 * i, func(): _fis_step(c, from + d * (26.0 * (i + 1)), w, m, d, seen, l == 0 and i == n - 1))
		if c.fx.has("back"):
			var seen2: Array = []
			for i in n:
				later(0.035 * n + 0.25 + 0.035 * i, func(): _fis_step(c, from + d * (26.0 * (n - i)), w, m * c.fx.back.dmg, d, seen2, false))


func _fis_step(c: Dictionary, p: Vector2, w: float, m: float, d: Vector2, seen: Array, last: bool) -> void:
	fx.add("ring", p, 0.28, {"r": w, "col": _tint(c, Color("ffcf90")), "w": 6.0})
	fx.burst(p, _tint(c, Color("c9a27a")), 5, 130, 3.0)
	for e in in_circle(p, w):
		if not seen.has(e):
			seen.append(e)
			strike(e, c.dmg * m, c, {"src": p - d * 8, "kb": 90.0})
	for t in c.trig:
		if t.form == "fireline":
			zones.append({"pos": p, "r": w * 0.8, "t": t.t, "tick": randf() * 0.4, "dmg": c.dmg * t.dmg, "k": "fire"})
	if last:
		_after(c, seen, p, d)


func _rupture(c: Dictionary) -> void:
	var r: float = c.range * c.area
	fx.add("ring", hero_pos, 0.4, {"r": r, "col": Color("e0384a"), "w": 10.0})
	Snd.play("hurt", 0.8)
	shake(2.5)
	var hits := in_circle(hero_pos, r)
	var bled: Array = []
	for e in hits:
		var left: float = 0.0
		if e.has_status("bleed"):
			left = e.clear_bleed() * 2.0
			bled.append(e)
			fx.burst(e.position + Vector2(0, -8), Color("e0384a"), 9, 150, 3.0)
		strike(e, c.dmg, c, {"src": hero_pos, "kb": 50.0, "flat": left})
	c = c.duplicate()
	c.bled = bled
	_after(c, hits, hero_pos, Vector2.RIGHT)
	if c.fx.has("post"):
		for e in bled:
			if not e.dead:
				inflict(e, "bleed", c.dmg, int(c.fx.post.n))


## 스킬 한 번이 끝난 뒤: 자원·회복·추가 발동
func _after(c: Dictionary, hits: Array, p: Vector2, dir: Vector2, echo := false) -> void:
	var n := hits.size()
	if n > 0:
		if c.gain > 0 and not echo and c.form != "cry":
			add_rage(c.gain)
		var f: Dictionary = c.fx
		if f.has("gain_hit"):
			var k: int = n if not f.gain_hit.has("need") else c.get("bled", []).size()
			add_rage(minf(f.gain_hit.get("cap", 30), f.gain_hit.v * k))
		if f.has("gain_multi") and n >= f.gain_multi.n:
			add_rage(f.gain_multi.v)
		if f.has("heal_hit"):
			var k2: int = n if not f.heal_hit.has("need") else c.get("bled", []).size()
			heal(G.st.hpmax * minf(f.heal_hit.cap, f.heal_hit.v * k2))
		if c.role == "spend":
			var sh := passive("spend_heal")
			if not sh.is_empty():
				heal(G.st.hpmax * minf(sh.cap, sh.v * n))
	if echo:
		return
	for t in c.trig:
		if t.has("every"):
			counts[c.id] = counts.get(c.id, 0) + 1
			if counts[c.id] % int(t.every) != 0:
				continue
		_trigger(t, c, hero_pos if t.get("at", "") == "hero" else p, dir, hits)


## 가지·전설 장비가 덧붙이는 새 효과들
func _trigger(t: Dictionary, c: Dictionary, p: Vector2, dir: Vector2, hits: Array) -> void:
	var dmg: float = c.dmg * t.dmg
	var stt: Array = t.get("status", [])
	match t.form:
		"nova", "quake":
			var r: float = t.r * minf(1.6, c.area)
			_area_hit(p, r, dmg, stt, Color("ffe0a0"))
			fx.add("arc", p, 0.3, {"r": r, "angle": 340.0, "dir": randf() * TAU, "col": Color("ffe0a0")})
			Snd.play("hit", 0.8, 0.7)
		"aftershock":
			var r2: float = t.r * minf(1.6, c.area)
			zones.append({"pos": p, "r": r2 * 0.8, "t": t.delay, "tick": 0.0, "dmg": 0.0, "k": "slow"})
			later(t.delay, func():
				_area_hit(p, r2, dmg, stt, Color("e8b070"))
				_cracks(p, r2, Color("e8a050"))
				shake(2.6)
				Snd.play("hit", 0.5, 0.8))
		"fire": zones.append({"pos": p, "r": t.r * minf(1.6, c.area), "t": t.t, "tick": 0.0, "dmg": dmg, "k": "fire"})
		"shards":
			for i in int(t.n):
				var a = TAU * i / t.n + (spin_a if t.has("spin") else randf() * 0.5)
				projs.append({"k": "shard", "pos": p, "vel": Vector2.from_angle(a) * 230.0, "dist": 130.0, "r": 6.0, "c": c, "m": t.dmg, "hit": hits.slice(0, 0) if t.has("spin") else hits.duplicate(), "trig": true})
		"rings":
			for i in int(t.n):
				var rr: float = t.r * (i + 1) / t.n * minf(1.6, c.area)
				later(0.12 + 0.22 * i, func():
					_area_hit(p, rr, dmg, stt, Color("ffcf6a"))
					Snd.play("hit", 0.6 + 0.1 * i, 0.6))
		"chain": _chain(p, int(t.n), dmg, stt)
		"burst":
			var src: Array = c.get("bled", hits) if t.has("need") else hits
			for e in src.slice(0, 10):
				_area_hit(e.position, t.r, dmg, stt, Color("ff4a5a"), e)
		"meteors":
			for i in int(t.n):
				later(0.12 * i, func():
					var q := p + Vector2.from_angle(randf() * TAU) * randf_range(20, 90)
					if not enemies.is_empty() and randf() < 0.8:
						var e: Enemy = enemies.pick_random()
						if e.position.distance_to(p) < 170:
							q = e.position
					fx.add("fall", q, 0.5, {"tex": DB.tex("projectile/proj_fire"), "size": 34.0, "h": 170.0, "rot": 0.0})
					later(0.36, func():
						_area_hit(q, t.r, dmg, ["burn", 1.0], Color("ff8a3a"))
						zones.append({"pos": q, "r": t.r * 0.7, "t": 1.5, "tick": 0.0, "dmg": dmg * 0.2, "k": "fire"})
						Snd.play("hit", 0.7, 0.7)))


func _area_hit(p: Vector2, r: float, dmg: float, stt: Array, col: Color, skip: Enemy = null) -> void:
	fx.add("ring", p, 0.3, {"r": r, "col": col, "w": 6.0})
	for e in in_circle(p, r):
		if e != skip:
			strike(e, dmg, {}, {"src": p, "kb": 60.0, "status": stt})


func _chain(p: Vector2, n: int, dmg: float, stt: Array) -> void:
	var cur := p
	var seen: Array = []
	Snd.play("select", 1.8, 0.5)
	for i in n:
		var best: Enemy = null
		var bd := 130.0
		for e in enemies:
			var d := e.position.distance_to(cur)
			if d < bd and not seen.has(e):
				bd = d
				best = e
		if best == null:
			return
		seen.append(best)
		var to := best.position + Vector2(0, -8)
		fx.add("bolt", cur, 0.22, {"pts": Fx.jag(cur, to), "col": Color("ffe14a")})
		cur = best.position
		var cm: float = 1.0 + passive("conduct").get("v", 0.0) if best.has_status("frost") or best.frozen > 0.0 else 1.0
		strike(best, dmg * cm, {}, {"src": cur, "status": stt})


func _auto(id: String, dir: Vector2) -> void:
	var c: Dictionary = G.compiled.get(id, {})
	if c.is_empty():
		return
	if Craft.AUTO.has(c.form):
		craft.auto(c, dir)
		return
	match c.form:
		"smoke", "mark", "clone", "trap", "siphon", "orbit", "familiar": arts.auto(c, dir)
		"cry":
			var r: float = c.range * c.area
			if in_circle(hero_pos, r).size() < 2 and rage() > 70:
				return
			cds[id] = c.cd
			fx.add("ring", hero_pos, 0.5, {"r": r, "col": _tint(c, Color("ffd24a")), "w": 7.0})
			Snd.play("levelup", 0.75, 0.7)
			add_rage(c.gain + (c.lv - 1))
			bufs.dmg = {"v": 0.15, "t": 6.0}
			if c.fx.has("buff"):
				bufs[c.fx.buff.key] = {"v": c.fx.buff.v, "t": c.fx.buff.t}
			if c.fx.has("evade_up"):
				evade_up("cry", c.fx.evade_up.v, c.fx.evade_up.t)
			var hits := in_circle(hero_pos, r)
			for e in hits:
				strike(e, c.dmg, c, {"src": hero_pos, "kb": 260.0})
			_after(c, hits, hero_pos, dir)
		"hammer":
			if rage() < c.cost + _reserve():
				return
			var r2: float = c.range * c.area
			var p := densest(r2)
			if p == Vector2.INF:
				return
			add_rage(-c.cost)
			cds[id] = c.cd
			for i in c.count:
				var q := p if i == 0 else densest(r2, p)
				if q == Vector2.INF:
					break
				_drop_hammer(c, q, r2, 1.0 if i == 0 else 0.7, dir)
		"skin":
			if G.run.hero.hp > G.st.hpmax * 0.7 or shield > 0:
				return
			cds[id] = c.cd
			shield = G.st.hpmax * (0.20 + 0.01 * (c.lv - 1))
			shield_t = 6.0
			shield_c = c
			fx.add("ring", hero_pos, 0.4, {"r": 26.0, "col": Color("8ad0ff"), "w": 5.0})
		"totem":
			if rage() < c.cost + _reserve():
				return
			var p2 := densest(c.range, Vector2.INF, 200.0)
			if p2 == Vector2.INF:
				return
			add_rage(-c.cost)
			cds[id] = c.cd
			for i in c.count:
				var at := p2 + (Vector2.ZERO if i == 0 else Vector2.from_angle(randf() * TAU) * 60.0)
				totems.append({"pos": at, "t": 5.0, "tick": 0.3, "c": c, "born": 0.0})


## 자동 시전이 분노를 다 써 버려 직접 쓰는 스킬이 막히지 않게 남겨 두는 양
func _reserve() -> float:
	var id: String = G.run.hero.act[1]
	return minf(40.0, G.compiled[id].cost) if G.compiled.has(id) else 0.0


func _drop_hammer(c: Dictionary, p: Vector2, r: float, m: float, dir: Vector2) -> void:
	fx.add("fall", p, 0.5, {"tex": DB.tex("items/item_warhammer"), "size": r * 1.3, "col": Color(0.8, 0.95, 1.4)})
	later(0.36, func():
		_blast(c, p, r, m, dir)
		_cracks(p, r, Color("8ad0ff"))
		shake(2.0)
		Snd.play("hit", 0.6, 0.8))


func _totems(dt: float) -> void:
	for i in range(totems.size() - 1, -1, -1):
		var t := totems[i]
		t.t -= dt
		t.born += dt
		t.tick -= dt
		var c: Dictionary = t.c
		var r: float = c.range * c.area
		if t.tick <= 0.0:
			t.tick = 0.8
			_blast(c, t.pos, r, 1.0, Vector2.RIGHT, false)
			if c.fx.has("pulse_rage"):
				add_rage(c.fx.pulse_rage.v)
			Snd.play("hit", 0.9, 0.5)
		if t.t <= 0.0:
			if c.fx.has("final"):
				_blast(c, t.pos, c.fx.final.r, c.fx.final.dmg, Vector2.RIGHT, false)
				_cracks(t.pos, c.fx.final.r, Color("e8a050"))
				shake(3.0)
			totems.remove_at(i)


# ---------- 피해 ----------
## c가 있으면 스킬의 직접 타격(상태이상·무기 효과 적용), 없으면 추가 효과
func strike(e: Enemy, dmg: float, c := {}, o := {}) -> void:
	if e.dead:
		return
	var m := dmg_mult()
	var cc := _crit_chance(e, c)
	var crit: bool = randf() < cc
	if crit:
		m *= 1.0 + _crit_bonus(e, c, cc)
	if e.has_status("vuln"):
		m *= 1.2 + 0.2 * status_power("vuln")
	if e.frozen > 0.0:
		m *= 1.25
	m *= _over_mult(e)
	if e.hp >= e.hpmax * 0.9:
		m *= 1.0 + psum("opener")
	if e.boss or e.elite:
		m *= 1.0 + psum("bossdmg")
	if enemies.size() >= 8:
		m *= 1.0 + psum("crowd")
	if not e.s.is_empty():
		m *= 1.0 + psum("sick")
	if not e.s.is_empty() or e.frozen > 0:
		if G.compiled.has("w_wound"):
			m *= 1.12 + 0.02 * (G.compiled.w_wound.lv - 1)
		for x in G.st.fx:
			if x[0].op == "vs" and (e.has_status(x[0].s) or (x[0].s == "frost" and e.frozen > 0)):
				m *= 1.0 + x[0].v * x[1]
	if c.has("fx") and c.fx.has("exec") and e.hp < e.hpmax * c.fx.exec.hp:
		m *= 1.0 + c.fx.exec.v
	var v: float = dmg * m + o.get("flat", 0.0)
	stats.hits += 1
	if o.has("kb") and not e.boss:
		var d: Vector2 = e.position - o.src
		e.knock += (d.normalized() if d.length() > 1 else Vector2.RIGHT) * o.kb * (0.4 if e.elite else 1.0)
	e.flash = 0.07
	fx.num(e.position + Vector2(0, -e.height() * 0.8), str(maxi(1, roundi(v))), Color("ffd24a") if crit else Color.WHITE, 11 if crit else 8)
	fx.burst(e.position + Vector2(0, -e.r), Color("ffe9c4"), 3, 90)
	Snd.play("hit", 1.2, 0.35, 0.06)
	if c.has("status"):
		for x in c.status:
			if randf() < x[1]:
				inflict(e, x[0], dmg * m, x[2], x[3] if x.size() > 3 else 1.0)
	if o.get("status", []).size() > 0 and randf() < o.status[1]:
		inflict(e, o.status[0], dmg * m)
	var sta := passive("static")
	if not sta.is_empty() and c.has("fx") and e.has_status("para") and randf() < sta.chance and depth < 1:
		depth += 1
		_chain(e.position, 2, dmg * 0.4, [])
		depth -= 1
	if crit:
		_on_crit(e, dmg * m, c)
	damage(e, v, c)


func _crit_chance(e: Enemy, c: Dictionary) -> float:
	var v: float = G.st.crit + c.get("crit", 0.0) + bufs.get("crit", {"v": 0.0}).v
	if e.s.has("mark"):
		v += 0.3
	var cv := passive("crit_vs")
	if not cv.is_empty() and e.has_status(cv.s):
		v += cv.v
	return v


func _crit_bonus(e: Enemy, c: Dictionary, chance: float) -> float:
	var v: float = G.st.critdmg + c.get("critdmg", 0.0) + bufs.get("critdmg", {"v": 0.0}).v
	if e.s.has("mark") and G.compiled.has("r_mark"):
		v += G.compiled.r_mark.p.get("cd", 0.0)
	if chance > 1.0 and not passive("crit_overflow").is_empty():
		v += chance - 1.0
	return v


func _on_crit(e: Enemy, hit: float, c: Dictionary) -> void:
	var cl: Dictionary = DB.cls()
	if cl.has("crit") and crit_gate <= 0.0:
		crit_gate = cl.crit_gap
		add_rage(cl.crit + c.get("fx", {}).get("crit_gain", {"v": 0.0}).v + (3.0 if e.s.has("mark") else 0.0))
	var cs := passive("crit_status")
	if not cs.is_empty() and randf() < cs.chance:
		inflict(e, cs.s, hit)
	var st2 := passive("crit_stack")
	if not st2.is_empty():
		crit_n = mini(int(st2.max), crit_n + 1)
		crit_t = 4.0


## 원소 과부하: 상태이상 종류가 많을수록 아프다
func _over_mult(e: Enemy) -> float:
	if not G.compiled.has("m_over"):
		return 1.0
	var n: int = e.s.size() + (1 if e.frozen > 0.0 and not e.s.has("frost") else 0)
	if n < 2:
		return 1.0
	var v: float = 1.25 + 0.03 * (G.compiled.m_over.lv - 1)
	if n >= 3:
		v += passive("over3").get("v", 0.0)
	return v


func inflict(e: Enemy, n: String, hit: float, stacks := 1, power := 1.0) -> void:
	if e.dead:
		return
	if n == "burn" and e.frozen > 0.0 and depth < 1:
		var stm := passive("steam")
		if not stm.is_empty():
			depth += 1
			e.frozen = 0.0
			fx.burst(e.position, Color.WHITE, 14, 120, 5.0)
			_area_hit(e.position, stm.r, _raw(stm.dmg), [], Color("e8f4ff"))
			depth -= 1
			if e.dead:
				return
	var fresh := e.add_status(n, hit, stacks, power)
	if not fresh:
		return
	for x in G.st.fx:
		var f: Dictionary = x[0]
		if f.op == "on_status" and f.s == n and not status_gate.has(n) and randf() < f.get("chance", 1.0):
			status_gate[n] = 0.25
			var p := e.position
			later(0.05, func():
				if f.form == "chain":
					_chain(p, int(f.n), hit * f.dmg * 0.3 * x[1], f.status)
				else:
					_area_hit(p, f.r, hit * f.dmg * x[1], [], DB.STATUS[n].color))


func dot(e: Enemy, v: float, n: String) -> void:
	if e.dead:
		return
	fx.num(e.position + Vector2(0, -e.height() * 0.6), str(maxi(1, roundi(v))), DB.STATUS[n].color, 7)
	damage(e, v, {})


func damage(e: Enemy, v: float, c: Dictionary) -> void:
	stats.dmg += minf(v, e.hp) if e.air <= 0.0 else 0.0
	if e.air > 0.0:
		return
	if e.guard > 0.0:
		e.guard -= v
		return
	e.hp -= v
	e.bar = true
	if e.hp <= 0.0:
		_kill(e, c)


func _kill(e: Enemy, c: Dictionary) -> void:
	if e.dead:
		return
	e.dead = true
	enemies.erase(e)
	G.run.kills = int(G.run.kills) + 1
	fx.burst(e.position + Vector2(0, -8), e.spr.modulate.lerp(Color("ffd9b0"), 0.6), 10 if not e.boss else 60, 150, 3.0)
	fx.add("disc", e.position + Vector2(0, -8), 0.16, {"r": e.r * 1.6, "col": Color(1, 1, 1, 0.7)})
	var fl := int(G.run.map.floor)
	if e.stolen > 0:
		G.run.hero.gold = int(G.run.hero.gold) + e.stolen
	if randf() < DB.balance.gold.kill or e.elite or e.boss:
		earned_gold += (1 + fl) * (8 if e.elite else 25 if e.boss else 1)
	var souls := 0
	if e.boss:
		souls = 8 + 6 * fl
	elif e.elite:
		souls = 2 + fl
	elif randf() < DB.balance.soul_kill:
		souls = 1
	if souls > 0:
		souls = roundi(souls * G.st.soul)
		G.run.souls = int(G.run.souls) + souls
		fx.num(e.position + Vector2(0, -18), "◆%d" % souls, Color("b99aff"), 10)
	var kr := passive("kill_res")
	if not kr.is_empty():
		add_rage(kr.v)
	var kh := psum("kill_heal")
	if kh > 0.0:
		heal(G.st.hpmax * kh)
	var ck := psum("cd_kill")
	if ck > 0.0:
		for k in cds:
			cds[k] -= ck
	if randf() < psum("gold_kill"):
		G.gold(1)
	if e.s.has("mark") and G.compiled.has("r_mark") and G.compiled.r_mark.p.has("bounty"):
		add_rage(25)
		heal(G.st.hpmax * 0.03)
	if c.has("fx") and c.fx.has("gain_kill"):
		add_rage(c.fx.gain_kill.v)
	if berserk > 0.0 and berserk_c.fx.has("b_extend") and berserk_ext < berserk_c.fx.b_extend.cap:
		berserk += berserk_c.fx.b_extend.v
		berserk_ext += berserk_c.fx.b_extend.v
	var ct := passive("contagion")
	if not ct.is_empty():
		for n in ["bleed", "burn"]:
			if e.has_status(n):
				for o in in_circle(e.position, ct.r).slice(0, 4):
					if n == "bleed":
						o.bleed_n = mini(8, o.bleed_n + 1)
						o.bleed_dps = maxf(o.bleed_dps, e.bleed_dps * 0.6)
					else:
						o.burn_dps = maxf(o.burn_dps, e.burn_dps * 0.8)
					o.s[n] = 4.0
	var sh := passive("shatter")
	if not sh.is_empty() and e.frozen > 0.0 and depth < 3:
		depth += 1
		_area_hit(e.position, sh.r, e.hpmax * sh.dmg, ["frost", 0.5], DB.STATUS.frost.color)
		depth -= 1
	if e.def.has("split") and not over:
		for i in int(e.def.split.count):
			var k := spawn(e.def.split.into, e.position + Vector2.from_angle(randf() * TAU) * 10)
			k.spawn_t = 0.25
	if e.boss:
		shake(8.0)
		Snd.play("levelup", 0.5)
	e.queue_free()
	G.add_xp(e.xp * xp_mult * DB.balance.xp.kill)


# ---------- 맞기 ----------
## 잠깐 얻는 회피. 땅에 예고되는 공격은 평소 회피로는 못 피하고 이것으로만 피한다
func evade_up(key: String, v: float, t: float) -> void:
	bufs["evade_" + key] = {"v": v, "t": t, "dur": t}


func evade_buff() -> float:
	var miss := 1.0
	for k in bufs:
		if k.begins_with("evade_"):
			miss *= 1.0 - bufs[k].v
	return minf(0.8, 1.0 - miss)


## 여러 패시브에 나뉘어 있는 같은 효과를 더한다
func psum(op: String) -> float:
	var v := 0.0
	for id in G.compiled:
		if G.compiled[id].kind == "passive" and G.compiled[id].fx.has(op):
			v += G.compiled[id].fx[op].v
	return v + item_v(op)


## 회피에 성공했을 때: 도적은 기력이 차고, 회피 효과들이 터진다
func _dodged() -> void:
	if dodge_gate > 0.0:
		return
	dodge_gate = 0.25
	fx.num(hero_pos + Vector2(0, -26), "회피", Color("bfe8ff"), 9)
	var cl: Dictionary = DB.cls()
	if cl.has("dodge"):
		add_rage(cl.dodge + G.st.dodge_gain)
	var od := passive("on_dodge")
	if not od.is_empty():
		_trigger(od, {"dmg": _raw(1.0), "area": 1.0, "status": [], "fx": {}, "p": {}, "trig": []}, hero_pos, Vector2.RIGHT, [])
	var db := passive("dodge_buff")
	if not db.is_empty():
		bufs[db.key] = {"v": db.v, "t": db.t}
	var eb := item_v("evade_buff")
	if eb > 0.0:
		bufs.dmg2 = {"v": eb, "t": 3.0}
	var de := passive("dodge_evade")
	if not de.is_empty():
		evade_up("reflex", de.v, de.t)
	var dh := passive("dodge_heal")
	if not dh.is_empty() and not status_gate.has("dodge_heal"):
		status_gate.dodge_heal = 0.8
		heal(G.st.hpmax * dh.v)


func hero_hit(v: float, src: Enemy = null, dodge := true, marked := false) -> bool:
	if not leap.is_empty() and leap.c.kind == "move" and not over and not leap.has("ev"):
		leap.ev = true
		if DB.cls().has("dodge"):
			_dodged()
	if not glide.is_empty() and not over and not glide.has("ev"):
		glide.ev = true
		if DB.cls().has("dodge"):
			_dodged()
	if not glide.is_empty() and not over and glide.c.fx.has("dodge_rage") and not glide.has("paid"):
		glide.paid = true
		add_rage(glide.c.fx.dodge_rage.v)
		fx.num(hero_pos + Vector2(0, -34), (DB.res() + " +%d") % roundi(glide.c.fx.dodge_rage.v), Color("ff9a4a"), 9)
	if iframe > 0.0 or over:
		return false
	if (dodge or marked) and craft.try_parry(src):
		return false
	var h: Dictionary = G.run.hero
	var ev: float = evade_buff()
	if not marked:
		ev = minf(0.88, 1.0 - (1.0 - G.st.evade) * (1.0 - ev))
	if (dodge or marked) and randf() < ev:
		iframe = 0.15
		_dodged()
		return false
	iframe = 0.28
	# 방어력으로 다 막지는 못한다: 맞은 피해의 일부는 항상 들어온다
	v = maxf(1.0, maxf(v * DB.balance.mob.pierce, v - G.st.def) * G.st.taken)
	v *= 1.0 - arts.guard
	# 마력 방벽: 일부를 마나로 막는다
	if G.compiled.has("m_ward"):
		var wc: Dictionary = G.compiled.m_ward
		var part := minf(v * minf(0.7, 0.3 + 0.01 * (wc.lv - 1) + passive("ward").get("v", 0.0)), rage() * 2.0)
		if part > 0.0:
			v -= part
			add_rage(-part * 0.5)
			fx.add("ring", hero_pos + Vector2(0, -8), 0.2, {"r": 18.0, "col": Color("5aa9ff"), "w": 4.0})
			var ws := passive("ward_shard")
			if not ws.is_empty() and not status_gate.has("ward"):
				status_gate.ward = 0.5
				_trigger({"form": "shards", "n": ws.n, "dmg": ws.dmg}, {"dmg": _raw(1.0), "area": 1.0, "status": [], "fx": {}, "p": {}, "trig": []}, hero_pos, Vector2.RIGHT, [])
	var wf := passive("ward_frost")
	if not wf.is_empty() and src != null and not src.dead:
		inflict(src, "frost", _raw(1.0), int(wf.n))
	# 한 방에 죽지는 않게: 한 번에 최대 HP의 60%까지
	v = minf(v, G.st.hpmax * 0.6)
	stats.taken += v
	# 전사: 맞으면 분노가 차오른다
	if rage_gap <= 0.0 and DB.cls().has("on_hit"):
		rage_gap = DB.balance.rage.hit_gap
		var g: float = DB.cls().on_hit + item_v("rage_hit")
		if G.compiled.has("w_pain"):
			g += 3 + (G.compiled.w_pain.lv - 1)
		var lh := passive("lowhp")
		if not lh.is_empty() and h.hp < G.st.hpmax * lh.at:
			g *= 2.0
		if shield > 0 and shield_c.fx.has("shield_rage"):
			g += shield_c.fx.shield_rage.v
		add_rage(g)
		fx.num(hero_pos + Vector2(0, -34), (DB.res() + " +%d") % roundi(g), Color("ff9a4a"), 8)
	if shield > 0.0:
		var a := minf(shield, v)
		shield -= a
		v -= a
		if src != null and not src.dead:
			if shield_c.fx.has("thorns"):
				strike(src, _raw(shield_c.fx.thorns.dmg), {}, {"src": hero_pos, "kb": 120.0})
			if shield_c.fx.has("thorn_status"):
				inflict(src, "frost", 1.0, int(shield_c.fx.thorn_status.n))
		if shield <= 0.0:
			_shield_end()
	var ct := passive("counter")
	if not ct.is_empty() and counter_cd <= 0.0:
		counter_cd = 0.6
		_area_hit(hero_pos, ct.r, _raw(ct.dmg), [], Color("ff9a4a"))
	if v <= 0.0:
		return true
	h.hp -= v
	fx.num(hero_pos + Vector2(0, -22), "−%d" % maxi(1, roundi(v)), Color("ff5a5a"), 10)
	fx.burst(hero_pos + Vector2(0, -8), Color("ff5a5a"), 6, 110)
	hero.set("hurt", 0.18)
	shake(1.4)
	Snd.play("hurt", 1.0, 0.7, 0.2)
	if h.hp < 1.0:
		if berserk > 0.0 and berserk_c.fx.has("b_undying"):
			h.hp = 1.0
		else:
			h.hp = 0.0
			fx.burst(hero_pos, Color("ffd9b0"), 30, 160, 3.0)
			hero.visible = false
			_end(false)
	return true


func _shield_end() -> void:
	shield = 0.0
	shield_t = 0.0
	if shield_c.fx.has("shield_end"):
		var f: Dictionary = shield_c.fx.shield_end
		_area_hit(hero_pos, f.r, _raw(f.dmg), f.status, Color("8ad0ff"))


func enemy_shot(p: Vector2, v: Vector2, dmg: float, art: String) -> void:
	eshots.append({"pos": p, "vel": v, "dmg": dmg, "t": 4.0, "tex": DB.tex("projectile/" + art)})


# ---------- 투사체·장판·지형 ----------
func _projectiles(dt: float) -> void:
	for i in range(projs.size() - 1, -1, -1):
		var p := projs[i]
		var stp: Vector2 = p.vel * dt
		if p.k == "axe":
			p.rot += dt * 18.0
			if p.back:
				p.vel = (hero_pos - p.pos).normalized() * 340.0
				if p.pos.distance_to(hero_pos) < 14:
					if p.main and p.c.fx.has("catch"):
						add_rage(p.c.fx.catch.v)
					if p.any and p.main:
						_after(p.c, p.all, p.pos, Vector2.RIGHT)
					projs.remove_at(i)
					continue
		p.pos += stp
		p.dist -= stp.length()
		for e in in_circle(p.pos, p.r):
			if not p.hit.has(e):
				p.hit.append(e)
				if p.k == "axe":
					if not p.has("all"):
						p.all = []
					p.all.append(e)
				strike(e, p.c.dmg * p.m, p.c, {"src": p.pos - p.vel * 0.1, "kb": 50.0})
		if p.dist <= 0.0 and not p.get("back", false):
			if p.k == "axe":
				p.back = true
				p.any = p.has("all")
				p.hit = []
				if p.c.fx.has("apex"):
					_trigger(p.c.fx.apex, p.c, p.pos, Vector2.RIGHT, [])
			else:
				projs.remove_at(i)
	for i in range(eshots.size() - 1, -1, -1):
		var s := eshots[i]
		if arts.halt > 0.0:
			continue
		if s.has("home"):
			s.vel = Vector2.from_angle(rotate_toward(s.vel.angle(), (hero_pos + Vector2(0, -7) - s.pos).angle(), s.home * dt)) * s.vel.length()
		s.pos += s.vel * dt
		s.t -= dt
		var gone: bool = s.t <= 0 or not Rect2(-10, -10, W + 20, H + 20).has_point(s.pos)
		if s.pos.distance_to(hero_pos + Vector2(0, -7)) < 9.0:
			hero_hit(s.dmg)
			gone = true
		elif blocks.any(func(o): return not o.low and o.pos.distance_to(s.pos) < o.r):
			gone = true
		if gone:
			eshots.remove_at(i)


func _zones(dt: float) -> void:
	for i in range(zones.size() - 1, -1, -1):
		var z := zones[i]
		z.t -= dt
		z.tick -= dt
		if z.tick <= 0.0:
			z.tick = 0.5
			for e in in_circle(z.pos, z.r):
				if z.k == "slow":
					inflict(e, "slow", 0.0)
				else:
					inflict(e, "burn", z.dmg * 1.5)
					dot(e, z.dmg * 0.5 * dmg_mult(), "burn")
		if z.t <= 0.0:
			zones.remove_at(i)


func _spikes(dt: float) -> void:
	spike_t = fmod(spike_t + dt, 2.4)
	spike_cd -= dt
	if spike_t > 1.6 and spike_cd <= 0.0:
		spike_cd = 0.5
		for rc in spikes:
			if rc.has_point(hero_pos):
				hero_hit(4.0 + scale_now.dmg * 5.0, null, false)
			for e in enemies.duplicate():
				if rc.has_point(e.position):
					damage(e, e.hpmax * 0.12, {})
					e.flash = 0.07


func steer(e: Enemy, dir: Vector2) -> Vector2:
	for o in blocks:
		var d: Vector2 = o.pos - e.position
		var m: float = o.r + e.r + 12.0
		if d.length_squared() < m * m and d.dot(dir) > 0:
			var t := d.orthogonal().normalized()
			return (dir + t * (1.4 if t.dot(dir) >= 0 else -1.4)).normalized()
	return dir


func collide(e: Enemy, dt: float) -> void:
	var k := Vector2i(e.position / 20.0)
	for x in range(-1, 2):
		for y in range(-1, 2):
			var cell = grid.get(k + Vector2i(x, y))
			if cell == null:
				continue
			for o in cell:
				if o == e or o.dead:
					continue
				var d: Vector2 = e.position - o.position
				var m: float = (e.r + o.r) * 0.95
				var l := d.length_squared()
				if l < m * m:
					e.position += (d / sqrt(l) if l > 0.01 else Vector2.from_angle(randf() * TAU)) * minf(60.0 * dt, (m - sqrt(l)) * 0.5) * (0.15 if e.boss else 1.0)
	for o in blocks:
		var d2: Vector2 = e.position - o.pos
		var m2: float = o.r + e.r * 0.8
		if d2.length_squared() < m2 * m2:
			e.position = o.pos + (d2.normalized() if d2 != Vector2.ZERO else Vector2.RIGHT) * m2
	e.position = e.position.clamp(Vector2(8, 10), Vector2(W - 8, H - 4))


# ---------- 그리는 노드들 ----------
class _Floor extends Node2D:
	## 움직이지 않는 바닥·벽은 한 번만, 횃불·가시·장판(dyn)은 매 프레임 그린다
	var b
	var dyn := false
	func _ready() -> void:
		texture_repeat = CanvasItem.TEXTURE_REPEAT_ENABLED
	func _process(_dt: float) -> void:
		if dyn:
			queue_redraw()
	func _draw() -> void:
		if G.run.is_empty(): return
		var f := mini(4, int(G.run.map.floor))
		var base: Color = [Color("3a3850"), Color("3d3f4a"), Color("4a3034"), Color("2f2b44")][f - 1]
		if dyn:
			_moving(base)
			return
		draw_rect(Rect2(-400, -400, W + 800, H + 800), Color("14121e"))
		draw_rect(Rect2(0, 0, W, H), base)
		# 판석 줄눈
		for x in range(0, int(W), 32):
			for y in range(0, int(H), 32):
				var h := hash(Vector2i(x, y) + Vector2i(f * 7, 3)) % 100
				var off := 16 if (y / 32) % 2 == 1 else 0
				var c := base.lightened(0.05) if h < 30 else base.darkened(0.08) if h > 78 else base.darkened(0.02)
				draw_rect(Rect2(x + off + 0.6, y + 0.6, minf(30.8, W - x - off), minf(30.8, H - y)), c)
				if h % 13 == 0:
					draw_line(Vector2(x + off + 6, y + 9), Vector2(x + off + 17, y + 19), base.darkened(0.3), 1.0)
				elif h % 17 == 0:
					draw_circle(Vector2(x + off + 20, y + 14), 2.0, base.darkened(0.25))
		# 벽
		var wall := base.darkened(0.45)
		draw_rect(Rect2(-20, -44, W + 40, 44), wall)
		draw_rect(Rect2(-20, -6, W + 40, 6), wall.lightened(0.18))
		for x in range(-20, int(W) + 20, 24):
			for r in 3:
				draw_rect(Rect2(x + (12 if r == 1 else 0) + 0.7, -43 + r * 12.5, 22.6, 11), wall.lightened(0.05 + 0.03 * (hash(Vector2i(x, r)) % 3)))
		draw_rect(Rect2(-20, 0, 20, H + 60), wall)
		draw_rect(Rect2(W, 0, 20, H + 60), wall)
		draw_rect(Rect2(-20, H, W + 40, 60), wall)
		draw_rect(Rect2(0, 0, W, 9), Color(0, 0, 0, 0.22))
		for o in b.blocks:
			if o.k == "pit":
				draw_circle(o.pos, o.r + 3, base.darkened(0.35))
				draw_circle(o.pos, o.r, Color("0a0810"))
				draw_arc(o.pos + Vector2(0, 1), o.r - 2, PI * 1.05, PI * 1.95, 20, base.darkened(0.55), 4.0)
	func _moving(_base: Color) -> void:
		for x in [160, 480, 800]:
			var fl := sin(Time.get_ticks_msec() / 90.0 + x) * 1.5
			draw_circle(Vector2(x, -22), 26 + fl * 2, Color(1, 0.6, 0.2, 0.10))
			draw_circle(Vector2(x, -22), 13 + fl, Color(1, 0.7, 0.3, 0.16))
			draw_rect(Rect2(x - 1.5, -20, 3, 9), Color("5a3a2a"))
			draw_circle(Vector2(x, -23), 3.4 + fl * 0.3, Color("ff9a3a"))
			draw_circle(Vector2(x, -22), 1.8, Color("ffe9a0"))
		for rc in b.spikes:
			var up: bool = b.spike_t > 1.6
			var warn: bool = b.spike_t > 1.25 and not up
			draw_rect(rc, Color("1b1826"))
			draw_rect(rc, Color("ff5a4a", 0.8) if warn or up else Color("4a4660"), false, 1.0)
			for ix in 4:
				for iy in 3:
					var q: Vector2 = rc.position + Vector2(6 + ix * 12, 8 + iy * 10)
					if up:
						draw_colored_polygon(PackedVector2Array([q + Vector2(-3, 2), q + Vector2(0, -8), q + Vector2(3, 2)]), Color("cfd3e6"))
					else:
						draw_circle(q, 1.5, Color("ff8a6a") if warn else Color("4a4660"))
		for z in b.zones:
			var a: float = clampf(z.t * 2.0, 0, 1)
			if z.k == "fire":
				draw_circle(z.pos, z.r, Color(0.75, 0.2, 0.05, 0.32 * a))
				draw_circle(z.pos, z.r * 0.7, Color(1.0, 0.45, 0.1, 0.30 * a))
				for i in int(z.r / 5):
					var s := hash(Vector2(i, z.r)) % 628 / 100.0
					var t2 := fmod(Time.get_ticks_msec() / 700.0 + i * 0.37, 1.0)
					var q2: Vector2 = z.pos + Vector2.from_angle(s) * z.r * (0.25 + 0.7 * fmod(i * 0.618, 1.0)) + Vector2(0, -9 * t2)
					draw_circle(q2, 2.6 * (1.0 - t2), Color(1, 0.75 - 0.4 * t2, 0.2, a * (1.0 - t2)))
			else:
				draw_circle(z.pos, z.r, Color(0.42, 0.3, 0.2, 0.30))
				draw_arc(z.pos, z.r, 0, TAU, 30, Color(0.85, 0.65, 0.4, 0.5), 1.0)


class _Block extends Node2D:
	var o
	func _draw() -> void:
		if o.k == "pillar":
			draw_circle(Vector2.ZERO, o.r + 2, Color(0, 0, 0, 0.3))
			draw_rect(Rect2(-o.r, -5, o.r * 2, 9), Color("5d5a74"))
			draw_rect(Rect2(-o.r + 3, -38, o.r * 2 - 6, 35), Color("6f6c88"))
			draw_rect(Rect2(-o.r + 5, -38, 4, 35), Color("8a87a6"))
			draw_rect(Rect2(-o.r, -44, o.r * 2, 8), Color("7d7a98"))
			draw_rect(Rect2(-o.r, -44, o.r * 2, 2), Color("9a97b8"))
		else:
			draw_circle(Vector2.ZERO, o.r + 2, Color(0, 0, 0, 0.3))
			draw_rect(Rect2(-o.r, -16, o.r * 2, 20), Color("6b4630"))
			draw_rect(Rect2(-o.r, -16, o.r * 2, 6), Color("9a6a44"))
			draw_rect(Rect2(-o.r, -16, o.r * 2, 20), Color("3d2618"), false, 1.5)
			draw_line(Vector2(-o.r, -9), Vector2(o.r, 3), Color("3d2618"), 1.5)


class _HeroNode extends Node2D:
	var b
	var hurt := 0.0
	var w := 0.0
	func _process(dt: float) -> void:
		hurt = maxf(0.0, hurt - dt)
		var s: Sprite2D = b.hero_spr
		if s == null:
			return
		var mv: bool = b.in_move != Vector2.ZERO
		w += dt * (13.0 if mv else 4.0)
		s.flip_h = b.face < 0
		s.position = Vector2(0, -absf(sin(w)) * (2.5 if mv else 0.0))
		s.rotation = sin(w) * (0.09 if mv else 0.0)
		var sc := Vector2(0.56, 0.56 * (1.0 + sin(w) * 0.025))
		if not b.casting.is_empty():
			var p: float = b.casting.t / b.casting.dur
			var d: Vector2 = b.casting.dir
			if p < 0.55:
				s.position -= d * 3.0 * p * 2.0
				s.rotation = -0.25 * b.face * p * 2.0
				if b.casting.c.role == "spend":
					sc *= 1.0 + 0.12 * p
			else:
				s.position += d * 5.0 * (1.0 - p) * 2.0
				s.rotation = 0.4 * b.face * (1.0 - p) * 2.0
		if b.spinning:
			sc.x *= cos(b.spin_a * 1.6)
			if absf(sc.x) < 0.1:
				sc.x = 0.1
		if not b.glide.is_empty():
			var p3: float = 1.0 - b.glide.left / b.glide.len
			if b.glide.c.form in ["roll", "tumble"]:
				s.rotation = p3 * TAU * (1.0 if b.glide.dir.x >= 0 else -1.0)
				s.position.y -= sin(p3 * PI) * 7.0 + 8.0 * sin(p3 * PI)
			else:
				s.rotation = 0.35 * (1.0 if b.glide.dir.x >= 0 else -1.0)
		if not b.leap.is_empty():
			var p2: float = b.leap.t / b.leap.dur
			s.position.y -= sin(p2 * PI) * 46.0
			s.rotation = p2 * TAU * b.face
		s.scale = sc
		s.modulate = Color(0.5, 0.45, 0.8, 0.45) if b.arts.stealth > 0 else Color(0.8, 0.7, 1.6, 0.55) if b.arts.phase > 0 else Color(2.2, 1.0, 1.0) if hurt > 0 else Color(1.5, 1.1, 0.9) if b.berserk > 0 else Color.WHITE
	func _draw() -> void:
		draw_circle(Vector2.ZERO, 8, Color(0, 0, 0, 0.28))
		# 회피 버프: 발밑 하늘색 고리. 남은 시간만큼 줄어든다
		var left := 0.0
		for bk in b.bufs:
			if bk.begins_with("evade_"):
				left = maxf(left, b.bufs[bk].t / b.bufs[bk].dur)
		if left > 0.0:
			draw_circle(Vector2.ZERO, 15, Color(0.55, 0.9, 1.0, 0.16))
			draw_arc(Vector2.ZERO, 15, -PI / 2, -PI / 2 + TAU * left, 36, Color("8fe8ff"), 2.0)
		var h: Dictionary = G.run.get("hero", {})
		if h.is_empty():
			return
		if b.shield > 0:
			draw_arc(Vector2(0, -10), 16, 0, TAU, 28, Color(0.55, 0.85, 1.0, 0.85), 1.6)
		# 발밑: 체력, 그 아래 분노
		var q: float = clampf(h.hp / G.st.hpmax, 0, 1)
		draw_rect(Rect2(-14, 6, 28, 7), Color(0.05, 0.03, 0.08, 0.9))
		draw_rect(Rect2(-13, 7, 26 * q, 3), Color("5fe07a") if q > 0.5 else Color("ffd24a") if q > 0.25 else Color("ff4a4a"))
		draw_rect(Rect2(-13, 11, 26 * h.rage / 100.0, 1.4), Color(DB.cls().color))
		if b.shield > 0:
			draw_rect(Rect2(-13, 6, 26 * clampf(b.shield / G.st.hpmax, 0, 1), 1.4), Color("8ad0ff"))


class _Shots extends Node2D:
	var b
	func _draw() -> void:
		for p in b.projs:
			match p.k:
				"axe":
					var t: Texture2D = DB.tex("items/item_hatchet")
					draw_set_transform(p.pos, p.rot, Vector2.ONE)
					var z: float = p.r * 2.4
					draw_texture_rect(t, Rect2(-z / 2, -z / 2, z, z), false, b._tint(p.c, Color.WHITE))
					draw_set_transform(Vector2.ZERO)
				"wave":
					var a: float = p.vel.angle()
					var al: float = clampf(p.dist / 60.0, 0, 1)
					var out := PackedVector2Array()
					var inn := PackedVector2Array()
					for i in 13:
						var f := i / 12.0
						var g := lerpf(-1.15, 1.15, f)
						out.append(p.pos + Vector2.from_angle(a + g) * p.r)
						inn.append(p.pos + Vector2.from_angle(a + g) * p.r * (1.0 - 0.45 * sin(f * PI) - 0.01))
					inn.reverse()
					var poly := out.duplicate()
					poly.append_array(inn)
					draw_colored_polygon(poly, Color(p.col, 0.55 * al))
					draw_polyline(out, Color(1, 1, 1, 0.9 * al), 1.5)
				"shard":
					var d: Vector2 = p.vel.normalized()
					var n := d.orthogonal() * 3.0
					draw_colored_polygon(PackedVector2Array([p.pos + d * 7, p.pos + n, p.pos - d * 5, p.pos - n]), b._tint(p.c, Color("e8d2b0")))
		for s in b.eshots:
			draw_circle(s.pos, 6.5, Color(1, 0.3, 0.2, 0.25))
			draw_texture_rect(s.tex, Rect2(s.pos - Vector2(5.5, 5.5), Vector2(11, 11)), false)
		for t in b.totems:
			var g: float = minf(1.0, t.born * 5.0)
			var q: Vector2 = t.pos
			var hop: float = maxf(0.0, t.tick - 0.6) * 20.0
			draw_circle(q, 9, Color(0, 0, 0, 0.3))
			draw_rect(Rect2(q.x - 7, q.y - 30 * g - hop, 14, 30 * g), Color("8a5a3a"))
			draw_rect(Rect2(q.x - 9, q.y - 32 * g - hop, 18, 6), Color("b07a4a"))
			draw_rect(Rect2(q.x - 4, q.y - 20 * g - hop, 3, 3), Color("ffd24a"))
			draw_rect(Rect2(q.x + 1, q.y - 20 * g - hop, 3, 3), Color("ffd24a"))
			draw_rect(Rect2(q.x - 4, q.y - 12 * g - hop, 8, 2), Color("3d2618"))
