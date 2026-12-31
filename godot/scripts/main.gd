extends Node
## 화면 전환과 한 판의 흐름을 맡는다.

var screen: Node
var battle: Battle
var layer: CanvasLayer       # 화면·HUD
var over: CanvasLayer        # 덮는 창
var tips: CanvasLayer
var node := {}               # 지금 들어간 방
var room := ""
var after: Callable       # 이벤트가 끝나면 지도 대신 할 일
signal closed


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	randomize()
	layer = CanvasLayer.new()
	add_child(layer)
	over = CanvasLayer.new()
	over.layer = 5
	add_child(over)
	tips = CanvasLayer.new()
	tips.layer = 9
	add_child(tips)
	var t := PanelContainer.new()
	t.add_theme_stylebox_override("panel", U.box(Color("120f1a"), U.GOLD, 2, 6, 12))
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var l := RichTextLabel.new()
	l.bbcode_enabled = true
	l.fit_content = true
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size = Vector2(310, 0)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.add_theme_font_size_override("normal_font_size", 16)
	t.add_child(l)
	t.visible = false
	tips.add_child(t)
	U.tooltip = t
	if OS.get_cmdline_user_args().has("--test"):
		add_child(load("res://tests/run_tests.gd").new())
		return
	go("title")
	if OS.get_cmdline_user_args().has("--bot"):
		add_child(load("res://tools/bot.gd").new())


func _process(_dt: float) -> void:
	if U.tooltip.visible:
		var m := layer.get_viewport().get_mouse_position()
		var s := U.tooltip.size
		U.tooltip.position = Vector2(clampf(m.x + 18, 4, 1276 - s.x), clampf(m.y + 18 if m.y + 24 + s.y < 716 else m.y - s.y - 10, 4, 716 - s.y))


func _unhandled_input(e: InputEvent) -> void:
	if not (e is InputEventKey and e.pressed and not e.echo) or over.get_child_count() > 0 or G.run.is_empty():
		return
	var in_play: bool = battle != null or (screen is Screens and screen.kind in ["map", "shop", "forge", "event"])
	if not in_play:
		return
	match e.physical_keycode:
		KEY_K, KEY_TAB: sheet("skill")
		KEY_I: sheet("gear")
		KEY_ESCAPE: sheet("opt")
		KEY_Q:
			if G.swap_weapon():
				Snd.play("select", 0.7)
				if battle != null:
					var it: Dictionary = G.run.hero.equip[G.run.hero.hand]
					battle.fx.num(battle.hero_pos + Vector2(0, -34), Calc.item_name(it), DB.RARITY_COLOR[it.rarity], 9)


# ---------- 화면 ----------
func go(k: String, args := {}) -> void:
	U.hide_tip()
	_drop()
	if k == "title":
		after = Callable()
	var s := Screens.new()
	s.main = self
	s.kind = k
	s.args = args
	screen = s
	layer.add_child(s)


func _drop() -> void:
	if screen != null:
		screen.queue_free()
		screen = null
	if battle != null:
		battle.queue_free()
		battle = null
	get_tree().paused = false


func resume() -> void:
	if G.run.is_empty():
		go("heritage")
	else:
		go("map")


func flash(c: Color) -> void:
	var r := ColorRect.new()
	r.color = c
	r.size = Vector2(1280, 720)
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tips.add_child(r)
	var t := r.create_tween()
	t.tween_property(r, "color:a", 0.0, 0.5)
	t.tween_callback(r.queue_free)


func toast(txt: String, tex: Texture2D = null, col := U.GOLD) -> void:
	var c := Control.new()
	c.position = Vector2(20, 640)
	tips.add_child(c)
	U.panel(c, Rect2(0, 0, 300, 72), U.PANEL, col, 3)
	if tex != null:
		U.icon(c, tex, Rect2(14, 10, 52, 52))
	U.label(c, txt, Rect2(76, 0, 310, 72), 22, col)
	var t := c.create_tween()
	t.tween_property(c, "position:y", 632.0, 0.2)
	t.tween_interval(1.1)
	t.tween_property(c, "modulate:a", 0.0, 0.3)
	t.tween_callback(c.queue_free)


# ---------- 덮는 창 ----------
func _open(c: Control) -> void:
	U.hide_tip()
	get_tree().paused = true
	over.add_child(c)
	await c.done
	U.hide_tip()
	over.remove_child(c)
	c.queue_free()
	if over.get_child_count() == 0:
		get_tree().paused = false


func sheet(tab: String) -> void:
	var s = load("res://scripts/ui/sheet.gd").new()
	s.tab = tab
	s.in_battle = battle != null
	s.quit_title.connect(func():
		for c in over.get_children():
			c.queue_free()
		if battle != null:
			G.load_save()
		go("title"))
	await _open(s)
	if battle == null and screen is Screens and not G.run.is_empty():
		screen.redraw()


func levelups() -> void:
	if int(G.run.ups) <= 0:
		return
	await _open(load("res://scripts/ui/levelup.gd").new())


func pick_branch(id: String) -> void:
	var l = load("res://scripts/ui/levelup.gd").new()
	l.only_branch = true
	l.branch_for = id
	await _open(l)


func branch_pool() -> Array:
	return G.run.hero.skills.keys().filter(func(i): return not Calc.branch_choices(i, G.run).is_empty())


func gift_branch() -> String:
	var pool := branch_pool()
	if pool.is_empty():
		return ""
	var id: String = pool.pick_random()
	await pick_branch(id)
	return DB.branches[G.run.hero.skills[id].br.back()].name


func loot(items: Array) -> void:
	for it in items:
		var l = load("res://scripts/ui/loot.gd").new()
		l.it = it
		await _open(l)
	G.save()


## 보스 특수 강화. 올릴 장비가 없으면 건너뛴다
func ascend() -> void:
	if not G.run.hero.equip.values().any(func(i): return i != null and i.rarity != "legendary"):
		return
	var a = load("res://scripts/ui/ascend.gd").new()
	a.main = self
	await _open(a)
	G.save()


## 강화 창을 열고 남은 횟수를 돌려준다. paid면 한 번마다 금화
func forge(n: int, paid := false) -> int:
	if G.worn_ids().is_empty():
		return n
	var f = load("res://scripts/ui/forge.gd").new()
	f.left = n
	f.paid = paid
	f.main = self
	var got := [n]
	f.done.connect(func(): got[0] = f.left)
	await _open(f)
	G.save()
	return got[0]


# ---------- 방 ----------
func enter(c: int, r: int) -> void:
	G.save()
	G.run.map.col = c
	G.run.map.row = r
	node = G.run.map.cols[c][r]
	if node.type in ["battle", "elite", "boss"]:
		fight(node.type)
	else:
		go(node.type)


func fight(kind: String) -> void:
	U.hide_tip()
	_drop()
	room = kind
	battle = Battle.new()
	battle.room = kind
	battle.want_elite = get_meta("elite", "")
	battle.process_mode = Node.PROCESS_MODE_PAUSABLE
	add_child(battle)
	var h := Hud.new()
	h.b = battle
	screen = h
	layer.add_child(h)
	Snd.music("bgm_boss" if kind == "boss" else ["bgm_castle", "bgm_floor2", "bgm_floor3", "bgm_final"][mini(3, int(G.run.map.floor) - 1)])
	battle.finished.connect(_battle_done)
	if not G.changed.is_connected(_check_up):
		G.changed.connect(_check_up)


func _check_up() -> void:
	if battle == null or battle.over or int(G.run.get("ups", 0)) <= 0 or over.get_child_count() > 0:
		return
	_mid_levelup.call_deferred()


func _mid_levelup() -> void:
	if battle == null or battle.over or over.get_child_count() > 0 or int(G.run.ups) <= 0:
		return
	await levelups()
	if battle != null and G.opt.count and not has_meta("fast"):
		await _countdown()


func _countdown() -> void:
	get_tree().paused = true
	var c := Control.new()
	over.add_child(c)
	var l := U.label(c, "", Rect2(0, 200, 1280, 160), 110, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	for i in [2, 1]:
		l.text = str(i)
		Snd.play("select", 0.8 + 0.3 * (2 - i))
		await get_tree().create_timer(0.8, true).timeout
	c.queue_free()
	over.remove_child(c)
	get_tree().paused = false


func _battle_done(won: bool) -> void:
	if G.changed.is_connected(_check_up):
		G.changed.disconnect(_check_up)
	Snd.play("levelup" if won else "hurt", 0.8 if won else 0.5)
	await get_tree().create_timer(0.05 if has_meta("fast") else 1.0, true).timeout
	if battle == null:
		return
	var b := battle
	if not won:
		var out := G.finish(false)
		go("death", {"out": out})
		return
	var fl := int(G.run.map.floor)
	var g := G.gold(b.earned_gold + DB.balance.gold.clear + 3 * fl)
	await levelups()
	toast("+%d" % g, DB.tex("items/icon_gold"))
	Snd.play("coins")
	if room == "boss" and fl <= int(DB.balance.floors):
		# 여기서 저장돼도 막히지 않게 다음 층 지도부터 만든다
		G.run.map = Calc.gen_map(fl + 1)
		G.run.hero.hp = minf(G.st.hpmax, G.run.hero.hp + G.st.hpmax * 0.3)
	if room == "boss" and fl > int(DB.balance.floors):
		G.run.map.col = int(G.run.map.col) - 1
	match room:
		"boss": await loot([Calc.gen_item(mini(4, fl), Calc.roll_rarity("bossWeight"), "", G.worn_ids())])
		"elite": await loot([Calc.gen_item(mini(4, fl), Calc.roll_rarity("eliteWeight"), "", G.worn_ids())])
		"duel": await loot([G.roll_item("", "", "epic")])
		_:
			if randf() < DB.balance.drop_chance or (fl == 1 and int(G.run.cleared) == 0):
				await loot([G.roll_item("common" if int(G.run.cleared) == 0 else "", "weapon" if int(G.run.cleared) == 0 else "")])
	if room == "boss" and fl <= int(DB.balance.floors):
		await ascend()
		await forge(int(DB.items.forge.boss))
	if room == "boss":
		if fl > int(DB.balance.floors):
			var win := func(): go("heir", {"out": G.finish(true)})
			var e2 := Story.pick("after_final")
			if e2.is_empty():
				win.call()
			else:
				after = win
				go("event", {"ev": e2})
			return
		var e := Story.pick("after_boss_%d" % fl)
		if not e.is_empty():
			go("event", {"ev": e})
			return
	leave()


func leave() -> void:
	if after.is_valid():
		var f := after
		after = Callable()
		f.call()
		return
	G.run.cleared = int(G.run.cleared) + 1
	G.save()
	go("map")
