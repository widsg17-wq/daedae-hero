extends Node
## 데이터 표(data/*.json)를 읽어 두는 곳. 규칙은 scripts/logic, 화면은 scripts/ui.

var classes := {}
var skills := {}
var skill_list: Array = []
var branches := {}      # 가지 id -> 가지
var branch_skill := {}  # 가지 id -> 스킬 id
var monsters := {}
var bosses := {}
var elites := {}
var foes := {}
var spawns := {}
var diff := {}
var items := {}
var named := {}
var bases := {}
var souls: Array = []
var soul := {}
var events: Array = []
var story := {}
var balance := {}

const STATUS := {
	"bleed": {"name": "출혈", "color": Color("e0384a")},
	"burn": {"name": "화상", "color": Color("ff8a2a")},
	"para": {"name": "마비", "color": Color("ffe14a")},
	"stun": {"name": "기절", "color": Color("fff3c4")},
	"slow": {"name": "둔화", "color": Color("9aa6c8")},
	"frost": {"name": "동상", "color": Color("6fd6ff")},
	"vuln": {"name": "취약", "color": Color("c77dff")},
	"poison": {"name": "중독", "color": Color("8fe05a")},
	"mark": {"name": "표식", "color": Color("ff5a8a")},
}
const STATUS_DESC := {
	"bleed": "4초간 피해. 8번까지 겹치고, 움직이면 더 아프다",
	"burn": "4초간 강한 피해. 가장 센 화상 하나만 적용",
	"para": "4초간 일정한 간격으로 몸이 굳어 멈춘다",
	"stun": "잠시 아무것도 못 한다",
	"slow": "이동 속도 −40%",
	"frost": "단계마다 느려지고 5단계가 되면 얼어붙는다",
	"vuln": "받는 피해 +20%",
	"poison": "6초간 지속 피해. 12번까지 겹친다",
	"mark": "치명타를 맞기 쉬워진다",
}
const TRAITS := {
	"dragon_blood": {"name": "용의 피", "good": true, "desc": "최대 HP +15%", "hp": 0.15},
	"lucky_hand": {"name": "행운의 손", "good": true, "desc": "금화 +25%", "gold": 0.25},
	"hero_spirit": {"name": "영웅의 기백", "good": true, "desc": "주는 피해 +10%", "dmg": 0.10},
	"far_sight": {"name": "매의 눈", "good": true, "desc": "지도 시야 +1", "sight": 1},
	"heavy_feet": {"name": "무거운 발", "good": false, "desc": "이동 속도 −10%", "move": -0.10},
	"near_sight": {"name": "근시", "good": false, "desc": "지도 시야 −1", "sight": -1},
	"demon_mark": {"name": "마왕의 표식", "good": false, "desc": "적 체력 +15%, 영혼 +30%", "enemy": 0.15, "soul": 0.30},
	"frail": {"name": "허약 체질", "good": false, "desc": "최대 HP −10%", "hp": -0.10},
}
const RARITY_COLOR := {"common": Color("c9c9d6"), "rare": Color("5aa9ff"), "epic": Color("c77dff"), "legendary": Color("ffb02e")}
const SLOTS := ["weapon", "weapon2", "helmet", "chest", "legs", "gloves", "boots", "ring", "amulet"]
const SLOT_NAME := {"weapon": "무기 1", "weapon2": "무기 2", "helmet": "투구", "chest": "상의", "legs": "하의", "gloves": "장갑", "boots": "장화", "ring": "반지", "amulet": "목걸이"}


func _enter_tree() -> void:
	classes = load_json("classes")
	skill_list = load_json("skills")
	for s in skill_list:
		skills[s.id] = s
		for b in s.branches:
			branches[b.id] = b
			branch_skill[b.id] = s.id
	var e: Dictionary = load_json("enemies")
	for m in e.monsters:
		monsters[m.id] = m
	foes = load_json("foes")
	for b in foes.bosses:
		bosses[b.id] = b
	for b in foes.elites:
		elites[b.id] = b
	spawns = e.spawns
	diff = e.difficulty
	items = load_json("items")
	for n in items.named:
		named[n.id] = n
	for b in items.bases:
		bases[b.id] = b
	souls = load_json("souls").nodes
	for n in souls:
		soul[n.id] = n
	events = load_json("events")
	story = load_json("story")
	balance = load_json("balance")


func load_json(n: String) -> Variant:
	return JSON.parse_string(FileAccess.get_file_as_string("res://data/%s.json" % n))


var _tex := {}
func tex(path: String) -> Texture2D:
	if not _tex.has(path):
		var p := "res://assets/%s.png" % path
		_tex[path] = load(p) if ResourceLoader.exists(p) else null
	return _tex[path]


## 지금 가문의 직업 정보
func cls() -> Dictionary:
	return classes[G.legacy.get("cls", "warrior")]


func res() -> String:
	return cls().res


func cls_skills() -> Array:
	var c: String = G.legacy.get("cls", "warrior")
	return skill_list.filter(func(s): return s.cls == c)


func hero_tex(gender: String, c := "") -> Texture2D:
	return tex("characters/%s_%s" % [(cls() if c == "" else classes[c]).art, gender])


func skill_icon(id: String) -> Texture2D:
	var ic: String = skills[id].icon
	return tex("icons/icon_" + ic) if ic.contains("_") else tex("icons/icon_skill_" + ic)


func item_icon(it: Dictionary) -> Texture2D:
	return tex("items/item_" + str(it.base))
