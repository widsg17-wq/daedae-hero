extends Node
## 효과음·배경음. 같은 소리가 한꺼번에 겹치지 않게 짧은 간격을 둔다.

var bgm: AudioStreamPlayer
var pool: Array[AudioStreamPlayer] = []
var last := {}
var cur := ""


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	bgm = AudioStreamPlayer.new()
	add_child(bgm)
	for i in 14:
		var p := AudioStreamPlayer.new()
		add_child(p)
		pool.append(p)
	apply_volume()


func apply_volume() -> void:
	bgm.volume_db = linear_to_db(maxf(0.0001, G.opt.bgm * 0.5))


func play(n: String, pitch := 1.0, vol := 1.0, gap := 0.05) -> void:
	var now := Time.get_ticks_msec() / 1000.0
	if G.opt.sfx <= 0.0 or now - last.get(n, -9.0) < gap:
		return
	last[n] = now
	var path := "res://assets/audio/%s.ogg" % n
	if not ResourceLoader.exists(path):
		return
	for p in pool:
		if not p.playing:
			p.stream = load(path)
			p.pitch_scale = pitch * randf_range(0.94, 1.06)
			p.volume_db = linear_to_db(maxf(0.0001, vol * G.opt.sfx))
			p.play()
			return


func music(n: String) -> void:
	if n == cur:
		return
	cur = n
	if n == "":
		bgm.stop()
		return
	var s: AudioStreamOggVorbis = load("res://assets/audio/%s.ogg" % n)
	s.loop = true
	bgm.stream = s
	bgm.play()
