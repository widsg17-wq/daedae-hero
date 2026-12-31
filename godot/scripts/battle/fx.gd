class_name Fx
extends Node2D
## 코드로 그리는 이펙트 한 겹. 바닥용(ground)과 위쪽용 두 개를 쓴다.

var list: Array[Dictionary] = []
var sparks: Array[Dictionary] = []
var nums: Array[Dictionary] = []
var font: Font


func _ready() -> void:
	font = load("res://assets/fonts/Galmuri11.ttf")


func add(k: String, pos: Vector2, dur: float, o := {}) -> Dictionary:
	o.k = k
	o.pos = pos
	o.dur = dur
	o.t = 0.0
	if list.size() < 260:
		list.append(o)
	return o


func burst(pos: Vector2, col: Color, n := 6, sp := 90.0, size := 2.0, life := 0.35) -> void:
	if sparks.size() > 320:
		return
	for i in n:
		var a := randf() * TAU
		sparks.append({"pos": pos, "vel": Vector2.from_angle(a) * sp * randf_range(0.3, 1.0), "col": col, "t": 0.0, "dur": life * randf_range(0.6, 1.2), "s": size * randf_range(0.6, 1.3)})


func num(pos: Vector2, text: String, col: Color, size := 8) -> void:
	if nums.size() > 70:
		nums.pop_front()
	nums.append({"pos": pos + Vector2(randf_range(-6, 6), randf_range(-4, 2)), "text": text, "col": col, "t": 0.0, "s": size})


func step(dt: float) -> void:
	for i in range(list.size() - 1, -1, -1):
		var e := list[i]
		e.t += dt
		if e.t >= e.dur:
			list.remove_at(i)
	for i in range(sparks.size() - 1, -1, -1):
		var s := sparks[i]
		s.t += dt
		s.pos += s.vel * dt
		s.vel *= 1.0 - 4.0 * dt
		if s.t >= s.dur:
			sparks.remove_at(i)
	for i in range(nums.size() - 1, -1, -1):
		var n := nums[i]
		n.t += dt
		n.pos.y -= 26.0 * dt * (1.0 - n.t)
		if n.t > 0.7:
			nums.remove_at(i)
	queue_redraw()


func _draw() -> void:
	for e in list:
		var p: float = clampf(e.t / e.dur, 0.0, 1.0)
		var c: Color = e.get("col", Color.WHITE)
		match e.k:
			"arc": _arc(e, p, c)
			"ring":
				var r: float = lerpf(e.get("r0", 4.0), e.r, 1.0 - pow(1.0 - p, 2.5))
				var w: float = e.get("w", 6.0) * (1.0 - p) + 0.5
				draw_arc(e.pos, r, 0, TAU, 40, Color(c, (1.0 - p) * 0.9), w)
				draw_circle(e.pos, r, Color(c, 0.16 * (1.0 - p)))
			"disc":
				draw_circle(e.pos, e.r, Color(c, c.a * (1.0 - p)))
			"bolt":
				var pts: PackedVector2Array = e.pts
				draw_polyline(pts, Color(c, 1.0 - p), 3.0 * (1.0 - p) + 1.0)
				draw_polyline(pts, Color(1, 1, 1, 1.0 - p), 1.0)
			"crack":
				var a := 1.0 - p * p
				var pts2: PackedVector2Array = e.pts
				draw_polyline(pts2, Color(0.06, 0.03, 0.05, a * 0.85), e.get("w", 5.0))
				draw_polyline(pts2, Color(c, a), e.get("w", 5.0) * 0.4)
			"warn":
				draw_circle(e.pos, e.r, Color(0.9, 0.15, 0.15, 0.16))
				draw_circle(e.pos, e.r * p, Color(0.95, 0.2, 0.15, 0.26))
				draw_arc(e.pos, e.r, 0, TAU, 36, Color(1, 0.3, 0.25, 0.9), 1.2)
			"warnline":
				var q: Vector2 = e.to
				draw_line(e.pos, q, Color(0.95, 0.2, 0.15, 0.22), e.w)
				draw_line(e.pos, e.pos.lerp(q, p), Color(1, 0.3, 0.2, 0.35), e.w)
			"lance":
				var q3: Vector2 = e.to
				var nn: Vector2 = (q3 - e.pos).normalized().orthogonal() * e.w * (1.0 - p)
				var mid: Vector2 = e.pos.lerp(q3, 0.35)
				draw_colored_polygon(PackedVector2Array([e.pos, mid + nn, q3, mid - nn + Vector2(0.01, 0.01)]), Color(c, 0.75 * (1.0 - p)))
				draw_line(e.pos, q3, Color(1, 1, 1, 1.0 - p), 1.6)
			"lob":
				var q4: Vector2 = e.pos.lerp(e.to, p) + Vector2(0, -sin(p * PI) * 46.0)
				draw_circle(q4, 5.0, c)
				draw_circle(q4 + Vector2(-1.5, -1.5), 1.6, Color(1, 1, 1, 0.8))
			"drop":
				var h2 := (1.0 - p) * 70.0
				var top: Vector2 = e.pos + Vector2(-h2 * 0.25, -h2)
				if p < 0.85:
					var w2 := 3.2 if e.ice else 2.0
					draw_colored_polygon(PackedVector2Array([top + Vector2(2, 9), top + Vector2(-w2, -5), top + Vector2(w2, -7)]), c)
				else:
					draw_arc(e.pos, 5.0, 0, TAU, 10, Color(c, 0.8), 1.2)
			"spikes":
				for i in 9:
					var dd: Vector2 = Vector2.from_angle(TAU * i / 9) * e.r * (0.35 if i % 2 == 0 else 0.7)
					var up2 := 16.0 * sin(minf(1.0, p * 2.0) * PI * 0.5) * (1.0 - maxf(0.0, p - 0.6) * 2.5)
					draw_colored_polygon(PackedVector2Array([e.pos + dd + Vector2(-3, 0), e.pos + dd + Vector2(0, -up2 - 1.0), e.pos + dd + Vector2(3, 0)]), Color("cfd3e6"))
			"ghost":
				var gt: Texture2D = e.tex
				var gs := gt.get_size() * 0.56
				draw_texture_rect(gt, Rect2(e.pos - Vector2(gs.x / 2, gs.y * 0.9), gs), false, Color(c, 0.75 - 0.4 * p + 0.2 * sin(p * 40.0)))
			"fall":
				var tx: Texture2D = e.tex
				var q2 := minf(1.0, p / 0.72)
				var h: float = (1.0 - q2 * q2) * e.get("h", 150.0)
				var al := minf(1.0, p * 6.0) if p < 0.72 else 1.0 - (p - 0.72) / 0.28
				var s: float = e.size
				draw_circle(e.pos, s * 0.4 * q2, Color(0, 0, 0, 0.3 * al))
				draw_set_transform(e.pos + Vector2(0, -h), e.get("rot", 2.36), Vector2.ONE)
				draw_texture_rect(tx, Rect2(-s / 2, -s / 2, s, s), false, Color(c, al))
				draw_set_transform(Vector2.ZERO)
	for s in sparks:
		var q = 1.0 - s.t / s.dur
		var z: float = s.s * q
		draw_rect(Rect2(s.pos - Vector2(z, z) * 0.5, Vector2(z, z)), s.col)
	for n in nums:
		var al: float = clampf((0.7 - n.t) * 4.0, 0, 1)
		var pop: float = 1.0 + maxf(0.0, 0.12 - n.t) * 5.0
		var sz: int = int(n.s)
		draw_set_transform(n.pos, 0, Vector2.ONE * pop * 0.5)
		var o := Vector2(-font.get_string_size(n.text, HORIZONTAL_ALIGNMENT_LEFT, -1, sz * 2).x / 2, 0)
		draw_string_outline(font, o, n.text, HORIZONTAL_ALIGNMENT_LEFT, -1, sz * 2, 6, Color(0.05, 0.03, 0.08, al))
		draw_string(font, o, n.text, HORIZONTAL_ALIGNMENT_LEFT, -1, sz * 2, Color(n.col, al))
	draw_set_transform(Vector2.ZERO)


func _arc(e: Dictionary, p: float, c: Color) -> void:
	# 칼이 지나간 자리: 가운데가 두꺼운 초승달
	var half: float = deg_to_rad(e.angle) * 0.5
	var sw := 1.0 - pow(1.0 - minf(1.0, p * 1.7), 2.0)
	var side: float = e.get("side", 1.0)
	var a0: float = e.dir - half * side
	var a1: float = a0 + half * 2.0 * side * sw
	var out := PackedVector2Array()
	var inn := PackedVector2Array()
	var n := 18
	for i in n + 1:
		var f := float(i) / n
		var a := lerpf(a0, a1, f)
		var th := sin(f * PI) * 0.42 * (1.0 - p * 0.6) + 0.01
		out.append(e.pos + Vector2.from_angle(a) * e.r)
		inn.append(e.pos + Vector2.from_angle(a) * e.r * (1.0 - th))
	inn.reverse()
	var poly := out.duplicate()
	poly.append_array(inn)
	var al := 1.0 - p * p
	if absf(a1 - a0) > 0.05:
		draw_colored_polygon(poly, Color(c, 0.55 * al))
		draw_polyline(out, Color(1, 1, 1, 0.9 * al), 1.6)


static func jag(a: Vector2, b: Vector2, amp := 7.0) -> PackedVector2Array:
	var pts := PackedVector2Array([a])
	var n := maxi(2, int(a.distance_to(b) / 12.0))
	var nrm := (b - a).normalized().orthogonal()
	for i in range(1, n):
		pts.append(a.lerp(b, float(i) / n) + nrm * randf_range(-amp, amp))
	pts.append(b)
	return pts
