// 世界設定の定数。内容は docs/world.md を正とし、数値を変えるときは両方を更新する。
// 固有名詞はすべてオリジナル（既存作品の名称は使わない）。

export const WORLD_TITLE = '黒霧と暁の宝珠';

export const STORY_SUMMARY = [
  'ベルフォート王国は、魔王ヴァルグリムが放った「黒い霧」に覆われつつある。',
  '霧を晴らす力を持つ国宝「暁の宝珠」は魔王に奪われ、北の果てにある黒霧の城に封じられた。',
  '辺境のハルナ村で育った主人公は、村長に託された古い地図を手に、宝珠を取り戻す旅に出る。',
  '最終目標は、黒霧の城で魔王ヴァルグリムを倒し、暁の宝珠を取り戻すこと。',
].join('\n');

export const LOCATIONS = [
  {
    name: 'ハルナ村',
    summary: '主人公の故郷。のどかな農村',
    events: '旅立ち、初期装備・アイテム受け取り',
  },
  {
    name: 'ささやきの森',
    summary: '霧が薄く漂う森。木々が噂話をする',
    events: '最初の戦闘、迷い道の判定',
  },
  { name: '港町ミルポート', summary: '王国一にぎやかな港町', events: '宿屋・道具屋、塔の情報収集' },
  { name: '星読みの塔', summary: '古代の天文学者が建てた遺跡', events: '中ボス戦、「星の鍵」入手' },
  { name: '黒霧の城', summary: '北の断崖に建つ魔王の居城。星の鍵で開く', events: '最終決戦' },
] as const;

export const CHARACTERS = [
  {
    name: 'オルド',
    role: 'ハルナ村の村長',
    note: '主人公に地図と癒やしの葉を託す。おしゃべりで心配性',
  },
  {
    name: 'ペトラ',
    role: 'ミルポートの道具屋',
    note: '商売上手。値切り交渉（判定）に応じることがある',
  },
  {
    name: 'ザイラス',
    role: '星読みの塔の番人（老賢者）',
    note: '魔王の弱点「宝珠の光」を教える。試練を課す',
  },
  {
    name: 'ガルド',
    role: '魔王の配下・黒騎士',
    note: '星読みの塔の中ボス。誇り高く、倒されると改心のそぶりを見せる',
  },
  { name: 'ヴァルグリム', role: '魔王', note: '黒い霧の主。宝珠の光を恐れている' },
] as const;

// ---- 判定 ----

/** 判定の種類。職業ごとに1つ得意な種類があり、得意判定には +3 の修正がつく */
export const CHECK_KINDS = ['power', 'wisdom', 'heart'] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

export const CHECK_KIND_LABELS: Record<CheckKind, string> = {
  power: '力（戦闘・突破）',
  wisdom: '知恵（魔法・謎解き）',
  heart: '心（交渉・回復・看破）',
};

export const APTITUDE_BONUS = 3;

export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_TARGETS: Record<Difficulty, number> = {
  easy: 8,
  normal: 12,
  hard: 16,
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'やさしい',
  normal: 'ふつう',
  hard: 'むずかしい',
};

// ---- 職業 ----

export const JOB_IDS = ['warrior', 'mage', 'priest'] as const;
export type JobId = (typeof JOB_IDS)[number];

export type Job = {
  name: string;
  hp: number;
  mp: number;
  attack: number;
  defense: number;
  gold: number;
  aptitude: CheckKind;
};

export const JOBS: Record<JobId, Job> = {
  warrior: { name: '戦士', hp: 30, mp: 6, attack: 8, defense: 6, gold: 50, aptitude: 'power' },
  mage: { name: '魔法使い', hp: 18, mp: 20, attack: 3, defense: 3, gold: 50, aptitude: 'wisdom' },
  priest: { name: '僧侶', hp: 24, mp: 16, attack: 5, defense: 5, gold: 50, aptitude: 'heart' },
};

// ---- 敵の系統・技 ----

export const ENEMY_TRAITS = ['mist', 'dark'] as const;
export type EnemyTrait = (typeof ENEMY_TRAITS)[number];

export const SKILL_IDS = [
  'mightySlash',
  'blaze',
  'frostWall',
  'healingPrayer',
  'banishingLight',
] as const;
export type SkillId = (typeof SKILL_IDS)[number];

export type SkillEffect =
  /** 判定ボーナス。weakTo の系統の敵には traitBonus を使う */
  | { type: 'checkBonus'; bonus: number; weakTo?: EnemyTrait; traitBonus?: number }
  | { type: 'heal'; amount: number }
  /** 次に受けるダメージを0にする（戦闘中のみ） */
  | { type: 'shield' };

export type Skill = { name: string; job: JobId; mpCost: number; effect: SkillEffect };

export const SKILLS: Record<SkillId, Skill> = {
  mightySlash: {
    name: '渾身斬り',
    job: 'warrior',
    mpCost: 3,
    effect: { type: 'checkBonus', bonus: 5 },
  },
  blaze: {
    name: 'ブレイズ',
    job: 'mage',
    mpCost: 4,
    effect: { type: 'checkBonus', bonus: 5, weakTo: 'mist', traitBonus: 8 },
  },
  frostWall: { name: 'フロストウォール', job: 'mage', mpCost: 5, effect: { type: 'shield' } },
  healingPrayer: {
    name: '癒やしの祈り',
    job: 'priest',
    mpCost: 4,
    effect: { type: 'heal', amount: 12 },
  },
  banishingLight: {
    name: '退魔の光',
    job: 'priest',
    mpCost: 6,
    effect: { type: 'checkBonus', bonus: 5, weakTo: 'dark', traitBonus: 8 },
  },
};

// ---- モンスター ----

export const ENEMY_IDS = [
  'moleBeast',
  'mistMonk',
  'clockCrab',
  'starEaterBat',
  'gald',
  'shadowHound',
  'valgrim',
] as const;
export type EnemyId = (typeof ENEMY_IDS)[number];

export type Enemy = {
  name: string;
  location: string;
  note: string;
  trait?: EnemyTrait;
  /** 撃破に必要な成功回数 */
  required: number;
  attack: number;
  reward: number;
  /** ボスは逃走不可 */
  boss: boolean;
};

export const ENEMIES: Record<EnemyId, Enemy> = {
  moleBeast: {
    name: 'モリモグラ',
    location: 'ささやきの森',
    note: '地面から飛び出す大モグラ',
    required: 1,
    attack: 6,
    reward: 8,
    boss: false,
  },
  mistMonk: {
    name: 'キリボウズ',
    location: 'ささやきの森',
    note: '霧でできた小坊主',
    trait: 'mist',
    required: 1,
    attack: 7,
    reward: 10,
    boss: false,
  },
  clockCrab: {
    name: 'カラクリガニ',
    location: 'ミルポート周辺',
    note: '鉄の甲羅を持つ大ガニ',
    required: 2,
    attack: 9,
    reward: 18,
    boss: false,
  },
  starEaterBat: {
    name: 'ホシクイコウモリ',
    location: '星読みの塔',
    note: '星明かりを食べる蝙蝠',
    trait: 'dark',
    required: 2,
    attack: 10,
    reward: 22,
    boss: false,
  },
  gald: {
    name: '黒騎士ガルド',
    location: '星読みの塔（中ボス）',
    note: '重い大剣を振るう',
    required: 3,
    attack: 12,
    reward: 60,
    boss: true,
  },
  shadowHound: {
    name: 'シャドウハウンド',
    location: '黒霧の城',
    note: '影の猟犬',
    trait: 'dark',
    required: 2,
    attack: 12,
    reward: 30,
    boss: false,
  },
  valgrim: {
    name: '魔王ヴァルグリム',
    location: '黒霧の城（ラスボス）',
    note: '霧をまとう。宝珠の光で弱体化',
    required: 4,
    attack: 15,
    reward: 0,
    boss: true,
  },
};

export const FINAL_BOSS_ID: EnemyId = 'valgrim';

// ---- 物語フラグ ----

export const FLAG_IDS = ['spareGald', 'passedTrial'] as const;
export type FlagId = (typeof FLAG_IDS)[number];

export const FLAG_LABELS: Record<FlagId, string> = {
  spareGald: 'ガルドにとどめを刺さなかった（最終決戦で加勢し、ラスボスの必要成功回数 −1）',
  passedTrial: 'ザイラスの試練に成功した（宝珠の光でラスボスを弱体化。必要成功回数 4 → 3）',
};

// ---- アイテム・施設 ----

export const ITEM_IDS = ['healingLeaf', 'manaDrop', 'smokeBomb', 'starKey'] as const;
export type ItemId = (typeof ITEM_IDS)[number];

export type ItemEffect =
  | { type: 'healHp'; amount: number }
  | { type: 'healMp'; amount: number }
  /** 通常戦闘から確実に逃げる（battle.ts の flee で使う） */
  | { type: 'escape' }
  /** 物語上の鍵。使っても数値は変わらない */
  | { type: 'key' };

export type Item = { name: string; price: number | null; effect: ItemEffect; note: string };

export const ITEMS: Record<ItemId, Item> = {
  healingLeaf: {
    name: '癒やしの葉',
    price: 10,
    effect: { type: 'healHp', amount: 15 },
    note: 'HP を 15 回復',
  },
  manaDrop: {
    name: '魔力の雫',
    price: 25,
    effect: { type: 'healMp', amount: 10 },
    note: 'MP を 10 回復',
  },
  smokeBomb: {
    name: '煙玉',
    price: 15,
    effect: { type: 'escape' },
    note: '通常戦闘から確実に逃げる',
  },
  starKey: {
    name: '星の鍵',
    price: null,
    effect: { type: 'key' },
    note: '黒霧の城の扉を開く（塔で入手）',
  },
};

export const STARTING_ITEMS: ReadonlyArray<{ id: ItemId; count: number }> = [
  { id: 'healingLeaf', count: 2 },
];

/** 宿屋（ハルナ村・ミルポート）の料金。HP・MP 全回復 */
export const INN_PRICE = 20;
/** 道具屋（ミルポートのみ）で値切りに成功したときの割引率 */
export const SHOP_DISCOUNT_RATE = 0.2;

// ---- 物語の進行 ----

export const CHAPTERS = [
  { from: 1, to: 4, name: '序章', summary: 'ハルナ村で旅立ち → ささやきの森で初戦闘' },
  { from: 5, to: 10, name: '第1章', summary: '港町ミルポートで準備・情報収集。塔の存在を知る' },
  {
    from: 11,
    to: 19,
    name: '第2章',
    summary: '星読みの塔を攻略。ザイラスの試練、ガルド戦、星の鍵入手',
  },
  { from: 20, to: 30, name: '終章', summary: '黒霧の城へ。魔王ヴァルグリムとの最終決戦' },
] as const;

export const NARRATION_RULES = [
  '1ターンの描写は 150〜300 字。情景 → 出来事 → 次の行動を促す一文、の順に書く',
  '毎ターン最後に presentChoices で 2〜4 個の選択肢を出す。危険な選択肢とおだやかな選択肢を混ぜる',
  '数値（ダメージ・回復・ゴールド）は必ずツールで反映し、文章だけで変えない',
  'この資料にない固有名詞を出す場合も、既存作品の名称は使わない',
  '明るく王道のトーン。ユーモアのある村人や商人、緊張感のあるボス戦',
] as const;
