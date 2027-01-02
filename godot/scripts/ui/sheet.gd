extends Control
## 캐릭터 창: 장비 / 스킬 트리 / 설정. 전투 중에도 열 수 있다(멈춤).

signal done
signal quit_title
var tab := "skill"
var sel := ""
var body: Control
var in_battle := false


func _ready() -> void:
	size = Vector2(1280, 720)
	var d := ColorRect.new()
	d.color = Color(0.05, 0.04, 0.09, 0.95)
	d.size = size
	add_child(d)
	body = Control.new()
	add_child(body)
	if sel == "":
		sel = G.run.hero.act[0]
	_show()


func _input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo:
		var want: String = {KEY_K: "skill", KEY_TAB: "skill", KEY_I: "gear", KEY_ESCAPE: "opt"}.get(e.physical_keycode, "")
		if want == "":
			return
		get_viewport().set_input_as_handled()
		if want == tab or e.physical_keycode == KEY_ESCAPE:
			done.emit()
		else:
			tab = want
			_show()


func _show() -> void:
	U.clear(body)
	var x := 40.0
	for t in [["skill", "스킬"], ["gear", "장비"], ["opt", "설정"]]:
		var k: String = t[0]
		U.button(body, t[1], Rect2(x, 18, 130, 42), func():
			tab = k
			_show(), Color("8a5a2a") if tab == k else U.PANEL2, 19)
		x += 140
	U.button(body, "✕", Rect2(1190, 18, 50, 42), func(): done.emit())
	match tab:
		"skill": _skills()
		"gear": _gear()
		"opt": _opts()


# ---------- 스킬 트리 ----------
func _pos(id: String) -> Vector2:
	var d: Dictionary = DB.skills[id]
	# 회복 나무는 왼쪽(4칸), 소모 나무는 오른쪽(6칸)
	if d.tree == "gen":
		return Vector2(66 + d.x / 310.0 * 84, 152 + d.y / 120.0 * 94)
	if d.tree == "move":
		var i := int((d.y - 600) / 120.0)
		return Vector2(86 + (i % 3) * 106, 578 + (i / 3) * 74)
	return Vector2(412 + (d.x - 1040) / 310.0 * 88, 168 + d.y / 120.0 * 108)


func _skills() -> void:
	for t in [[DB.res() + " 회복", U.GREEN, Rect2(24, 72, 336, 430), "+"], ["기동 · Space", U.MOVE, Rect2(24, 510, 336, 194), "»"], [DB.res() + " 소모", U.RAGE, Rect2(366, 72, 532, 632), "−"]]:
		U.panel(body, t[2], U.PANEL, t[1].darkened(0.3), 3)
		U.panel(body, Rect2(t[2].position, Vector2(t[2].size.x, 40)), Color(t[1], 0.2), t[1].darkened(0.3), 3)
		U.label(body, "%s  %s" % [t[3], t[0]], Rect2(t[2].position, Vector2(t[2].size.x, 40)), 20, t[1], HORIZONTAL_ALIGNMENT_CENTER)
	var h: Dictionary = G.run.hero
	for s in DB.cls_skills():
		for r in s.req:
			var ok: bool = int(h.skills.get(r, {"lv": 0}).lv) >= int(s.req[r])
			var a := _pos(r) + Vector2(24, 0)
			var z := _pos(s.id) - Vector2(24, 0)
			var mx := a.x + 10.0
			var ln := Line2D.new()
			ln.points = PackedVector2Array([a, Vector2(mx, a.y), Vector2(mx, z.y), z])
			ln.width = 3
			ln.default_color = U.GOLD if ok else U.LINE
			body.add_child(ln)
			U.label(body, str(int(s.req[r])), Rect2(z - Vector2(17, 17), Vector2(16, 16)), 12, U.GOLD if ok else U.DIM, HORIZONTAL_ALIGNMENT_CENTER)
	for s in DB.cls_skills():
		var id: String = s.id
		var own: bool = h.skills.has(id)
		var can := Calc.available(id, G.run)
		var p := _pos(id)
		var on: bool = h.act.has(id) or h.auto.has(id) or h.get("move", "") == id
		var col := U.GOLD if sel == id else U.RAGE if on else Color("cbb98a") if own else U.LINE
		var n := U.panel(body, Rect2(p - Vector2(23, 23), Vector2(46, 46)), U.PANEL2, col, 4 if sel == id else 3, 26 if s.kind == "passive" else 8)
		U.icon(n, DB.skill_icon(id), Rect2(4, 4, 38, 38), Color.WHITE if own else Color(0.55, 0.5, 0.65) if can else Color(0.2, 0.18, 0.26))
		if not own and not can:
			U.icon(n, DB.tex("icons/icon_lock"), Rect2(14, 14, 18, 18))
		if own:
			U.label(n, str(int(h.skills[id].lv)), Rect2(2, -4, 40, 20), 15, U.GOLD)
		U.label(body, s.name, Rect2(p + Vector2(-60, 21), Vector2(120, 16)), 11, U.TXT if own else U.DIM, HORIZONTAL_ALIGNMENT_CENTER)
		# 가지: 가진 것은 색, 아직은 어둡게
		var bn: int = s.branches.size()
		for i in bn:
			var b: Dictionary = s.branches[i]
			var has: bool = own and h.skills[id].br.has(b.id)
			U.panel(body, Rect2(p + Vector2(-bn * 4.0 + i * 8.0, 38), Vector2(6, 6)), U.branch_color(b.id) if has else U.INK, U.branch_color(b.id) if has else U.LINE, 1, 3)
		U.tip(n, func(): return U.skill_tip(id))
		n.gui_input.connect(func(e: InputEvent):
			if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
				sel = id
				Snd.play("select")
				_show())
	_detail()


func _detail() -> void:
	U.panel(body, Rect2(906, 72, 344, 632), U.PANEL)
	var d: Dictionary = DB.skills[sel]
	var h: Dictionary = G.run.hero
	var own: bool = h.skills.has(sel)
	U.icon(body, DB.skill_icon(sel), Rect2(922, 86, 64, 64))
	U.label(body, d.name, Rect2(998, 84, 240, 34), 23, U.GOLD)
	U.label(body, ("Lv %d" % int(h.skills[sel].lv)) if own else "", Rect2(998, 116, 100, 28), 18, U.GREEN)
	var rt := RichTextLabel.new()
	rt.bbcode_enabled = true
	rt.position = Vector2(922, 158)
	rt.size = Vector2(312, 140)
	rt.add_theme_font_size_override("normal_font_size", 16)
	rt.text = U.skill_line(sel) + "\n" + d.desc + ("\n피해 " + U.c(str(roundi(G.compiled[sel].dmg * G.st.dmg)), U.GOLD) if own and d.base > 0 else "")
	body.add_child(rt)
	var y := 290.0
	# 하위 가지는 부모 바로 아래에
	var order: Array = []
	for b in d.branches:
		if b.parent == "":
			order.append(b)
			order.append_array(d.branches.filter(func(x): return x.parent == b.id))
	for b in order:
		var has: bool = own and h.skills[sel].br.has(b.id)
		var col := U.branch_color(b.id)
		var ind := 22.0 if b.parent != "" else 0.0
		var n := U.panel(body, Rect2(922 + ind, y, 312 - ind, 40), Color(col, 0.22) if has else U.INK, col if has else U.LINE, 2)
		if ind > 0:
			U.label(body, "└", Rect2(922, y, 22, 36), 18, U.DIM, HORIZONTAL_ALIGNMENT_CENTER)
		U.label(n, b.name, Rect2(12, 0, 280, 40), 17, Color.WHITE if has else U.DIM)
		var bid: String = b.id
		U.tip(n, func(): return U.branch_tip(bid))
		y += 46
	if not own:
		return
	# 기동기, 그리고 이동 태그가 있는 공격 스킬은 Space에 둘 수 있다
	var mob: bool = d.kind == "move" or (d.kind == "active" and d.tags.has("이동"))
	if mob:
		U.button(body, "Space", Rect2(922, 588 if d.kind == "active" else 640, 310, 48), func():
			h.move = sel
			_show(), Color("2a5a8a") if h.get("move", "") == sel else U.PANEL2, 18)
	if d.kind == "active":
		for i in 2:
			var ii := i
			U.button(body, ["좌클릭", "우클릭"][i], Rect2(922 + i * 160, 640, 150, 48), func():
				var a: Array = h.act
				var j := a.find(sel)
				if j == ii:
					return
				if j >= 0:
					a[j] = a[ii]
				a[ii] = sel
				_show(), Color("8a5a2a") if h.act[i] == sel else U.PANEL2, 18)
	elif d.kind == "auto":
		var on: bool = h.auto.has(sel)
		var b2 := U.button(body, "자동 시전 해제" if on else "자동 시전 등록 (%d/%d)" % [h.auto.size(), int(DB.balance.auto_slots)], Rect2(922, 640, 310, 48), func():
			if on:
				h.auto.erase(sel)
			else:
				h.auto.append(sel)
			_show(), Color("8a5a2a") if on else U.PANEL2, 18)
		b2.disabled = not on and h.auto.size() >= int(DB.balance.auto_slots)


# ---------- 장비 ----------
func _gear() -> void:
	gear_doll(body, Vector2(60, 90))
	var s: Dictionary = G.st
	U.panel(body, Rect2(700, 90, 540, 600), U.PANEL)
	var rows := [["str", "힘", "%d" % s.str], ["dex", "민첩", "%d" % s.dex], ["int", "지능", "%d" % s.int], ["hp", "최대 HP", "%d" % s.hpmax], ["atk", "공격력", "+%d" % s.atk],
		["dmgPct", "피해 배율", "×%.2f" % s.dmg], ["def", "방어력", "%d" % s.def], ["dmgRed", "받는 피해", "×%.2f" % s.taken], ["evade", "회피", "%.1f%%" % (s.evade * 100)],
		["castRed", "시전 속도", "×%.2f" % s.speed], ["cdr", "쿨다운 회복", "×%.2f" % s.cdspeed], ["moveSpd", "이동 속도", "%d" % s.movespd],
		["crit", "치명타 확률", "%.0f%%" % (s.crit * 100)], ["critDmg", "치명타 피해", "+%.0f%%" % (s.critdmg * 100)]]
	if s.offstat > 0.0:
		rows.append(["offstat", "부스탯 반영", "%.0f%%" % (s.offstat * 100)])
	if s.res_regen > 0.0:
		rows.append(["cdr", DB.res() + " 회복", "%.1f/초" % s.res_regen])
	elif DB.cls().has("dodge"):
		rows.append(["evade", "피할 때 " + DB.res(), "+%d" % (DB.cls().dodge + s.dodge_gain)])
	for i in rows.size():
		var x := 724.0 + (i % 2) * 260
		var y := 104.0 + (i / 2) * 46
		U.icon(body, DB.tex("icons/icon_stat_" + rows[i][0]), Rect2(x, y, 40, 40))
		U.label(body, rows[i][1], Rect2(x + 48, y, 110, 40), 16, U.DIM)
		U.label(body, rows[i][2], Rect2(x + 130, y, 100, 40), 20, U.TXT, HORIZONTAL_ALIGNMENT_RIGHT)
	var y2 := 484.0
	for e in s.fx:
		if y2 > 660:
			break
		U.label(body, "◆ " + Calc.fx_text(e[0], e[1]), Rect2(724, y2, 500, 26), 16, U.GOLD)
		y2 += 27


static func gear_doll(p: Node, o: Vector2, cb := Callable()) -> void:
	U.panel(p, Rect2(o, Vector2(600, 600)), U.PANEL)
	U.icon(p, DB.hero_tex(G.run.hero.gender), Rect2(o + Vector2(190, 190), Vector2(220, 220)))
	var at := {"helmet": Vector2(255, 30), "amulet": Vector2(420, 60), "weapon": Vector2(50, 170), "weapon2": Vector2(50, 290), "chest": Vector2(460, 180), "gloves": Vector2(460, 300), "ring": Vector2(90, 420), "legs": Vector2(255, 470), "boots": Vector2(420, 430)}
	for s in at:
		var it = G.run.hero.equip[s]
		var r := Rect2(o + at[s], Vector2(90, 90))
		var sl: String = s
		U.item_cell(p, it, r, (func(): cb.call(sl)) if cb.is_valid() else Callable(), DB.SLOT_NAME[s])
		if s == G.run.hero.hand and it != null:
			U.label(p, "사용 중", Rect2(r.position + Vector2(0, 88), Vector2(90, 22)), 14, U.RAGE, HORIZONTAL_ALIGNMENT_CENTER)
		elif s in ["weapon", "weapon2"] and it != null:
			U.label(p, "Q", Rect2(r.position + Vector2(0, 88), Vector2(90, 22)), 14, U.DIM, HORIZONTAL_ALIGNMENT_CENTER)


func _opts() -> void:
	opts(body, Vector2(390, 150))
	U.button(body, "타이틀로", Rect2(540, 560, 200, 52), func(): quit_title.emit(), Color("7a3a3a"))
	if in_battle:
		U.label(body, "이 방은 처음부터 다시 시작", Rect2(440, 614, 400, 28), 15, U.DIM, HORIZONTAL_ALIGNMENT_CENTER)


static func opts(p: Node, o: Vector2) -> void:
	U.panel(p, Rect2(o, Vector2(500, 360)), U.PANEL)
	var y := 30.0
	for k in [["bgm", "배경음"], ["sfx", "효과음"]]:
		U.label(p, k[1], Rect2(o + Vector2(40, y), Vector2(120, 40)), 20)
		var s := HSlider.new()
		s.max_value = 1.0
		s.step = 0.05
		s.value = G.opt[k[0]]
		s.position = o + Vector2(170, y + 8)
		s.size = Vector2(280, 24)
		var kk: String = k[0]
		s.value_changed.connect(func(v):
			G.opt[kk] = v
			Snd.apply_volume()
			G.save_opt())
		p.add_child(s)
		y += 66
	for k in [["shake", "화면 흔들림"], ["count", "레벨업 뒤 카운트다운"]]:
		var c := CheckButton.new()
		c.text = k[1]
		c.button_pressed = G.opt[k[0]]
		c.position = o + Vector2(34, y)
		c.size = Vector2(420, 44)
		c.focus_mode = Control.FOCUS_NONE
		c.add_theme_font_size_override("font_size", 20)
		var kk2: String = k[0]
		c.toggled.connect(func(v):
			G.opt[kk2] = v
			G.save_opt())
		p.add_child(c)
		y += 60
