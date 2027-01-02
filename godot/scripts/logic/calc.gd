class_name Calc
extends RefCounted
## 게임 규칙·수치 계산. 화면과 무관한 순수 함수만 둔다.

const STAT_NAME := {"str": "힘", "dex": "민첩", "int": "지능"}
const SPEC_PCT := ["evade", "cdr", "castRed", "dmgPct", "dmgRed", "moveSpd", "crit", "critDmg", "offstat"]


# ---------- 경험치 ----------
static func xp_need(lv: int) -> int:
	var x: Dictionary = DB.balance.xp
	var n := lv - 1
	return int(x.base + x.lin * n + x.quad * n * n)


# ---------- 장비 ----------
static func item_def(it: Dictionary) -> Dictionary:
	return DB.named[it.base] if DB.named.has(it.base) else DB.bases[it.base]


static func item_name(it: Dictionary) -> String:
	return ("+%d " % int(it.plus) if int(it.plus) > 0 else "") + ("각인된 " if it.has("mark") else "") + str(item_def(it).name)


static func roll_rarity(kind := "weight", floor_n := 1) -> String:
	var tot := 0.0
	var w := {}
	for r in DB.items.rarity:
		var v: float = DB.items.rarity[r][kind]
		if kind == "weight" and r in ["epic", "legendary"]:
			v *= 1.0 + 0.35 * (floor_n - 1)
		w[r] = v
		tot += v
	var x := randf() * tot
	for r in w:
		x -= w[r]
		if x <= 0.0 and w[r] > 0.0:
			return r
	return "common"


static func rarity_rank(r: String) -> int:
	return ["common", "rare", "epic", "legendary"].find(r)


## 이 직업이 쓸 수 있는 장비인지 (cls가 없으면 공용)
static func fits(d: Dictionary) -> bool:
	return not d.has("cls") or d.cls.has(G.legacy.get("cls", "warrior"))


static func gen_item(floor_n: int, rarity := "", slot := "", exclude: Array = []) -> Dictionary:
	if rarity == "":
		rarity = roll_rarity("weight", floor_n)
	if slot == "weapon2":
		slot = "weapon"
	var cand: Array = []
	var src: Array = DB.items.named if rarity in ["epic", "legendary"] else DB.items.bases
	for pass_n in 2:
		for d in src:
			if fits(d) and d.get("rarity", rarity) == rarity and (slot == "" or d.slot == slot) and (pass_n == 1 or not exclude.has(d.id)):
				cand.append(d)
		if not cand.is_empty():
			break
	# 부위가 고르게 나오도록 부위부터 뽑는다
	if slot == "":
		var by := {}
		for d in cand:
			if not by.has(d.slot):
				by[d.slot] = []
			by[d.slot].append(d)
		cand = by[by.keys().pick_random()]
	var def: Dictionary = cand.pick_random()
	var rd: Dictionary = DB.items.rarity[rarity]
	# 능력치 줄 수: 일반 2, 희귀·에픽·전설 3
	var lines: Array = def.opts.duplicate(true) if def.has("opts") else DB.items.slots[def.slot].base.duplicate(true)
	_fill_lines(lines, def.slot, int(rd.lines))
	var opts := {}
	for l in lines:
		for s in DB.items.substats:
			if s.id == l.id:
				opts[l.id] = roll_line(l, rarity, floor_n)
	return {"base": def.id, "slot": def.slot, "rarity": rarity, "opts": opts, "plus": 0, "floor": floor_n, "uid": randi()}


static func _fill_lines(lines: Array, slot: String, n: int) -> void:
	var pool: Array = DB.items.slots[slot].random.duplicate(true)
	pool.shuffle()
	for l in pool:
		if lines.size() >= n:
			return
		if not lines.any(func(x): return x.id == l.id):
			lines.append(l)


static func roll_line(l: Dictionary, rarity: String, floor_n: int) -> float:
	for s in DB.items.substats:
		if s.id == l.id:
			var v: float = s.base * l.w * DB.items.rarity[rarity].mult * (1.0 + s.growth * (floor_n - 1)) * randf_range(0.9, 1.1)
			return snappedf(v, 0.001) if SPEC_PCT.has(l.id) else maxf(1.0, roundf(v))
	return 0.0


## 강화 한 단계당 능력치 증가 비율. 낮은 등급일수록 크다. 각인한 장비는 원래 등급의 비율을 간직한다
static func forge_rate(it: Dictionary) -> float:
	return it.get("grow", DB.items.rarity[it.rarity].forge)


# ---------- 보스 특수 강화 ----------
## 등급 상승: 모든 능력치가 다음 등급 배율로 오르고, 줄이 모자라면 채운다. 에픽·전설이 되면 그 등급의 효과가 붙는다
static func rank_up(it: Dictionary, run: Dictionary) -> Dictionary:
	var i := rarity_rank(it.rarity)
	if i >= 3:
		return {}
	var to: String = ["common", "rare", "epic", "legendary"][i + 1]
	var o: Dictionary = it.duplicate(true)
	var k: float = DB.items.rarity[to].mult / DB.items.rarity[it.rarity].mult
	for id in o.opts:
		o.opts[id] = snappedf(o.opts[id] * k, 0.001) if SPEC_PCT.has(id) else maxf(o.opts[id] + 1.0, roundf(o.opts[id] * k))
	o.rarity = to
	o.erase("grow")
	# 많이 강화한 장비도 등급이 오르면 반드시 더 세지도록(최소 +15%) 성장률을 맞춘다
	if int(it.plus) > 0:
		var need: float = ((1.0 + forge_rate(it) * it.plus) * 1.15 / k - 1.0) / it.plus
		if need > forge_rate(o):
			o.grow = need
		var was := item_opts(it)
		for id in was:
			while item_opts(o)[id] <= was[id]:
				o.opts[id] += 0.005 if SPEC_PCT.has(id) else 1.0
	var lines: Array = o.opts.keys().map(func(x): return {"id": x, "w": 1.0})
	var had := lines.size()
	_fill_lines(lines, it.slot, int(DB.items.rarity[to].lines))
	for l in lines.slice(had):
		o.opts[l.id] = roll_line(l, to, int(it.floor))
	if to in ["epic", "legendary"]:
		o.fx = item_fx(it).duplicate(true) + pick_fx(it.slot, to, run)
	return o


## 전설 각인: 일반·희귀 장비에 전설 효과를 붙여 전설로. 능력치는 그대로지만 강화 성장률을 간직한다
static func imbue(it: Dictionary, run: Dictionary) -> Dictionary:
	if rarity_rank(it.rarity) > 1:
		return {}
	var o: Dictionary = it.duplicate(true)
	o.grow = forge_rate(it)
	o.rarity = "legendary"
	o.mark = true
	o.fx = pick_fx(it.slot, "legendary", run)
	return o


## 같은 부위의 이름 있는 장비에서 효과를 가져온다. 배운 스킬에 맞는 것을 우선
static func pick_fx(slot: String, rarity: String, run: Dictionary) -> Array:
	var all: Array = DB.items.named.filter(func(n): return fits(n) and n.rarity == rarity and n.slot == slot)
	var own: Dictionary = run.hero.skills
	var fit: Array = all.filter(func(n): return n.fx.all(func(f):
		var sk: String = f.get("skill", DB.branch_skill.get(f.get("id", ""), "*"))
		return sk == "*" or own.has(sk)))
	return (all if fit.is_empty() else fit).pick_random().fx.duplicate(true)


static func item_opts(it: Dictionary) -> Dictionary:
	var out := {}
	var k: float = 1.0 + forge_rate(it) * it.plus
	for o in it.opts:
		var v: float = it.opts[o] * k
		# 작은 정수 수치도 강화 한 번에 최소 1은 오른다
		out[o] = v if SPEC_PCT.has(o) else maxf(roundf(v), it.opts[o] + it.plus)
	return out


static func item_power(it: Dictionary) -> float:
	return 1.0 + DB.items.forge.effectPer * it.plus


static func item_fx(it: Dictionary) -> Array:
	return it.get("fx", item_def(it).get("fx", []))


static func item_price(it: Dictionary) -> int:
	return int(25 * DB.items.rarity[it.rarity].priceMult * (1.0 + 0.5 * (it.floor - 1)))


static func opt_text(id: String, v: float) -> String:
	for s in DB.items.substats:
		if s.id == id:
			return "%s +%s" % [s.name, ("%.1f%%" % (v * 100) if SPEC_PCT.has(id) else str(int(v)))]
	return id


static func pct(v: float) -> String:
	return "%s%d%%" % ["+" if v >= 0 else "−", roundi(absf(v) * 100)]


## 고유 효과를 한 줄 설명으로
static func fx_text(f: Dictionary, k := 1.0) -> String:
	var st_name := func(s: String) -> String: return "상태이상" if s == "any" else str(DB.STATUS[s].name)
	match f.op:
		"tag":
			return "#%s 스킬 %s %s" % [f.tag, {"dmg": "피해", "area": "범위", "speed": "시전 속도"}[f.stat], pct(f.v * k)]
		"skill":
			return f.desc
		"branch":
			return "[%s] 가지 효과 %s" % [DB.branches[f.id].name, pct(f.v * k)]
		"all_branch":
			return "%s 가지 효과 %s" % ["모든 스킬의" if f.skill == "*" else "[%s]의 모든" % DB.skills[f.skill].name, pct(f.v * k)]
		"status_power":
			return "%s 효과 %s" % [st_name.call(f.s), pct(f.v * k)]
		"vs":
			return "%s 걸린 적에게 피해 %s" % [st_name.call(f.s), pct(f.v * k)]
		"on_status":
			var what: String = {"chain": "번개가 %d명에게 튀며 마비" % int(f.n), "burst": "%d%% 확률로 폭발" % int(f.get("chance", 1.0) * 100)}[f.form]
			return "%s 걸면 %s" % [josa(st_name.call(f.s), "을", "를"), what]
		"rage_hit":
			return "맞을 때 %s +%d" % [DB.res(), roundi(f.v * k)]
		"cost":
			return "%s 소모 %s" % [DB.res(), pct(f.v)]
		"over":
			return "%s 더 태우는 가지의 효과 %s" % [josa(DB.res(), "을", "를"), pct(f.v * k)]
		"stat_all":
			return "%s %d%%만큼 %s처럼 모든 피해가 오른다" % [STAT_NAME[f.stat] + "의", roundi(f.v * k * 100), STAT_NAME[DB.cls().main]]
		"crit":
			return "치명타 확률 %s" % pct(f.v * k)
		"critdmg":
			return "치명타 피해 %s" % pct(f.v * k)
		"dodge_gain":
			return "피할 때 %s +%d" % [DB.res(), roundi(f.v * k)]
		"regen":
			return "%s 회복 속도 %s" % [DB.res(), pct(f.v * k)]
		"evade_buff":
			return "피한 뒤 3초간 주는 피해 %s" % pct(f.v * k)
		"opener":
			return "체력이 가득 찬 적에게 피해 %s" % pct(f.v * k)
		"bossdmg":
			return "보스와 정예에게 피해 %s" % pct(f.v * k)
		"crowd":
			return "적이 여덟 이상이면 피해 %s" % pct(f.v * k)
		"sick":
			return "상태이상 걸린 적에게 피해 %s" % pct(f.v * k)
		"kill_heal":
			return "처치하면 HP %.1f%% 회복" % (f.v * k * 100)
		"cd_kill":
			return "처치하면 모든 재사용 대기 −%.2f초" % (f.v * k)
		"gold_kill":
			return "처치하면 %d%% 확률로 금화" % roundi(f.v * k * 100)
		"lucky":
			return "%d%% 확률로 %s 쓰지 않는다" % [roundi(f.v * k * 100), josa(DB.res(), "을", "를")]
		"move_evade":
			return "기동기 뒤 2.5초간 회피 %s (예고 공격도)" % pct(f.v * k)
		"cast_shield":
			return "%s 100 쓸 때마다 최대 HP %d%% 보호막" % [DB.res(), roundi(f.v * k * 100)]
	return ""


static func josa(w: String, a: String, b: String) -> String:
	var c := w.unicode_at(w.length() - 1)
	return w + (a if c >= 0xAC00 and (c - 0xAC00) % 28 > 0 else b)


## 상점에서 강화 한 번 값
static func forge_price(it: Dictionary, floor_n: int) -> int:
	var p: Dictionary = DB.items.forge.shop
	return int(p.base + p.floor * floor_n + p.plus * it.plus)


static func forge_step(it: Dictionary) -> Dictionary:
	var p := int(it.plus)
	return DB.items.forge.steps[p] if p < DB.items.forge.steps.size() else {}


## 결과: ok / fail / broken
static func forge_try(it: Dictionary) -> String:
	var s := forge_step(it)
	if s.is_empty():
		return "max"
	var x := randf()
	if x < s.success:
		it.plus = int(it.plus) + 1
		return "ok"
	return "broken" if x < s.success + s.destroy else "fail"


# ---------- 용사 능력치 ----------
static func stats(run: Dictionary, legacy: Dictionary) -> Dictionary:
	var h: Dictionary = run.hero
	var s := {"str": h.str, "dex": h.dex, "int": h.int, "atk": 0.0, "hp": 0.0, "def": 0.0, "move": 0.0,
		"noev": 1.0, "cdr": 1.0, "cast": 1.0, "dmg": 1.0 + run.get("dmg", 0.0), "taken": 1.0, "gold": 1.0, "soul": 1.0, "enemy": 1.0, "sight": 0}
	var cl: Dictionary = DB.cls()
	s.main = cl.main
	s.crit = 0.05          # 기본 5%. 장비와 스킬로만 오른다
	s.critdmg = 0.5        # 치명타는 기본 1.5배
	s.offstat = 0.0
	s.regen = 1.0
	s.status_dmg = 1.0
	s.dodge_gain = 0.0
	var evs := 0.0
	s.fx = []       # [효과, 강화 배율]
	for slot in h.equip:
		var it = h.equip[slot]
		if it == null or (slot in ["weapon", "weapon2"] and slot != h.hand):
			continue
		var o := item_opts(it)
		for k in o:
			match k:
				"hp": s.hp += o[k]
				"def": s.def += o[k]
				"atk": s.atk += o[k]
				"evade": s.noev *= 1.0 - o[k]
				"cdr": s.cdr *= 1.0 - o[k]
				"castRed": s.cast *= 1.0 - o[k]
				"dmgPct": s.dmg *= 1.0 + o[k]
				"dmgRed": s.taken *= 1.0 - o[k]
				"moveSpd": s.move += o[k]
				"crit": s.crit += o[k]
				"critDmg": s.critdmg += o[k]
				"offstat": s.offstat += o[k]
		for f in item_fx(it):
			s.fx.append([f, item_power(it)])
	for e in s.fx:
		match e[0].op:
			"crit": s.crit += e[0].v * e[1]
			"critdmg": s.critdmg += e[0].v * e[1]
			"dodge_gain": s.dodge_gain += e[0].v * e[1]
			"regen": s.regen += e[0].v * e[1]
	# 패시브 스킬이 올려 주는 능력치
	for id in h.skills:
		var sd: Dictionary = DB.skills[id]
		for k in sd.get("stat", {}):
			var v2: float = sd.stat[k][0] + sd.stat[k][1] * (int(h.skills[id].lv) - 1)
			if k == "evade":
				evs += v2
			else:
				s[k] += v2
		for bid in h.skills[id].br:
			for f2 in DB.branches[bid].fx:
				if f2.op == "st":
					if f2.k == "evade":
						evs += f2.v
					else:
						s[f2.k] += f2.v
	var hpm := 1.0
	for t in legacy.traits:
		var d: Dictionary = DB.TRAITS[t]
		var lv: float = legacy.traits[t]
		hpm += d.get("hp", 0.0) * lv
		s.dmg *= 1.0 + d.get("dmg", 0.0) * lv
		s.gold += d.get("gold", 0.0) * lv
		s.soul += d.get("soul", 0.0) * lv
		s.enemy += d.get("enemy", 0.0) * lv
		s.move += d.get("move", 0.0) * lv
		s.sight += int(d.get("sight", 0) * lv)
	s.hpmax = roundf((60.0 + cl.hp + cl.hpLv * (int(h.level) - 1) + s.str * 5.0 + s.hp + soul_value(legacy, "hpFlat") + run.get("maxhp", 0.0)) * hpm)
	s.speed = (1.0 + s.dex / 100.0) / maxf(0.2, s.cast)
	s.cdspeed = (1.0 + s.int / 100.0) / maxf(0.2, s.cdr)
	s.evade = minf(0.75, 1.0 - (1.0 - 0.5 * (1.0 - exp(-s.dex / 80.0))) * s.noev * (1.0 - minf(0.6, evs)))
	s.movespd = 92.0 * (1.0 + 0.40 * log(1.0 + s.dex / 30.0)) * (1.0 + s.move)
	s.status_dmg += s.int * 0.01
	s.taken = maxf(0.2, s.taken)
	var w = h.equip.get(h.hand)
	s.wtype = item_def(w).get("wtype", "") if w != null else ""
	if s.wtype != "":
		var md: Dictionary = DB.items.weapons[s.wtype].mods
		s.crit += md.get("crit", 0.0)
		s.critdmg += md.get("critdmg", 0.0)
		s.regen += md.get("regen", 0.0)
	s.taken *= cl.get("taken", 1.0)
	s.res_regen = (cl.get("regen", 0.0) + cl.get("regen_int", 0.0) * s.int) * s.regen
	return s


static func soul_value(legacy: Dictionary, kind: String) -> float:
	for n in DB.souls:
		if n.kind == kind:
			var lv: int = int(legacy.soul_lv.get(n.id, 0))
			return 0.0 if lv <= 0 else n.v1 + n.step * (lv - 1)
	return 0.0


# ---------- 스킬 ----------
## 가지·장비·무기를 모두 반영한 최종 스킬 수치
static func compile(id: String, run: Dictionary, s: Dictionary) -> Dictionary:
	var d: Dictionary = DB.skills[id]
	var own: Dictionary = run.hero.skills[id]
	var lv := int(own.lv)
	var tags: Array = d.tags.duplicate()
	var fxs: Array = []     # [효과, 배율]
	var bmul := {}
	var ball := 1.0
	var overmul := 1.0
	var costmul := 1.0
	for e in s.fx:
		var f: Dictionary = e[0]
		match f.op:
			"branch": bmul[f.id] = bmul.get(f.id, 1.0) + f.v * e[1]
			"all_branch":
				if f.skill == "*" or f.skill == id:
					ball += f.v * e[1]
			"skill":
				if f.skill == id:
					for x in f.fx:
						fxs.append([x, 1.0 + (e[1] - 1.0) * 0.5])
			"over": overmul += f.v * e[1]
			"cost": costmul += f.v
	for b in own.br:
		var bd: Dictionary = DB.branches[b]
		for t in bd.tags:
			if not tags.has(t):
				tags.append(t)
		for x in bd.fx:
			fxs.append([x, ball * bmul.get(b, 1.0)])
	# 주 스탯이 아닌 스탯도 일부 피해에 넣는다: 장비 줄(offstat), 전설 효과(stat_all), 스킬 가지(stat_add)
	var power: float = s[s.main] + s.atk
	for k2 in ["str", "dex", "int"]:
		if k2 != s.main:
			power += s[k2] * s.offstat
	for e in s.fx:
		if e[0].op == "stat_all":
			power += s[e[0].stat] * e[0].v * e[1]
	for e in fxs:
		if e[0].op == "stat_add":
			power += s[e[0].stat] * e[0].v * e[1]
	var c := {"id": id, "lv": lv, "form": d.form, "kind": d.kind, "role": d.role, "tags": tags, "p": d.p.duplicate(), "crit": d.p.get("crit", 0.0), "critdmg": 0.0,
		"cast": d.cast, "cd": d.cd, "cost": d.cost * costmul, "gain": d.gain, "area": 1.0 + minf(0.6, 0.03 * (lv - 1)),
		"dmg": d.base + d.perLv * (lv - 1) + power * d.scale, "speed": s.speed, "range": d.range,
		"status": [], "trig": [], "wave": 0, "wave_dmg": 0.0, "proj": 0, "count": 1, "lines": 0, "fx": {}}
	if d.kind == "move":
		c.cd *= pow(0.96, lv - 1)
	var dm := 1.0
	for e in s.fx:
		if e[0].op == "tag" and tags.has(e[0].tag):
			match e[0].stat:
				"dmg": dm += e[0].v * e[1]
				"area": c.area += e[0].v * e[1]
				"speed": c.speed *= 1.0 + e[0].v * e[1]
	if s.wtype != "":
		var wm: Dictionary = DB.items.weapons[s.wtype].mods
		dm += wm.get("dmg", 0.0) + (wm.get("proj", 0.0) if tags.has("투사체") else 0.0)
		c.range *= 1.0 + (wm.get("range", 0.0) if tags.has("투사체") else 0.0)
		c.area += wm.get("area", 0.0)
		c.speed *= 1.0 + wm.get("speed", 0.0)
		if wm.has("status"):
			c.status.append([wm.status[0], wm.status[1], 1])
	if d.has("status"):
		c.status.append([d.status[0], d.status[1], int(d.status[2])])
	c.dmg *= dm * DB.cls().get("dmg", 1.0)
	for e in fxs:
		var f: Dictionary = e[0]
		var k: float = e[1]
		match f.op:
			"status": c.status.append([f.s, minf(1.0, f.chance * k), int(f.n), k])
			"p": c.p[f.k] = c.p.get(f.k, 0.0) + f.v
			"crit": c.crit += f.v * k
			"critdmg": c.critdmg += f.v * k
			"stat_add", "st": pass
			"wave":
				c.wave += int(f.n)
				c.wave_dmg += f.dmg * k
			"proj": c.proj += int(f.n)
			"count": c.count += int(f.n)
			"lines": c.lines += int(f.n)
			"trigger", "apex":
				var t: Dictionary = f.duplicate(true)
				t.dmg = f.dmg * k
				if f.op == "apex":
					c.fx.apex = t
				else:
					c.trig.append(t)
			"over":
				var o: Dictionary = f.duplicate(true)
				o.dmg = f.dmg * k * overmul
				o.area = f.area * k * overmul
				c.fx.over = o
			"overall": c.fx.overall = f.v * k * overmul
			_:
				var g: Dictionary = f.duplicate(true)
				for key in ["v", "dmg"]:
					if g.has(key) and f.op != "status_power":
						g[key] = f[key] * k
				if f.op == "exec":
					g.hp = f.hp
				c.fx[f.op + ("_" + f.s if f.op == "status_power" else "")] = g
	return c


static func available(id: String, run: Dictionary) -> bool:
	for r in DB.skills[id].req:
		if int(run.hero.skills.get(r, {"lv": 0}).lv) < int(DB.skills[id].req[r]):
			return false
	return true


static func branch_choices(id: String, run: Dictionary) -> Array:
	var own: Array = run.hero.skills[id].br
	var out: Array = []
	for b in DB.skills[id].branches:
		if not own.has(b.id) and (b.parent == "" or own.has(b.parent)):
			out.append(b.id)
	return out


static func _pick_w(w: Dictionary) -> String:
	var tot := 0.0
	for k in w:
		tot += w[k]
	var x := randf() * tot
	for k in w:
		x -= w[k]
		if x <= 0.0:
			return k
	return w.keys().back()


## 레벨업 카드 3장: 장착한 스킬과 새 스킬 위주
static func skill_cards(run: Dictionary, legacy: Dictionary, n := 3) -> Array:
	var h: Dictionary = run.hero
	var w := {}
	for s in DB.cls_skills():
		# 기동기는 첫 기동기를 고른 뒤부터 카드에 섞인다
		if s.tree == "move" and h.get("move", "") == "":
			continue
		if h.skills.has(s.id):
			w[s.id] = 3.0 if (h.act.has(s.id) or h.auto.has(s.id) or s.kind == "passive" or h.get("move", "") == s.id) else 0.8
		elif available(s.id, run):
			# 깊은 칸의 스킬일수록 잘 나온다. 길을 연 보람이 있게
			var deep: float = (s.x - (1040.0 if s.tree == "spend" else 0.0)) / 310.0
			w[s.id] = 0.6 if s.tree == "move" else (2.5 + 2.4 * deep) * (2.0 if legacy.skill_keep.has(s.id) else 1.0)
	var out: Array = []
	# 회복 나무와 소모 나무에서 적어도 한 장씩
	for tree in ["spend", "gen"]:
		var sub := {}
		for k in w:
			if DB.skills[k].tree == tree:
				sub[k] = w[k]
		if not sub.is_empty() and out.size() < n:
			var k2 := _pick_w(sub)
			out.append(k2)
			w.erase(k2)
	while out.size() < n and not w.is_empty():
		var k3 := _pick_w(w)
		out.append(k3)
		w.erase(k3)
	out.shuffle()
	return out


# ---------- 난이도 ----------
static func mob_scale(floor_n: int, col: int, hero_lv: int) -> Dictionary:
	var d: Dictionary = DB.diff
	var b: Dictionary = DB.balance
	var p: float = (floor_n - 1) * 20.0 + col * b.mob.col
	return {
		"hp": (1.0 + d.hpLin * p + d.hpQuad * p * p) * (1.0 + d.lvHp * (hero_lv - 1)) * b.mob.hp,
		"dmg": (1.0 + d.dmgLin * p + d.dmgQuad * p * p) * (1.0 + d.lvDmg * (hero_lv - 1)) * b.mob.dmg,
	}


# ---------- 지도 ----------
## 층마다 보스 셋 중 하나. 아직 만나지 않은 보스가 먼저 나온다
static func pick_boss(floor_n: int) -> String:
	var all: Array = DB.foes.bosses.filter(func(x): return int(x.floor) == mini(4, floor_n)).map(func(x): return x.id)
	var met: Dictionary = G.legacy.get("bosses", {})
	var least: int = all.map(func(x): return int(met.get(x, 0))).min()
	return all.filter(func(x): return int(met.get(x, 0)) == least).pick_random()


static func map_boss(m: Dictionary) -> String:
	if not m.has("boss"):
		m.boss = "boss_final" if int(m.floor) > 3 else "boss_%d" % int(m.floor)
	return m.boss


static func gen_map(floor_n: int) -> Dictionary:
	var cols := int(DB.balance.cols)
	var m := {"floor": floor_n, "cols": [], "col": -1, "row": 0, "boss": pick_boss(floor_n)}
	if floor_n > int(DB.balance.floors):
		for t in ["elite", "shop", "elite", "forge", "event", "boss"]:
			m.cols.append([{"type": t, "next": [0]}])
		return m
	for c in cols:
		var col: Array = []
		var rows := 3 if c == 0 else randi_range(3, 5)
		for r in rows:
			var t := "battle"
			if c == cols - 1:
				t = ["shop", "forge", "event"].pick_random()
			elif c > 0:
				var x := randf()
				t = "battle" if x < 0.50 else "event" if x < 0.72 else "elite" if x < 0.84 and c > 1 else "shop" if x < 0.92 else "forge"
			col.append({"type": t, "next": []})
		m.cols.append(col)
	m.cols.append([{"type": "boss", "next": []}])
	for c in cols:
		var a: Array = m.cols[c]
		var b: Array = m.cols[c + 1]
		for r in a.size():
			var pos := 0.0 if a.size() < 2 else float(r) / (a.size() - 1) * (b.size() - 1)
			var set_n := {}
			set_n[clampi(roundi(pos), 0, b.size() - 1)] = true
			if randf() < 0.75:
				set_n[clampi(roundi(pos) + [-1, 1].pick_random(), 0, b.size() - 1)] = true
			a[r].next = set_n.keys()
		for r2 in b.size():
			if not a.any(func(n): return n.next.has(r2)):
				a[clampi(roundi(float(r2) / maxf(1, b.size() - 1) * (a.size() - 1)), 0, a.size() - 1)].next.append(r2)
	return m


static func map_choices(m: Dictionary) -> Array:
	var c := int(m.col)
	if c + 1 >= m.cols.size():
		return []
	if c < 0:
		return range(m.cols[0].size())
	return m.cols[c][int(m.row)].next.map(func(x): return int(x))
