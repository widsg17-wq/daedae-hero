extends Control
## 강화 창: 대장간·대장장이·보스 처치 뒤(무료 횟수), 상점(한 번마다 금화). 능력치 수치만 오른다.

signal done
var left := 3
var paid := false
var slot := ""
var msg: Array = []
var main
var body: Control


func _ready() -> void:
	size = Vector2(1280, 720)
	var d := ColorRect.new()
	d.color = Color(0.05, 0.04, 0.09, 0.92)
	d.size = size
	add_child(d)
	body = Control.new()
	add_child(body)
	for s in ["weapon", "weapon2", "chest", "helmet", "legs", "gloves", "boots", "ring", "amulet"]:
		if slot == "" and G.run.hero.equip[s] != null:
			slot = s
	_show()


func _show() -> void:
	U.clear(body)
	load("res://scripts/ui/sheet.gd").gear_doll(body, Vector2(60, 60), sel)
	U.panel(body, Rect2(700, 60, 520, 510), U.PANEL)
	for i in left:
		U.icon(body, DB.tex("items/item_warhammer"), Rect2(960 - left * 30 + i * 60, 74, 52, 52))
	if paid:
		U.icon(body, DB.tex("items/icon_gold"), Rect2(1110, 84, 30, 30))
		U.label(body, str(int(G.run.hero.gold)), Rect2(1144, 84, 70, 30), 20, U.GOLD)
	var it = G.run.hero.equip.get(slot)
	if it != null:
		var st := Calc.forge_step(it)
		U.item_cell(body, it, Rect2(730, 150, 100, 100))
		U.label(body, Calc.item_name(it), Rect2(850, 146, 350, 40), 22, DB.RARITY_COLOR[it.rarity])
		var up: Dictionary = it.duplicate(true)
		up.plus = int(it.plus) + (0 if st.is_empty() else 1)
		var a := Calc.item_opts(it)
		var b := Calc.item_opts(up)
		var y := 192.0
		for k in a:
			var full := Calc.opt_text(k, a[k])
			U.label(body, full, Rect2(850, y, 220, 26), 17)
			if b[k] > a[k]:
				U.label(body, "▶  " + Calc.opt_text(k, b[k]).get_slice("+", 1), Rect2(1080, y, 130, 26), 18, U.GREEN)
			y += 28
		if st.is_empty():
			U.label(body, "최고 단계", Rect2(700, 400, 520, 40), 24, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
		else:
			# 성공·실패·파괴를 한 줄 막대로
			var w := 460.0
			var bad: float = st.destroy * w
			U.panel(body, Rect2(730, 390, w, 30), Color("4a4366"), U.LINE, 0, 4)
			U.panel(body, Rect2(730, 390, st.success * w, 30), Color("4fae62"), U.LINE, 0, 4)
			U.label(body, "성공 %d%%" % roundi(st.success * 100), Rect2(730, 422, w, 26), 16, U.GREEN)
			if bad > 0:
				U.panel(body, Rect2(730 + w - bad, 390, bad, 30), Color("c03a3a"), U.LINE, 0, 4)
				U.label(body, "파괴 %d%%" % roundi(st.destroy * 100), Rect2(730, 422, w, 26), 16, U.RED, HORIZONTAL_ALIGNMENT_RIGHT)
			var bt := U.button(body, "강화  %d" % price() if paid else "강화", Rect2(840, 480, 240, 64), go, Color("8a5a2a"), 26)
			if paid:
				bt.icon = null
				U.icon(bt, DB.tex("items/icon_gold"), Rect2(184, 17, 30, 30))
			bt.disabled = left <= 0 or (paid and G.run.hero.gold < price())
	if not msg.is_empty():
		U.label(body, msg[0], Rect2(700, 336, 520, 50), 32, msg[1], HORIZONTAL_ALIGNMENT_CENTER)
	U.button(body, "끝", Rect2(860, 600, 200, 56), func(): done.emit(), U.PANEL2, 22)


func price() -> int:
	return Calc.forge_price(G.run.hero.equip[slot], int(G.run.map.floor))


func sel(s: String) -> void:
	slot = s
	msg = []
	_show()


func go() -> void:
	var it = G.run.hero.equip.get(slot)
	if it == null or left <= 0 or Calc.forge_step(it).is_empty():
		return
	if paid:
		if G.run.hero.gold < price():
			return
		G.run.hero.gold = int(G.run.hero.gold) - price()
		Snd.play("coins")
	left -= 1
	match Calc.forge_try(it):
		"ok":
			msg = ["성공", U.GREEN]
			Snd.play("levelup")
			main.flash(Color(1, 0.8, 0.3, 0.3))
		"fail":
			msg = ["실패", U.DIM]
			Snd.play("hit", 0.6)
		"broken":
			msg = ["파괴…", U.RED]
			Snd.play("hurt", 0.6)
			main.flash(Color(1, 0.2, 0.2, 0.35))
			G.run.hero.equip[slot] = null
	G.refresh()
	_show()
