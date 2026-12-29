class_name Screens
extends Control
## 전투 밖 화면들. name에 따라 하나를 그린다. 다음 화면으로는 main.go()로 넘어간다.

var main
var kind := ""
var args := {}
var body: Control
var sub := {}


func _ready() -> void:
	size = Vector2(1280, 720)
	body = Control.new()
	body.size = size
	add_child(body)
	call(kind)


func redraw() -> void:
	U.clear(body)
	call(kind)


func _bar_top(show_btn := true) -> void:
	var h: Dictionary = G.run.hero
	U.panel(body, Rect2(0, 0, 1280, 62), Color(0.08, 0.07, 0.12, 0.92), U.LINE, 0, 0)
	U.icon(body, DB.tex("characters/hero_knight_" + str(h.gender)), Rect2(12, 8, 46, 46))
	U.label(body, "%s %d세" % [h.name, int(G.legacy.gen)], Rect2(66, 6, 200, 26), 17)
	U.label(body, "Lv %d" % int(h.level), Rect2(66, 32, 80, 24), 16, Color("a9d4ff"))
	U.panel(body, Rect2(196, 20, 240, 22), Color("15121e"), U.LINE)
	U.panel(body, Rect2(198, 22, 236 * clampf(h.hp / G.st.hpmax, 0, 1), 18), Color("4fcf6a"), Color("4fcf6a"), 0, 3)
	U.label(body, "%d / %d" % [ceili(h.hp), int(G.st.hpmax)], Rect2(196, 18, 240, 26), 15, U.TXT, HORIZONTAL_ALIGNMENT_CENTER)
	U.icon(body, DB.tex("items/icon_gold"), Rect2(456, 16, 30, 30))
	U.label(body, str(int(h.gold)), Rect2(490, 16, 80, 30), 20, U.GOLD)
	U.icon(body, DB.tex("items/icon_soul"), Rect2(566, 16, 30, 30))
	U.label(body, str(int(G.legacy.souls) + int(G.run.souls)), Rect2(600, 16, 80, 30), 20, Color("cbb4ff"))
	U.traits(body, Vector2(680, 14))
	if show_btn:
		U.button(body, "스킬 K", Rect2(1010, 10, 120, 42), func(): main.sheet("skill"), U.PANEL2, 18)
		U.button(body, "장비 I", Rect2(1140, 10, 120, 42), func(): main.sheet("gear"), U.PANEL2, 18)


# ---------- 타이틀 ----------
func title() -> void:
	U.bg(body, "scenes/title_bg", 0.15)
	Snd.music("bgm_home")
	U.icon(body, DB.tex("characters/hero_knight_m"), Rect2(560, 120, 160, 160))
	U.label(body, "대대손손 용사", Rect2(0, 270, 1280, 90), 68, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	var y := 410.0
	var has := G.has_save()
	if has:
		U.button(body, "이어하기", Rect2(500, y, 280, 60), func():
			G.load_save()
			main.resume(), Color("8a5a2a"), 26)
		y += 74
	U.button(body, "새로 시작 — 정말?" if sub.has("sure") else "새로 시작", Rect2(500, y, 280, 60), func():
		if has and not sub.has("sure"):
			sub.sure = true
			redraw()
		else:
			main.go("classes"), Color("a03a3a") if sub.has("sure") else U.PANEL2 if has else Color("8a5a2a"), 26)
	y += 74
	U.button(body, "설정", Rect2(500, y, 280, 60), func():
		sub.opt = true
		redraw(), U.PANEL2, 26)
	if sub.has("opt"):
		U.bg(body, "", 0.0)
		load("res://scripts/ui/sheet.gd").opts(body, Vector2(390, 150))
		U.button(body, "닫기", Rect2(540, 560, 200, 52), func():
			sub.erase("opt")
			redraw())


# ---------- 직업 ----------
func classes() -> void:
	U.bg(body, "scenes/scene_heritage", 0.72)
	var data := [["warrior", "전사", "분노", "힘", Color("ff8a5a"), "characters/hero_knight_m"], ["rogue", "도적", "기세", "민첩", Color("7dea8f"), "characters/hero_spouse_m"], ["mage", "마법사", "마나", "지능", Color("7db8ff"), "characters/hero_spouse"]]
	var x := 160.0
	for d in data:
		var open: bool = d[0] == "warrior"
		var b := U.button(body, "", Rect2(x, 130, 300, 440), func():
			G.new_family("warrior")
			main.go("depart"), U.PANEL)
		b.disabled = not open
		if open:
			b.add_theme_stylebox_override("normal", U.box(U.PANEL, d[4], 4))
		U.icon(b, DB.tex(d[5]), Rect2(60, 40, 180, 180), Color.WHITE if open else Color(0.18, 0.16, 0.24))
		U.label(b, d[1], Rect2(0, 236, 300, 50), 36, d[4] if open else U.DIM, HORIZONTAL_ALIGNMENT_CENTER)
		if open:
			U.icon(b, DB.tex("icons/icon_stat_str"), Rect2(60, 310, 48, 48))
			U.label(b, d[3], Rect2(116, 310, 60, 48), 22)
			U.panel(b, Rect2(60, 376, 180, 22), U.INK, U.LINE)
			U.panel(b, Rect2(62, 378, 120, 18), U.RAGE, U.RAGE, 0, 3)
			U.label(b, d[2], Rect2(60, 374, 180, 26), 16, U.TXT, HORIZONTAL_ALIGNMENT_CENTER)
		else:
			U.icon(b, DB.tex("icons/icon_lock"), Rect2(120, 310, 60, 60), Color(0.7, 0.7, 0.8))
		x += 330
	U.button(body, "←", Rect2(30, 24, 60, 46), func(): main.go("title"))


# ---------- 출발 ----------
func depart() -> void:
	if G.run.is_empty():
		G.new_run(args.get("carry", []))
	U.bg(body, "scenes/scene_departure")
	Snd.music("bgm_home")
	var h: Dictionary = G.run.hero
	U.icon(body, DB.tex("items/house"), Rect2(60, 330, 230, 230))
	for i in mini(6, G.legacy.graves.size()):
		U.icon(body, DB.tex("items/tombstone"), Rect2(10 + i * 34, 566 + (i % 2) * 26, 54, 54))
	U.icon(body, DB.tex("characters/hero_spouse" + ("_m" if h.gender == "f" else "")), Rect2(290, 440, 130, 130))
	U.icon(body, DB.tex("characters/hero_child"), Rect2(400, 480, 90, 90))
	if G.legacy.won_last:
		U.icon(body, DB.tex("characters/hero_knight_m"), Rect2(210, 450, 120, 120), Color(0.85, 0.85, 0.95))
	var hero := U.icon(body, DB.tex("characters/hero_knight_" + str(h.gender)), Rect2(520, 420, 150, 150))
	hero.pivot_offset = Vector2(75, 150)
	U.panel(body, Rect2(0, 60, 1280, 96), Color(0.06, 0.05, 0.1, 0.62), U.LINE, 0, 0)
	U.label(body, "%s %d세, 출발" % [h.name, int(G.legacy.gen)], Rect2(0, 66, 1280, 50), 34, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	U.label(body, "새로운 마왕이 깨어났다" if G.legacy.won_last else "", Rect2(0, 114, 1280, 34), 20, U.TXT, HORIZONTAL_ALIGNMENT_CENTER)
	var tw := create_tween()
	tw.tween_interval(0.7)
	tw.tween_property(hero, "position:x", 1330.0, 2.4).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN)
	tw.tween_callback(func(): main.go("map"))
	var w := create_tween().set_loops()
	w.tween_property(hero, "rotation", 0.08, 0.14)
	w.tween_property(hero, "rotation", -0.08, 0.14)
	U.button(body, "건너뛰기 ▶", Rect2(1090, 640, 160, 48), func():
		tw.kill()
		main.go("map"), U.PANEL2, 18)


# ---------- 지도 ----------
const ROOM := {"battle": "전투", "elite": "정예", "event": "이벤트", "shop": "상점", "forge": "대장간", "boss": "보스"}

func room_icon(t: String) -> Texture2D:
	return DB.tex("items/item_warhammer") if t == "forge" else DB.tex("icons/map_room_" + t)


func map() -> void:
	var m: Dictionary = G.run.map
	var fl := int(m.floor)
	U.bg(body, "scenes/title_bg", 0.80)
	Snd.music(["bgm_castle", "bgm_floor2", "bgm_floor3", "bgm_final"][mini(3, fl - 1)])
	_bar_top()
	U.label(body, ["1층 · 지하감옥", "2층 · 병영", "3층 · 용암 제단", "마왕의 탑"][mini(3, fl - 1)], Rect2(0, 76, 1280, 40), 24, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	var n: int = m.cols.size()
	var ch := Calc.map_choices(m)
	var sight := int(DB.balance.sight) + int(G.st.sight)
	var gap := minf(118.0, 1120.0 / maxf(1, n - 1))
	var x0 := 640.0 - gap * (n - 1) / 2.0
	var pos := func(c: int, r: int) -> Vector2:
		var k: int = m.cols[c].size()
		return Vector2(x0 + c * gap, 400 + (r - (k - 1) / 2.0) * 104)
	for c in n - 1:
		for r in m.cols[c].size():
			for t in m.cols[c][r].next:
				if int(t) >= m.cols[c + 1].size():
					continue
				var ln := Line2D.new()
				ln.points = PackedVector2Array([pos.call(c, r), pos.call(c + 1, int(t))])
				var hot: bool = c == int(m.col) and r == int(m.row)
				ln.width = 5 if hot else 3
				ln.default_color = U.GOLD if hot else Color(0.4, 0.36, 0.55, 0.35 if c < int(m.col) else 0.8)
				body.add_child(ln)
	for c in n:
		for r in m.cols[c].size():
			var nd: Dictionary = m.cols[c][r]
			var can: bool = c == int(m.col) + 1 and ch.has(r)
			var here: bool = c == int(m.col) and r == int(m.row)
			var seen: bool = c <= int(m.col) + sight or nd.type == "boss"
			var s := 92.0 if nd.type == "boss" else 72.0
			var p: Vector2 = pos.call(c, r) - Vector2(s, s) / 2
			var cc := c
			var rr = r
			var b := U.button(body, "", Rect2(p, Vector2(s, s)), func(): main.enter(cc, rr), U.PANEL)
			b.disabled = not can
			b.name = "n%d_%d" % [c, r]
			if can:
				b.add_theme_stylebox_override("normal", U.box(U.PANEL2, U.GOLD, 4, 14))
				var tw := b.create_tween().set_loops()
				b.pivot_offset = Vector2(s, s) / 2
				tw.tween_property(b, "scale", Vector2.ONE * 1.07, 0.5)
				tw.tween_property(b, "scale", Vector2.ONE, 0.5)
			else:
				b.add_theme_stylebox_override("disabled", U.box(U.PANEL if c > int(m.col) else U.INK, U.GOLD if here else U.LINE, 2, 14))
			if seen:
				U.icon(b, room_icon(nd.type), Rect2(10, 10, s - 20, s - 20), Color.WHITE if c > int(m.col) else Color(0.4, 0.38, 0.5))
			else:
				U.label(b, "?", Rect2(0, 0, s, s), 30, U.DIM, HORIZONTAL_ALIGNMENT_CENTER)
			if here:
				U.icon(body, DB.tex("characters/hero_knight_" + str(G.run.hero.gender)), Rect2(p + Vector2(6, -34), Vector2(60, 60)))
			var nm: String = ROOM[nd.type] if seen else "?"
			b.mouse_entered.connect(func(): U.show_tip(nm))
			b.mouse_exited.connect(U.hide_tip)


# ---------- 상점 ----------
func shop() -> void:
	U.bg(body, "scenes/scene_shop", 0.45)
	_bar_top()
	var h: Dictionary = G.run.hero
	var fl := int(G.run.map.floor)
	if not sub.has("stock"):
		sub.stock = []
		var ids := G.worn_ids()
		for i in 4:
			var it := Calc.gen_item(mini(4, fl), "", "", ids)
			ids.append(it.base)
			sub.stock.append({"k": "item", "it": it, "price": Calc.item_price(it), "n": 1})
		sub.stock.append({"k": "potion", "price": 12 + 6 * fl, "n": 2})
		sub.stock.append({"k": "branch", "price": 45 + 25 * fl, "n": 1})
		sub.stock.append({"k": "plus", "price": 40 + 20 * fl, "n": 1})
		if not G.legacy.traits.keys().all(func(t): return DB.TRAITS[t].good):
			sub.stock.append({"k": "cleanse", "price": 40, "n": 1})
	U.panel(body, Rect2(240, 150, 800, 400), Color(0.13, 0.12, 0.19, 0.95))
	for i in sub.stock.size():
		var s: Dictionary = sub.stock[i]
		var r := Rect2(290 + (i % 4) * 182, 180 + (i / 4) * 180, 110, 110)
		var ok: bool = s.n > 0 and h.gold >= s.price and not (s.k == "potion" and h.hp >= G.st.hpmax)
		var n: Panel
		var tipf := func() -> String:
			match s.k:
				"item": return U.item_tip(s.it)
				"potion": return U.c("회복약", U.GREEN) + "\nHP 40% 회복"
				"branch": return U.c("비전서", U.GOLD) + "\n배운 스킬 하나에 새 가지"
				"plus": return U.c("숫돌", U.GOLD) + "\n장비 하나를 실패 없이 +1"
			return U.c("정화수", U.GREEN) + "\n저주 하나 제거"
		n = U.panel(body, r, U.PANEL2, DB.RARITY_COLOR[s.it.rarity] if s.k == "item" else U.LINE, 3)
		var tx: Texture2D = DB.item_icon(s.it) if s.k == "item" else {"potion": DB.tex("items/icon_potion"), "branch": DB.tex("icons/icon_augment"), "plus": DB.tex("items/item_warhammer"), "cleanse": DB.tex("items/icon_cleanse")}[s.k]
		U.icon(n, tx, Rect2(12, 12, 86, 86), Color.WHITE if ok else Color(0.4, 0.38, 0.48))
		if s.n > 1:
			U.label(n, "×%d" % s.n, Rect2(66, 80, 40, 26), 16)
		U.label(body, "품절" if s.n <= 0 else str(s.price), Rect2(r.position + Vector2(0, 112), Vector2(110, 30)), 20, U.GOLD if ok else U.RED if s.n > 0 else U.DIM, HORIZONTAL_ALIGNMENT_CENTER)
		U.tip(n, tipf)
		n.gui_input.connect(func(e: InputEvent):
			if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
				if ok: _buy(s)
				else: Snd.play("hurt", 1.5, 0.3))
	U.button(body, "나간다", Rect2(540, 590, 200, 56), func(): main.leave(), Color("8a5a2a"), 22)


func _buy(s: Dictionary) -> void:
	var h: Dictionary = G.run.hero
	if s.k == "branch" and main.branch_pool().is_empty():
		return
	if s.k == "plus" and G.worn_ids().is_empty():
		return
	h.gold = int(h.gold) - int(s.price)
	s.n -= 1
	Snd.play("coins")
	match s.k:
		"potion": heal_fx(0.4)
		"item": await main.loot([s.it])
		"branch": await main.gift_branch()
		"plus": plus_random()
		"cleanse": uncurse()
	G.save()
	redraw()


func heal_fx(v: float) -> void:
	G.run.hero.hp = minf(G.st.hpmax, G.run.hero.hp + G.st.hpmax * v)
	Snd.play("heal")
	main.flash(Color(0.3, 1.0, 0.5, 0.35))


func plus_random() -> void:
	var c: Array = G.run.hero.equip.values().filter(func(i): return i != null and int(i.plus) < 10)
	if not c.is_empty():
		var it: Dictionary = c.pick_random()
		it.plus = int(it.plus) + 1
		G.refresh()
		Snd.play("levelup")
		main.toast("%s" % Calc.item_name(it), DB.item_icon(it))


func uncurse() -> void:
	var c: Array = G.legacy.traits.keys().filter(func(t): return not DB.TRAITS[t].good)
	if not c.is_empty():
		var t: String = c.pick_random()
		G.legacy.traits[t] = int(G.legacy.traits[t]) - 1
		if G.legacy.traits[t] <= 0:
			G.legacy.traits.erase(t)
		G.refresh()
		main.toast("%s 해제" % DB.TRAITS[t].name, DB.tex("icons/icon_trait_" + t))


# ---------- 대장간 ----------
func forge() -> void:
	U.bg(body, "scenes/event_training_hall", 0.78)
	_bar_top()
	if not sub.has("left"):
		sub.left = int(DB.items.forge.attempts)
		sub.slot = ""
	var self_ref := self
	load("res://scripts/ui/sheet.gd").gear_doll(body, Vector2(60, 90), func(s): self_ref._forge_sel(s))
	U.panel(body, Rect2(700, 90, 520, 480), U.PANEL)
	for i in int(DB.items.forge.attempts):
		U.icon(body, DB.tex("items/item_warhammer"), Rect2(872 + i * 60, 104, 52, 52), Color.WHITE if i < sub.left else Color(0.22, 0.2, 0.28))
	var it = G.run.hero.equip.get(sub.slot) if sub.slot != "" else null
	if it != null:
		var st := Calc.forge_step(it)
		U.item_cell(body, it, Rect2(730, 180, 100, 100))
		U.label(body, Calc.item_name(it), Rect2(850, 180, 350, 40), 22, DB.RARITY_COLOR[it.rarity])
		if st.is_empty():
			U.label(body, "최고 단계", Rect2(850, 220, 350, 40), 20, U.GOLD)
		else:
			var up: Dictionary = it.duplicate(true)
			up.plus = int(it.plus) + 1
			var a := Calc.item_opts(it)
			var b := Calc.item_opts(up)
			var y := 230.0
			for k in a:
				U.label(body, Calc.opt_text(k, b[k]) + ("  ▲" if b[k] > a[k] else ""), Rect2(850, y, 350, 26), 17, U.GREEN if b[k] > a[k] else U.TXT)
				y += 27
			if not Calc.item_fx(it).is_empty():
				U.label(body, "◆ 고유 효과 +%d%%" % int(DB.items.forge.effectPer * 100), Rect2(850, y, 350, 26), 17, U.GOLD)
			# 성공·실패·파괴를 한 줄 막대로
			var w := 460.0
			var s1: float = st.success * w
			var s3: float = st.destroy * w
			U.panel(body, Rect2(730, 400, w, 30), Color("4a4366"), U.LINE, 0, 4)
			U.panel(body, Rect2(730, 400, s1, 30), Color("4fae62"), U.LINE, 0, 4)
			if s3 > 0:
				U.panel(body, Rect2(730 + w - s3, 400, s3, 30), Color("c03a3a"), U.LINE, 0, 4)
				U.label(body, "파괴 %d%%" % int(st.destroy * 100), Rect2(730, 432, w, 26), 16, U.RED, HORIZONTAL_ALIGNMENT_RIGHT)
			U.label(body, "성공 %d%%" % int(st.success * 100), Rect2(730, 432, w, 26), 16, U.GREEN)
			var bt := U.button(body, "강화", Rect2(860, 490, 200, 60), _forge_go, Color("8a5a2a"), 24)
			bt.disabled = sub.left <= 0
	if sub.has("msg"):
		U.label(body, sub.msg[0], Rect2(700, 320, 520, 60), 32, sub.msg[1], HORIZONTAL_ALIGNMENT_CENTER)
	U.button(body, "나간다", Rect2(860, 600, 200, 56), func(): main.leave(), U.PANEL2, 22)


func _forge_sel(s: String) -> void:
	sub.slot = s
	sub.erase("msg")
	redraw()


func _forge_go() -> void:
	var it: Dictionary = G.run.hero.equip[sub.slot]
	sub.left -= 1
	match Calc.forge_try(it):
		"ok":
			sub.msg = ["성공", U.GREEN]
			Snd.play("levelup")
			main.flash(Color(1, 0.8, 0.3, 0.3))
		"fail":
			sub.msg = ["실패", U.DIM]
			Snd.play("hit", 0.6)
		"broken":
			sub.msg = ["파괴…", U.RED]
			Snd.play("hurt", 0.6)
			main.flash(Color(1, 0.2, 0.2, 0.35))
			G.run.hero.equip[sub.slot] = null
			sub.slot = ""
	G.refresh()
	G.save()
	redraw()


# ---------- 이벤트 ----------
func event() -> void:
	U.bg(body, "scenes/title_bg", 0.86)
	_bar_top()
	if not sub.has("ev"):
		var c: Array = DB.events.filter(func(e): return not G.run.seen.has(e.id))
		if c.is_empty():
			G.run.seen = []
			c = DB.events
		sub.ev = args.get("ev", c.pick_random())
		G.run.seen.append(sub.ev.id)
	var ev: Dictionary = sub.ev
	U.panel(body, Rect2(120, 100, 460, 460), U.INK)
	U.icon(body, DB.tex("scenes/" + ev.art), Rect2(140, 120, 420, 420))
	U.label(body, ev.title, Rect2(620, 110, 540, 60), 34, U.GOLD)
	if sub.has("res"):
		var y := 200.0
		for l in sub.res:
			U.label(body, l[0], Rect2(620, y, 540, 40), 24, l[1])
			y += 46
		U.button(body, "계속", Rect2(620, 480, 240, 60), func(): main.leave(), Color("8a5a2a"), 24)
		return
	var y2 := 200.0
	for o in ev.opts:
		var ok := true
		if o.has("need_gold") and G.run.hero.gold < o.need_gold:
			ok = false
		if o.get("need_curse", false) and G.legacy.traits.keys().all(func(t): return DB.TRAITS[t].good):
			ok = false
		var b := U.button(body, "", Rect2(620, y2, 540, 84), func(): _choose(o), U.PANEL2)
		b.disabled = not ok
		U.label(b, o.t, Rect2(20, 8, 500, 36), 22, U.TXT if ok else U.DIM)
		U.label(b, o.get("hint", ""), Rect2(20, 44, 380, 30), 16, Color("bfe0ff") if ok else U.DIM)
		if o.has("stat"):
			var p := stat_chance(o.stat)
			U.icon(b, DB.tex("icons/icon_stat_" + o.stat[0]), Rect2(420, 20, 40, 40))
			U.label(b, "%d%%" % int(p * 100), Rect2(462, 20, 70, 40), 20, U.GREEN if p > 0.7 else U.GOLD if p > 0.4 else U.RED)
		y2 += 96


static func stat_chance(s: Array) -> float:
	return clampf(0.5 + (G.st[s[0]] - s[1] * (0.7 + 0.3 * G.run.map.floor)) * 0.04, 0.1, 0.95)


func _choose(o: Dictionary) -> void:
	var acts: Array = o.do
	sub.res = []
	if o.has("stat"):
		if randf() < stat_chance(o.stat):
			sub.res.append(["성공", U.GREEN])
		else:
			sub.res.append(["실패", U.RED])
			acts = o.fail
	for a in acts:
		if await _act(a):
			return
	if o.do.is_empty():
		main.leave()
		return
	G.refresh()
	redraw()


func _act(a: Array) -> bool:
	var h: Dictionary = G.run.hero
	match a[0]:
		"heal":
			heal_fx(a[1])
			sub.res.append(["HP +%d%%" % int(a[1] * 100), U.GREEN])
		"hp":
			h.hp = maxf(1.0, h.hp + G.st.hpmax * a[1])
			Snd.play("hurt")
			main.flash(Color(1, 0.2, 0.2, 0.3))
			sub.res.append(["HP −%d%%" % int(-a[1] * 100), U.RED])
		"gold":
			var n := G.gold(a[1])
			Snd.play("coins")
			sub.res.append(["금화 %+d" % n, U.GOLD])
		"soul":
			G.run.souls = int(G.run.souls) + int(a[1])
			sub.res.append(["영혼 +%d" % int(a[1]), Color("cbb4ff")])
		"dmg":
			G.run.dmg += a[1]
			sub.res.append(["이번 판 피해 +%d%%" % int(a[1] * 100), U.GOLD])
		"maxhp":
			G.run.maxhp += a[1]
			G.refresh()
			h.hp += a[1]
			sub.res.append(["최대 HP +%d" % int(a[1]), U.GREEN])
		"stat":
			h[a[1]] += a[2]
			sub.res.append(["%s +%d" % [{"str": "힘", "dex": "민첩", "int": "지능"}[a[1]], int(a[2])], U.GREEN])
		"xp":
			G.add_xp(Calc.xp_need(int(h.level)) * a[1])
			await main.levelups()
			sub.res.append(["레벨 업", U.GOLD])
		"skill":
			var c: Array = h.skills.keys()
			var id: String = c.pick_random()
			if G.learn(id):
				await main.pick_branch(id)
			sub.res.append(["%s Lv %d" % [DB.skills[id].name, int(h.skills[id].lv)], U.GOLD])
		"branch":
			if not main.branch_pool().is_empty():
				var b: String = await main.gift_branch()
				sub.res.append(["새 가지 · " + b, U.RAGE])
			else:
				G.run.souls = int(G.run.souls) + 6
				sub.res.append(["영혼 +6", Color("cbb4ff")])
		"trait":
			var t := G.add_trait(a[1] == "good")
			if t != "":
				sub.res.append([DB.TRAITS[t].name + "  " + DB.TRAITS[t].desc, U.GREEN if a[1] == "good" else U.RED])
		"uncurse":
			uncurse()
			sub.res.append(["저주 하나 해제", U.GREEN])
		"item":
			await main.loot([G.roll_item("", a[1], a[2])])
			sub.res.append(["장비 획득", U.GOLD])
		"plus": plus_random()
		"chance":
			return await _act(a[2] if randf() < a[1] else a[3])
		"fight":
			main.fight(a[1])
			return true
		"none": sub.res.append(["아무 일도 없었다", U.DIM])
	return false


# ---------- 쓰러짐 ----------
func death() -> void:
	U.bg(body, "scenes/title_bg", 0.7)
	Snd.music("bgm_sad")
	var o: Dictionary = args.out
	U.label(body, "%s %d세" % [o.hero.name, int(G.legacy.gen)], Rect2(0, 120, 1280, 60), 40, U.TXT, HORIZONTAL_ALIGNMENT_CENTER)
	U.label(body, "%s  ·  Lv %d  ·  처치 %d" % [o.where, int(o.hero.level), int(o.kills)], Rect2(0, 180, 1280, 40), 22, U.DIM, HORIZONTAL_ALIGNMENT_CENTER)
	var cart := Control.new()
	cart.position = Vector2(-320, 420)
	body.add_child(cart)
	U.icon(cart, DB.tex("items/dwarf_cart"), Rect2(0, 30, 200, 120))
	var hr := U.icon(cart, DB.tex("characters/hero_knight_" + str(o.hero.gender)), Rect2(40, -26, 110, 110))
	hr.pivot_offset = Vector2(55, 55)
	hr.rotation = PI / 2
	U.icon(cart, DB.tex("scenes/event_wounded_dwarf"), Rect2(190, -10, 170, 170))
	Snd.play("cart")
	var tw := create_tween()
	tw.tween_property(cart, "position:x", 1300.0, 4.2)
	tw.tween_callback(func(): main.go("heir", args))
	var w := create_tween().set_loops()
	w.tween_property(cart, "position:y", 414.0, 0.16)
	w.tween_property(cart, "position:y", 420.0, 0.16)
	U.button(body, "건너뛰기 ▶", Rect2(1090, 640, 160, 48), func():
		tw.kill()
		main.go("heir", args), U.PANEL2, 18)


# ---------- 물려주기 ----------
func heir() -> void:
	var o: Dictionary = args.out
	U.bg(body, "scenes/scene_heritage", 0.6)
	if o.won:
		Snd.music("bgm_ending")
	U.label(body, "무사히 돌아왔다" if o.won else "유품", Rect2(0, 40, 1280, 60), 40, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	U.icon(body, DB.tex("items/icon_soul"), Rect2(580, 104, 36, 36))
	U.label(body, "+%d" % int(o.souls), Rect2(622, 104, 120, 36), 24, Color("cbb4ff"))
	if not sub.has("item") and o.items.size() == 1 and not o.won:
		sub.item = o.items[0]
	U.panel(body, Rect2(120, 170, 1040, 170), U.PANEL)
	U.icon(body, DB.tex("icons/icon_vault"), Rect2(140, 215, 76, 76))
	var x := 240.0
	if o.items.is_empty():
		U.label(body, "남길 장비가 없다", Rect2(240, 215, 400, 76), 20, U.DIM)
	for it in o.items:
		var ii: Dictionary = it
		U.item_cell(body, it, Rect2(x, 206, 96, 96), func():
			sub.item = ii
			redraw())
		if sub.get("item", {}) == it:
			U.panel(body, Rect2(x - 6, 200, 108, 108), Color(0, 0, 0, 0), U.GOLD, 4)
		x += 112
	if o.extra != null:
		U.item_cell(body, o.extra, Rect2(1040, 206, 96, 96))
	U.panel(body, Rect2(120, 360, 1040, 170), U.PANEL)
	U.icon(body, DB.tex("icons/icon_heritage_secret_art"), Rect2(140, 405, 76, 76))
	x = 240.0
	if o.skills.is_empty():
		U.icon(body, DB.tex("icons/icon_lock"), Rect2(250, 420, 40, 40), U.DIM)
	if o.skills.size() == 1:
		sub.skill = o.skills[0]
	for id in o.skills:
		var sid: String = id
		var n := U.panel(body, Rect2(x, 396, 84, 84), U.PANEL2, U.GOLD if sub.get("skill", "") == id else U.LINE, 4)
		U.icon(n, DB.skill_icon(id), Rect2(8, 8, 68, 68))
		U.label(n, str(int(o.hero.skills[id].lv)), Rect2(4, -2, 40, 24), 17, U.GOLD)
		U.tip(n, func(): return "%s Lv %d\n가지 %d" % [U.c(DB.skills[sid].name, U.GOLD), int(o.hero.skills[sid].lv), o.hero.skills[sid].br.size()])
		n.gui_input.connect(func(e: InputEvent):
			if e is InputEventMouseButton and e.pressed:
				sub.skill = sid
				redraw())
		x += 92
	for i in o.lost.size():
		U.item_cell(body, o.lost[i], Rect2(900 + i * 80, 560, 64, 64))
		U.label(body, "소실", Rect2(900 + i * 80, 624, 64, 24), 15, U.RED, HORIZONTAL_ALIGNMENT_CENTER)
	var ok := U.button(body, "다음", Rect2(540, 580, 200, 60), func():
		if sub.has("item"):
			G.legacy.vault.append(sub.item)
		if sub.has("skill"):
			G.keep_skill(sub.skill, o.hero)
		G.save()
		main.go("heritage"), Color("8a5a2a"), 24)
	ok.disabled = (not o.items.is_empty() and not sub.has("item")) or (not o.skills.is_empty() and not sub.has("skill"))


# ---------- 헤리티지 ----------
func heritage() -> void:
	U.bg(body, "scenes/scene_heritage", 0.86)
	Snd.music("bgm_home")
	U.icon(body, DB.tex("items/icon_soul"), Rect2(580, 26, 44, 44))
	U.label(body, str(int(G.legacy.souls)), Rect2(632, 26, 200, 44), 32, Color("cbb4ff"))
	var at := {"memory": Vector2(140, 330), "bloodline": Vector2(380, 160), "training": Vector2(620, 160), "keepsake": Vector2(380, 290), "dwarf_contract": Vector2(620, 290), "second_keepsake": Vector2(860, 290), "secret_art": Vector2(380, 420), "secret_choice": Vector2(620, 420), "coffer": Vector2(380, 550), "journal": Vector2(620, 550)}
	for n in DB.souls:
		for r in n.req:
			if not at.has(r):
				continue
			var ok: bool = int(G.legacy.soul_lv.get(r, 0)) >= int(n.req[r])
			var ln := Line2D.new()
			var a: Vector2 = at[r] + Vector2(84, 42)
			var z: Vector2 = at[n.id] + Vector2(0, 42)
			ln.points = PackedVector2Array([a, Vector2((a.x + z.x) / 2, a.y), Vector2((a.x + z.x) / 2, z.y), z])
			ln.width = 4
			ln.default_color = U.GOLD if ok else U.LINE
			body.add_child(ln)
	for n in DB.souls:
		var nd: Dictionary = n
		var lv := int(G.legacy.soul_lv.get(n.id, 0))
		var open: bool = n.req.keys().all(func(r): return int(G.legacy.soul_lv.get(r, 0)) >= int(n.req[r]))
		var cost := int(n.cost + n.costStep * lv)
		var maxed: bool = lv >= int(n.maxLevel)
		var can: bool = open and not maxed and G.legacy.souls >= cost
		var p: Vector2 = at[n.id]
		var b := U.button(body, "", Rect2(p, Vector2(84, 84)), func():
			G.legacy.souls = int(G.legacy.souls) - cost
			G.legacy.soul_lv[nd.id] = lv + 1
			Snd.play("levelup")
			G.save()
			redraw(), U.PANEL2)
		b.disabled = not can
		var col := U.GOLD if lv > 0 else U.GREEN if can else U.LINE
		b.add_theme_stylebox_override("normal", U.box(U.PANEL2, col, 4, 12))
		b.add_theme_stylebox_override("disabled", U.box(U.PANEL, col, 3, 12))
		U.icon(b, DB.tex("icons/icon_heritage_" + n.id), Rect2(12, 12, 60, 60), Color.WHITE if open else Color(0.5, 0.47, 0.6))
		U.label(body, n.name, Rect2(p + Vector2(92, 4), Vector2(140, 26)), 16, U.TXT if open else U.DIM)
		for i in int(n.maxLevel):
			U.panel(body, Rect2(p + Vector2(94 + i * 15, 36), Vector2(11, 11)), U.GOLD if i < lv else U.INK, U.GOLD if i < lv else U.LINE, 1, 5)
		if not maxed:
			U.label(body, "◆ %d" % cost, Rect2(p + Vector2(92, 52), Vector2(100, 26)), 16, Color("cbb4ff") if can else U.DIM)
		var v: float = n.v1 + n.step * maxi(0, lv - 1)
		var v2: float = n.v1 + n.step * lv
		var f := func(q: float) -> String: return "%d%%" % roundi(q * 100) if nd.unit == "%" else str(int(q))
		var txt: String = nd.desc.replace("{v}", f.call(v if lv > 0 else v2))
		if lv > 0 and not maxed:
			txt += "\n" + U.c("다음 " + f.call(v2), U.GREEN)
		b.mouse_entered.connect(func(): U.show_tip(txt))
		b.mouse_exited.connect(U.hide_tip)
	U.button(body, "다음 세대 ▶", Rect2(1010, 620, 220, 62), func(): main.go("prep"), Color("8a5a2a"), 24)


# ---------- 출발 준비 ----------
func prep() -> void:
	U.bg(body, "scenes/scene_heritage", 0.75)
	if not sub.has("carry"):
		sub.carry = []
	var v: Array = G.legacy.vault
	U.icon(body, DB.tex("icons/icon_vault"), Rect2(90, 50, 70, 70))
	U.label(body, "가보함", Rect2(170, 50, 300, 70), 32, U.GOLD)
	for i in 28:
		var r := Rect2(90 + (i % 7) * 104, 140 + (i / 7) * 104, 94, 94)
		if i < v.size():
			var it: Dictionary = v[i]
			U.item_cell(body, it, r, func():
				if sub.carry.has(it): sub.carry.erase(it)
				elif sub.carry.size() < 2: sub.carry.append(it)
				redraw())
			if sub.carry.has(it):
				U.panel(body, r.grow(4), Color(0, 0, 0, 0), U.GOLD, 5)
		else:
			U.panel(body, r, U.INK, Color("2d2840"))
	U.icon(body, DB.tex("characters/hero_knight_" + str(G.legacy.child)), Rect2(930, 130, 220, 220))
	for i in 2:
		U.item_cell(body, sub.carry[i] if i < sub.carry.size() else null, Rect2(930 + i * 120, 380, 100, 100))
	U.button(body, "출발", Rect2(930, 520, 220, 70), func(): main.go("depart", {"carry": sub.carry}), Color("8a5a2a"), 30)
