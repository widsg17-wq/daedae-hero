extends Node
## 헤드리스 테스트. 실행: godot --headless --path godot -- --test

var fails := 0
var n := 0


func ok(c: bool, name: String) -> void:
	n += 1
	if not c:
		fails += 1
		printerr("FAIL  ", name)


func _ready() -> void:
	seed(7)
	G.set_meta("nosave", true)
	G.opt.sfx = 0.0
	data()
	items()
	growth()
	maps()
	story()
	await skills()
	await mechanics()
	await classes()
	await foes()
	await marked_evade()
	print("%d개 확인, 실패 %d" % [n, fails])
	get_tree().quit(1 if fails > 0 else 0)


func data() -> void:
	ok(DB.skills.has("warrior_0c12s") and DB.skills.has("warrior_2b0nj"), "오너가 만든 스킬 둘이 있다")
	for s in DB.skill_list:
		ok(DB.skill_icon(s.id) != null, "아이콘 " + s.name)
		for r in s.req:
			ok(DB.skills.has(r), "선행 " + s.name)
		for b in s.branches:
			ok(b.parent == "" or DB.branch_skill.get(b.parent, "") == s.id, "가지 부모 " + b.name)
			for f in b.fx:
				if f.op == "stat_add":
					ok(f.stat != DB.classes[s.cls].main, "부스탯 가지 " + b.name)
				if f.op == "status":
					ok(DB.STATUS.has(f.s), "상태 " + b.name)
	for it in DB.items.named:
		ok(DB.tex("items/item_" + it.id) != null, "그림 " + it.name)
		G.new_family(it.cls[0])
		for f in it.fx:
			ok(not f.has("skill") or f.skill == "*" or it.cls.has(DB.skills[f.skill].cls), "직업에 맞는 효과 " + it.name)
			ok(Calc.fx_text(f) != "", "효과 설명 " + it.name)
			if it.rarity == "epic":
				ok(f.op == "tag", "에픽은 태그 강화 " + it.name)
	for m in DB.monsters:
		ok(DB.monsters[m].hp > 0, "몬스터 " + m)
	for e in DB.events:
		ok(DB.tex("scenes/" + e.art) != null, "이벤트 그림 " + e.id)
	# 선택지의 결과가 모두 실제로 처리되는 종류인지
	var known := ["heal", "hp", "gold", "soul", "dmg", "maxhp", "stat", "mainstat", "xp", "skill", "branch", "trait", "uncurse", "item", "flag", "unflag", "rflag", "mercy", "wrath", "ending", "allcurse", "vault", "plus", "forge", "fight", "chance", "none"]
	for e in DB.events + DB.story.events:
		for o in e.opts:
			for a in o.do + o.get("fail", []):
				ok(known.has(a[0]), "이벤트 결과 종류 %s %s" % [e.id, str(a)])
				if a[0] == "chance":
					ok(a.slice(2).all(func(q): return known.has(q[0])), "확률 결과 종류 " + e.id)
			ok(not e.has("v2") or (e.text != "" and o.hint != "" and not o.do.is_empty()), "새 이벤트는 글·결과가 있다 " + e.id)
	ok(DB.events.size() + DB.story.events.size() >= 112, "이벤트 수")
	ok(DB.skill_list.size() >= 114 and DB.branches.size() >= 554, "스킬·가지 수")
	ok(DB.items.named.size() >= 174 and DB.items.bases.size() >= 60, "장비 수")


func fresh(cls := "warrior") -> void:
	G.new_family(cls)
	G.new_run()


func items() -> void:
	fresh()
	var c := {}
	for i in 3000:
		var it := Calc.gen_item(1)
		c[it.rarity] = c.get(it.rarity, 0) + 1
	ok(c.common > c.rare and c.rare > c.epic and c.epic > c.legendary, "희귀도 분포 %s" % str(c))
	var it2 := Calc.gen_item(2, "epic", "helmet")
	var a := Calc.item_opts(it2)
	it2.plus = 5
	var b := Calc.item_opts(it2)
	ok(a.keys().all(func(k): return b[k] > a[k]), "강화하면 능력치가 오른다")
	for i in 200:
		var it3 := Calc.gen_item(1)
		var p0 := Calc.item_opts(it3)
		it3.plus = 1
		var p1 := Calc.item_opts(it3)
		ok(p0.keys().all(func(k): return p1[k] > p0[k]), "강화 한 번에 모든 수치가 오른다")
		ok(Calc.item_power(it3) == 1.0, "고유 효과는 강화로 오르지 않는다")
	for r in ["common", "rare", "epic", "legendary"]:
		for i in 80:
			var x := Calc.gen_item(1 + i % 4, r)
			x.plus = i % 11
			ok(x.opts.size() == (2 if r == "common" else 3), "능력치 줄 수 " + r)
			var up := Calc.rank_up(x, G.run)
			var im := Calc.imbue(x, G.run)
			ok(up.is_empty() == (r == "legendary") and im.is_empty() == (r in ["epic", "legendary"]), "특수 강화 대상 " + r)
			if not up.is_empty():
				var o0 := Calc.item_opts(x)
				var o1 := Calc.item_opts(up)
				ok(o0.keys().all(func(k): return o1[k] > o0[k]) and up.opts.size() == 3, "등급 상승: 모든 능력치 증가 %s +%d %s %s" % [r, x.plus, o0, o1])
				ok((Calc.item_fx(up).size() > 0) == (up.rarity in ["epic", "legendary"]), "등급 상승: 효과")
			if not im.is_empty():
				ok(im.rarity == "legendary" and im.opts == x.opts and Calc.item_fx(im).size() > 0 and Calc.forge_rate(im) == Calc.forge_rate(x), "전설 각인")
				ok(Calc.item_fx(x).is_empty(), "원본은 그대로")
	var gain := {}
	for r in ["common", "rare", "epic", "legendary"]:
		gain[r] = DB.items.rarity[r].forge
	ok(gain.common > gain.rare and gain.rare > gain.epic and gain.epic >= gain.legendary, "낮은 등급일수록 강화 성장이 크다")
	var w1 := Calc.gen_item(1, "common", "weapon")
	var w2 := Calc.gen_item(1, "common", "weapon")
	G.equip(w1)
	G.equip(w2)
	ok(G.run.hero.equip.weapon == w1 and G.run.hero.equip.weapon2 == w2, "무기 두 칸")
	ok(G.swap_weapon() and G.run.hero.hand == "weapon2", "무기 바꾸기")
	# 에픽 태그 효과
	fresh()
	var base: float = Calc.compile("warrior_0c12s", G.run, G.st).dmg
	G.st.fx.append([{"op": "tag", "tag": "근접", "stat": "dmg", "v": 0.5}, 1.0])
	ok(absf(Calc.compile("warrior_0c12s", G.run, G.st).dmg / base - 1.5) < 0.01, "태그 피해 +50%")
	G.st.fx = [[{"op": "tag", "tag": "화상", "stat": "dmg", "v": 0.5}, 1.0]]
	ok(absf(Calc.compile("warrior_0c12s", G.run, G.st).dmg / base - 1.0) < 0.01, "태그가 없으면 그대로")
	G.run.hero.skills.warrior_0c12s.br = ["aug_m6051"]
	ok(absf(Calc.compile("warrior_0c12s", G.run, G.st).dmg / base - 1.5) < 0.01, "가지로 얻은 태그도 센다")


func growth() -> void:
	fresh()
	var s0: float = G.run.hero.str
	G.add_xp(Calc.xp_need(1))
	ok(G.run.hero.level == 2 and G.run.hero.str == s0 + 1 and G.run.hero.pts == 2, "레벨업: 힘 +1, 포인트 2")
	ok(Calc.xp_need(10) - Calc.xp_need(9) > Calc.xp_need(5) - Calc.xp_need(4), "필요 경험치는 갈수록 더 늘어난다")
	ok(Calc.available("warrior_2b0nj", G.run), "소모 나무의 첫 스킬은 처음부터 배울 수 있다")
	ok(not Calc.available("w_charge", G.run), "선행 레벨 전에는 잠김")
	for s in DB.skill_list:
		for r in s.req:
			ok(DB.skills[r].tree == s.tree, "선행은 같은 나무 안에서만 " + s.name)
	for i in 100:
		var cs := Calc.skill_cards(G.run, G.legacy)
		ok(cs.all(func(k): return DB.skills[k].cls == "warrior") and cs.any(func(k): return DB.skills[k].tree == "gen") and cs.any(func(k): return DB.skills[k].tree == "spend"), "카드에 회복·소모가 모두 있다")
	for i in 4:
		G.learn("warrior_0c12s")
	ok(Calc.available("w_charge", G.run), "휘두르기 레벨을 올리면 열림")
	ok(not Calc.branch_choices("warrior_0c12s", G.run).has("aug_63o76"), "하위 가지는 부모가 먼저")
	G.add_branch("warrior_0c12s", "aug_vk2bw")
	ok(Calc.branch_choices("warrior_0c12s", G.run).has("aug_63o76"), "부모를 얻으면 열림")
	# 소모 스킬은 회복 스킬보다 세고 넓다
	for id in ["w_charge", "w_axe", "warrior_2b0nj", "w_slam", "w_fissure", "w_god"]:
		if not G.run.hero.skills.has(id):
			G.run.hero.skills[id] = {"lv": 1, "br": []}
	G.run.hero.skills.warrior_0c12s.lv = 1
	G.refresh()
	for id in ["warrior_2b0nj", "w_slam", "w_fissure", "w_god"]:
		ok(G.compiled[id].dmg > G.compiled.warrior_0c12s.dmg * 1.5, "소모 스킬이 더 강하다 " + id)
		ok(G.compiled[id].range > G.compiled.warrior_0c12s.range, "소모 스킬이 더 넓다 " + id)
	# 사망·계승
	G.run.hero.equip.helmet = Calc.gen_item(1, "rare", "helmet")
	G.legacy.soul_lv = {"memory": 1, "secret_art": 4}
	G.run.souls = 5
	var o := G.finish(false)
	ok(o.items.size() == 1 and G.legacy.souls == 5, "유품 1개, 영혼 귀환")
	ok(G.run.is_empty(), "판이 비워진다")


func maps() -> void:
	for f in [1, 2, 3, 4]:
		for i in 60:
			var m := Calc.gen_map(f)
			var reach := {0: true, 1: true, 2: true, 3: true, 4: true}
			for c in m.cols.size() - 1:
				var nx := {}
				for r in m.cols[c].size():
					if reach.has(r):
						ok(m.cols[c][r].next.size() > 0, "막다른 길 없음")
						for t in m.cols[c][r].next:
							nx[int(t)] = true
				if nx.size() != m.cols[c + 1].size():
					ok(false, "모든 방에 갈 수 있다 %d층" % f)
				reach = nx


func arena(ids: Array, br := true, setup := Callable()) -> Battle:
	fresh(DB.skills[ids[0]].cls)
	var h: Dictionary = G.run.hero
	h[DB.cls().main] = 60
	h.auto = []
	for id in ids:
		h.skills[id] = {"lv": 4, "br": DB.skills[id].branches.map(func(b): return b.id) if br else []}
		match DB.skills[id].kind:
			"active": h.act[1] = id
			"auto": h.auto.append(id)
			"move": h.move = id
	if setup.is_valid():
		setup.call(h)
	G.refresh()
	h.hp = G.st.hpmax
	var b := Battle.new()
	b.room = "elite"
	b.bot = true
	b.process_mode = PROCESS_MODE_DISABLED
	add_child(b)
	b.queue.clear()
	b.blocks.clear()
	b.spikes.clear()
	b.scale_now = {"hp": 40.0, "dmg": 0.2}
	for i in 24:
		var e := b.spawn(["skelet", "imp", "slug", "goblin"][i % 4], b.hero_pos + Vector2.from_angle(i * 0.7) * (24 + i * 4))
		e.spawn_t = 0.0
	return b


func sim(b: Battle, sec: float) -> void:
	for i in int(sec * 30):
		if b.over:
			return
		G.run.hero.hp = maxf(G.run.hero.hp, G.st.hpmax * 0.5)
		if not b.enemies.is_empty():
			b.in_aim = b.enemies[0].position
		b.in_r = true
		b.in_l = true
		b.in_space = i % 12 == 0
		if i % 20 == 0:
			b.add_rage(60)
		b.step(1.0 / 30.0)


func skills() -> void:
	for s in DB.skill_list:
		for br in [false, true]:
			var id: String = s.id
			var sup: bool = s.kind == "passive" or s.form in ["smoke", "mark", "clone", "vanish", "timestop"]
			var ids: Array = [id]
			if id == "w_rupture":
				ids = ["w_axe", id]
			elif s.cls != "warrior" and sup:
				ids = [DB.classes[s.cls].first, {"rogue": "r_flurry", "mage": "m_fire"}[s.cls], id]
			var b := arena(ids, br, func(h):
				if s.role == "gen" and s.kind == "active":
					h.act = [id, ""]
				elif s.form == "timestop":
					h.act = [DB.classes[s.cls].first, id]
				# 혼자 때리는 자동·기동 스킬은 다른 공격 없이 확인한다
				if s.has("v2") and s.kind != "active" and s.base > 0:
					h.act = ["", ""]
					h.rage = 100.0)
			sim(b, 7.0)
			ok(b.stats.hits > 0 or id == "w_roll" or (s.form == "blink" and not br), "%s 적중 (%s)" % [s.name, "가지 전부" if br else "가지 없음"])
			b.queue_free()
			await get_tree().process_frame
	# 전설·에픽 장비를 하나씩 끼고 관련 스킬을 써 본다
	for it in DB.items.named:
		var sk: String = {"warrior": "warrior_2b0nj", "rogue": "r_flurry", "mage": "m_fire"}[it.cls[0]]
		var hit: String = sk
		for f in it.fx:
			if f.op == "skill" or (f.op == "all_branch" and f.skill != "*"):
				sk = f.skill
		var b := arena([sk, "w_cry"] if it.cls[0] == "warrior" and sk != "w_cry" else [sk, hit], true, func(h):
			if it.cls[0] != "warrior" and DB.skills[sk].kind == "active":
				h.act = [sk, hit]
			if it.cls[0] == "warrior":
				pass
			h.equip[it.slot] = Calc.gen_item(2, it.rarity, it.slot)
			h.equip[it.slot].base = it.id)
		sim(b, 3.0)
		ok(b.stats.hits > 0, "장비 " + it.name)
		b.queue_free()
		await get_tree().process_frame



## 보스·엘리트: 모든 기술을 시전해 보고, 예고 없이 맞는 일이 없는지 본다
func foes() -> void:
	for f in [1, 2, 3, 4]:
		ok(DB.foes.bosses.filter(func(x): return int(x.floor) == f).size() == 3, "%d층 보스 셋" % f)
		ok(DB.foes.elites.filter(func(x): return int(x.floor) == f).size() >= 3, "%d층 엘리트" % f)
	ok(DB.elites.size() >= 10 and DB.elites.size() <= 20, "엘리트 10~20종")
	fresh()
	var seen := {}
	for i in 3:
		var bid := Calc.pick_boss(1)
		ok(not seen.has(bid), "안 만난 보스가 먼저")
		seen[bid] = true
		if not G.legacy.has("bosses"):
			G.legacy.bosses = {}
		G.legacy.bosses[bid] = 1
	for d in DB.foes.bosses + DB.foes.elites:
		var is_b := DB.bosses.has(d.id)
		ok(DB.tex(d.art) != null, "그림 " + d.name)
		ok(d.moves.size() >= (6 if is_b else 3) and d.moves.any(func(m): return m.get("basic", false)), "기술 수 " + d.name)
		for m in d.moves:
			var b := arena(["warrior_0c12s"], false)
			for e in b.enemies.duplicate():
				b.remove_enemy(e)
			b.scale_now = {"hp": 40.0, "dmg": 0.2}
			var e := b._make(d, b.hero_pos + Vector2(60, 10), not is_b, is_b)
			e.spawn_t = 0.0
			G.run.hero.hp = G.st.hpmax
			var len := b.moves.cast(e, m)
			e.casting = len
			e.act_cd = 99.0
			var warned := false
			var early := false
			var acted := false
			var hp0: float = G.run.hero.hp
			for i in int((len + 1.5) * 30):
				b.step(1.0 / 30.0)
				if not b.moves.tele.is_empty():
					warned = true
				if not b.moves.tele.is_empty() or not b.eshots.is_empty() or b.enemies.size() > 1 or not e.ult.is_empty() or not b.sucks.is_empty():
					acted = true
				if G.run.hero.hp < hp0 and i < 12:
					early = true
				G.run.hero.hp = maxf(G.run.hero.hp, G.st.hpmax * 0.6)
			ok(acted, "%s / %s 동작" % [d.name, m.name])
			ok(not early, "%s / %s 예고 없이 맞지 않는다" % [d.name, m.name])
			ok(warned or m.steps.all(func(q): return q.op in ["shots", "summon", "suck", "rage", "ult"]), "%s / %s 땅에 예고" % [d.name, m.name])
			ok(b.moves.tele.is_empty() or m.name == "", "%s / %s 예고가 남지 않는다" % [d.name, m.name])
			b.queue_free()
			await get_tree().process_frame
	# 대기술: 막을 깨면 무너지고, 못 깨면 크게 맞는다
	for brk in [true, false]:
		var b := arena(["warrior_0c12s"], false)
		b.enemies.duplicate().map(func(q): b.remove_enemy(q))
		b.scale_now = {"hp": 40.0, "dmg": 0.2}
		var e := b._make(DB.bosses.boss_3, b.hero_pos + Vector2(200, 0), false, true)
		e.spawn_t = 0.0
		b.moves.cast(e, DB.bosses.boss_3.moves[5])
		e.casting = 6.0
		b.step(0.03)
		b.step(0.03)
		ok(e.guard > 0.0, "대기술 막")
		if brk:
			var h0 := e.hp
			b.damage(e, e.guard + 1.0, {})
			ok(e.hp == h0, "막이 있는 동안 체력은 그대로")
			b.step(0.03)
			ok(e.s.has("stun") and e.stopped(), "막을 깨면 무너진다")
		else:
			var h1: float = G.run.hero.hp
			for i in 200:
				b.step(1.0 / 30.0)
				if G.run.hero.hp < h1:
					break
			ok(G.run.hero.hp < h1, "못 깨면 크게 맞는다")
		b.queue_free()
		await get_tree().process_frame


## 예고 공격: 평소 회피로는 못 피하고, 회피 버프로만 피한다
func marked_evade() -> void:
	var b0 := arena(["m_chain", "m_bolt"], false)
	G.st.evade = 0.0
	b0.iframe = 0.0
	b0.hero_hit(99999.0, null, false)
	ok(G.run.hero.hp > G.st.hpmax * 0.3, "체력이 가득하면 한 방에 죽지 않는다")
	# 쓰러진 적을 잡고 있지 않는다
	b0.enemies.map(func(q): q.hp = 1.0)
	sim(b0, 3.0)
	b0.queue_free()
	await get_tree().process_frame
	var b := arena(["r_stab", "r_reflex"], true)
	b.enemies.map(func(q): q.position = Vector2(30, 30))
	G.st.evade = 1.0
	b.iframe = 0.0
	ok(b.hero_hit(1.0, null, false, true), "평소 회피는 예고 공격에 안 통한다")
	b.evade_up("test", 1.0, 5.0)
	var n := 0
	for i in 200:
		b.iframe = 0.0
		G.run.hero.hp = G.st.hpmax
		if not b.hero_hit(1.0, null, false, true):
			n += 1
	ok(n > 130 and n < 190, "회피 버프는 예고 공격도 피한다 (최대 80%%) %d" % n)
	ok(b.bufs.has("evade_reflex"), "한발 앞: 피하면 회피 버프")
	b.iframe = 0.0
	G.run.hero.hp = G.st.hpmax
	ok(b.hero_hit(1.0, null, false), "남은 불·독, 대기술은 버프로도 못 피한다")
	b.queue_free()
	await get_tree().process_frame
	for p in [["w_roll", "evade_move"], ["m_slide", "evade_move"]]:
		b = arena([p[0]], true)
		b.in_move = Vector2.RIGHT
		b.in_space = true
		b.step(0.03)
		ok(b.bufs.has(p[1]), "기동기 회피 버프 " + p[0])
		b.queue_free()
		await get_tree().process_frame
	for id in ["w_cry", "m_orbit", "r_smoke"]:
		b = arena([id], true)
		b.enemies.map(func(q): q.position = b.hero_pos + Vector2(30, 0))
		G.run.hero.rage = 60.0
		for i in 20:
			b.step(1.0 / 30.0)
		ok(b.evade_buff() > 0.2, "회피 버프 " + id)
		b.queue_free()
		await get_tree().process_frame

	b = arena(["r_stab", "r_smoke"], true)
	b.enemies.duplicate().map(func(q): b.remove_enemy(q))
	b.scale_now = {"hp": 40.0, "dmg": 0.2}
	var e := b._make(DB.bosses.boss_golem, b.hero_pos + Vector2(40, 0), false, true)
	e.spawn_t = 0.0
	e.casting = b.moves.cast(e, DB.bosses.boss_golem.moves[1])
	for i in 6:
		b.step(1.0 / 30.0)
	ok(b.bufs.has("evade_smoke"), "보스 예고 범위 안이면 연막")
	b.queue_free()
	await get_tree().process_frame


## 도적·마법사의 규칙
func classes() -> void:
	for id in DB.classes:
		fresh(id)
		var cl: Dictionary = DB.cls()
		ok(G.run.hero.skills.has(cl.first) and G.run.hero[cl.main] == cl.start[cl.main], "시작 " + cl.name)
		ok(DB.cls_skills().all(func(s): return s.cls == id) and DB.cls_skills().size() >= 18, "직업 스킬만 " + cl.name)
		for i in 60:
			for k in Calc.skill_cards(G.run, G.legacy):
				ok(DB.skills[k].cls == id, "카드 직업 " + cl.name)
		for i in 400:
			ok(Calc.fits(Calc.item_def(Calc.gen_item(1 + i % 4, ["common", "rare", "epic", "legendary"][i % 4]))), "장비 직업 " + cl.name)
		for sl in DB.items.slots:
			for r in ["common", "epic", "legendary"]:
				ok(Calc.gen_item(1, r, sl).slot == sl, "%s %s %s 있음" % [cl.name, r, sl])
		for g in ["m", "f"]:
			ok(DB.hero_tex(g) != null, "용사 그림 " + cl.name)
		var m0: float = G.run.hero[cl.main]
		G.add_xp(Calc.xp_need(1))
		ok(G.run.hero[cl.main] == m0 + 1, "레벨업 주 스탯 +1 " + cl.name)
		# 치명타는 스탯으로 오르지 않는다
		var c0: float = G.st.crit
		G.run.hero.dex += 200
		G.run.hero.int += 200
		G.refresh()
		ok(G.st.crit == c0, "민첩으로 치명타가 오르지 않는다")
		G.run.hero.equip.ring = {"base": "plain_ring", "slot": "ring", "rarity": "rare", "opts": {"crit": 0.1, "critDmg": 0.2, "offstat": 0.5}, "plus": 0, "floor": 1, "uid": 1}
		G.refresh()
		ok(absf(G.st.crit - c0 - 0.1) < 0.001 and G.st.critdmg > 0.69, "장비로 치명타 확률·피해가 오른다")
	# 부스탯
	fresh("rogue")
	G.run.hero.str = 100
	G.refresh()
	var d0: float = G.compiled.r_stab.dmg
	G.add_branch("r_stab", "r_stab_5")
	ok(absf(G.compiled.r_stab.dmg - d0 - 70.0 * DB.skills.r_stab.scale * DB.cls().dmg) < 0.01, "부스탯 가지: 힘 70% 반영")
	d0 = G.compiled.r_stab.dmg
	G.run.hero.equip.ring = {"base": "storm_loop", "slot": "ring", "rarity": "legendary", "opts": {}, "plus": 0, "floor": 1, "uid": 1}
	G.refresh()
	ok(G.compiled.r_stab.dmg > d0 + 40, "부스탯 전설")
	# 도적: 회피·치명타로만 기력이 찬다
	var b := arena(["r_stab", "r_flurry"], false)
	b.enemies.map(func(q): q.position = Vector2(30, 30))
	G.st.evade = 0.0
	G.run.hero.rage = 0.0
	for i in 30:
		b.step(1.0 / 30.0)
	ok(G.run.hero.rage == 0.0, "기력은 저절로 차지 않는다")
	var e: Enemy = b.enemies[0]
	G.st.crit = 0.0
	b.strike(e, 1.0, {}, {})
	ok(G.run.hero.rage == 0.0, "보통 타격은 기력을 주지 않는다")
	G.st.crit = 1.0
	b.crit_gate = 0.0
	b.strike(e, 1.0, {}, {})
	ok(G.run.hero.rage == DB.cls().crit, "치명타로 기력 회복")
	G.run.hero.rage = 0.0
	G.st.evade = 1.0
	b.iframe = 0.0
	seed(3)
	for i in 20:
		if G.run.hero.rage == 0.0:
			b.iframe = 0.0
			b.dodge_gate = 0.0
			b.hero_hit(1.0)
	ok(G.run.hero.rage == DB.cls().dodge, "회피로 기력 회복")
	b.queue_free()
	await get_tree().process_frame
	# 은신: 다음 공격은 치명타, 적은 사라진 자리를 쫓는다
	b = arena(["r_vanish", "r_stab"], false, func(h): h.act = ["r_stab", ""])
	b.in_move = Vector2.RIGHT
	b.in_space = true
	b.step(0.03)
	b.in_space = false
	for i in 10:
		b.step(0.03)
	ok(b.arts.stealth > 0.0 and b.lure.distance_to(b.hero_pos) > 20, "은신하면 적이 놓친다")
	b.queue_free()
	await get_tree().process_frame
	# 마법사: 지능이 높을수록 마나가 빨리 찬다
	var got := []
	for v in [10, 80]:
		b = arena(["m_bolt"], false, func(h): h.int = v)
		b.enemies.map(func(q): q.position = Vector2(20, 20))
		G.run.hero.rage = 0.0
		for i in 30:
			b.step(1.0 / 30.0)
		got.append(G.run.hero.rage)
		b.queue_free()
		await get_tree().process_frame
	ok(got[0] > 2.0 and got[1] > got[0] * 2.0, "지능이 높을수록 마나 회복이 빠르다 %s" % str(got))
	# 시간 정지: 정지 동안 마나를 쓰지 않는다
	b = arena(["m_fire", "m_time"], true)
	G.run.hero.rage = 100.0
	b.arts.fire(G.compiled.m_time, Vector2.RIGHT, b.hero_pos)
	ok(b.enemies.all(func(q): return q.frozen > 1.0) and b.arts.free, "시간 정지")
	b._pay(G.compiled.m_fire.duplicate())
	b.queue_free()
	await get_tree().process_frame


func mechanics() -> void:
	# 맞으면 분노가 찬다
	var b := arena(["warrior_2b0nj"], false)
	G.run.hero.rage = 0.0
	G.run.hero.dex = 0
	G.refresh()
	G.st.evade = 0.0
	b.hero_hit(10.0)
	ok(G.run.hero.rage == DB.cls().on_hit, "피격 시 분노 회복")
	ok(not b.use("warrior_2b0nj", Vector2.RIGHT), "분노가 모자라면 못 쓴다")
	G.run.hero.rage = 100.0
	ok(b.use("warrior_2b0nj", Vector2.RIGHT) and G.run.hero.rage == 90.0, "분노 10 소모")
	# 상태이상
	var e: Enemy = b.enemies[2]
	e.add_status("bleed", 100, 2)
	ok(e.bleed_n == 2 and e.bleed_dps > 0, "출혈 중첩")
	e.add_status("frost", 1, 5)
	ok(e.frozen > 0 and e.stopped(), "동상 5단계는 빙결")
	e.frozen = 0
	e.add_status("para", 1)
	e.para_t = 0.0
	ok(e.stopped(), "마비: 멈춤 구간")
	e.para_t = 0.8
	ok(not e.stopped(), "마비: 움직이는 구간")
	e.add_status("stun", 1)
	ok(e.stopped(), "기절")
	e.s.clear()
	e.add_status("slow", 1)
	ok(e.slow_mult() < 0.7, "둔화")
	b.queue_free()
	await get_tree().process_frame
	# 기동기
	fresh()
	ok(G.run.hero.move == "" and not Calc.skill_cards(G.run, G.legacy, 9).any(func(k): return DB.skills[k].tree == "move"), "처음에는 기동기가 없다")
	G.learn("w_roll")
	ok(G.run.hero.move == "w_roll", "배우면 Space에 장착")
	b = arena(["w_roll"], true)
	b.enemies.map(func(q): q.position = b.hero_pos + Vector2(300, 0))
	G.run.hero.rage = 0.0
	var p0 := b.hero_pos
	b.in_move = Vector2.LEFT
	b.in_space = true
	b.step(0.03)
	ok(not b.glide.is_empty() and b.stock.w_roll.n == 1, "구르기 시작, 한 번 남음")
	var hp0: float = G.run.hero.hp
	b.hero_hit(30.0)
	ok(G.run.hero.hp == hp0 and G.run.hero.rage == 12.0, "구르는 동안 무적, 피하면 분노")
	for i in 14:
		b.in_space = false
		b.step(0.03)
	ok(b.glide.is_empty() and p0.x - b.hero_pos.x > 70, "이동 방향으로 구른다")
	b.queue_free()
	await get_tree().process_frame
	# 과충전
	b = arena(["w_slam"], false, func(h): h.skills.w_slam.br = ["sl_stun", "sl_over"])
	G.run.hero.rage = 100.0
	var c := b._pay(G.compiled.w_slam)
	ok(G.run.hero.rage == 50.0 and c.dmg > G.compiled.w_slam.dmg * 1.9, "과충전: 분노를 더 태워 강해진다")
	G.run.hero.rage = 30.0
	c = b._pay(G.compiled.w_slam)
	ok(G.run.hero.rage == 5.0 and c.dmg == G.compiled.w_slam.dmg, "모자라면 보통 위력")
	b.queue_free()


const NOT_REWARD := ["flag", "rflag", "unflag", "mercy", "wrath", "ending", "none"]

func story() -> void:
	var ids := {}
	for e in DB.story.events:
		ok(not ids.has(e.id), "이야기 id 중복 " + e.id)
		ids[e.id] = true
		ok(DB.tex("scenes/" + e.art) != null, "이야기 그림 " + e.id)
		ok(e.opts.size() >= 2 and e.opts.size() <= 3 and e.text != "", "이야기 선택지 " + e.id)
		for o in e.opts:
			ok(o.do.any(func(a): return not NOT_REWARD.has(a[0])), "보상·페널티 없는 선택지 " + e.id + "/" + o.t)
			ok(o.hint != "", "선택지에 결과 표시 " + e.id)
		ok(e.opts.any(func(o): return not o.has("need_gold") and not o.has("need_soul")), "금화 없이도 고를 수 있다 " + e.id)
	var pick := func(at: String) -> String:
		G.run.map.boss = {"after_boss_1": "boss_1", "after_boss_2": "boss_2", "after_boss_3": "boss_3"}.get(at, "boss_final")
		return Story.pick(at).get("id", "")
	fresh()
	for i in 40:
		ok(not DB.story.events.any(func(e): return Story.ok(e) and (e.when.has("flags") or e.when.has("run") or e.when.get("loss", 0) > 0 or e.when.get("win", 0) > 0)), "처음에는 조건 이야기가 없다")
	G.run.map.boss = "boss_1"
	ok(pick.call("after_boss_1") == "king1_first", "해골 왕 첫 만남")
	ok(pick.call("after_boss_2") == "moran_first0", "실패가 없으면 빈 병")
	ok(pick.call("gate") == "gate_song", "기본 문")
	ok(pick.call("after_final") == "final_first", "첫 승리")
	# 실패 횟수
	G.legacy.graves = [{"name": "바우", "gen": 1}]
	ok(Story.fill("{last}의") == "바우 1세의", "이름 채우기")
	ok(pick.call("after_boss_2") == "moran_first", "실패하면 이름표가 붙은 병")
	# 선택 분기: 같은 드워프, 다른 뒷이야기
	Story.state().f.dwarf_kind = true
	ok(Story.ok(_ev("dwarf_ledger")) and not Story.ok(_ev("dwarf_grudge")), "도우면 장부")
	Story.state().f = {"dwarf_robbed": true}
	ok(not Story.ok(_ev("dwarf_ledger")) and Story.ok(_ev("dwarf_grudge")), "털면 빈 수레")
	Story.rstate().f.witch_sold = true
	ok(pick.call("room") == "witch_haunt", "같은 판 뒷이야기가 먼저")
	Story.rstate().seen.witch_haunt = true
	# 문과 결말
	Story.state().f = {"piece1": true, "piece2": true, "piece3": true, "know_shadow": true}
	ok(pick.call("gate") == "gate_truth", "계약서를 모으면 진실의 문")
	Story.rstate().f.route_break = true
	ok(pick.call("after_final") == "end_break", "태우면 파기 결말")
	ok(Story.boss_hp("boss_final") < 0.7, "선택이 보스를 바꾼다")
	Story.state().seen.collector = true
	G.run.map.boss = "boss_3"
	Story.state().f = {}
	G.legacy.graves = [{"name": "바우", "gen": 1}]
	ok(Story.ok(_ev("collector")), "열쇠 이야기는 얻을 때까지 다시 나온다")
	Story.state().f.piece2 = true
	ok(not Story.ok(_ev("collector")), "얻으면 다시 나오지 않는다")
	Story.ending("break")
	ok(Story.state().f.is_empty() and Story.state().ends == ["break"], "결말 뒤 이야기 다시 시작")
	Story.rstate().f = {}
	G.legacy.wins = 2
	G.legacy.king = {"name": "솔", "gen": 3, "gender": "f"}
	ok(Story.boss_name("boss_final", "마왕") == "마왕 · 솔 3세", "다음 마왕은 지난 승자")
	ok(Story.ok(_ev("homecoming")), "승리 두 번 이야기")
	fresh()


func _ev(id: String) -> Dictionary:
	return DB.story.events.filter(func(e): return e.id == id)[0]
