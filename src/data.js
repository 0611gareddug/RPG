// 게임 데이터 (수치는 여기서만 수정)
// 이름 규칙: 한국어는 영어 이름을 한글로 표기

export const PARTS = [
  { id: 1, concept: { ko: '사칙연산', en: 'Arithmetic' }, syms: ['+', '−', '×', '÷'],
    pal: { floor: ['#3b2a22', '#47332a', '#2f221c', '#553d30'], wall: '#6b4f3a', wallTop: '#8a6a4d', wallDark: '#2a1d16', accent: '#7fb069', moss: '#4f7a3a', ambient: [28, 20, 22], light: '#ffb45a', dust: '#ffcf8a' } },
  { id: 2, concept: { ko: '거듭제곱 · 제곱근', en: 'Powers · Roots' }, syms: ['^', '√', 'π'],
    pal: { floor: ['#1d2b22', '#24352a', '#18241c', '#2d4234'], wall: '#3d5a3f', wallTop: '#557a52', wallDark: '#142017', accent: '#5ef2c2', moss: '#2f7a4a', ambient: [14, 26, 24], light: '#7dffcf', dust: '#a8ffdf' } },
  { id: 3, concept: { ko: '경우의 수 · 수열', en: 'Counting · Sequences' }, syms: ['!', 'Σ', '%'],
    pal: { floor: ['#1f2a3d', '#263450', '#1a2333', '#2e3f5e'], wall: '#5b7fa8', wallTop: '#a9d6ff', wallDark: '#18223a', accent: '#bde0fe', moss: '#7fb7e0', ambient: [16, 22, 40], light: '#9fd8ff', dust: '#e0f4ff' } },
  { id: 4, concept: { ko: '무한 · 극한', en: 'Infinity · Limits' }, syms: ['∞', 'lim', '∫'],
    pal: { floor: ['#26141f', '#30192a', '#1d0f18', '#3a1d2f'], wall: '#5a2a44', wallTop: '#8c3f63', wallDark: '#1a0b14', accent: '#ff5d3a', moss: '#ff7b3a', ambient: [34, 12, 26], light: '#ff6b3d', dust: '#ffb38a' } },
  { id: 5, concept: { ko: '오퍼레이터 코어', en: 'Operator Core' }, syms: [],
    pal: { floor: ['#1b1a2e', '#22213a', '#161527', '#2b2a48'], wall: '#3d3a6b', wallTop: '#ffd77a', wallDark: '#100f1e', accent: '#ffe9a8', moss: '#7aa7ff', ambient: [16, 16, 32], light: '#ffe9a8', dust: '#fff3c4' } },
];

export const RARITY = [
  { ko: '일반', en: 'Common', c: '#9aa0a6' },
  { ko: '희귀', en: 'Rare', c: '#4cc9f0' },
  { ko: '영웅', en: 'Epic', c: '#c77dff' },
  { ko: '전설', en: 'Legendary', c: '#ffb703' },
];

export const JOBS = {
  sword: { name: { ko: '검사', en: 'Swordsman' }, color: '#ff8fa3', hp: 140, mp: 60, speed: 74,
    basic: { ko: '3타 콤보 베기, 3타째 넉백', en: '3-hit combo, knockback on 3rd' },
    passive: { ko: '가드: 대시 직후 0.3초간 받는 피해 50% 감소', en: 'Guard: -50% damage for 0.3s after dash' },
    ult: { name: { ko: '블레이드 스톰', en: 'Blade Storm' }, ko: '2초간 회전 베기, 끝에 충격파', en: 'Spin for 2s, then a shockwave' },
    charge: 'kill', start: 'times', unlock: null },
  mage: { name: { ko: '마법사', en: 'Mage' }, color: '#c77dff', hp: 80, mp: 140, speed: 64,
    basic: { ko: '마력탄 발사, 벽에 1회 튕김', en: 'Magic bolt, bounces once' },
    passive: { ko: '오버플로: 마나가 가득 차면 다음 스킬 피해 +30%', en: 'Overflow: full mana → next skill +30%' },
    ult: { name: { ko: '메테오 이퀘이션', en: 'Meteor Equation' }, ko: '수식이 그려진 뒤 운석 낙하', en: 'An equation forms, then meteors fall' },
    charge: 'skill', start: 'divide', unlock: 'boss1' },
  archer: { name: { ko: '궁수', en: 'Archer' }, color: '#b9e769', hp: 95, mp: 90, speed: 84,
    basic: { ko: '꾹 누르면 차지샷, 최대 차지 시 관통', en: 'Hold to charge, full charge pierces' },
    passive: { ko: '포커스: 3초간 피격되지 않으면 치명타율 +20%', en: 'Focus: +20% crit if not hit for 3s' },
    ult: { name: { ko: '레인 오브 애로우', en: 'Rain of Arrows' }, ko: '지정 범위에 화살비 3초', en: 'Arrow rain for 3s' },
    charge: 'crit', start: 'plus', unlock: 'part2' },
  priest: { name: { ko: '성직자', en: 'Priest' }, color: '#ffd166', hp: 105, mp: 120, speed: 72,
    basic: { ko: '빛 지팡이 근접 타격, 주변 아군 소량 회복', en: 'Light staff strike, heals nearby allies' },
    passive: { ko: '헤일로: 주변 아군 초당 체력 1 회복', en: 'Halo: allies nearby regen 1 HP/s' },
    ult: { name: { ko: '디바인 서클', en: 'Divine Circle' }, ko: '범위 안 아군 무적 2초 + 체력 40% 회복', en: 'Allies invulnerable 2s + heal 40%' },
    charge: 'heal', start: 'minus', unlock: 'boss2' },
};
export const JOB_IDS = ['sword', 'mage', 'archer', 'priest'];

// 기호 스킬 13종. pow = 피해 계수(무기 공격력 배수)
export const SKILLS = {
  plus:   { sym: '+',   part: 1, mana: 15, cd: 4,  pow: 0.6, color: '#ffe066', name: { ko: '플러스 스트라이크', en: 'Plus Strike' },
    ko: '다음 기본공격 3회에 추가타 판정', en: 'Next 3 basic attacks deal an extra hit', lv3: { ko: '추가타가 2번', en: 'Two extra hits' } },
  minus:  { sym: '−',   part: 1, mana: 20, cd: 8,  pow: 0.4, color: '#8ecae6', name: { ko: '마이너스 커스', en: 'Minus Curse' },
    ko: '원뿔 범위의 적 방어 −30% (받는 피해 증가), 5초', en: 'Cone: enemies take +30% damage for 5s', lv3: { ko: '저주받은 적이 죽으면 저주 전염', en: 'Curse spreads on death' } },
  times:  { sym: '×',   part: 1, mana: 18, cd: 3,  pow: 1.6, color: '#ff6b6b', name: { ko: '크로스 슬래시', en: 'Cross Slash' },
    ko: '전방에 X자 참격 2줄기', en: 'Two crossing slashes ahead', lv3: { ko: 'X자가 2번 연속', en: 'Slashes twice' } },
  divide: { sym: '÷',   part: 1, mana: 16, cd: 3.5, pow: 1.3, color: '#90e0ef', name: { ko: '디바이드 샷', en: 'Divide Shot' },
    ko: '탄이 맞으면 2발로 분열', en: 'Splits in two on hit', lv3: { ko: '분열탄이 한 번 더 분열', en: 'Splits again' } },
  power:  { sym: '^',   part: 2, mana: 25, cd: 6,  pow: 1.5, color: '#f4a261', name: { ko: '파워 스파이크', en: 'Power Spike' },
    ko: '가시기둥 3개가 순서대로 솟아 적을 띄움', en: '3 spikes erupt in a line', lv3: { ko: '기둥 5개, 마지막 기둥 폭발', en: '5 spikes, last one explodes' } },
  root:   { sym: '√',   part: 2, mana: 28, cd: 10, pow: 0.35, color: '#80ed99', name: { ko: '루트 바인드', en: 'Root Bind' },
    ko: '뿌리 장판 4초, 안의 적 1초 속박 후 둔화', en: 'Root field 4s: roots then slows', lv3: { ko: '장판 크기 1.5배', en: 'Field size x1.5' } },
  pi:     { sym: 'π',   part: 2, mana: 30, cd: 12, pow: 0.7, color: '#ffafcc', name: { ko: '파이 서클', en: 'Pi Circle' },
    ko: '주변을 도는 원형 칼날 3개, 6초', en: '3 orbiting blades for 6s', lv3: { ko: '칼날 5개', en: '5 blades' } },
  fact:   { sym: '!',   part: 3, mana: 35, cd: 9,  pow: 2.0, color: '#ff9f1c', name: { ko: '팩토리얼 버스트', en: 'Factorial Burst' },
    ko: '표식 폭발. 처치 시 주변으로 연쇄 폭발, 최대 4회', en: 'Explosive mark; chains on kill up to 4', lv3: { ko: '연쇄 최대 7회', en: 'Chains up to 7' } },
  sigma:  { sym: 'Σ',   part: 3, mana: 32, cd: 10, pow: 0.8, color: '#a0c4ff', name: { ko: '시그마 레인', en: 'Sigma Rain' },
    ko: '지정 지점에 빛 창 10개 연속 낙하', en: '10 light spears rain down', lv3: { ko: '창 16개', en: '16 spears' } },
  pct:    { sym: '%',   part: 3, mana: 30, cd: 14, pow: 3.0, color: '#e63946', name: { ko: '퍼센트 엑시큐트', en: 'Percent Execute' },
    ko: '체력 25% 이하 적 즉시 처치 (보스는 큰 피해)', en: 'Executes enemies under 25% HP', lv3: { ko: '기준 35%', en: 'Threshold 35%' } },
  inf:    { sym: '∞',   part: 4, mana: 40, cd: 12, pow: 0.9, color: '#c77dff', name: { ko: '인피니티 루프', en: 'Infinity Loop' },
    ko: '벽에 무한히 튕기는 구체, 5초', en: 'An orb that bounces endlessly for 5s', lv3: { ko: '구체 2개', en: '2 orbs' } },
  lim:    { sym: 'lim', part: 4, mana: 45, cd: 20, pow: 0,   color: '#e0e0e0', name: { ko: '리밋 브레이크', en: 'Limit Break' },
    ko: '주변 시간 감속 3초 (적과 탄환 70% 감속)', en: 'Slows time around you for 3s', lv3: { ko: '감속 중 공격속도 +30%', en: '+30% attack speed during' } },
  integ:  { sym: '∫',   part: 4, mana: 40, cd: 11, pow: 2.2, color: '#ffd166', name: { ko: '인티그럴 웨이브', en: 'Integral Wave' },
    ko: '충전 후 부채꼴 파동. 충전 중 받은 피해만큼 위력 증가', en: 'Charge then release a wave; stronger if hit', lv3: { ko: '파동이 2번', en: 'Two waves' } },
};
export const SKILL_IDS = Object.keys(SKILLS);
export const BASE_SKILL_POOL = ['plus', 'minus', 'times', 'divide', 'power', 'fact'];
export const SKILL_UNLOCK_COST = { root: 40, pi: 50, sigma: 70, pct: 80, inf: 100, lim: 110, integ: 120 };

// 무기 20종. tier 0 = 시작, 4 = 전설
export const WEAPONS = {
  w_sword0: { job: 'sword', tier: 0, atk: 10, name: { ko: '러스티 소드', en: 'Rusty Sword' }, trait: null },
  w_sword1: { job: 'sword', tier: 1, atk: 16, name: { ko: '스톤 브레이커', en: 'Stone Breaker' }, trait: 'shards', d: { ko: '3타째에 바위 파편이 튐', en: '3rd hit throws rock shards' } },
  w_sword2: { job: 'sword', tier: 2, atk: 24, name: { ko: '루트 클레이모어', en: 'Root Claymore' }, trait: 'rootHit', d: { ko: '베기 끝에 0.5초 속박', en: 'Roots for 0.5s' } },
  w_sword3: { job: 'sword', tier: 3, atk: 34, name: { ko: '프로스트 엣지', en: 'Frost Edge' }, trait: 'frost', d: { ko: '타격 시 둔화, 3중첩이면 빙결', en: 'Slows; 3 stacks freeze' } },
  w_sword4: { job: 'sword', tier: 4, atk: 48, name: { ko: '인피니트 블레이드', en: 'Infinite Blade' }, trait: 'combo', d: { ko: '콤보 유지 시 타격마다 공격력 +2% (최대 40%)', en: '+2% ATK per hit while comboing (max 40%)' } },
  w_mage0: { job: 'mage', tier: 0, atk: 8, name: { ko: '견습생 완드', en: "Apprentice's Wand" }, trait: null },
  w_mage1: { job: 'mage', tier: 1, atk: 13, name: { ko: '이그나이트 로드', en: 'Ignite Rod' }, trait: 'burn', d: { ko: '마력탄이 화상을 남김', en: 'Bolts burn' } },
  w_mage2: { job: 'mage', tier: 2, atk: 19, name: { ko: '스퀘어 오브', en: 'Square Orb' }, trait: 'bigBolt', d: { ko: '마력탄 크기 1.5배', en: 'Bolts x1.5 size' } },
  w_mage3: { job: 'mage', tier: 3, atk: 27, name: { ko: '크리스탈 스태프', en: 'Crystal Staff' }, trait: 'tri', d: { ko: '마력탄 3발 부채꼴', en: '3-bolt spread' } },
  w_mage4: { job: 'mage', tier: 4, atk: 38, name: { ko: '코덱스 오브 제로', en: 'Codex of Zero' }, trait: 'cheap', d: { ko: '마나 소모 25% 감소', en: '-25% mana cost' } },
  w_arch0: { job: 'archer', tier: 0, atk: 9, name: { ko: '숏 보우', en: 'Short Bow' }, trait: null },
  w_arch1: { job: 'archer', tier: 1, atk: 14, name: { ko: '헌터 보우', en: 'Hunter Bow' }, trait: 'quick', d: { ko: '차지 시간 20% 단축', en: '-20% charge time' } },
  w_arch2: { job: 'archer', tier: 2, atk: 21, name: { ko: '바인 보우', en: 'Vine Bow' }, trait: 'poisonArrow', d: { ko: '최대 차지 화살이 독 장판을 남김', en: 'Full charge leaves poison' } },
  w_arch3: { job: 'archer', tier: 3, atk: 30, name: { ko: '아이시클 롱보우', en: 'Icicle Longbow' }, trait: 'iceCrit', d: { ko: '치명타 시 얼음 화살 2발 추가', en: 'Crits fire 2 ice arrows' } },
  w_arch4: { job: 'archer', tier: 4, atk: 42, name: { ko: '애로우 오브 리밋', en: 'Arrow of Limit' }, trait: 'homing', d: { ko: '화살이 가장 가까운 적을 유도', en: 'Arrows home in' } },
  w_pri0: { job: 'priest', tier: 0, atk: 9, name: { ko: '우든 메이스', en: 'Wooden Mace' }, trait: null },
  w_pri1: { job: 'priest', tier: 1, atk: 13, name: { ko: '캔들 스태프', en: 'Candle Staff' }, trait: 'bright', d: { ko: '주변 밝기 증가', en: 'Brighter light' } },
  w_pri2: { job: 'priest', tier: 2, atk: 19, name: { ko: '블룸 셉터', en: 'Bloom Scepter' }, trait: 'healUp', d: { ko: '회복량 +20%', en: '+20% healing' } },
  w_pri3: { job: 'priest', tier: 3, atk: 27, name: { ko: '세이크리드 벨', en: 'Sacred Bell' }, trait: 'shield', d: { ko: '타격 시 아군 보호막 5', en: 'Hits shield allies for 5' } },
  w_pri4: { job: 'priest', tier: 4, atk: 38, name: { ko: '헤일로 오브 유닛', en: 'Halo of Unit' }, trait: 'revive', d: { ko: '아군 부활 시간 50% 단축', en: '-50% revive time' } },
};

// 방어구: 세트 4종 × 3부위
export const ARMOR_SETS = {
  miner:  { part: 1, name: { ko: '더트 마이너 세트', en: 'Dirt Miner Set' }, bonus: { ko: '받는 피해 −8%', en: '-8% damage taken' } },
  ranger: { part: 2, name: { ko: '그로브 레인저 세트', en: 'Grove Ranger Set' }, bonus: { ko: '3초 동안 피격되지 않으면 초당 체력 2 회복', en: 'Regen 2 HP/s after 3s unhit' } },
  frost:  { part: 3, name: { ko: '프로스트 가드 세트', en: 'Frost Guard Set' }, bonus: { ko: '피격 시 20% 확률로 주변 적 빙결 1초', en: '20%: freeze nearby on hit' } },
  void:   { part: 4, name: { ko: '보이드 워커 세트', en: 'Void Walker Set' }, bonus: { ko: '대시 경로에 별빛 잔상 피해', en: 'Dash trail deals damage' } },
};
export const ARMORS = {
  a_miner_h: { set: 'miner', slot: 'head', def: 3, name: { ko: '마이너 헬멧', en: 'Miner Helmet' }, bonus: { light: 0.25 }, d: { ko: '시야(빛) 확대', en: 'Wider light' } },
  a_miner_b: { set: 'miner', slot: 'body', def: 5, name: { ko: '레더 에이프런', en: 'Leather Apron' } },
  a_miner_f: { set: 'miner', slot: 'feet', def: 2, name: { ko: '워크 부츠', en: 'Work Boots' }, bonus: { spd: 0.05 }, d: { ko: '이동속도 +5%', en: '+5% speed' } },
  a_ranger_h: { set: 'ranger', slot: 'head', def: 5, name: { ko: '리프 후드', en: 'Leaf Hood' }, bonus: { mreg: 0.1 }, d: { ko: '마나 회복 +10%', en: '+10% mana regen' } },
  a_ranger_b: { set: 'ranger', slot: 'body', def: 8, name: { ko: '바크 베스트', en: 'Bark Vest' } },
  a_ranger_f: { set: 'ranger', slot: 'feet', def: 3, name: { ko: '모스 샌들', en: 'Moss Sandals' }, bonus: { dashcd: 0.1 }, d: { ko: '대시 쿨 −10%', en: '-10% dash CD' } },
  a_frost_h: { set: 'frost', slot: 'head', def: 7, name: { ko: '아이스 크라운', en: 'Ice Crown' }, bonus: { crit: 0.05 }, d: { ko: '치명타 +5%', en: '+5% crit' } },
  a_frost_b: { set: 'frost', slot: 'body', def: 12, name: { ko: '글래시어 메일', en: 'Glacier Mail' } },
  a_frost_f: { set: 'frost', slot: 'feet', def: 5, name: { ko: '슬릿 그리브', en: 'Sleet Greaves' }, bonus: { spd: 0.04 }, d: { ko: '이동속도 +4%', en: '+4% speed' } },
  a_void_h: { set: 'void', slot: 'head', def: 9, name: { ko: '이벤트 호라이즌', en: 'Event Horizon' }, bonus: { sdmg: 0.1 }, d: { ko: '스킬 피해 +10%', en: '+10% skill damage' } },
  a_void_b: { set: 'void', slot: 'body', def: 16, name: { ko: '싱귤래리티 코트', en: 'Singularity Coat' } },
  a_void_f: { set: 'void', slot: 'feet', def: 7, name: { ko: '스타더스트 스텝', en: 'Stardust Step' }, bonus: { spd: 0.1 }, d: { ko: '이동속도 +10%', en: '+10% speed' } },
};
export const ARMOR_AFFIX = [
  { k: 'hp', v: 10, ko: '최대 체력 +10', en: '+10 Max HP' },
  { k: 'mp', v: 10, ko: '최대 마나 +10', en: '+10 Max MP' },
  { k: 'crit', v: 0.03, ko: '치명타 +3%', en: '+3% Crit' },
  { k: 'spd', v: 0.03, ko: '이동속도 +3%', en: '+3% Speed' },
  { k: 'cdr', v: 0.04, ko: '쿨타임 −4%', en: '-4% Cooldown' },
];

// 유물 20종 (r = 등급 0일반 1희귀 3전설)
export const RELICS = {
  r_count:  { r: 0, name: { ko: '카운팅 스톤', en: 'Counting Stone' }, ko: '적 10마리 처치마다 다음 스킬 마나 0', en: 'Every 10 kills, next skill costs 0 mana' },
  r_compass:{ r: 0, name: { ko: '브로큰 컴퍼스', en: 'Broken Compass' }, ko: '미니맵에 출구와 NPC가 처음부터 표시됨', en: 'Minimap reveals exit and NPCs' },
  r_dice:   { r: 0, name: { ko: '럭키 다이스', en: 'Lucky Dice' }, ko: '치명타율 +7%', en: '+7% crit' },
  r_lantern:{ r: 0, name: { ko: '오일 랜턴', en: 'Oil Lantern' }, ko: '빛 반경 +30%, 빛 안의 적 받는 피해 +5%', en: '+30% light; lit enemies take +5%' },
  r_ring:   { r: 0, name: { ko: '아이언 링', en: 'Iron Ring' }, ko: '최대 체력 +20', en: '+20 Max HP' },
  r_pouch:  { r: 0, name: { ko: '머쉬룸 포치', en: 'Mushroom Pouch' }, ko: '포션 효과 +25%', en: '+25% potion effect' },
  r_tooth:  { r: 0, name: { ko: '골드 투스', en: 'Gold Tooth' }, ko: '골드 획득 +20%', en: '+20% gold' },
  r_plug:   { r: 0, name: { ko: '스파크 플러그', en: 'Spark Plug' }, ko: '대시 끝에 작은 전격', en: 'Dash ends with a spark' },
  r_glass:  { r: 1, name: { ko: '하프 모래시계', en: 'Half Hourglass' }, ko: '쿨타임 −12%', en: '-12% cooldowns' },
  r_mirror: { r: 1, name: { ko: '미러 셸', en: 'Mirror Shell' }, ko: '투사체 피해 10% 확률로 반사', en: '10%: reflect projectiles' },
  r_berserk:{ r: 1, name: { ko: '버서커 토큰', en: 'Berserker Token' }, ko: '체력 50% 이하일 때 공격력 +25%', en: '+25% ATK below 50% HP' },
  r_ink:    { r: 1, name: { ko: '블러드 잉크', en: 'Blood Ink' }, ko: '마나가 부족하면 체력으로 대신 지불', en: 'Pay HP when out of mana' },
  r_grav:   { r: 1, name: { ko: '그래비티 코어', en: 'Gravity Core' }, ko: '아이템이 나에게 빨려옴', en: 'Pickups fly to you' },
  r_twin:   { r: 1, name: { ko: '쌍둥이 깃털', en: 'Twin Feather' }, ko: '대시 2회 충전', en: '2 dash charges' },
  r_prime:  { r: 1, name: { ko: '프라임 시드', en: 'Prime Seed' }, ko: '2, 3, 5, 7번째 타격마다 추가 피해 (반복)', en: 'Hits #2,3,5,7 deal bonus damage (loops)' },
  r_zero:   { r: 3, name: { ko: '제로 엠블럼', en: 'Zero Emblem' }, ko: '한 번 죽음을 막고 체력 30%로 부활', en: 'Survive death once at 30% HP' },
  r_golden: { r: 3, name: { ko: '골든 레이쇼', en: 'Golden Ratio' }, ko: '모든 스킬 범위 +16%', en: '+16% skill area' },
  r_oc:     { r: 3, name: { ko: '오버클럭 칩', en: 'Overclock Chip' }, ko: '스킬 피해 +35%, 최대 마나 −30', en: '+35% skill dmg, -30 max MP' },
  r_cannon: { r: 3, name: { ko: '글래스 캐논', en: 'Glass Cannon' }, ko: '공격력 +50%, 받는 피해 +30%', en: '+50% ATK, +30% damage taken' },
  r_frag:   { r: 3, name: { ko: '오퍼레이터 파편', en: 'Operator Fragment' }, ko: '궁극기 충전 +40%', en: '+40% ultimate charge' },
};

export const CONSUMABLES = {
  c_red:    { price: 40, icon: 'potR', name: { ko: '레드 포션', en: 'Red Potion' }, ko: '체력 35% 회복', en: 'Heal 35% HP' },
  c_blue:   { price: 35, icon: 'potB', name: { ko: '블루 포션', en: 'Blue Potion' }, ko: '마나 50% 회복', en: 'Restore 50% MP' },
  c_high:   { price: 90, icon: 'potH', minPart: 3, name: { ko: '하이 포션', en: 'High Potion' }, ko: '체력 70% 회복', en: 'Heal 70% HP' },
  c_smoke:  { price: 45, icon: 'bomb', name: { ko: '스모크 밤', en: 'Smoke Bomb' }, ko: '3초간 적이 나를 놓침', en: 'Enemies lose you for 3s' },
  c_flare:  { price: 25, icon: 'flare', name: { ko: '플레어', en: 'Flare' }, ko: '20초간 주변을 크게 밝힘', en: 'Big light for 20s' },
  c_frozen: { price: 55, icon: 'vial', name: { ko: '프로즌 바이알', en: 'Frozen Vial' }, ko: '주변 적 2초 빙결', en: 'Freeze nearby 2s' },
  c_speed:  { price: 30, icon: 'tonic', name: { ko: '스피드 토닉', en: 'Speed Tonic' }, ko: '10초간 이동속도 +30%', en: '+30% speed 10s' },
  c_cool:   { price: 120, icon: 'chip', name: { ko: '쿨다운 칩', en: 'Cooldown Chip' }, ko: '모든 스킬 쿨타임 초기화', en: 'Reset all cooldowns' },
  c_revive: { price: 100, icon: 'scroll', name: { ko: '리바이브 스크롤', en: 'Revive Scroll' }, ko: '가장 가까운 쓰러진 아군 즉시 부활', en: 'Revive nearest ally' },
  c_reroll: { price: 60, icon: 'cube', name: { ko: '리롤 큐브', en: 'Reroll Cube' }, ko: '다음 보상 선택지를 다시 뽑음 (보상 화면에서 사용)', en: 'Reroll reward choices' },
};

// 일반 몬스터 16종. ai: 행동 패턴, atk: 공격 패턴
export const ENEMIES = {
  slime:    { part: 1, hp: 30,  dmg: 8,  spd: 34, r: 6, ai: 'hop',     atk: 'touch',  split: 'slimelet', col: '#7fd36b', name: { ko: '슬라임 도트', en: 'Slime Dot' } },
  slimelet: { part: 1, hp: 10,  dmg: 5,  spd: 44, r: 4, ai: 'hop',     atk: 'touch',  col: '#9be07f', name: { ko: '꼬마 슬라임', en: 'Slimelet' }, noDrop: true },
  bat:      { part: 1, hp: 22,  dmg: 7,  spd: 70, r: 5, ai: 'swoop',   atk: 'touch',  col: '#9d7bd8', fly: true, name: { ko: '케이브 뱃', en: 'Cave Bat' } },
  goblin:   { part: 1, hp: 48,  dmg: 11, spd: 46, r: 6, ai: 'chase',   atk: 'swing',  curse: true, col: '#a3b85c', name: { ko: '마이너스 고블린', en: 'Minus Goblin' } },
  totem:    { part: 1, hp: 60,  dmg: 8,  spd: 0,  r: 7, ai: 'still',   atk: 'revive', col: '#d4a373', name: { ko: '링어 토템', en: 'Ringer Totem' } },
  crawler:  { part: 2, hp: 90,  dmg: 15, spd: 58, r: 6, ai: 'burrow',  atk: 'touch',  col: '#7a9e5a', name: { ko: '루트 크롤러', en: 'Root Crawler' } },
  spore:    { part: 2, hp: 75,  dmg: 13, spd: 30, r: 7, ai: 'chase',   atk: 'touch',  deathPoison: true, col: '#e07ad8', name: { ko: '스포어 캡', en: 'Spore Cap' } },
  golem:    { part: 2, hp: 160, dmg: 18, spd: 22, r: 9, ai: 'chase',   atk: 'slam',   grow: true, col: '#8d9b87', name: { ko: '스퀘어 골렘', en: 'Square Golem' } },
  spinner:  { part: 2, hp: 85,  dmg: 12, spd: 24, r: 7, ai: 'keep',    atk: 'ring',   col: '#ffafcc', name: { ko: '파이 스피너', en: 'Pi Spinner' } },
  wailer:   { part: 3, hp: 170, dmg: 20, spd: 40, r: 7, ai: 'chase',   atk: 'howl',   col: '#c9d6df', name: { ko: '팩트 웨일러', en: 'Fact Wailer' } },
  sequencer:{ part: 3, hp: 150, dmg: 18, spd: 26, r: 7, ai: 'keep',    atk: 'seq',    col: '#a9d6ff', name: { ko: '아이스 시퀀서', en: 'Ice Sequencer' } },
  mimic:    { part: 3, hp: 220, dmg: 26, spd: 60, r: 8, ai: 'mimic',   atk: 'touch',  col: '#c08b4a', name: { ko: '퍼센트 미믹', en: 'Percent Mimic' } },
  summoner: { part: 3, hp: 140, dmg: 14, spd: 28, r: 7, ai: 'keep',    atk: 'shield', col: '#7fb7e0', name: { ko: '프로스트 서머너', en: 'Frost Summoner' } },
  warper:   { part: 4, hp: 260, dmg: 30, spd: 40, r: 7, ai: 'warp',    atk: 'swing',  col: '#b388ff', name: { ko: '루프 와처', en: 'Loop Watcher' } },
  shade:    { part: 4, hp: 280, dmg: 28, spd: 80, r: 7, ai: 'limit',   atk: 'touch',  col: '#5e548e', name: { ko: '리밋 셰이드', en: 'Limit Shade' } },
  magma:    { part: 4, hp: 320, dmg: 30, spd: 36, r: 8, ai: 'chase',   atk: 'trail',  col: '#ff6b3d', name: { ko: '마그마 인테그럴', en: 'Magma Integral' } },
  eye:      { part: 4, hp: 240, dmg: 34, spd: 20, r: 8, ai: 'keep',    atk: 'laser',  fly: true, col: '#ff4d6d', name: { ko: '보이드 아이', en: 'Void Eye' } },
};

export const BOSSES = {
  counter: { part: 1, hp: 1100, dmg: 14, r: 16, col: '#d4a373', name: { ko: '아리스 더 카운터', en: 'Aris the Counter' },
    line: { ko: '하나, 둘, 셋... 너는 몇 번째 침입자니?', en: 'One, two, three... which intruder are you?' } },
  mother:  { part: 2, hp: 2600, dmg: 20, r: 18, col: '#5ef2c2', name: { ko: '랩트리 루트 마더', en: 'Raptree Root Mother' },
    line: { ko: '뿌리를 보아라. 모든 것은 나에게서 시작됐다.', en: 'Behold the root. All began with me.' } },
  glacier: { part: 3, hp: 5200, dmg: 26, r: 18, col: '#a9d6ff', name: { ko: '글레이셔 팩토리얼', en: 'Glacier Factorial' },
    line: { ko: '(울음소리가 1번, 2번, 6번 울린다)', en: '(It roars once, twice, six times)' } },
  worm:    { part: 4, hp: 9000, dmg: 32, r: 20, col: '#ff6b3d', name: { ko: '리밋리스 웜', en: 'Limitless Wyrm' },
    line: { ko: '끝이 없는 곳에 온 걸 환영한다.', en: 'Welcome to the place without end.' } },
  null:    { part: 5, hp: 16000, dmg: 34, r: 18, col: '#ffe9a8', name: { ko: '널', en: 'NULL' },
    line: { ko: '오류. 오류. 너는 0으로 나눌 수 없는 존재다.', en: 'Error. Error. You cannot be divided by zero.' },
    end: { ko: '계산... 완료.', en: 'Computation... complete.' } },
};
export const BOSS_BY_PART = { 1: 'counter', 2: 'mother', 3: 'glacier', 4: 'worm', 5: 'null' };

export const NPCS = {
  shift:    { col: '#70d6ff', name: { ko: '시프트', en: 'Shift' }, role: { ko: '코어 관리인', en: 'Core Keeper Bot' } },
  anvil:    { col: '#ff9f1c', name: { ko: '앤빌', en: 'Anvil' }, role: { ko: '대장장이', en: 'Blacksmith' } },
  tangent:  { col: '#c77dff', name: { ko: '탄젠트', en: 'Tangent' }, role: { ko: '연구원', en: 'Researcher' } },
  register: { col: '#ffd166', name: { ko: '레지스터', en: 'Register' }, role: { ko: '상인', en: 'Merchant' } },
  moss:     { col: '#80ed99', name: { ko: '모스', en: 'Moss' }, role: { ko: '휴식처 요정', en: 'Rest Fairy' } },
  gambler:  { col: '#e63946', name: { ko: '더 갬블러', en: 'The Gambler' }, role: { ko: '도박사', en: 'Gambler' } },
  echo:     { col: '#bde0fe', name: { ko: '에코', en: 'Echo' }, role: { ko: '탐사자의 유령', en: 'Ghost Explorer' } },
};

export const LINES = {
  shift_first: [
    { ko: '디가... 디가... 어라, 사람이다! 코어가 멈춘 지 1,024일째예요.', en: 'Bzzt... bzzt... oh, a person! The Core has been offline for 1,024 days.' },
    { ko: '흩어진 기호들을 되찾아 주실 수 있나요? 아래로 내려갈수록 어려운 기호가 있어요.', en: 'Could you recover the scattered symbols? Harder ones lie deeper below.' },
    { ko: '가운데 승강기를 타면 PART1로 내려갈 수 있어요. 조심하세요!', en: 'Take the lift in the middle to descend to PART1. Be careful!' },
  ],
  shift_idle: [
    { ko: '직업을 바꾸고 싶으면 저한테 말 거세요.', en: 'Talk to me to change your class.' },
    { ko: '실패는 계산 과정의 일부예요. 다시 풀어봐요.', en: 'Failure is part of the calculation. Try again.' },
  ],
  shift_boss: { ko: '코어 고리가 하나 더 켜졌어요! 따뜻해요... 로봇인데도요.', en: 'Another Core ring lit up! It feels warm... even for a robot.' },
  anvil_rescue: { ko: '망치가 부러졌는데 구해주다니, 두 배로 갚아주지. 아니, 고공격력으로.', en: 'Saved me with a broken hammer? I\'ll repay you double. In attack power.' },
  anvil_up: { ko: '쾅! 이게 바로 대장장이의 곱셈이지.', en: 'CLANG! That\'s a blacksmith\'s multiplication.' },
  anvil_hub: { ko: '던전에서 날 만나면 무기를 강화해 주지. 골드만 가져와.', en: 'Find me in the dungeon and I\'ll upgrade your weapon. Bring gold.' },
  tangent: { ko: '모든 곡선에는 닿는 직선이 있어요. 당신의 성장도 그런 거죠.', en: 'Every curve has a line that touches it. So does your growth.' },
  register: { ko: '냐옹. 가격은 정가야. 할인은 안 돼. 어차피 너는 다음 판에 저 골드 다 못 가져가잖아.', en: 'Meow. Fixed prices. No discounts. You can\'t take gold home anyway.' },
  moss: { ko: '쉬었다 가세요. 이 아래는 더 어두워요.', en: 'Rest a while. It gets darker below.' },
  gambler: { ko: '확률은 공정해. 다만 운이 너를 싫어할 뿐이지.', en: 'The odds are fair. Luck just hates you.' },
  echo: {
    1: { ko: '...나도 처음엔 여기서 시작했어. 기호를 하나씩 모으다 보면, 코어가 너를 기억할 거야.', en: '...I started here too. Gather the symbols one by one, and the Core will remember you.' },
    2: { ko: '뿌리는 아래로 뻗지. 이 동굴도 마찬가지야. 계속 내려가.', en: 'Roots grow downward. So does this cave. Keep going.' },
    3: { ko: '숫자가 폭발적으로 커지는 곳이야. 1, 2, 6, 24... 다음은 뭘까?', en: 'Numbers explode here. 1, 2, 6, 24... what comes next?' },
    4: { ko: '나도 여기까지 왔었어. 널은 계산을 끝내는 걸 두려워해. 끝나면 자기도 사라지니까.', en: 'I made it this far. NULL fears finishing the calculation. It would vanish too.' },
  },
  ending: [
    { ko: '코어가... 완전히 켜졌어요!', en: 'The Core... it\'s fully online!' },
    { ko: '모든 기호가 제자리로 돌아왔어요. 고마워요, 탐사자님.', en: 'Every symbol is back where it belongs. Thank you, explorer.' },
    { ko: '어드밴스드 모드가 열렸어요. 더 깊은 계산에 도전해 보세요!', en: 'Advanced Mode unlocked. Try a deeper calculation!' },
  ],
};

// 영구 강화 스탯 트리
export const TREE = [
  { id: 'hp',   br: { ko: '생존', en: 'Survival' }, name: { ko: '최대 체력', en: 'Max HP' }, max: 5, per: 8, cost: [20, 40, 60, 80, 100], fmt: '+{v}' },
  { id: 'def',  br: { ko: '생존', en: 'Survival' }, name: { ko: '방어', en: 'Defense' }, max: 5, per: 2, cost: [25, 45, 70, 95, 120], fmt: '+{v}' },
  { id: 'pot',  br: { ko: '생존', en: 'Survival' }, name: { ko: '시작 포션', en: 'Starting Potion' }, max: 2, per: 1, cost: [60, 150], fmt: '{v}' },
  { id: 'atk',  br: { ko: '공격', en: 'Offense' }, name: { ko: '공격력', en: 'Attack' }, max: 5, per: 0.04, cost: [25, 45, 70, 95, 120], fmt: '+{p}%' },
  { id: 'crit', br: { ko: '공격', en: 'Offense' }, name: { ko: '치명타율', en: 'Crit Rate' }, max: 3, per: 0.03, cost: [40, 90, 140], fmt: '+{p}%' },
  { id: 'mp',   br: { ko: '연산', en: 'Operation' }, name: { ko: '최대 마나', en: 'Max MP' }, max: 5, per: 10, cost: [20, 40, 60, 80, 100], fmt: '+{v}' },
  { id: 'mreg', br: { ko: '연산', en: 'Operation' }, name: { ko: '마나 회복', en: 'Mana Regen' }, max: 3, per: 0.5, cost: [40, 90, 140], fmt: '+{v}/s' },
  { id: 'gold', br: { ko: '탐험', en: 'Exploration' }, name: { ko: '골드 획득', en: 'Gold Gain' }, max: 3, per: 0.1, cost: [30, 70, 110], fmt: '+{p}%' },
  { id: 'pick', br: { ko: '탐험', en: 'Exploration' }, name: { ko: '보상 선택지', en: 'Reward Choices' }, max: 1, per: 1, cost: [250], fmt: '4' },
];
