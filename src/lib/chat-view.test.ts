import { describe, expect, it } from 'vitest';
import type { GameUIMessage } from '@/lib/ai/tools';
import { createInitialState } from '@/lib/game/state';
import type { GameState } from '@/lib/game/state';
import { committedState, currentChoices, liveState, toDisplayError } from './chat-view';

const initial = createInitialState('アレン', 'warrior');
const at = (overrides: Partial<GameState>): GameState => ({ ...initial, ...overrides });

const user = (id: string, text: string): GameUIMessage => ({
  id,
  role: 'user',
  parts: [{ type: 'text', text }],
});

/** ターンを締めくくったアシスタントのメッセージ（選択肢つき） */
const completedTurn = (
  id: string,
  state: GameState,
  choices = ['進む', '戻る'],
): GameUIMessage => ({
  id,
  role: 'assistant',
  metadata: { state, turnComplete: true },
  parts: [
    { type: 'text', text: '描写' },
    {
      type: 'tool-presentChoices',
      toolCallId: `${id}-c`,
      state: 'output-available',
      input: { choices },
      output: { ok: true, choices },
    },
  ],
});

/** ストリーミング途中のアシスタントのメッセージ（判定まで済んだところ） */
const inProgress = (id: string, stateAfterRoll: GameState): GameUIMessage => ({
  id,
  role: 'assistant',
  parts: [
    {
      type: 'tool-rollCheck',
      toolCallId: `${id}-r`,
      state: 'output-available',
      input: { purpose: 'other', kind: 'power', difficulty: 'normal', reason: '' },
      output: {
        ok: true,
        state: stateAfterRoll,
        check: {
          roll: 10,
          modifier: 3,
          total: 13,
          target: 12,
          success: true,
          critical: false,
          fumble: false,
        },
      },
    },
  ],
});

describe('committedState（次のリクエストに添える状態）', () => {
  it('履歴がなければ初期状態', () => {
    expect(committedState([], initial)).toBe(initial);
  });

  it('最後に完了したターンの状態を使う', () => {
    const messages = [
      user('u1', '始める'),
      completedTurn('a1', at({ turn: 2 })),
      user('u2', '進む'),
      completedTurn('a2', at({ turn: 3, gold: 70 })),
    ];
    expect(committedState(messages, initial)).toMatchObject({ turn: 3, gold: 70 });
  });

  it('途中で止まったターンの変化は使わない（再試行はターン開始時の状態からやり直す）', () => {
    const messages = [
      user('u1', '始める'),
      completedTurn('a1', at({ turn: 2, hp: 30 })),
      user('u2', '進む'),
      inProgress('a2', at({ turn: 2, hp: 10 })),
    ];
    expect(committedState(messages, initial)).toMatchObject({ turn: 2, hp: 30 });
  });
});

describe('liveState（画面に出す状態）', () => {
  it('ストリーミング途中でも、ツールの結果で更新された最新の状態を使う', () => {
    const messages = [
      user('u1', '始める'),
      completedTurn('a1', at({ turn: 2 })),
      user('u2', '進む'),
      inProgress('a2', at({ turn: 2, hp: 10 })),
    ];
    expect(liveState(messages, initial).hp).toBe(10);
  });

  it('ツールの結果がまだなければ、直前に完了したターンの状態', () => {
    const messages = [
      user('u1', '始める'),
      completedTurn('a1', at({ turn: 2, gold: 80 })),
      user('u2', '進む'),
    ];
    expect(liveState(messages, initial)).toMatchObject({ turn: 2, gold: 80 });
  });

  it('失敗したツールの結果は無視する', () => {
    const failed: GameUIMessage = {
      id: 'a1',
      role: 'assistant',
      parts: [
        {
          type: 'tool-updateStatus',
          toolCallId: 'x',
          state: 'output-available',
          input: { action: 'rest', reason: '' },
          output: { ok: false, error: 'ゴールドが足りません' },
        },
      ],
    };
    expect(liveState([user('u1', '宿に泊まる'), failed], initial)).toBe(initial);
  });
});

describe('currentChoices', () => {
  it('最後のターンが選択肢つきで完了していれば、その選択肢', () => {
    const messages = [
      user('u1', '始める'),
      completedTurn('a1', at({ turn: 2 }), ['森へ', '村へ', '港へ']),
    ];
    expect(currentChoices(messages)).toEqual(['森へ', '村へ', '港へ']);
  });

  it('最後がプレイヤーの発言なら選択肢はない（応答待ち）', () => {
    const messages = [
      user('u1', '始める'),
      completedTurn('a1', at({ turn: 2 })),
      user('u2', '森へ'),
    ];
    expect(currentChoices(messages)).toBeNull();
  });

  it('ターンが未完了なら選択肢はない', () => {
    expect(currentChoices([user('u1', '始める'), inProgress('a1', initial)])).toBeNull();
  });

  it('ゲームが終わっていれば選択肢はない', () => {
    const ended = completedTurn('a1', at({ hp: 0, status: 'gameover' }));
    expect(currentChoices([user('u1', '戦う'), ended])).toBeNull();
  });
});

describe('toDisplayError', () => {
  it('API ルートが返した JSON のエラー文を取り出す', () => {
    expect(toDisplayError(new Error('{"error":"モデルが見つかりません。"}'))).toBe(
      'モデルが見つかりません。',
    );
  });

  it('ストリーム中のエラー文（プレーンな文字列）はそのまま使う', () => {
    expect(toDisplayError(new Error('Gemini API が混み合っています。'))).toBe(
      'Gemini API が混み合っています。',
    );
  });

  it('文面がなければ汎用の文面にする', () => {
    expect(toDisplayError(new Error(''))).toContain('再試行');
  });
});

describe('liveState: ツールの出力が使えない場合', () => {
  it('入力待ち（実行前）のツールは無視して、前の状態を使う', () => {
    const pending: GameUIMessage = {
      id: 'a1',
      role: 'assistant',
      parts: [
        {
          type: 'tool-rollCheck',
          toolCallId: 'r',
          state: 'input-available',
          input: { purpose: 'other', kind: 'power', difficulty: 'normal', reason: '' },
        },
      ],
    };
    expect(liveState([user('u1', '始める'), pending], initial)).toBe(initial);
  });

  it('出力の状態が壊れていれば（スキーマ違反）無視する', () => {
    const broken: GameUIMessage = {
      id: 'a1',
      role: 'assistant',
      parts: [
        {
          type: 'tool-updateStatus',
          toolCallId: 'x',
          state: 'output-available',
          input: { action: 'rest', reason: '' },
          output: { ok: true, state: { ...initial, hp: 999 } },
        },
      ],
    };
    expect(liveState([user('u1', '宿に泊まる'), broken], initial)).toBe(initial);
  });
});

describe('currentChoices: 選択肢が失敗している場合', () => {
  it('presentChoices が失敗していれば選択肢はない', () => {
    const message: GameUIMessage = {
      id: 'a1',
      role: 'assistant',
      metadata: { state: at({ turn: 2 }), turnComplete: true },
      parts: [
        {
          type: 'tool-presentChoices',
          toolCallId: 'c',
          state: 'output-available',
          input: { choices: ['A', 'B'] },
          output: { ok: false, error: 'このターンはすでに終了しています' },
        },
      ],
    };
    expect(currentChoices([user('u1', '始める'), message])).toBeNull();
  });

  it('履歴がなければ選択肢はない', () => {
    expect(currentChoices([])).toBeNull();
  });
});

describe('toDisplayError: error 以外の JSON', () => {
  it('error キーのない JSON は、受け取った文字列をそのまま出す', () => {
    expect(toDisplayError(new Error('{"message":"x"}'))).toBe('{"message":"x"}');
  });
});
