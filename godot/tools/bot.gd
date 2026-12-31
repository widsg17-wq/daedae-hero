extends Node
## 자동 플레이. 실행: godot --path godot -- --bot [--shots 폴더] [--runs N] [--fast] [--souls N]
## 버튼을 직접 누르지 않고 화면의 콜백을 불러 한 판을 끝까지 진행하고, 층별 레벨·시간을 출력한다.

var main
var shots := ""
var runs := 1
var fast := false
var done_runs := 0
var t := 0.0
var last := ""
var n_shot := 0
var log_battles: Array = []
var bt := 0.0
var seen := {}
var god := false


func arg(n: String, d := "") -> String:
	var a := OS.get_cmdline_user_args()
	var i := a.find(n)
	return a[i + 1] if i >= 0 and i + 1 < a.size() else d


func _ready() -> void:
	process_mode = PROCESS_MODE_ALWAYS
	main = get_parent()
	G.set_meta("nosave", true)
	main.set_meta("fast", true)
	shots = arg("--shots")
	runs = int(arg("--runs", "1"))
	fast = OS.get_cmdline_user_args().has("--fast")
	god = OS.get_cmdline_user_args().has("--god")
	G.opt.sfx = 0.0
	if OS.get_cmdline_user_args().has("--seed"):
		seed(int(arg("--seed")))


func shot(n: String, every := false) -> void:
	if shots == "" or (seen.has(n) and not every):
		return
	seen[n] = true
	await RenderingServer.frame_post_draw
	n_shot += 1
	get_viewport().get_texture().get_image().save_png("%s/%02d_%s.png" % [shots, n_shot, n])


func _process(dt: float) -> void:
	t += dt
	var o: Node = main.over.get_child(0) if main.over.get_child_count() > 0 else null
	if o != null:
		if t > (0.0 if fast else 0.5):
			t = 0.0
			await _overlay(o)
		return
	if main.battle != null:
		_play(main.battle, dt)
		return
	if t < (0.0 if fast else 0.6):
		return
	t = 0.0
	if main.screen is Screens:
		_screen(main.screen)


func _overlay(o: Node) -> void:
	if o.get_script() == null:
		return
	var p: String = o.get_script().resource_path.get_file()
	if p == "levelup.gd":
		await shot("lv_" + o.phase)
		if not is_instance_valid(o) or not o.is_inside_tree():
			return
		match o.phase:
			"stat":
				for i in o.left():
					o.picks[[DB.cls().main, DB.cls().main, "str", "dex", "int"].pick_random()] += 1
				o._stat_ok()
			"move":
				o._take(arg("--move", o.cards.pick_random()))
			"skill":
				# 새 스킬과 분노를 쓰는 스킬을 우선
				var best: String = o.cards.pick_random()
				for id in o.cards:
					if not G.run.hero.skills.has(id) or (id == G.run.hero.act[1] and randf() < 0.6):
						best = id
				o._take(best)
				_loadout()
			"branch":
				var c := Calc.branch_choices(o.branch_for, G.run)
				G.add_branch(o.branch_for, c.pick_random())
				o._to_move()
	elif p == "forge.gd":
		await shot("forge_paid" if o.paid else "forge")
		if not is_instance_valid(o) or not o.is_inside_tree():
			return
		var c2: Array = DB.SLOTS.filter(func(q): return G.run.hero.equip[q] != null and int(G.run.hero.equip[q].plus) < 5)
		if o.left <= 0 or c2.is_empty() or (o.paid and G.run.hero.gold < 60):
			o.done.emit()
		else:
			o.sel(c2.pick_random())
			o.go()
	elif p == "ascend.gd":
		await shot("ascend")
		if not is_instance_valid(o) or not o.is_inside_tree():
			return
		var ks: Array = o.plans.keys().filter(func(k): return not o.plans[k][1].is_empty())
		o.slot = ks.pick_random()
		o.take(0 if not o.plans[o.slot][0].is_empty() and randf() < 0.5 else 1)
	elif p == "loot.gd":
		await shot("loot_" + o.it.rarity)
		if not is_instance_valid(o) or not o.is_inside_tree():
			return
		var cur = G.run.hero.equip[o.slot]
		if cur == null or Calc.rarity_rank(o.it.rarity) >= Calc.rarity_rank(cur.rarity):
			G.equip(o.it, o.slot)
		o.done.emit()



## 가장 레벨 높은 소모 스킬을 오른쪽, 회복 스킬을 왼쪽에
func _loadout() -> void:
	var h: Dictionary = G.run.hero
	var bg := ""
	var bs := ""
	for id in h.skills:
		var d: Dictionary = DB.skills[id]
		if d.kind != "active":
			continue
		if d.role == "gen" and (bg == "" or h.skills[id].lv > h.skills[bg].lv):
			bg = id
		if d.role == "spend" and d.form not in ["berserk", "timestop"] and (bs == "" or h.skills[id].lv >= h.skills[bs].lv):
			bs = id
	if arg("--give") != "":
		return
	var want := arg("--skill")
	if want != "" and h.skills.has(want):
		bs = want
	h.act = [bg, bs]


func _screen(s: Screens) -> void:
	await shot(s.kind if s.kind != "event" else "event_" + str(s.sub.get("ev", {}).get("id", "")))
	if not is_instance_valid(s) or main.screen != s:
		return
	match s.kind:
		"title": main.go("classes")
		"classes":
			G.new_family(arg("--cls", "warrior"))
			G.legacy.souls = int(arg("--souls", "0"))
			if arg("--story") != "":
				G.new_run()
				G.run.hero.gold = 99
				G.legacy.graves = [{"name": "바우", "gen": 1, "gender": "m"}, {"name": "은하", "gen": 2, "gender": "f"}]
				for sid in arg("--story").split(","):
					main.go("event", {"ev": DB.story.events.filter(func(q): return q.id == sid)[0]})
					await get_tree().create_timer(0.2, true).timeout
					await shot("story_" + sid)
					main.screen._choose(main.screen.sub.ev.opts[0])
					await get_tree().create_timer(0.3, true).timeout
					await shot("story_" + sid + "_res")
				get_tree().quit()
				return
			if arg("--give") != "":
				_showcase()
				return
			main.go("depart")
		"depart": main.go("map")
		"map":
			if int(arg("--sheet", "0")) == 1 and G.run.hero.skills.size() > 4 and not seen.has("sheet_skill"):
				for k in ["skill", "gear", "opt"]:
					main.sheet(k)
					await get_tree().create_timer(0.2, true).timeout
					await shot("sheet_" + k)
					if main.over.get_child_count() > 0:
						main.over.get_child(0).done.emit()
						await get_tree().create_timer(0.1, true).timeout
				return
			var ch := Calc.map_choices(G.run.map)
			var c := int(G.run.map.col) + 1
			# 몸이 성하면 전투, 아니면 쉬어 가는 방
			var hurt: bool = G.run.hero.hp < G.st.hpmax * 0.5
			var pick: int = ch.pick_random()
			for r in ch:
				var ty: String = G.run.map.cols[c][r].type
				if hurt and ty in ["shop", "event", "forge"]:
					pick = r
				elif not hurt and ty == "battle" and randf() < 0.5:
					pick = r
			main.enter(c, pick)
		"shop":
			if s.sub.get("forge", 0) == 3 and G.run.hero.gold > 60 and not G.worn_ids().is_empty():
				s.sub.forge = await main.forge(3, true)
				s.sub.forge = mini(2, s.sub.forge)
			for i in 3:
				for x in s.sub.stock:
					if x.n > 0 and G.run.hero.gold >= x.price and (x.k != "potion" or G.run.hero.hp < G.st.hpmax * 0.7) and x.k in ["potion", "item", "branch"]:
						await s._buy(x)
						return
			main.leave()
		"forge": pass
		"event":
			if s.sub.has("res"):
				main.leave()
			else:
				var op: Array = s.sub.ev.opts.filter(func(q): return q.get("need_gold", 0) <= G.run.hero.gold and q.get("need_soul", 0) <= G.run.souls and not q.has("need_curse"))
				var ch2: Dictionary = op.pick_random()
				if s.sub.ev.has("at"):
					log_battles.append("  이야기 %s → %s" % [s.sub.ev.id, ch2.t])
				s._choose(ch2)
		"death": main.go("heir", s.args)
		"heir":
			var o: Dictionary = s.args.out
			print("RUN gen=%d %s lv=%d kills=%d time=%.0fs souls=%d skills=%s" % [int(G.legacy.gen), o.where, int(o.hero.level), int(o.kills), 0.0, int(o.souls), str(o.hero.skills.keys().map(func(k): return "%s%d(%d)" % [DB.skills[k].name, int(o.hero.skills[k].lv), o.hero.skills[k].br.size()]))])
			for l in log_battles:
				print("  ", l)
			log_battles = []
			done_runs += 1
			if done_runs >= runs:
				get_tree().quit()
				return
			if not o.items.is_empty():
				G.legacy.vault.append(o.items[0])
			if not o.skills.is_empty():
				G.keep_skill(o.skills[0], o.hero)
			main.go("heritage")
		"heritage":
			for q in 30:
				for n in DB.souls:
					var lv := int(G.legacy.soul_lv.get(n.id, 0))
					var cost := int(n.cost + n.costStep * lv)
					if lv < int(n.maxLevel) and G.legacy.souls >= cost and n.req.keys().all(func(r): return int(G.legacy.soul_lv.get(r, 0)) >= int(n.req[r])):
						G.legacy.souls -= cost
						G.legacy.soul_lv[n.id] = lv + 1
			main.go("prep")
		"prep": main.go("depart", {"carry": G.legacy.vault.slice(-2)})


## 스킬 구경: --give 스킬,스킬 [--floor N] — 가지를 모두 단 채 싸우며 자주 찍는다
func _showcase() -> void:
	G.new_run()
	var h: Dictionary = G.run.hero
	h[DB.cls().main] = 40.0
	for id in arg("--give").split(","):
		h.skills[id] = {"lv": 4, "br": DB.skills[id].branches.map(func(x): return x.id)}
		if DB.skills[id].kind == "auto":
			h.auto.append(id)
		elif DB.skills[id].kind == "move":
			h.move = id
		elif DB.skills[id].kind == "active":
			h.act[0 if DB.skills[id].role == "gen" else 1] = id
	G.run.map = Calc.gen_map(int(arg("--floor", "2")))
	if arg("--boss") != "":
		G.run.map.boss = arg("--boss")
	G.refresh()
	h.hp = G.st.hpmax
	var last_c: int = G.run.map.cols.size() - 1
	if arg("--room") == "boss":
		main.enter(last_c, 0)
	elif arg("--elite") != "":
		main.set_meta("elite", arg("--elite"))
		main.enter(3, 0)
		main.fight("elite")
	else:
		main.enter(3, 0)
		main.fight("battle")


func _play(b: Battle, dt: float) -> void:
	if b.over:
		return
	if not b.has_meta("log"):
		b.set_meta("log", true)
		b.bot = true
		bt = 0.0
		b.set_meta("lv0", int(G.run.hero.level))
		b.set_meta("hp0", G.run.hero.hp)
		b.finished.connect(func(won):
			log_battles.append("%d층 %2d %-6s %s 웨이브%d Lv%d→%d HP%d%%→%d%% %.0f초 적중%d 피해%d 받은%d" % [int(G.run.map.floor), int(G.run.map.col), b.room, "승" if won else "패", b.wave, b.get_meta("lv0"), int(G.run.hero.level), int(100 * b.get_meta("hp0") / G.st.hpmax), int(100 * G.run.hero.hp / G.st.hpmax), bt, b.stats.hits, int(b.stats.dmg), int(b.stats.taken)]))
	var stp := 6 if fast else 1
	for i in stp:
		if b.over or get_tree().paused:
			return
		_think(b)
		if i > 0:
			b.step(0.033)
		bt += 0.033 if fast else dt
	if god:
		G.run.hero.hp = G.st.hpmax
	if arg("--give") != "":
		b.add_rage(40 * dt)
		if arg("--dodge") != "":
			b.in_l = false
			b.in_r = false
			b.in_space = fmod(bt, 1.0) < 0.3
			b.stock.clear()
		if bt > 2.0:
			shot("show%03d" % int(bt * 5.0))
		if bt > 14.0:
			get_tree().quit()
		return
	if shots != "":
		var k := int(bt / 4.0)
		if b.enemies.size() > 6 or b.room == "boss":
			shot("%s_f%d_c%d_%d" % [b.room, int(G.run.map.floor), int(G.run.map.col), k])


func _think(b: Battle) -> void:
	var near: Enemy = null
	var nd := 1e9
	var push := Vector2.ZERO
	for e in b.enemies:
		var d: float = e.position.distance_to(b.hero_pos)
		if d < nd:
			nd = d
			near = e
		if d < 46:
			push += (b.hero_pos - e.position).normalized() * (46 - d) / 46.0
	if near == null:
		b.in_move = Vector2.ZERO
		b.in_l = false
		b.in_r = false
		return
	b.in_aim = near.position
	# 사거리 끝에서 치고, 너무 붙으면 무리 반대쪽으로 물러난다
	var to := (near.position - b.hero_pos).normalized()
	var reach: float = G.compiled[G.run.hero.act[0]].range * 0.75 if G.compiled.has(G.run.hero.act[0]) else 36.0
	var far: bool = DB.cls().main != "str"
	reach = clampf(reach, 34.0, 120.0 if far else 70.0)
	var mv := to if nd > reach else Vector2.ZERO
	if nd < reach - 8 or push.length() > 1.0:
		mv = (push.normalized() + to.orthogonal() * 0.5)
	for s in b.eshots:
		if s.pos.distance_to(b.hero_pos) < 45:
			mv += s.vel.normalized().orthogonal() * 0.8
	# 예고 범위를 밟고 있으면 가장 가까운 안전한 쪽으로
	var th: float = b.moves.threat(b.hero_pos)
	if th > 0.0:
		var best := Vector2.ZERO
		var bv := 1e9
		for rad in [22.0, 44.0, 70.0, 100.0, 140.0]:
			for i in 16:
				var d2 := Vector2.from_angle(TAU * i / 16)
				var p2: Vector2 = b.hero_pos + d2 * rad
				if not Rect2(16, 16, Battle.W - 32, Battle.H - 32).has_point(p2):
					continue
				var v2: float = b.moves.threat(p2) * 100.0 + rad
				if v2 < bv:
					bv = v2
					best = d2
		mv = best * 6.0
	var c := Vector2(Battle.W / 2, Battle.H / 2) - b.hero_pos
	if c.length() > 200:
		mv += c.normalized() * 0.5
	b.in_move = mv.normalized() if mv.length() > 0.1 else Vector2.ZERO
	var r: String = G.run.hero.act[1]
	b.in_space = not b.space_was and push.length() > (0.9 if G.run.hero.hp < G.st.hpmax * 0.45 else 1.5)
	if th > 1.8:
		b.in_space = not b.space_was
	b.in_l = nd < reach + 25
	b.in_r = r != "" and nd < (maxf(90.0, minf(200.0, G.compiled[r].range)) if r != "" and far else 90.0) and G.run.hero.rage >= G.compiled[r].cost + (12 if DB.skills[r].form == "spin" and not b.spinning else 0) and b.cds.get(r, 0.0) <= 0
