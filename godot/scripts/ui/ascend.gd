extends Control
## 보스 처치 보상: 장비 하나를 골라 [전설 각인] 또는 [등급 상승] 중 하나. 결과를 미리 보여 준다.

signal done
var slot := ""
var plans := {}      # 부위 -> [각인 결과, 상승 결과]. 창을 연 동안 바뀌지 않는다
var main
var body: Control


func _ready() -> void:
	size = Vector2(1280, 720)
	var d := ColorRect.new()
	d.color = Color(0.05, 0.04, 0.09, 0.94)
	d.size = size
	add_child(d)
	body = Control.new()
	add_child(body)
	for s in DB.SLOTS:
		var it = G.run.hero.equip[s]
		if it != null:
			plans[s] = [Calc.imbue(it, G.run), Calc.rank_up(it, G.run)]
			if slot == "" and not plans[s][1].is_empty():
				slot = s
	Snd.play("levelup", 0.7)
	_show()


func _show() -> void:
	U.clear(body)
	load("res://scripts/ui/sheet.gd").gear_doll(body, Vector2(30, 60), func(s):
		slot = s
		_show())
	var it = G.run.hero.equip.get(slot)
	if it != null:
		_card(it, 0, Rect2(650, 60, 290, 520), "전설 각인", DB.tex("icons/icon_augment"), U.GOLD)
		_card(it, 1, Rect2(960, 60, 290, 520), "등급 상승", DB.tex("icons/icon_blessing"), Color("8ad0ff"))
	U.button(body, "넘긴다", Rect2(850, 610, 200, 56), func(): done.emit(), U.PANEL2, 20)


func _card(it: Dictionary, i: int, r: Rect2, title: String, ic: Texture2D, col: Color) -> void:
	var o: Dictionary = plans[slot][i]
	var b := U.button(body, "", r, func(): take(i), U.PANEL)
	b.disabled = o.is_empty()
	if not b.disabled:
		b.add_theme_stylebox_override("normal", U.box(U.PANEL, col, 3))
	U.icon(b, ic, Rect2(16, 14, 44, 44), Color.WHITE if not b.disabled else Color(0.35, 0.33, 0.42))
	U.label(b, title, Rect2(70, 14, 210, 44), 23, col if not b.disabled else U.DIM)
	if o.is_empty():
		U.icon(b, DB.tex("icons/icon_lock"), Rect2(115, 220, 60, 60), Color(0.6, 0.58, 0.7))
		return
	var c0: Color = DB.RARITY_COLOR[it.rarity]
	var c1: Color = DB.RARITY_COLOR[o.rarity]
	for k in 2:
		var g := U.panel(b, Rect2(34 + k * 134, 76, 88, 88), Color([c0, c1][k], 0.18), [c0, c1][k], 3)
		U.icon(g, DB.item_icon(it), Rect2(10, 10, 68, 68))
	U.label(b, "▶", Rect2(122, 76, 46, 88), 24, col, HORIZONTAL_ALIGNMENT_CENTER)
	U.label(b, DB.items.rarity[o.rarity].name, Rect2(0, 168, 290, 30), 19, c1, HORIZONTAL_ALIGNMENT_CENTER)
	var a := Calc.item_opts(it)
	var z := Calc.item_opts(o)
	var y := 204.0
	for k in z:
		var t := Calc.opt_text(k, z[k])
		var up: bool = z[k] > a.get(k, 0.0)
		U.label(b, t + ("  ▲" if up else ""), Rect2(18, y, 260, 26), 16, U.GREEN if up else U.TXT)
		y += 26
	U.label(b, "강화당 +%d%%" % roundi(Calc.forge_rate(o) * 100), Rect2(18, y, 260, 26), 15, U.DIM)
	y += 32
	for f in Calc.item_fx(o):
		U.label(b, "◆ " + Calc.fx_text(f), Rect2(18, y, 258, 46), 15, U.GOLD if o.rarity == "legendary" else Color("e0b0ff"), HORIZONTAL_ALIGNMENT_LEFT, true)
		y += 46


func take(i: int) -> void:
	var o: Dictionary = plans[slot][i]
	if o.is_empty():
		return
	G.run.hero.equip[slot] = o
	G.refresh()
	Snd.play("levelup", 1.2)
	main.flash(Color(1, 0.8, 0.3, 0.45))
	main.toast(Calc.item_name(o), DB.item_icon(o), DB.RARITY_COLOR[o.rarity])
	done.emit()
