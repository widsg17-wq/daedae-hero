class_name Moves
extends Node2D
## 보스·엘리트의 기술. 시전하면 공격 범위를 땅에 먼저 그리고, 다 차면 터진다.
## 기술은 data/foes.json의 조각(steps)으로 만든다: area(원·고리·부채꼴·줄·별·반쪽·안전지대·행진·베기),
## shots, dash, leap, spin, sweep, summon, suck, blink, rage, ult.

var b                                  # Battle
var tele: Array[Dictionary] = []       # 땅에 그려진 예고
var q: Array[Dictionary] = []          # 아직 시작하지 않은 조각
var beams: Array[Dictionary] = []      # 도는 광선
var hz: Array[Dictionary] = []         # 남은 불·독·얼음
var time := 0.0

const LEAVE := {"fire": Color("ff7a2a"), "poison": Color("7ad03a"), "ice": Color("8fdcff")}


# ---------- 시전 ----------
## 기술 하나를 시작한다. 걸리는 시간을 돌려준다
func cast(e: Enemy, mv: Dictionary) -> float:
	var dir: Vector2 = (b.lure - e.position).normalized()
	if dir == Vector2.ZERO:
		dir = Vector2.DOWN
	var ctx := {"dir": dir, "last": b.lure, "land": e.position}
	var end := 0.0
	var slow := 1.15 if not e.boss else 1.0
	for s in mv.steps:
		q.append({"e": e, "s": s, "t": float(s.t) * slow, "ctx": ctx, "slow": slow})
		var d: float = s.get("d", 0.0)
		var fin: float = s.t + d
		match s.op:
			"dash": fin += s.len / s.sp
			"spin", "sweep": fin += s.dur
			"suck", "ult": fin += s.dur
			"shots": fin += (s.waves - 1) * s.gap
		end = maxf(end, fin * slow)
	return end + mv.rec


func cancel(e: Enemy) -> void:
	q = q.filter(func(x): return x.e != e)
	tele = tele.filter(func(x): return x.e != e)
	beams = beams.filter(func(x): return x.e != e)


func _start(o: Dictionary) -> void:
	var e: Enemy = o.e
	var s: Dictionary = o.s
	var ctx: Dictionary = o.ctx
	var d: float = s.get("d", 0.0) * o.slow
	var to: Vector2 = (b.lure - e.position).normalized()
	if to == Vector2.ZERO:
		to = ctx.dir
	match s.op:
		"area": _area(e, s, ctx, d, to)
		"shots":
			for w in int(s.waves):
				b.later(w * s.gap, func():
					if not is_instance_valid(e) or e.dead:
						return
					var n := int(s.n)
					var full: bool = s.spread >= 360
					var aim: float = (b.lure - e.position).angle() if not full else 0.0
					var spin: float = deg_to_rad(s.get("spin", 0.0)) * w + (PI / n * (w % 2) if full and not s.has("spin") else 0.0)
					for i in n:
						var a: float = spin + TAU * i / n if full else aim + deg_to_rad(s.spread) * ((i + 0.5) / n - 0.5)
						b.enemy_shot(e.position + Vector2(0, -12), Vector2.from_angle(a) * s.sp, e.dmg * s.dmg, s.get("tex", "proj_fire"))
						if s.has("home") and not b.eshots.is_empty():
							b.eshots[-1].home = s.home
							b.eshots[-1].t = 3.2
					Snd.play("slash", 0.6, 0.5, 0.1))
		"dash":
			var len := _reach(e.position, to, s.len)
			_tele(e, s, {"sh": "line", "p": e.position, "dir": to, "len": len, "w": s.w, "dur": d, "dash": true})
		"leap":
			e.air = d
			e.air_dur = d
			_tele(e, s, {"sh": "circle", "p": b.lure, "r": s.r, "dur": d, "follow": d * 0.62, "leap": true, "ctx": ctx})
			Snd.play("slash", 0.4, 0.7)
		"spin":
			_tele(e, s, {"sh": "circle", "p": e.position, "r": s.r, "dur": d, "stick": true, "spin": true})
		"sweep":
			var side := 1.0 if randf() < 0.5 else -1.0
			var a0: float = to.angle() - side * deg_to_rad(s.ang) * 0.5
			if int(s.n) > 1:
				a0 = to.angle() + PI / s.n
			for i in int(s.n):
				_tele(e, s, {"sh": "line", "p": e.position, "dir": Vector2.from_angle(a0 + TAU * i / s.n), "len": s.len, "w": s.w, "dur": d, "sweep": side})
		"summon":
			for i in int(s.n):
				if b.enemies.size() < int(DB.balance.boss_minions) + 6:
					var p: Vector2 = e.position + Vector2.from_angle(TAU * i / s.n) * 46.0
					b.fx.add("ring", p, 0.4, {"r": 14.0, "col": Color("b06aff"), "w": 3.0})
					b.spawn(s.id, p)
			Snd.play("select", 0.4, 0.7)
		"suck":
			b.sucks.append({"e": e, "t": s.dur * o.slow, "f": s.f})
			Snd.play("select", 0.35, 0.8)
		"blink":
			b.fx.burst(e.position, e.col, 16, 120, 4.0)
			var back: Vector2 = b.lure + to * 34.0
			e.position = back.clamp(Vector2(20, 24), Vector2(Battle.W - 20, Battle.H - 14))
			b.fx.burst(e.position, e.col, 12, 90, 3.0)
			Snd.play("slash", 1.4, 0.6)
		"rage":
			e.rage_t = s.dur
			e.rage_v = s.v
			b.fx.add("ring", e.position, 0.5, {"r": 80.0, "col": Color("ff5a3a"), "w": 8.0})
			Snd.play("hurt", 0.5)
		"ult":
			e.guard = e.hpmax * s.hp
			e.guard_max = e.guard
			e.ult = {"t": s.dur, "dur": s.dur, "dmg": s.dmg}
			b.fx.add("ring", e.position, 0.7, {"r": 160.0, "col": e.col, "w": 10.0})
			Snd.play("levelup", 0.4)


func _reach(p: Vector2, dir: Vector2, len: float) -> float:
	# 벽 밖으로 나가지 않게
	var k := len
	for ax in 2:
		if absf(dir[ax]) > 0.01:
			var lim: float = ([Battle.W, Battle.H][ax] - 18.0 if dir[ax] > 0 else 18.0)
			k = minf(k, maxf(20.0, (lim - p[ax]) / dir[ax]))
	return k


func _tele(e: Enemy, s: Dictionary, o: Dictionary) -> Dictionary:
	o.e = e
	o.s = s
	o.t = 0.0
	tele.append(o)
	return o


func _area(e: Enemy, s: Dictionary, ctx: Dictionary, d: float, to: Vector2) -> void:
	var p := e.position
	match s.at:
		"hero": p = b.lure
		"last": p = ctx.last
		"land": p = e.position
		"front": p = e.position + to * (e.r + s.r * 0.75)
		"near": p = b.lure + Vector2.from_angle(randf() * TAU) * (0.0 if randf() < 0.25 else randf_range(24, 130))
	p = p.clamp(Vector2(10, 10), Vector2(Battle.W - 10, Battle.H - 10))
	ctx.last = p
	var dir := to.rotated(s.get("off", 0.0))
	match s.sh:
		"circle", "donut": _tele(e, s, {"sh": s.sh, "p": p, "r": s.r, "r0": s.get("r0", 0.0), "dur": d})
		"cone": _tele(e, s, {"sh": "cone", "p": p, "dir": dir, "ang": deg_to_rad(s.ang), "r": s.r, "dur": d})
		"line": _tele(e, s, {"sh": "line", "p": p, "dir": dir, "len": s.len, "w": s.w, "dur": d})
		"cut":
			var a := Vector2.from_angle(randf() * TAU)
			_tele(e, s, {"sh": "line", "p": p - a * s.len * 0.5, "dir": a, "len": s.len, "w": s.w, "dur": d})
		"star":
			for i in int(s.n):
				_tele(e, s, {"sh": "line", "p": p, "dir": Vector2.from_angle(ctx.dir.angle() + deg_to_rad(s.get("rot", 0.0)) + TAU * i / s.n), "len": s.len, "w": s.w, "dur": d})
		"march":
			for i in int(s.n):
				var c: Vector2 = p + dir * (e.r + s.gap * (i + 0.6))
				if Rect2(0, 0, Battle.W, Battle.H).has_point(c):
					_tele(e, s, {"sh": "circle", "p": c, "r": s.r, "dur": d + i * 0.09})
		"half":
			var left: bool = b.lure.x < Battle.W / 2
			var side := 0
			match str(s.side):
				"hero": side = 0 if left else 1
				"other": side = 1 - int(ctx.get("side", 0))
				_: side = int(s.side)
			ctx.side = side
			_tele(e, s, {"sh": "rect", "rect": Rect2(Battle.W / 2 * side, 0, Battle.W / 2, Battle.H), "p": p, "dur": d})
		"safe":
			var holes: Array = []
			var tries := 0
			while holes.size() < int(s.n) and tries < 200:
				tries += 1
				# 걸어서 닿을 만한 거리에
				var c2: Vector2 = b.lure + Vector2.from_angle(randf() * TAU) * randf_range(60, 150)
				if Rect2(50, 50, Battle.W - 100, Battle.H - 100).has_point(c2) and not holes.any(func(h): return h.distance_to(c2) < s.r * 2.2) and not b.blocks.any(func(k): return k.pos.distance_to(c2) < k.r + 22):
					holes.append(c2)
			if holes.is_empty():
				holes = [Vector2(Battle.W, Battle.H) / 2]
			_tele(e, s, {"sh": "safe", "holes": holes, "r": s.r, "p": p, "dur": d})


## 이 자리가 예고 범위 안인가
static func inside(o: Dictionary, p: Vector2, pad := 3.0) -> bool:
	match o.sh:
		"circle": return p.distance_to(o.p) < o.r + pad
		"donut":
			var d: float = p.distance_to(o.p)
			return d < o.r + pad and d > o.r0 - pad
		"cone": return p.distance_to(o.p) < o.r + pad and (absf(o.dir.angle_to(p - o.p)) < o.ang * 0.5 + 0.04 or p.distance_to(o.p) < 10)
		"line": return Geometry2D.get_closest_point_to_segment(p, o.p, o.p + o.dir * o.len).distance_to(p) < o.w * 0.5 + pad
		"rect": return o.rect.grow(pad).has_point(p)
		"safe": return not o.holes.any(func(h): return p.distance_to(h) < o.r)
	return false


## 봇이 쓰는 위험도: 곧 터질수록 크다
func threat(p: Vector2) -> float:
	var v := 0.0
	for o in tele:
		if inside(o, p, 9.0):
			v += 1.0 + 1.5 * o.t / o.dur
	for z in hz:
		if z.k != "ice" and z.pos.distance_to(p) < z.r + 6:
			v += 0.8
	for m in beams:
		if absf((p - m.e.position).angle_to(m.dir)) < 0.35 and p.distance_to(m.e.position) < m.len:
			v += 2.0
	return v


func _hit(e: Enemy, s: Dictionary, from: Vector2, mult := 1.0) -> void:
	if not b.hero_hit(e.dmg * s.dmg * mult, e if from.distance_to(b.hero_pos) < 100 else null, false, s.has("op")):
		return
	var d: Vector2 = (b.hero_pos - from).normalized()
	if s.has("push"):
		b.shove = d * s.push
	if s.has("pull"):
		b.shove = -d * minf(900.0, from.distance_to(b.hero_pos) * 6.5)
	if s.has("slow"):
		b.h_slow = s.slow
		b.fx.num(b.hero_pos + Vector2(0, -34), "둔화", Color("9fe6ff"), 8)


func _boom(o: Dictionary) -> void:
	var e: Enemy = o.e
	var s: Dictionary = o.s
	var col: Color = e.col
	if o.has("dash"):
		e.rush = {"dir": o.dir, "left": o.len, "s": s, "hit": false, "drop": 0.0}
		Snd.play("slash", 0.5, 0.9)
		return
	if o.has("spin"):
		e.spin = {"t": s.dur, "r": s.r, "s": s, "tick": 0.0}
		return
	if o.has("sweep"):
		beams.append({"e": e, "s": s, "dir": o.dir, "len": o.len, "w": o.w, "t": s.dur, "spd": o.sweep * deg_to_rad(s.ang) / s.dur, "gate": 0.0})
		return
	if o.has("leap"):
		e.position = o.p
		e.air = 0.0
		o.ctx.land = o.p
		b._cracks(o.p, o.r, col)
		b.shake(4.5)
	if inside(o, b.hero_pos):
		_hit(e, s, o.p if o.sh != "rect" and o.sh != "safe" else e.position)
	match o.sh:
		"circle":
			b.fx.add("ring", o.p, 0.3, {"r": o.r, "col": col, "w": 9.0})
			b.fx.burst(o.p, col, 10, 150, 3.5)
			if o.r > 70:
				b._cracks(o.p, o.r * 0.9, col)
				b.shake(3.0)
		"donut":
			b.fx.add("ring", o.p, 0.32, {"r": o.r, "r0": o.r0, "col": col, "w": 14.0})
			for i in 10:
				b.fx.burst(o.p + Vector2.from_angle(TAU * i / 10) * (o.r + o.r0) * 0.5, col, 2, 90, 3.5)
		"cone":
			b.fx.add("arc", o.p, 0.24, {"r": o.r, "angle": rad_to_deg(o.ang), "dir": o.dir.angle(), "col": col})
			b.shake(1.5)
		"line":
			b.fx.add("lance", o.p, 0.28, {"to": o.p + o.dir * o.len, "w": o.w * 0.8, "col": col})
		"rect", "safe":
			for i in 40:
				var p := Vector2(randf() * Battle.W, randf() * Battle.H)
				if inside(o, p, 0.0):
					b.fx.burst(p, col, 3, 120, 4.0)
			b.shake(6.0)
	Snd.play("hit", 0.55 if o.get("r", 30) > 60 else 0.8, 0.6, 0.05)
	if s.has("leave"):
		leave(o.p, minf(o.r, 60.0), s.leave, e.dmg)
	if s.has("leave_ring"):
		for i in 8:
			leave(o.p + Vector2.from_angle(TAU * i / 8) * (o.r + o.r0) * 0.5, 26.0, {"k": "poison", "t": 3.0}, e.dmg)


func leave(p: Vector2, r: float, l: Dictionary, dmg: float) -> void:
	if hz.size() < 40:
		hz.append({"pos": p, "r": r * 0.9, "k": l.k, "t": l.t, "dmg": dmg * 0.22, "tick": 0.35, "s": randf() * 9.0})


# ---------- 매 프레임 ----------
func tick(dt: float) -> void:
	time += dt
	queue_redraw()
	if b.arts.halt > 0.0:
		return
	for i in range(q.size() - 1, -1, -1):
		var o := q[i]
		if not is_instance_valid(o.e) or o.e.dead:
			q.remove_at(i)
			continue
		if not o.e.stopped():
			o.t -= dt
	var due := q.filter(func(o): return o.t <= 0.0)
	if not due.is_empty():
		q = q.filter(func(o): return o.t > 0.0)
		for o in due:
			_start(o)
	for i in range(tele.size() - 1, -1, -1):
		var o := tele[i]
		if not is_instance_valid(o.e) or o.e.dead:
			tele.remove_at(i)
			continue
		if o.e.stopped():
			continue
		o.t += dt
		if o.has("follow") and o.t < o.follow:
			o.p = o.p.move_toward(b.lure, 260.0 * dt)
		if o.has("stick"):
			o.p = o.e.position
		if o.t >= o.dur:
			tele.remove_at(i)
			_boom(o)
			if b.over:
				return
	for i in range(beams.size() - 1, -1, -1):
		var m := beams[i]
		if not is_instance_valid(m.e) or m.e.dead or m.t <= 0.0:
			beams.remove_at(i)
			continue
		if m.e.stopped():
			continue
		m.t -= dt
		m.gate -= dt
		m.dir = m.dir.rotated(m.spd * dt)
		var a: Vector2 = m.e.position
		if m.gate <= 0.0 and Geometry2D.get_closest_point_to_segment(b.hero_pos, a, a + m.dir * m.len).distance_to(b.hero_pos) < m.w * 0.5 + 4:
			m.gate = 0.5
			_hit(m.e, m.s, a)
		if m.s.get("leave") != null and randf() < dt * 4.0:
			leave(a + m.dir * randf_range(40, m.len), 18.0, m.s.leave, m.e.dmg)
	for i in range(hz.size() - 1, -1, -1):
		var z := hz[i]
		z.t -= dt
		z.tick -= dt
		if z.t <= 0.0:
			hz.remove_at(i)
			continue
		if z.pos.distance_to(b.hero_pos) < z.r:
			if z.k == "ice":
				b.h_slow = maxf(b.h_slow, 0.25)
			elif z.tick <= 0.0:
				z.tick = 0.6
				b.hero_hit(z.dmg, null, false)


# ---------- 그리기 ----------
func _draw() -> void:
	for z in hz:
		var a := clampf(z.t * 1.6, 0, 1)
		var c: Color = LEAVE[z.k]
		draw_circle(z.pos, z.r, Color(c, 0.2 * a))
		draw_arc(z.pos, z.r, 0, TAU, 26, Color(c, 0.4 * a), 1.0)
		for i in 5:
			var p: Vector2 = z.pos + Vector2.from_angle(z.s + i * 2.4) * z.r * 0.6 * fmod(i * 0.618 + 0.2, 1.0)
			var h := fmod(time * 1.2 + i * 0.37, 1.0)
			if z.k == "ice":
				draw_line(p - Vector2(3, 0), p + Vector2(3, 0), Color(1, 1, 1, 0.45 * a), 1.0)
			else:
				draw_circle(p - Vector2(0, h * 9), 2.6 * (1.0 - h), Color(c.lightened(0.3), 0.8 * a))
	for o in tele:
		_tele_draw(o)
	for m in beams:
		var a2: Vector2 = m.e.position + Vector2(0, -6)
		var z2: Vector2 = a2 + m.dir * m.len
		var w: float = m.w * (1.0 + 0.12 * sin(time * 45.0))
		draw_line(a2, z2, Color(m.e.col, 0.3), w * 1.7)
		draw_line(a2, z2, Color(m.e.col, 0.85), w)
		draw_line(a2, z2, Color(1, 1, 1, 0.9), w * 0.35)


const RED := Color(0.95, 0.16, 0.14)

func _tele_draw(o: Dictionary) -> void:
	var k := clampf(o.t / o.dur, 0, 1)
	var last: bool = o.dur - o.t < 0.18
	var base := Color(RED, 0.16)
	var fill := Color(1.0, 0.85, 0.7, 0.55) if last else Color(RED, 0.30)
	var edge := Color(1.0, 0.4, 0.3, 0.95)
	match o.sh:
		"circle":
			draw_circle(o.p, o.r, base)
			draw_circle(o.p, o.r * k, fill)
			draw_arc(o.p, o.r, 0, TAU, 44, edge, 1.4)
		"donut":
			var m: float = (o.r + o.r0) * 0.5
			var w: float = o.r - o.r0
			draw_arc(o.p, m, 0, TAU, 60, base, w)
			draw_arc(o.p, o.r0 + w * k * 0.5, 0, TAU, 60, fill, maxf(0.5, w * k))
			draw_arc(o.p, o.r, 0, TAU, 60, edge, 1.4)
			draw_arc(o.p, o.r0, 0, TAU, 40, edge, 1.4)
		"cone":
			draw_colored_polygon(_fan(o, o.r), base)
			if k > 0.03:
				draw_colored_polygon(_fan(o, o.r * k), fill)
			var pts := _fan(o, o.r)
			pts.append(pts[0])
			draw_polyline(pts, edge, 1.4)
		"line":
			var n: Vector2 = o.dir.orthogonal() * o.w * 0.5
			var z: Vector2 = o.p + o.dir * o.len
			draw_line(o.p, z, base, o.w)
			draw_line(o.p, o.p.lerp(z, k), fill, o.w)
			draw_polyline(PackedVector2Array([o.p + n, z + n, z - n, o.p - n, o.p + n]), edge, 1.2)
			if o.has("dash"):
				for i in 3:
					var q2: Vector2 = o.p + o.dir * o.len * (0.3 + 0.25 * i)
					draw_polyline(PackedVector2Array([q2 + n * 0.5 - o.dir * 7, q2, q2 - n * 0.5 - o.dir * 7]), edge, 2.0)
		"rect":
			draw_rect(o.rect, base)
			var g: Rect2 = o.rect
			draw_rect(Rect2(g.position, Vector2(g.size.x, g.size.y * k)), Color(fill, fill.a * 0.7))
			draw_rect(g.grow(-2), edge, false, 2.0)
		"safe":
			# 바깥은 모두 위험, 초록 원만 안전
			draw_rect(Rect2(0, 0, Battle.W, Battle.H), Color(RED, 0.10 + 0.24 * k))
			for h in o.holes:
				draw_circle(h, o.r, Color(0.3, 1.0, 0.5, 0.26))
				draw_arc(h, o.r, 0, TAU, 40, Color("7dff9a"), 2.4)
				draw_arc(h, o.r + 6 + 4 * sin(time * 8.0), 0, TAU, 40, Color(0.5, 1.0, 0.6, 0.5), 1.2)


func _fan(o: Dictionary, r: float) -> PackedVector2Array:
	var pts := PackedVector2Array([o.p])
	var n := 18
	for i in n + 1:
		pts.append(o.p + Vector2.from_angle(o.dir.angle() + o.ang * (float(i) / n - 0.5)) * r)
	return pts
