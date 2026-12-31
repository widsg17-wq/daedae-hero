class_name U
extends RefCounted
## 화면 만들기 도우미. 좌표는 1280×720 기준.

const INK := Color("16131f")
const PANEL := Color("221e30")
const PANEL2 := Color("2d2840")
const LINE := Color("4a4366")
const TXT := Color("f3ead8")
const DIM := Color("9f97b5")
const GOLD := Color("ffc94a")
const RED := Color("ff6a5a")
const GREEN := Color("7dea8f")
const RAGE := Color("ff7a2a")
const MOVE := Color("6fc4ff")
const TREE := {"gen": ["+ 회복", GREEN], "spend": ["− 소모", RAGE], "move": ["» 기동", MOVE]}

static var tooltip: PanelContainer


static func box(bg: Color, line := LINE, w := 2, rad := 6, pad := 0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = line
	s.set_border_width_all(w)
	s.set_corner_radius_all(rad)
	s.set_content_margin_all(pad)
	return s


static func panel(p: Node, r: Rect2, bg := PANEL, line := LINE, w := 2, rad := 6) -> Panel:
	var n := Panel.new()
	n.position = r.position
	n.size = r.size
	n.add_theme_stylebox_override("panel", box(bg, line, w, rad))
	n.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(n)
	return n


static func label(p: Node, t: String, r: Rect2, size := 18, col := TXT, al := HORIZONTAL_ALIGNMENT_LEFT, wrap := false) -> Label:
	var n := Label.new()
	if wrap:
		n.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		n.clip_text = true
	n.text = t
	n.horizontal_alignment = al
	n.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	n.add_theme_font_size_override("font_size", size)
	n.add_theme_color_override("font_color", col)
	n.add_theme_color_override("font_outline_color", INK)
	n.add_theme_constant_override("outline_size", 5)
	n.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(n)
	n.position = r.position
	n.size = r.size
	return n


static func icon(p: Node, t: Texture2D, r: Rect2, mod := Color.WHITE) -> TextureRect:
	var n := TextureRect.new()
	n.texture = t
	n.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	n.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	n.position = r.position
	n.size = r.size
	n.modulate = mod
	n.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(n)
	return n


static func button(p: Node, t: String, r: Rect2, cb: Callable, col := PANEL2, size := 20) -> Button:
	var b := Button.new()
	b.text = t
	b.position = r.position
	b.size = r.size
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", size)
	b.add_theme_color_override("font_color", TXT)
	b.add_theme_color_override("font_hover_color", Color.WHITE)
	b.add_theme_color_override("font_disabled_color", Color("6b6480"))
	b.add_theme_stylebox_override("normal", box(col, col.lightened(0.25)))
	b.add_theme_stylebox_override("hover", box(col.lightened(0.14), GOLD))
	b.add_theme_stylebox_override("pressed", box(col.darkened(0.15), GOLD))
	b.add_theme_stylebox_override("disabled", box(col.darkened(0.35), col.darkened(0.1)))
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	b.mouse_entered.connect(func(): if not b.disabled: Snd.play("select", 1.4, 0.25))
	b.pressed.connect(func():
		Snd.play("select", 1.0, 0.7)
		hide_tip()
		cb.call())
	p.add_child(b)
	return b


static func clear(n: Node) -> void:
	for c in n.get_children():
		n.remove_child(c)
		c.queue_free()
	hide_tip()


static func bg(p: Node, tex: String, dark := 0.0) -> void:
	var r := ColorRect.new()
	r.color = INK
	r.size = Vector2(1280, 720)
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(r)
	if tex != "":
		var t := TextureRect.new()
		t.texture = DB.tex(tex)
		t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		t.size = Vector2(1280, 720)
		t.mouse_filter = Control.MOUSE_FILTER_IGNORE
		p.add_child(t)
	if dark > 0:
		var d := ColorRect.new()
		d.color = Color(0.06, 0.05, 0.1, dark)
		d.size = Vector2(1280, 720)
		d.mouse_filter = Control.MOUSE_FILTER_IGNORE
		p.add_child(d)


# ---------- 툴팁 ----------
static func tip(n: Control, fn: Callable) -> void:
	n.mouse_filter = Control.MOUSE_FILTER_STOP
	n.mouse_entered.connect(func(): show_tip(fn.call()))
	n.mouse_exited.connect(hide_tip)


static func show_tip(t: String) -> void:
	if tooltip == null or t == "":
		return
	var l: RichTextLabel = tooltip.get_child(0)
	l.text = t
	tooltip.size = Vector2.ZERO
	tooltip.visible = true


static func hide_tip() -> void:
	if tooltip != null:
		tooltip.visible = false


static func hex(c: Color) -> String:
	return "#" + c.to_html(false)


static func c(t: String, col: Color) -> String:
	return "[color=%s]%s[/color]" % [hex(col), t]


# ---------- 장비 ----------
static func item_tip(it: Dictionary, price := -1) -> String:
	var col: Color = DB.RARITY_COLOR[it.rarity]
	var d := Calc.item_def(it)
	var t := "[font_size=20]%s[/font_size]\n%s\n" % [c(Calc.item_name(it), col), c("%s · %s" % [DB.items.rarity[it.rarity].name, DB.items.slots[it.slot].name], DIM)]
	var o := Calc.item_opts(it)
	for k in o:
		t += Calc.opt_text(k, o[k]) + "\n"
	t += c("강화당 +%d%%" % roundi(Calc.forge_rate(it) * 100), DIM) + "\n"
	if d.has("wtype"):
		t += c("[%s] %s" % [DB.items.weapons[d.wtype].name, DB.items.weapons[d.wtype].desc], Color("bfe0ff")) + "\n"
	for f in Calc.item_fx(it):
		t += c("◆ " + Calc.fx_text(f, Calc.item_power(it)), GOLD if it.rarity == "legendary" else Color("e0b0ff")) + "\n"
	if price >= 0:
		t += c("금화 %d" % price, GOLD)
	return t.strip_edges()


static func item_cell(p: Node, it, r: Rect2, cb := Callable(), empty := "") -> Panel:
	var col: Color = DB.RARITY_COLOR[it.rarity] if it != null else LINE
	var n := panel(p, r, PANEL2 if it != null else PANEL, col, 3 if it != null else 2)
	if it == null:
		label(n, empty, Rect2(Vector2.ZERO, r.size), 14, Color("6b6480"), HORIZONTAL_ALIGNMENT_CENTER)
		return n
	icon(n, DB.item_icon(it), Rect2(Vector2(7, 7), r.size - Vector2(14, 14)))
	if int(it.plus) > 0:
		label(n, "+%d" % int(it.plus), Rect2(4, 0, 40, 22), 15, GOLD)
	tip(n, func(): return item_tip(it))
	if cb.is_valid():
		n.gui_input.connect(func(e: InputEvent):
			if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
				Snd.play("select")
				hide_tip()
				cb.call())
	return n


# ---------- 스킬 ----------
static func num(v: float) -> String:
	return str(int(v)) if absf(v - roundf(v)) < 0.05 else "%.1f" % v


static func skill_line(id: String) -> String:
	var d: Dictionary = DB.skills[id]
	var c0: Dictionary = G.compiled.get(id, {})
	var parts: Array = []
	if d.kind == "passive":
		return c("패시브", DIM)
	if Arts.CHANNEL.has(d.form) and d.cost > 0:
		parts.append(c((DB.res() + " −%s / %s초 · 누르는 동안") % [num(c0.get("cost", d.cost)), str(d.p.tick)], RAGE))
	elif Arts.CHANNEL.has(d.form):
		parts.append("누르는 동안")
	elif d.form == "spin":
		parts.append(c((DB.res() + " −%s / 0.25초") % num(c0.get("cost", d.cost)), RAGE))
	elif d.cost > 0:
		parts.append(c((DB.res() + " −%s") % num(c0.get("cost", d.cost)), RAGE))
	if d.gain > 0:
		parts.append(c((DB.res() + " +%s") % num(d.gain), GREEN))
	if d.cd > 0:
		parts.append("쿨 %s초" % num(c0.get("cd", d.cd) / G.st.cdspeed))
	if d.cast > 0:
		parts.append("시전 %s초" % ("%.2f" % (d.cast / c0.get("speed", G.st.speed))))
	return "  ".join(parts)


static func skill_tip(id: String) -> String:
	var d: Dictionary = DB.skills[id]
	var own: bool = G.run.hero.skills.has(id)
	var t := "[font_size=20]%s[/font_size]  %s\n%s\n" % [c(d.name, GOLD), c({"active": "직접 사용", "auto": "자동 시전", "passive": "패시브", "move": "기동기 · Space"}[d.kind], DIM), skill_line(id)]
	t += d.desc + "\n"
	if own and d.base > 0:
		t += "피해 %s\n" % c(str(roundi(G.compiled[id].dmg * G.st.dmg)), GOLD)
	t += c("레벨마다 " + d.levelUp, Color("bfe0ff")) + "\n"
	var tg: Array = G.compiled[id].tags if own else d.tags
	t += c(" ".join(tg.map(func(x): return "#" + x)), DIM)
	return t


static func branch_tip(b: String) -> String:
	var d: Dictionary = DB.branches[b]
	var t := "[font_size=18]%s[/font_size]\n%s" % [c(d.name, GOLD), d.desc]
	for x in d.fx:
		var s: String = x.get("s", "")
		if s == "" and x.has("status"):
			s = x.status[0]
		if s != "" and DB.STATUS.has(s):
			t += "\n" + c("%s: %s" % [DB.STATUS[s].name, DB.STATUS_DESC[s]], DB.STATUS[s].color)
	if d.tags.size() > 0:
		t += "\n" + c(" ".join(d.tags.map(func(x): return "#" + x)), DIM)
	return t


static func branch_color(b: String) -> Color:
	var names := {}
	for s in DB.STATUS:
		names[DB.STATUS[s].name] = DB.STATUS[s].color
	for t in DB.branches[b].tags:
		if names.has(t):
			return names[t]
		if t == "자원회복":
			return GREEN
		if t == "과충전":
			return RAGE
		if t == "투사체":
			return Color("cfe6ff")
	return GOLD


static func traits(p: Node, pos: Vector2) -> void:
	var x := 0.0
	for t in G.legacy.traits:
		var d: Dictionary = DB.TRAITS[t]
		var n := panel(p, Rect2(pos + Vector2(x, 0), Vector2(34, 34)), PANEL, GREEN if d.good else RED, 2)
		icon(n, DB.tex("icons/icon_trait_" + t), Rect2(4, 4, 26, 26))
		var lv := int(G.legacy.traits[t])
		if lv > 1:
			label(n, str(lv), Rect2(20, 14, 14, 20), 14, GOLD)
		tip(n, func(): return "%s%s\n%s" % [c(d.name, GREEN if d.good else RED), " ×%d" % lv if lv > 1 else "", d.desc])
		x += 40.0
