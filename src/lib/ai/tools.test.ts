import { describe, expect, it } from 'vitest';
import { createGameSession } from '@/lib/game/session';
import { createInitialState } from '@/lib/game/state';
import { createGameTools, turnMetadataSchema } from './tools';

const state = createInitialState('アレン', 'warrior');
/** 出目を固定した乱数（出目 15） */
const fixedRng = () => 14 / 20;

// ツール実行時に AI SDK が渡す情報。このアプリのツールは使わないので最小限にする
const options = { toolCallId: 'call-1', messages: [] } as never;

describe('createGameTools', () => {
  it('5つのツールを持ち、それぞれ説明と入力スキーマがある', () => {
    const tools = createGameTools(createGameSession(state, fixedRng));
    expect(Object.keys(tools).sort()).toEqual(
      ['endGame', 'presentChoices', 'rollCheck', 'startBattle', 'updateStatus'].sort(),
    );
    for (const t of Object.values(tools)) {
      expect(t.description).toBeTruthy();
      expect(t.inputSchema).toBeDefined();
    }
  });

  it('ツールの実行はセッションの状態を順に更新する（戦闘開始 → 攻撃 → 撃破）', async () => {
    const session = createGameSession(state, fixedRng);
    const tools = createGameTools(session);

    const started = await tools.startBattle.execute!({ enemyId: 'moleBeast' }, options);
    expect(started).toMatchObject({ ok: true, enemyName: 'モリモグラ' });

    const attacked = await tools.rollCheck.execute!(
      { purpose: 'attack', kind: 'power', difficulty: 'normal', reason: '斬りかかる' },
      options,
    );
    expect(attacked).toMatchObject({ ok: true, attack: { result: 'defeated', reward: 8 } });
    expect(session.getState()).toMatchObject({ gold: 58, battle: null });
  });

  it('updateStatus・presentChoices・endGame もセッションへ渡す', async () => {
    const session = createGameSession({ ...state, hp: 1 }, fixedRng);
    const tools = createGameTools(session);

    await tools.updateStatus.execute!({ action: 'adjust', hp: -1, reason: '罠' }, options);
    expect(session.getState().status).toBe('gameover');
    expect(await tools.presentChoices.execute!({ choices: ['A', 'B'] }, options)).toMatchObject({
      ok: false,
    });
    expect(await tools.endGame.execute!({ result: 'gameover' }, options)).toEqual({
      ok: true,
      result: 'gameover',
    });
  });
});

describe('turnMetadataSchema', () => {
  it('ターン終了時の状態と完了フラグを受け付ける', () => {
    expect(turnMetadataSchema.safeParse({ state, turnComplete: true }).success).toBe(true);
  });

  it('状態が不正なら拒否する', () => {
    expect(
      turnMetadataSchema.safeParse({ state: { ...state, hp: -1 }, turnComplete: true }).success,
    ).toBe(false);
  });
});
