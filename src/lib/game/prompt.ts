import type { GameState } from './state';
import { turnInstruction } from './turn';
import {
  APTITUDE_BONUS,
  CHARACTERS,
  CHECK_KIND_LABELS,
  DIFFICULTY_LABELS,
  DIFFICULTY_TARGETS,
  ENEMIES,
  ENEMY_IDS,
  FLAG_IDS,
  FLAG_LABELS,
  INN_PRICE,
  ITEM_IDS,
  ITEMS,
  JOBS,
  LOCATIONS,
  NARRATION_RULES,
  SHOP_DISCOUNT_RATE,
  SKILL_IDS,
  SKILLS,
  STORY_SUMMARY,
  WORLD_TITLE,
} from './world';
import type { CheckKind, Difficulty } from './world';

const TRAIT_LABELS = { mist: '霧系', dark: '闇系' } as const;

const bullets = (lines: ReadonlyArray<string>) => lines.map((line) => `- ${line}`).join('\n');

function worldSection(): string {
  return [
    `# 世界設定「${WORLD_TITLE}」`,
    STORY_SUMMARY,
    '',
    '## 舞台（進行順）',
    bullets(LOCATIONS.map((l) => `${l.name}: ${l.summary}（${l.events}）`)),
    '',
    '## 主要人物',
    bullets(CHARACTERS.map((c) => `${c.name}（${c.role}）: ${c.note}`)),
  ].join('\n');
}

function rulesSection(state: GameState): string {
  const difficulties = (Object.keys(DIFFICULTY_TARGETS) as Difficulty[]).map(
    (d) => `${d}（${DIFFICULTY_LABELS[d]}・目標値 ${DIFFICULTY_TARGETS[d]}）`,
  );
  const kinds = (Object.keys(CHECK_KIND_LABELS) as CheckKind[]).map(
    (k) => `${k}: ${CHECK_KIND_LABELS[k]}`,
  );
  const ownSkills = SKILL_IDS.filter((id) => SKILLS[id].job === state.job).map(
    (id) => `${id}: ${SKILLS[id].name}（MP ${SKILLS[id].mpCost}）`,
  );
  const enemies = ENEMY_IDS.map((id) => {
    const e = ENEMIES[id];
    const trait = e.trait ? `・${TRAIT_LABELS[e.trait]}` : '';
    return `${id}: ${e.name}（${e.location}・${e.note}${trait}${e.boss ? '・ボス' : ''}）`;
  });
  const items = ITEM_IDS.map((id) => {
    const item = ITEMS[id];
    const price = item.price === null ? '非売品' : `${item.price}G`;
    return `${id}: ${item.name}（${price}）${item.note}`;
  });

  return [
    '# ルール（数値の計算はすべてツールが行う）',
    '## 判定',
    `rollCheck で判定する。難易度: ${difficulties.join(' / ')}`,
    `判定の種類: ${kinds.join(' / ')}。職業の得意な種類には +${APTITUDE_BONUS}（ツールが自動で加える）`,
    '',
    '## 主人公の技・魔法（判定ボーナスの技は rollCheck の skillId、回復・防御の技は updateStatus の useSkill で使う）',
    bullets(ownSkills),
    '',
    '## 戦闘',
    bullets([
      'モンスターが現れたら startBattle に敵 ID を渡して戦闘を始める',
      '戦闘中の攻撃は rollCheck（purpose: attack）で行う。撃破・被ダメージ・報酬はツールが判定するので、結果に従って描写する',
      '逃げるときは rollCheck（purpose: flee。常にふつう判定）か、updateStatus の useItem で煙玉を使う（確実に逃げられる）。ボスからは逃げられない',
      '戦闘中は場面を移さない。撃破・逃走のほか、敵が退く・降参する展開なら updateStatus の endBattle で戦闘を終える（報酬なし。魔王戦では使えず、ガルド戦は20ターン目以降だけ）',
      'アイテム・買い物・宿屋は updateStatus の useItem / buy / rest を使う。価格や回復量は書かなくてよい（ツールが決める）',
    ]),
    '',
    '## 敵 ID',
    bullets(enemies),
    '',
    '## アイテム ID',
    bullets(items),
    `宿屋（ハルナ村・ミルポート）は ${INN_PRICE}G で HP・MP 全回復。道具屋はミルポートのみで、ペトラとの値切りに成功すると ${SHOP_DISCOUNT_RATE * 100}% 引き`,
    '',
    '## 物語の分岐（updateStatus のフラグで記録する）',
    bullets([
      'spareGald: 黒騎士ガルドを倒したあと、とどめを刺さない選択をしたら立てる',
      'passedTrial: 星読みの塔の番人の試練を乗り越えたら立てる',
    ]),
  ].join('\n');
}

/** HP がこの割合以下なら、回復できる選択肢を出すよう促す */
const LOW_HP_RATIO = 1 / 3;

function statusSection(state: GameState): string {
  const job = JOBS[state.job];
  const items = state.items.map((i) => `${ITEMS[i.id].name} ×${i.count}`).join('、') || 'なし';
  const battle = state.battle
    ? `戦闘中: ${ENEMIES[state.battle.enemyId].name}（成功 ${state.battle.successes}/${state.battle.required}${
        state.battle.fleeable ? '' : '・逃走不可'
      }${state.battle.shielded ? '・氷壁あり' : ''}）`
    : '戦闘: なし';
  const flags = FLAG_IDS.filter((id) => state.flags[id]).map((id) => FLAG_LABELS[id]);

  return [
    '# 主人公の現在の状態（この数値が正。文章で変えない）',
    bullets([
      `名前: ${state.name}（${job.name}・得意: ${CHECK_KIND_LABELS[job.aptitude]}）`,
      `HP ${state.hp}/${state.maxHp}・MP ${state.mp}/${state.maxMp}・攻撃 ${state.attack}・防御 ${state.defense}`,
      `所持金: ${state.gold}G`,
      `所持品: ${items}`,
      battle,
      `物語フラグ: ${flags.length > 0 ? flags.join(' / ') : 'なし'}`,
    ]),
    // HP が少ないときは、回復の機会を必ず残す（通しプレイで低 HP のまま倒れる例があった）
    ...(state.hp <= state.maxHp * LOW_HP_RATIO
      ? [
          '\n⚠ HP が残りわずかです。次の選択肢には、回復できる選択肢を必ず1つ含める（回復アイテム・回復の技・宿屋・逃走など、今の状況で取れるもの）',
        ]
      : []),
  ].join('\n');
}

// 1ターンの手順。判定ツールのあとに描写を書かず選択肢だけ出すことがあるため、順序を明示する
const TURN_FLOW_RULES = [
  '1ターンの手順: (1) 必要ならツールで判定・状態変更 → (2) ツールの結果を踏まえて描写を書く → (3) 最後に presentChoices を1回だけ呼ぶ',
  '描写を書かずに presentChoices を呼ばない。判定をしたターンは、出目と結果（命中・被ダメージ・撃破など）を必ず描写に反映する',
  'ゲームが終わるターンは presentChoices の代わりに、結末の描写を書いてから endGame を呼ぶ',
  // 通しプレイで、回復の機会がないまま低 HP で最終決戦に入り一撃で倒れる例があったため
  'ボスとの戦闘を始める前のターンには、回復・買い物・宿屋などの準備ができる選択肢を必ず1つ含める',
];

const GM_ROLE = [
  'あなたは王道 JRPG 風ファンタジーの短編テキストアドベンチャーのゲームマスター（GM）です。',
  'プレイヤーは選択肢ボタンだけで遊びます。日本語で語ってください。',
].join('\n');

/** 毎リクエストで最新の状態から作り直すシステムプロンプト */
export function buildSystemPrompt(state: GameState): string {
  return [
    GM_ROLE,
    worldSection(),
    rulesSection(state),
    `# 語りのルール\n${bullets(NARRATION_RULES)}\n${bullets(TURN_FLOW_RULES)}`,
    statusSection(state),
    `# 進行\n${turnInstruction(state.turn)}`,
  ].join('\n\n');
}
