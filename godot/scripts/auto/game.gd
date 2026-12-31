extends Node
## 저장되는 상태: legacy(가문, 세대를 넘어 이어짐)와 run(이번 용사).

const SAVE := "user://save.json"
const OPT := "user://options.json"
const VERSION := 1

var legacy := {}
var run := {}
var opt := {"bgm": 0.6, "sfx": 0.8, "shake": true, "count": true}
var st := {}            # 지금 능력치 (Calc.stats)
var compiled := {}      # 스킬 id -> 최종 수치

signal changed


func _enter_tree() -> void:
	var o = _read(OPT)
	if o is Dictionary:
		opt.merge(o, true)


func _read(path: String) -> Variant:
	if not FileAccess.file_exists(path):
		return null
	return JSON.parse_string(FileAccess.get_file_as_string(path))


func save_opt() -> void:
	FileAccess.open(OPT, FileAccess.WRITE).store_string(JSON.stringify(opt))


func save() -> void:
	if has_meta("nosave"):
		return
	var f := FileAccess.open(SAVE, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify({"v": VERSION, "legacy": legacy, "run": run}))


func has_save() -> bool:
	var d = _read(SAVE)
	return d is Dictionary and int(d.get("v", 0)) == VERSION


func load_save() -> void:
	var d: Dictionary = _read(SAVE)
	legacy = d.legacy
	run = d.run
	if not run.is_empty():
		refresh()


func new_family(cls: String) -> void:
	legacy = {"cls": cls, "gen": 0, "souls": 0, "soul_lv": {}, "vault": [], "traits": {}, "skill_keep": {}, "stat_keep": {"str": 0, "dex": 0, "int": 0},
		"gold_keep": 0, "xp_keep": 0, "child": ["m", "f"].pick_random(), "graves": [], "wins": 0, "best": "", "won_last": false}
	run = {}


const NAMES := {"m": ["철수", "민준", "대호", "건우", "무영", "태산", "바우"], "f": ["영희", "서연", "은하", "가온", "단비", "여름", "솔"]}

func new_run(carry: Array = []) -> void:
	legacy.gen = int(legacy.gen) + 1
	var cl: Dictionary = DB.cls()
	var b: Dictionary = cl.start
	var add := Calc.soul_value(legacy, "statAll")
	var g: String = legacy.child
	legacy.child = ["m", "f"].pick_random()
	var h := {"name": NAMES[g].pick_random(), "gender": g, "level": 1, "xp": 0.0, "pts": 0,
		"str": b.str + add + legacy.stat_keep.str, "dex": b.dex + add + legacy.stat_keep.dex, "int": b.int + add + legacy.stat_keep.int,
		"skills": {}, "act": ["", ""], "auto": [], "move": "", "equip": {}, "hand": "weapon", "hp": 1.0, "rage": cl.start_res, "gold": 15 + int(legacy.gold_keep)}
	h.base = {"str": h.str, "dex": h.dex, "int": h.int}
	for s in DB.SLOTS:
		h.equip[s] = null
	run = {"hero": h, "map": Calc.gen_map(1), "cleared": 0, "kills": 0, "souls": 0, "carry": [], "loot": [], "ups": 0, "dmg": 0.0, "maxhp": 0.0, "seen": [], "time": 0.0}
	legacy.gold_keep = 0
	for it in carry:
		legacy.vault.erase(it)
		run.carry.append(it.uid)
		equip(it, "", true)
	learn(cl.first)
	refresh()
	h.hp = st.hpmax
	if legacy.xp_keep > 0:
		add_xp(legacy.xp_keep)
		legacy.xp_keep = 0
	save()


func refresh() -> void:
	st = Calc.stats(run, legacy)
	run.hero.hp = minf(run.hero.hp, st.hpmax)
	compiled = {}
	for id in run.hero.skills:
		compiled[id] = Calc.compile(id, run, st)
	changed.emit()


# ---------- 성장 ----------
func add_xp(v: float) -> int:
	var h: Dictionary = run.hero
	h.xp += v
	var n := 0
	while h.xp >= Calc.xp_need(int(h.level)):
		h.xp -= Calc.xp_need(int(h.level))
		h.level = int(h.level) + 1
		h[DB.cls().main] += 1
		h.pts = int(h.pts) + int(DB.balance.points_per_level)
		run.ups = int(run.ups) + 1
		n += 1
	if n > 0:
		refresh()
	return n


## 스킬을 배우거나 레벨을 올린다. 가지를 고를 차례면 true
func learn(id: String) -> bool:
	var h: Dictionary = run.hero
	if h.skills.has(id):
		h.skills[id].lv = int(h.skills[id].lv) + 1
	else:
		var keep = legacy.skill_keep.get(id)
		h.skills[id] = {"lv": int(keep.lv), "br": keep.br.duplicate()} if keep != null else {"lv": 1, "br": []}
		auto_slot(id)
	refresh()
	return int(h.skills[id].lv) % int(DB.balance.branch_every) == 0 and not Calc.branch_choices(id, run).is_empty()


func auto_slot(id: String) -> void:
	var h: Dictionary = run.hero
	match DB.skills[id].kind:
		"active":
			if h.act[0] == "" and DB.skills[id].role == "gen":
				h.act[0] = id
			elif h.act[1] == "":
				h.act[1] = id
		"move":
			if h.get("move", "") == "":
				h.move = id
		"auto":
			if h.auto.size() < int(DB.balance.auto_slots):
				h.auto.append(id)


func add_branch(id: String, b: String) -> void:
	run.hero.skills[id].br.append(b)
	refresh()


# ---------- 장비 ----------
func slot_for(it: Dictionary) -> String:
	if it.slot == "weapon":
		var e: Dictionary = run.hero.equip
		if e.weapon == null:
			return "weapon"
		if e.weapon2 == null:
			return "weapon2"
		return run.hero.hand
	return it.slot


func equip(it: Dictionary, slot := "", quiet := false) -> void:
	if slot == "":
		slot = slot_for(it)
	var old = run.hero.equip[slot]
	if old != null and run.carry.has(old.uid):
		legacy.vault.append(old)
		run.carry.erase(old.uid)
	run.hero.equip[slot] = it
	if not quiet:
		refresh()


func swap_weapon() -> bool:
	var h: Dictionary = run.hero
	var o := "weapon2" if h.hand == "weapon" else "weapon"
	if h.equip[o] == null:
		return false
	h.hand = o
	refresh()
	return true


func worn_ids() -> Array:
	var out: Array = []
	for s in run.hero.equip:
		if run.hero.equip[s] != null:
			out.append(run.hero.equip[s].base)
	return out


func roll_item(rarity := "", slot := "", min_rarity := "") -> Dictionary:
	var f := mini(int(run.map.floor), 4)
	if min_rarity != "":
		rarity = Calc.roll_rarity("weight", f)
		if Calc.rarity_rank(rarity) < Calc.rarity_rank(min_rarity):
			rarity = min_rarity
	return Calc.gen_item(f, rarity, slot, worn_ids())


func gold(v: float) -> int:
	var n := roundi(v * (st.gold if v > 0 else 1.0))
	run.hero.gold = maxi(0, int(run.hero.gold) + n)
	return n


func add_trait(good: bool) -> String:
	var c: Array = DB.TRAITS.keys().filter(func(t): return DB.TRAITS[t].good == good and int(legacy.traits.get(t, 0)) < 3)
	if c.is_empty():
		return ""
	var t: String = c.pick_random()
	legacy.traits[t] = int(legacy.traits.get(t, 0)) + 1
	refresh()
	return t


# ---------- 계승 ----------
## 용사의 여정이 끝났을 때. 고를 것이 있으면 pick에 담아 돌려준다
func finish(won: bool) -> Dictionary:
	var h: Dictionary = run.hero
	var out := {"won": won, "souls": int(run.souls), "items": [], "item_n": 1, "skills": [], "extra": null, "lost": [], "back": []}
	legacy.souls = int(legacy.souls) + int(run.souls)
	legacy.won_last = won
	if won:
		legacy.wins = int(legacy.wins) + 1
		legacy.king = {"name": h.name, "gen": legacy.gen, "gender": h.gender}
	else:
		legacy.graves.append({"name": h.name, "gen": legacy.gen, "level": h.level, "floor": run.map.floor, "gender": h.gender})
	var k := Calc.soul_value(legacy, "statKeep")
	for s in ["str", "dex", "int"]:
		legacy.stat_keep[s] = floorf((h[s] - h.base[s]) * k) + floorf(legacy.stat_keep[s] * 0.5)
	legacy.gold_keep = int(h.gold * Calc.soul_value(legacy, "goldKeep"))
	legacy.xp_keep = _total_xp() * Calc.soul_value(legacy, "xpKeep")
	# 들고 간 가보: 확률로 잃는다
	var mine: Array = []
	for s in h.equip:
		var it = h.equip[s]
		if it == null:
			continue
		if run.carry.has(it.uid):
			if not won and randf() < maxf(0.05, 0.4 - Calc.soul_value(legacy, "heirloomSafe")):
				out.lost.append(it)
			else:
				out.back.append(it)
				legacy.vault.append(it)
		else:
			mine.append(it)
	mine.shuffle()
	if won:
		out.items = mine
	else:
		out.items = mine.slice(0, maxi(1, int(Calc.soul_value(legacy, "heirChoice"))))
		if mine.size() > out.items.size() and randf() < Calc.soul_value(legacy, "extraHeir"):
			out.extra = mine[out.items.size()]
			legacy.vault.append(out.extra)
	# 스킬 보존
	var ids: Array = h.skills.keys().filter(func(i): return int(h.skills[i].lv) >= 2)
	ids.shuffle()
	legacy.skill_keep = {}
	if won:
		out.skills = ids
	elif randf() < Calc.soul_value(legacy, "skillKeep"):
		out.skills = ids.slice(0, maxi(1, int(Calc.soul_value(legacy, "skillChoice"))))
	var best := "%d층 %d번째 방" % [int(run.map.floor), int(run.map.col) + 1]
	if won:
		best = "마왕 토벌"
	legacy.last = best
	out.hero = h
	out.kills = run.kills
	out.where = best
	run = {}
	save()
	return out


func keep_skill(id: String, h: Dictionary) -> void:
	legacy.skill_keep[id] = {"lv": int(h.skills[id].lv), "br": h.skills[id].br.duplicate()}


func _total_xp() -> float:
	var t: float = run.hero.xp
	for l in range(1, int(run.hero.level)):
		t += Calc.xp_need(l)
	return t
