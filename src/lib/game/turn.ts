import { fail, ok } from './state';
import type { GameState, Result } from './state';
import { CHAPTERS } from './world';

/** このターンからクライマックス（ボス戦）へ向かわせる */
export const CLIMAX_TURN = 20;
/** このターンで強制的に結末へ向かわせる */
export const FINAL_TURN = 30;

export type TurnPhase = 'normal' | 'climax' | 'finale';

function assertTurn(turn: number): void {
  if (!Number.isInteger(turn) || turn < 1) {
    throw new RangeError(`ターン数は1以上の整数である必要があります: ${turn}`);
  }
}

export function getTurnPhase(turn: number): TurnPhase {
  assertTurn(turn);
  if (turn >= FINAL_TURN) return 'finale';
  if (turn >= CLIMAX_TURN) return 'climax';
  return 'normal';
}

/** ターン数に対応する章。最終章を過ぎても最終章を返す */
export function getChapter(turn: number): (typeof CHAPTERS)[number] {
  assertTurn(turn);
  return CHAPTERS.find((c) => turn >= c.from && turn <= c.to) ?? CHAPTERS[CHAPTERS.length - 1];
}

/** システムプロンプトに入れる、ターン数に応じた GM への指示 */
export function turnInstruction(turn: number): string {
  const chapter = getChapter(turn);
  const header = `現在 ${turn} ターン目（全体の目安は ${FINAL_TURN} ターン）。章: ${chapter.name}（${chapter.summary}）。`;

  switch (getTurnPhase(turn)) {
    case 'normal':
      return `${header}\n章の目安に沿って物語を進めてください。寄り道しすぎず、次の舞台へ向かう選択肢を必ず1つ含めてください。`;
    case 'climax':
      return [
        header,
        'クライマックスです。黒霧の城と魔王ヴァルグリムとの決戦へ物語を向かわせてください。',
        'まだ星読みの塔を攻略していない場合は、ガルドが改心して星の鍵を渡すなどの展開で城へ進めてください（ガルドと戦闘中なら、updateStatus の endBattle で戦闘を終え、adjust で星の鍵を渡す）。',
      ].join('\n');
    case 'finale':
      return [
        header,
        '最終ターンです。どこにいても魔王ヴァルグリムとの最終決戦を始めてください（startBattle を呼ぶ。ほかの敵と戦闘中なら、先に updateStatus の endBattle で終える）。',
        '決着がついたら（撃破または HP が 0）、必ず endGame を呼んで物語を終えてください。',
      ].join('\n');
  }
}

export function advanceTurn(state: GameState): Result<GameState> {
  if (state.status !== 'playing') return fail('ゲームはすでに終了しています');
  return ok({ ...state, turn: state.turn + 1 });
}
