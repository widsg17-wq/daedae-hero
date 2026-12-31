extends Control
## 장비 획득: 왼쪽 지금 장비 ↔ 오른쪽 새 장비. 낮은 등급으로 바꾸면 한 번 더 묻는다.

signal done
var it: Dictionary
var slot := ""
var sure := false
var body: Control


func _ready() -> void:
	size = Vector2(1280, 720)
	var d := ColorRect.new()
	d.color = Color(0.05, 0.04, 0.09, 0.82)
	d.size = size
	add_child(d)
	body = Control.new()
	add_child(body)
	slot = G.slot_for(it)
	Snd.play("pickup", 0.8)
	_show()


func _show() -> void:
	U.clear(body)
	var cur = G.run.hero.equip[slot]
	var col: Color = DB.RARITY_COLOR[it.rarity]
	if cur == null:
		_card(it, Rect2(440, 104, 400, 446), {}, col)
	else:
		_card(cur, Rect2(200, 104, 400, 446), {}, DB.RARITY_COLOR[cur.rarity])
		_card(it, Rect2(680, 104, 400, 446), Calc.item_opts(cur), col)
		U.label(body, "▶", Rect2(600, 280, 80, 60), 40, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	if it.slot == "weapon" and G.run.hero.equip.weapon != null and G.run.hero.equip.weapon2 != null:
		var o := "weapon2" if slot == "weapon" else "weapon"
		U.button(body, "%s와 비교" % DB.SLOT_NAME[o], Rect2(200, 60, 180, 40), func():
			slot = o
			sure = false
			_show(), U.PANEL2, 16)
	var down: bool = cur != null and Calc.rarity_rank(it.rarity) < Calc.rarity_rank(cur.rarity)
	var bt := U.button(body, "더 낮은 등급 — 정말 교체" if sure else "착용" if cur == null else "교체", Rect2(660, 568, 300, 58), func():
		if down and not sure:
			sure = true
			_show()
			return
		G.equip(it, slot)
		Snd.play("pickup")
		done.emit(), Color("a03a3a") if sure else Color("8a5a2a"), 22)
	bt.name = "ok"
	U.button(body, "버린다", Rect2(320, 568, 300, 58), func(): done.emit(), U.PANEL2, 22)


func _card(i: Dictionary, r: Rect2, cmp: Dictionary, col: Color) -> void:
	U.panel(body, r, U.PANEL, col, 4)
	var g := U.panel(body, Rect2(r.position + Vector2(140, 24), Vector2(120, 120)), Color(col, 0.18), col, 2, 12)
	U.icon(g, DB.item_icon(i), Rect2(12, 12, 96, 96))
	U.label(body, Calc.item_name(i), Rect2(r.position + Vector2(0, 150), Vector2(r.size.x, 36)), 24, col, HORIZONTAL_ALIGNMENT_CENTER)
	U.label(body, DB.items.slots[i.slot].name, Rect2(r.position + Vector2(0, 182), Vector2(r.size.x, 24)), 15, U.DIM, HORIZONTAL_ALIGNMENT_CENTER)
	var y := r.position.y + 212
	var o := Calc.item_opts(i)
	var keys: Array = o.keys()
	for k in cmp:
		if not keys.has(k):
			keys.append(k)
	for k in keys:
		var v: float = o.get(k, 0.0)
		var t := Calc.opt_text(k, v)
		var cc := U.TXT
		if not cmp.is_empty():
			var df: float = v - cmp.get(k, 0.0)
			if absf(df) > 0.0005:
				cc = U.GREEN if df > 0 else U.RED
				t += "  ▲" if df > 0 else "  ▼"
		U.label(body, t, Rect2(r.position.x + 30, y, r.size.x - 60, 26), 18, cc)
		y += 27
	U.icon(body, DB.tex("items/item_warhammer"), Rect2(r.position.x + 28, y + 2, 22, 22))
	U.label(body, "+%d%%" % roundi(Calc.forge_rate(i) * 100), Rect2(r.position.x + 54, y, 200, 26), 16, U.DIM)
	y += 27
	var d := Calc.item_def(i)
	if d.has("wtype"):
		U.label(body, "[%s] %s" % [DB.items.weapons[d.wtype].name, DB.items.weapons[d.wtype].desc], Rect2(r.position.x + 30, y, r.size.x - 60, 44), 15, Color("bfe0ff"), HORIZONTAL_ALIGNMENT_LEFT, true)
		y += 44
	for f in Calc.item_fx(i):
		U.label(body, "◆ " + Calc.fx_text(f, Calc.item_power(i)), Rect2(r.position.x + 30, y, r.size.x - 60, 44), 16, U.GOLD if i.rarity == "legendary" else Color("e0b0ff"), HORIZONTAL_ALIGNMENT_LEFT, true)
		y += 44
