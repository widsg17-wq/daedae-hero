extends Control
## 레벨업: 능력치 2점 → 스킬 카드 → (짝수 레벨이면) 가지 고르기. 남은 레벨업만큼 반복.

signal done
var phase := "stat"
var picks := {"str": 0, "dex": 0, "int": 0}
var cards: Array = []
var branch_for := ""
var only_branch := false
var body: Control


func _ready() -> void:
	size = Vector2(1280, 720)
	var d := ColorRect.new()
	d.color = Color(0.05, 0.04, 0.09, 0.78)
	d.size = size
	add_child(d)
	body = Control.new()
	add_child(body)
	Snd.play("levelup")
	if only_branch:
		phase = "branch"
	elif int(G.run.hero.pts) <= 0:
		phase = "skill"
	_show()


func left() -> int:
	return mini(int(G.run.hero.pts), int(DB.balance.points_per_level)) - picks.str - picks.dex - picks.int


func _show() -> void:
	U.clear(body)
	match phase:
		"stat": _stat()
		"skill", "move": _skill()
		"branch": _branch()


func _preview(add: Dictionary) -> Dictionary:
	var r: Dictionary = G.run.duplicate(true)
	for k in add:
		r.hero[k] += add[k]
	return Calc.stats(r, G.legacy)


func _stat() -> void:
	var h: Dictionary = G.run.hero
	var tot := mini(int(h.pts), int(DB.balance.points_per_level))
	U.label(body, "Lv %d" % (int(h.level) - int(G.run.ups) + 1), Rect2(0, 90, 1280, 50), 38, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	for i in tot:
		U.panel(body, Rect2(640 - tot * 18 + i * 36, 152, 24, 24), U.GOLD if i < left() else U.PANEL, U.GOLD, 2, 12)
	var now := G.st
	var nx := _preview(picks)
	var rows := {
		"str": ["힘", Color("ff8a6a"), [["최대 HP", now.hpmax, nx.hpmax, "%d"]]],
		"dex": ["민첩", Color("7dea8f"), [["시전 속도", now.speed, nx.speed, "×%.2f"], ["회피", now.evade * 100, nx.evade * 100, "%.1f%%"]]],
		"int": ["지능", Color("7db8ff"), [["쿨다운 회복", now.cdspeed, nx.cdspeed, "×%.2f"], ["상태이상 피해", now.status_dmg, nx.status_dmg, "×%.2f"]]],
	}
	var mn: String = DB.cls().main
	rows[mn][2].push_front(["스킬 피해", now[mn] + now.atk, nx[mn] + nx.atk, "%d"])
	if now.res_regen > 0.0:
		rows.int[2].append([DB.res() + " 회복 /초", now.res_regen, nx.res_regen, "%.1f"])
	var x := 200.0
	for k in rows:
		var d: Array = rows[k]
		U.panel(body, Rect2(x, 200, 280, 330), U.PANEL, d[1] if picks[k] > 0 else U.LINE, 3)
		U.icon(body, DB.tex("icons/icon_stat_" + k), Rect2(x + 100, 212, 80, 80))
		U.label(body, "%s%s  %d" % ["★ " if k == mn else "", d[0], h[k] + picks[k]], Rect2(x, 292, 280, 40), 26, d[1], HORIZONTAL_ALIGNMENT_CENTER)
		var y := 340.0
		for l in d[2]:
			var up: bool = l[2] > l[1] + 0.0001
			U.label(body, l[0], Rect2(x + 20, y, 130, 28), 16, U.DIM)
			U.label(body, l[3] % l[2] + (" ▲" if up else ""), Rect2(x + 130, y, 130, 28), 17, U.GREEN if up else U.TXT, HORIZONTAL_ALIGNMENT_RIGHT)
			y += 30
		var kk: String = k
		var m := U.button(body, "−", Rect2(x + 30, 470, 90, 46), func(): _pick(kk, -1), U.PANEL2, 26)
		m.disabled = picks[k] <= 0
		var p := U.button(body, "+", Rect2(x + 160, 470, 90, 46), func(): _pick(kk, 1), U.PANEL2, 26)
		p.disabled = left() <= 0
		x += 300
	var ok := U.button(body, "확인", Rect2(540, 570, 200, 56), _stat_ok, Color("8a5a2a"), 24)
	ok.disabled = left() > 0


func _pick(k: String, v: int) -> void:
	picks[k] += v
	_show()


func _stat_ok() -> void:
	var h: Dictionary = G.run.hero
	var before: float = G.st.hpmax
	for k in picks:
		h[k] += picks[k]
		h.pts = int(h.pts) - picks[k]
		picks[k] = 0
	G.refresh()
	h.hp += maxf(0, G.st.hpmax - before)
	phase = "skill"
	cards = []
	_show()


func _skill() -> void:
	if cards.is_empty():
		cards = Calc.skill_cards(G.run, G.legacy) if phase == "skill" else DB.cls_skills().filter(func(q): return q.kind == "move").map(func(q): return q.id)
	if phase == "move" and cards.size() > 3:
		cards.shuffle()
		cards = cards.slice(0, 3)
	if phase == "move":
		U.label(body, "Space", Rect2(540, 64, 200, 46), 26, U.MOVE, HORIZONTAL_ALIGNMENT_CENTER)
	var n := cards.size()
	var x := 640.0 - (n * 320 - 20) / 2.0
	for id in cards:
		var d: Dictionary = DB.skills[id]
		var own: bool = G.run.hero.skills.has(id)
		var keep = G.legacy.skill_keep.get(id)
		var lv := int(G.run.hero.skills[id].lv) if own else 0
		var ii: String = id
		var b := U.button(body, "", Rect2(x, 130, 300, 420), func(): _take(ii), U.PANEL)
		var tc: Color = U.TREE[d.tree][1]
		b.add_theme_stylebox_override("normal", U.box(U.PANEL, tc.darkened(0.2), 3))
		U.label(b, U.TREE[d.tree][0], Rect2(12, 8, 90, 26), 16, tc)
		U.icon(b, DB.skill_icon(id), Rect2(100, 22, 100, 100))
		U.label(b, d.name, Rect2(0, 126, 300, 40), 25, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
		if own:
			U.label(b, "Lv %d ▶ %d" % [lv, lv + 1], Rect2(0, 164, 300, 28), 19, U.GREEN, HORIZONTAL_ALIGNMENT_CENTER)
		elif keep != null:
			U.label(b, "♛ 가문 비전 Lv %d" % int(keep.lv), Rect2(0, 164, 300, 28), 19, Color("ffb02e"), HORIZONTAL_ALIGNMENT_CENTER)
		else:
			U.label(b, "새 스킬", Rect2(0, 164, 300, 28), 19, Color("7db8ff"), HORIZONTAL_ALIGNMENT_CENTER)
		var rt := RichTextLabel.new()
		rt.bbcode_enabled = true
		rt.fit_content = true
		rt.mouse_filter = MOUSE_FILTER_IGNORE
		rt.position = Vector2(8, 200)
		rt.size = Vector2(284, 160)
		rt.add_theme_font_size_override("normal_font_size", 16)
		rt.text = "[center]%s\n\n%s[/center]" % [U.skill_line(id), d.levelUp if own else d.desc]
		b.add_child(rt)
		if own and (lv + 1) % int(DB.balance.branch_every) == 0 and not Calc.branch_choices(id, G.run).is_empty():
			U.label(b, "＋ 가지", Rect2(0, 376, 300, 32), 20, U.RAGE, HORIZONTAL_ALIGNMENT_CENTER)
		else:
			U.label(b, "#" + " #".join(d.tags), Rect2(0, 380, 300, 28), 14, U.DIM, HORIZONTAL_ALIGNMENT_CENTER)
		x += 320


func _take(id: String) -> void:
	var was_move := phase == "move"
	if G.learn(id):
		branch_for = id
		phase = "branch"
		_show()
	elif was_move:
		_next()
	else:
		_to_move()


## 첫 공격 스킬을 고른 다음에는 기동기를 하나 고른다
func _to_move() -> void:
	if not only_branch and G.run.hero.get("move", "") == "":
		phase = "move"
		cards = []
		Snd.play("levelup", 1.2)
		_show()
	else:
		_next()


func _branch() -> void:
	var c := Calc.branch_choices(branch_for, G.run)
	c.shuffle()
	c = c.slice(0, 3)
	if c.is_empty():
		_to_move()
		return
	U.icon(body, DB.skill_icon(branch_for), Rect2(590, 60, 100, 100))
	U.label(body, DB.skills[branch_for].name, Rect2(0, 160, 1280, 40), 26, U.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	var x := 640.0 - (c.size() * 320 - 20) / 2.0
	for bid in c:
		var d: Dictionary = DB.branches[bid]
		var col := U.branch_color(bid)
		var ii: String = bid
		body.draw.connect(func(): pass)
		var ln := Line2D.new()
		ln.points = PackedVector2Array([Vector2(640, 204), Vector2(x + 150, 250)])
		ln.width = 4
		ln.default_color = col
		body.add_child(ln)
		var b := U.button(body, "", Rect2(x, 250, 300, 260), func():
			G.add_branch(branch_for, ii)
			Snd.play("levelup", 1.3, 0.6)
			_to_move(), U.PANEL)
		b.add_theme_stylebox_override("normal", U.box(U.PANEL, col, 3))
		U.label(b, d.name, Rect2(0, 18, 300, 40), 24, col.lerp(Color.WHITE, 0.25), HORIZONTAL_ALIGNMENT_CENTER)
		U.label(b, d.desc, Rect2(22, 66, 256, 130), 18, U.TXT, HORIZONTAL_ALIGNMENT_CENTER, true)
		U.label(b, "#" + " #".join(d.tags), Rect2(0, 214, 300, 28), 15, U.DIM, HORIZONTAL_ALIGNMENT_CENTER)
		U.tip(b, func(): return U.branch_tip(ii))
		x += 320


func _next() -> void:
	if only_branch:
		done.emit()
		return
	G.run.ups = int(G.run.ups) - 1
	cards = []
	if int(G.run.ups) <= 0:
		G.run.ups = 0
		done.emit()
		return
	phase = "stat" if int(G.run.hero.pts) > 0 else "skill"
	Snd.play("levelup")
	_show()
