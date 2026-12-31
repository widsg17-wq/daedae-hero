class_name Hud
extends Control
## 전투 중 화면: 가운데 아래 HP | 스킬 | 분노, 위 가운데 웨이브·시간(또는 보스 체력).

var b: Battle
var font: Font
var lag := 1.0


func _ready() -> void:
	font = load("res://assets/fonts/Galmuri11.ttf")
	size = Vector2(1280, 720)
	mouse_filter = MOUSE_FILTER_IGNORE


func _process(dt: float) -> void:
	if not G.run.is_empty():
		lag = maxf(lag - dt * 0.4, G.run.hero.hp / G.st.hpmax)
	queue_redraw()


func _t(p: Vector2, s: String, sz: int, col: Color, al := HORIZONTAL_ALIGNMENT_LEFT, w := -1.0) -> void:
	draw_string_outline(font, p, s, al, w, sz, 6, U.INK)
	draw_string(font, p, s, al, w, sz, col)


func _bar(r: Rect2, v: float, col: Color, bg := Color("15121e")) -> void:
	draw_rect(r.grow(3), Color("4a4366"))
	draw_rect(r, bg)
	draw_rect(Rect2(r.position, Vector2(r.size.x * clampf(v, 0, 1), r.size.y)), col)
	draw_rect(Rect2(r.position, Vector2(r.size.x * clampf(v, 0, 1), r.size.y * 0.35)), Color(1, 1, 1, 0.16))


func _draw() -> void:
	if b == null or G.run.is_empty():
		return
	var h: Dictionary = G.run.hero
	draw_rect(Rect2(0, 634, 1280, 86), Color(0.06, 0.05, 0.1, 0.72))
	# HP / 경험치 / 보호막
	var r := Rect2(40, 662, 350, 24)
	var q: float = h.hp / G.st.hpmax
	_bar(r, lag, Color("a83a3a"))
	draw_rect(Rect2(r.position, Vector2(r.size.x * clampf(q, 0, 1), r.size.y)), Color("4fcf6a") if q > 0.35 else Color("ff4a4a"))
	draw_rect(Rect2(r.position, Vector2(r.size.x * clampf(q, 0, 1), 8)), Color(1, 1, 1, 0.16))
	if b.shield > 0:
		draw_rect(Rect2(r.position - Vector2(0, 9), Vector2(r.size.x * clampf(b.shield / G.st.hpmax, 0, 1), 6)), Color("8ad0ff"))
	_t(Vector2(40, 681), "%d / %d" % [ceili(h.hp), int(G.st.hpmax)], 17, U.TXT, HORIZONTAL_ALIGNMENT_CENTER, 350)
	_bar(Rect2(40, 696, 350, 6), h.xp / Calc.xp_need(int(h.level)), Color("6fb7ff"))
	_t(Vector2(8, 706), str(int(h.level)), 18, Color("a9d4ff"), HORIZONTAL_ALIGNMENT_CENTER, 28)
	# 분노
	var rr := Rect2(890, 662, 350, 24)
	var rcol := Color(DB.cls().color)
	var hot: bool = h.rage >= 70
	_bar(rr, h.rage / 100.0, rcol if not hot else rcol.lerp(Color.WHITE, 0.15 + 0.15 * sin(Time.get_ticks_msec() / 120.0)))
	var rc: String = h.act[1]
	if G.compiled.has(rc) and G.compiled[rc].cost > 5:
		var x: float = rr.position.x + rr.size.x * G.compiled[rc].cost / 100.0
		draw_line(Vector2(x, 660), Vector2(x, 688), Color.WHITE, 2)
	_t(Vector2(890, 681), str(int(h.rage)), 17, U.TXT, HORIZONTAL_ALIGNMENT_CENTER, 350)
	if b.berserk > 0:
		_bar(Rect2(890, 696, 350, 6), b.berserk / 8.0, Color("ff4a2a"))
	# 스킬 칸
	var slots: Array = [[h.act[0], "좌"], [h.act[1], "우"]]
	slots.append([h.get("move", ""), "Space"])
	for i in int(DB.balance.auto_slots):
		slots.append([h.auto[i] if i < h.auto.size() else "", ""])
	var px := 412.0
	for i in slots.size():
		var big := i < 2
		var s := 66.0 if big else 56.0 if i == 2 else 50.0
		_slot(Rect2(px, 696 - s, s, s), slots[i][0], slots[i][1])
		px += s + (18 if i in [1, 2] else 8)
	# 위쪽
	if b.room == "battle":
		var tl := maxf(0, b.time_left)
		_t(Vector2(540, 40), "웨이브 %d" % b.wave, 20, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER, 200)
		_bar(Rect2(540, 52, 200, 8), tl / DB.balance.battle_time, Color("cfd3e6") if tl > 10 else U.RED)
		_t(Vector2(748, 62), str(ceili(tl)), 18, U.TXT)
	elif b.room == "boss" and b.boss != null and is_instance_valid(b.boss):
		_t(Vector2(340, 34), Story.boss_name(b.boss.def.id, b.boss.def.name), 20, U.TXT, HORIZONTAL_ALIGNMENT_CENTER, 600)
		_bar(Rect2(340, 44, 600, 16), b.boss.hp / b.boss.hpmax, Color("d8344a"))
		draw_line(Vector2(640, 42), Vector2(640, 62), Color(1, 1, 1, 0.6), 2)
		if b.boss.guard > 0.0 and not b.boss.ult.is_empty():
			# 대기술: 시간 안에 파란 막을 깬다
			_bar(Rect2(340, 62, 600, 12), b.boss.guard / b.boss.guard_max, Color("6fc8ff"))
			_t(Vector2(340, 100), "%s  %.1f" % [b.boss.cast_name, b.boss.ult.t], 22, Color("8adfff"), HORIZONTAL_ALIGNMENT_CENTER, 600)
		elif b.boss.casting > 0.0 and b.boss.cast_name != "":
			_bar(Rect2(520, 68, 240, 6), 1.0 - b.boss.casting / b.boss.cast_dur, Color("ffb04a"))
			_t(Vector2(440, 98), b.boss.cast_name, 19, Color("ffcf9a"), HORIZONTAL_ALIGNMENT_CENTER, 400)
		var x2 := 340.0
		for k in b.boss.s:
			draw_rect(Rect2(x2, 66, 12, 12), DB.STATUS[k].color)
			x2 += 16
	else:
		var left: int = b.enemies.size() + b.queue.size()
		draw_texture_rect(DB.tex("icons/map_room_elite"), Rect2(592, 14, 40, 40), false)
		_t(Vector2(640, 44), str(left), 24, U.TXT)
	draw_texture_rect(DB.tex("items/icon_gold"), Rect2(1130, 14, 26, 26), false)
	_t(Vector2(1160, 35), str(int(h.gold)), 19, U.GOLD)
	draw_texture_rect(DB.tex("items/icon_soul"), Rect2(1206, 14, 26, 26), false)
	_t(Vector2(1236, 35), str(int(G.run.souls)), 19, Color("cbb4ff"))


func _slot(r: Rect2, id: String, key: String) -> void:
	draw_rect(r.grow(3), Color("4a4366"))
	draw_rect(r, Color("221e30"))
	if id != "" and G.compiled.has(id):
		var c: Dictionary = G.compiled[id]
		var poor: bool = G.run.hero.rage < c.cost and not b.arts.free
		draw_texture_rect(DB.skill_icon(id), r, false, Color(0.5, 0.45, 0.55) if poor else Color.WHITE)
		var cd: float = b.cds.get(id, 0.0)
		if c.kind == "move":
			var sk: Dictionary = b.stock.get(id, {"n": 1, "t": 0.0})
			cd = sk.t if sk.n <= 0 else 0.0
			var cap := 1 + int(c.fx.get("charges", {"n": 0}).n)
			if cap > 1:
				for q in cap:
					draw_circle(r.position + Vector2(r.size.x - 9 - q * 11, 9), 4, U.GOLD if q < (sk.n if b.stock.has(id) else cap) else Color("3a3450"))
			if not b.blink_from.is_empty():
				draw_rect(r, Color("cbb4ff"), false, 3)
		if cd > 0 and c.cd > 0:
			var k := clampf(cd / c.cd, 0, 1)
			draw_rect(Rect2(r.position + Vector2(0, r.size.y * (1 - k)), Vector2(r.size.x, r.size.y * k)), Color(0.05, 0.03, 0.1, 0.72))
			if cd / G.st.cdspeed > 0.3:
				_t(r.position + Vector2(0, r.size.y * 0.62), "%.1f" % (cd / G.st.cdspeed), 18, U.TXT, HORIZONTAL_ALIGNMENT_CENTER, r.size.x)
		if c.cost > 0:
			_t(r.position + Vector2(0, r.size.y - 4), str(roundi(c.cost)), 15, U.RED if poor else Color("ffb27a"), HORIZONTAL_ALIGNMENT_RIGHT, r.size.x - 4)
		elif c.gain > 0:
			_t(r.position + Vector2(0, r.size.y - 4), "+%d" % int(c.gain), 15, U.GREEN, HORIZONTAL_ALIGNMENT_RIGHT, r.size.x - 4)
		_t(r.position + Vector2(4, 16), str(int(c.lv)), 15, U.GOLD)
	if key != "":
		_t(r.position + Vector2(0, -8), key, 15, U.DIM, HORIZONTAL_ALIGNMENT_CENTER, r.size.x)
