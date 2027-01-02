class_name Story
extends RefCounted
## 이야기 이벤트 고르기. 선택은 legacy.story(세대를 넘어 남음)와 run.story(이번 판)에 표식으로 남는다.


static func state() -> Dictionary:
	if not G.legacy.has("story"):
		G.legacy.story = {"f": {}, "mercy": 0, "wrath": 0, "seen": {}, "ends": [], "cycle": 0}
	return G.legacy.story


static func rstate() -> Dictionary:
	if not G.run.has("story"):
		G.run.story = {"f": {}, "seen": {}}
	return G.run.story


static func ok(e: Dictionary) -> bool:
	var s := state()
	var r := rstate()
	if r.seen.has(e.id):
		return false
	# 가문에 한 번뿐인 이야기. until 표식이 있으면 그것을 얻을 때까지는 다음 세대에 다시 나온다
	if e.once == "family" and s.seen.has(e.id) and (not e.has("until") or s.f.has(e.until)):
		return false
	var w: Dictionary = e.when
	var loss: int = G.legacy.graves.size()
	var win := int(G.legacy.wins)
	var fl := int(G.run.map.floor)
	if loss < w.get("loss", 0) or loss > w.get("loss_max", 99999) or win < w.get("win", 0) or win > w.get("win_max", 99999):
		return false
	if w.has("cls") and G.legacy.cls != w.cls:
		return false
	if s.mercy < w.get("mercy", -999) or s.wrath < w.get("wrath", -999):
		return false
	if w.has("boss") and G.run.map.get("boss", "") != w.boss:
		return false
	if w.has("floor") and (fl < w.floor[0] or fl > w.floor[1]):
		return false
	if not w.get("flags", []).all(func(x): return s.f.has(x)) or not w.get("run", []).all(func(x): return r.f.has(x)):
		return false
	if w.get("not", []).any(func(x): return s.f.has(x)):
		return false
	return not w.has("any") or w.any.any(func(x): return s.f.has(x))


## at 자리에서 나올 이야기. 없으면 빈 사전. 우선순위가 높은 것(이어지는 이야기)부터, 같으면 무작위
static func pick(at: String) -> Dictionary:
	var c: Array = DB.story.events.filter(func(e): return e.at == at and ok(e))
	if c.is_empty():
		return {}
	var top: float = c.map(func(e): return e.prio).max()
	return c.filter(func(e): return e.prio == top).pick_random()


static func mark_seen(e: Dictionary) -> void:
	state().seen[e.id] = true
	rstate().seen[e.id] = true


static func fill(t: String) -> String:
	var g: Array = G.legacy.graves
	var last := "앞서간 용사" if g.is_empty() else "%s %d세" % [g.back().name, int(g.back().gen)]
	var k = G.legacy.get("king")
	var king := "첫 용사" if k == null else "%s %d세" % [k.name, int(k.gen)]
	return t.replace("{last}", last).replace("{king}", king).replace("{gen}", str(int(G.legacy.gen))).replace("{loss}", str(g.size()))


## 이야기를 매듭지으면 기억만 남기고 새로 시작한다
static func ending(id: String) -> void:
	var s := state()
	s.ends.append(id)
	s.cycle = int(s.cycle) + 1
	s.f = {}
	s.seen = {}
	s.mercy = 0
	s.wrath = 0


static func boss_hp(boss: String) -> float:
	var m := 1.0
	for b in DB.story.boss_mods:
		if (b.boss == boss or (b.boss == "boss_final" and int(DB.bosses[boss].floor) == 4)) and (state().f.has(b.get("flag", "")) or rstate().f.has(b.get("run", ""))):
			m *= b.hp
	return m


static func boss_name(boss: String, base: String) -> String:
	for b in DB.story.boss_names:
		if b.boss == boss and state().f.has(b.flag):
			return b.name
	if DB.bosses.has(boss) and int(DB.bosses[boss].floor) == 4 and G.legacy.get("king") != null:
		return base + " · " + fill("{king}")
	return base
