import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameUIMessage } from '@/lib/ai/tools';
import type { GameState } from '@/lib/game/state';
import { SAVE_KEY, loadGame } from '@/lib/storage';
import { chatResponse, errorResponse, stateOf } from '@/test/chat-stream';
import type { ScriptedTurn } from '@/test/chat-stream';
import { Adventure } from './Adventure';
import { START_MESSAGE } from './StoryLog';

type SentBody = { messages: GameUIMessage[]; state: GameState };

/** /api/chat への送信を記録し、用意した応答を順に返す fetch に差し替える */
function mockChat(...responses: Array<() => Response>) {
  const sent: SentBody[] = [];
  const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)) as SentBody);
    const next = responses.shift();
    if (!next) throw new Error('想定外の送信');
    return next();
  });
  vi.stubGlobal('fetch', fetchMock);
  return { sent, fetchMock };
}

const turn = (t: ScriptedTurn) => () => chatResponse(t);

const initial = stateOf('warrior');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Adventure: 新しいゲーム', () => {
  it('最初のターンを自動で1回だけ始め、描写と選択肢を表示する', async () => {
    const { sent } = mockChat(
      turn({
        text: 'ハルナ村の朝。',
        state: stateOf('warrior', { turn: 2 }),
        choices: ['森へ', '村へ'],
      }),
    );
    render(<Adventure initialState={initial} initialMessages={[]} onExit={() => {}} />);

    expect(await screen.findByText('ハルナ村の朝。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '▶ 森へ' })).toBeEnabled();
    expect(screen.getByText('ターン 2 / 30')).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0].state).toEqual(initial);
    expect(sent[0].messages[0].parts[0]).toMatchObject({ text: START_MESSAGE });
  });

  it('ターンが完了したらオートセーブする', async () => {
    mockChat(turn({ text: '朝。', state: stateOf('warrior', { turn: 2 }), choices: ['A', 'B'] }));
    render(<Adventure initialState={initial} initialMessages={[]} onExit={() => {}} />);
    await screen.findByText('朝。');

    await waitFor(() => expect(loadGame(window.localStorage)?.state.turn).toBe(2));
    expect(loadGame(window.localStorage)?.messages).toHaveLength(2);
  });

  it('選択肢を選ぶと、その行動と完了したターンの状態を送る', async () => {
    const { sent } = mockChat(
      turn({
        text: '朝。',
        state: stateOf('warrior', { turn: 2, gold: 60 }),
        choices: ['森へ', '村へ'],
      }),
      turn({
        text: '森に入った。',
        state: stateOf('warrior', { turn: 3, gold: 60 }),
        choices: ['進む', '戻る'],
      }),
    );
    render(<Adventure initialState={initial} initialMessages={[]} onExit={() => {}} />);
    await userEvent.click(await screen.findByRole('button', { name: '▶ 森へ' }));

    expect(await screen.findByText('森に入った。')).toBeInTheDocument();
    expect(screen.getByText('▶ 森へ')).toBeInTheDocument();
    expect(sent[1].state).toMatchObject({ turn: 2, gold: 60 });
    expect(sent[1].messages.at(-1)?.parts[0]).toMatchObject({ text: '森へ' });
  });
});

describe('Adventure: つづきから', () => {
  it('保存済みの履歴があれば自動送信せず、そのまま選択肢を表示する', async () => {
    const { fetchMock } = mockChat();
    const messages: GameUIMessage[] = [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: START_MESSAGE }] },
      {
        id: 'a1',
        role: 'assistant',
        metadata: { state: stateOf('warrior', { turn: 2 }), turnComplete: true },
        parts: [
          { type: 'text', text: '保存された描写。' },
          {
            type: 'tool-presentChoices',
            toolCallId: 'c',
            state: 'output-available',
            input: { choices: ['続ける', 'やめる'] },
            output: { ok: true, choices: ['続ける', 'やめる'] },
          },
        ],
      },
    ];
    render(<Adventure initialState={initial} initialMessages={messages} onExit={() => {}} />);

    expect(screen.getByText('保存された描写。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '▶ 続ける' })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Adventure: エラーと再試行', () => {
  it('API がエラーを返したらメッセージと再試行ボタンを出し、再試行で同じ状態から送り直す', async () => {
    const { sent } = mockChat(
      () => errorResponse(429, 'Gemini API が混み合っています。'),
      turn({ text: '朝。', state: stateOf('warrior', { turn: 2 }), choices: ['A', 'B'] }),
    );
    render(<Adventure initialState={initial} initialMessages={[]} onExit={() => {}} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Gemini API が混み合っています。');
    await userEvent.click(screen.getByRole('button', { name: '再試行' }));

    expect(await screen.findByText('朝。')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(sent).toHaveLength(2);
    expect(sent[1].state).toEqual(initial);
  });

  it('選択肢が出ずにターンが終わったら「途中で止まりました」と再試行ボタンを出す', async () => {
    mockChat(
      turn({ text: '……', state: initial, turnComplete: false }),
      turn({ text: '朝。', state: stateOf('warrior', { turn: 2 }), choices: ['A', 'B'] }),
    );
    render(<Adventure initialState={initial} initialMessages={[]} onExit={() => {}} />);

    expect(await screen.findByText('GM の応答が途中で止まりました。')).toBeInTheDocument();
    expect(loadGame(window.localStorage)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '再試行' }));
    expect(await screen.findByRole('button', { name: '▶ A' })).toBeInTheDocument();
  });
});

describe('Adventure: エンディング', () => {
  it('ゲームオーバーになったら GAME OVER を表示し、セーブを消す', async () => {
    window.localStorage.setItem(SAVE_KEY, 'old-save');
    const onExit = vi.fn();
    mockChat(
      turn({
        text: '霧に飲まれた。',
        state: stateOf('warrior', { hp: 0, status: 'gameover', turn: 9 }),
        tools: [
          {
            name: 'endGame',
            input: { result: 'gameover' },
            output: { ok: true, result: 'gameover' },
          },
        ],
      }),
    );
    render(<Adventure initialState={initial} initialMessages={[]} onExit={onExit} />);

    const ending = await screen.findByRole('region', { name: 'エンディング' });
    expect(ending).toHaveTextContent('GAME OVER');
    expect(ending).toHaveTextContent('9 ターンの冒険');
    expect(screen.queryByRole('navigation', { name: '選択肢' })).not.toBeInTheDocument();
    await waitFor(() => expect(window.localStorage.getItem(SAVE_KEY)).toBeNull());

    await userEvent.click(screen.getByRole('button', { name: 'タイトルへ戻る' }));
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('魔王を倒したら GAME CLEAR を表示する', async () => {
    mockChat(
      turn({
        text: '宝珠の光が霧を晴らした。',
        state: stateOf('warrior', { status: 'cleared', turn: 25 }),
        tools: [
          { name: 'endGame', input: { result: 'clear' }, output: { ok: true, result: 'clear' } },
        ],
      }),
    );
    render(<Adventure initialState={initial} initialMessages={[]} onExit={() => {}} />);

    const ending = await screen.findByRole('region', { name: 'エンディング' });
    expect(ending).toHaveTextContent('GAME CLEAR');
    expect(ending).toHaveTextContent('アレンの名は、勇者として語り継がれていく。');
  });
});
