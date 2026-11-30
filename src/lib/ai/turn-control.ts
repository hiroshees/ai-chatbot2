/** ループ制御に必要なステップの最小限の形（AI SDK の StepResult と互換） */
export type StepLike = {
  text: string;
  toolCalls: ReadonlyArray<{ toolName: string }>;
};

const TURN_ENDING_TOOLS = new Set(['presentChoices', 'endGame']);

/** presentChoices か endGame を呼んで、ターンを締めくくったか */
export const isTurnEnded = (steps: ReadonlyArray<StepLike>): boolean =>
  steps.some((s) => s.toolCalls.some((call) => TURN_ENDING_TOOLS.has(call.toolName)));

/** このターンで GM が描写を書いたか */
export const hasNarration = (steps: ReadonlyArray<StepLike>): boolean =>
  steps.some((s) => s.text.trim().length > 0);

/** ループを止めてよいか: ターンを締めくくり、かつ描写がある */
export const shouldStopTurn = (steps: ReadonlyArray<StepLike>): boolean =>
  isTurnEnded(steps) && hasNarration(steps);

/**
 * 描写なしでターンを締めくくってしまったか。
 * モデルは判定ツールの直後に描写を飛ばして選択肢を出すことがあるため、
 * その場合はもう1ステップだけ、ツールなしで描写を書かせる。
 */
export const needsNarration = (steps: ReadonlyArray<StepLike>): boolean =>
  isTurnEnded(steps) && !hasNarration(steps);

export const NARRATION_REMINDER =
  '選択肢（または結末）はすでに提示済みです。ツールは呼ばず、このターンの出来事とツールの結果を踏まえた描写（150〜300字）だけを書いてください。';
