import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadGame, saveGame } from '@/lib/storage';
import { chatResponse, stateOf } from '@/test/chat-stream';
import { GameApp } from './GameApp';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** 1ターン分の応答を返す fetch に差し替える */
function mockFirstTurn() {
  const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const { state } = JSON.parse(String(init?.body));
    return chatResponse({
      text: '冒険が始まった。',
      state: { ...state, turn: 2 },
      choices: ['A', 'B'],
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const saveExisting = () =>
  saveGame(window.localStorage, {
    state: stateOf('priest', { turn: 7, gold: 99 }),
    messages: [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: '冒険を始める' }] },
      {
        id: 'a1',
        role: 'assistant',
        metadata: { state: stateOf('priest', { turn: 7, gold: 99 }), turnComplete: true },
        parts: [{ type: 'text', text: '前回の続き。' }],
      },
    ],
  });

describe('GameApp', () => {
  it('はじめから → キャラ作成 → 冒険の順に進み、選んだ名前と職業で始まる', async () => {
    const fetchMock = mockFirstTurn();
    render(<GameApp />);

    expect(screen.getByRole('button', { name: 'つづきから' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'はじめから' }));
    await userEvent.type(screen.getByLabelText('勇者の名前'), 'リナ');
    await userEvent.click(screen.getByRole('radio', { name: /僧侶/ }));
    await userEvent.click(screen.getByRole('button', { name: '冒険に出る' }));

    expect(await screen.findByText('冒険が始まった。')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'リナ' })).toBeInTheDocument();
    expect(screen.getByText('僧侶')).toBeInTheDocument();
    const { state } = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(state).toMatchObject({ name: 'リナ', job: 'priest', hp: 24 });
  });

  it('キャラ作成からタイトルへ戻れる', async () => {
    render(<GameApp />);
    await userEvent.click(screen.getByRole('button', { name: 'はじめから' }));
    await userEvent.click(screen.getByRole('button', { name: 'タイトルへ戻る' }));
    expect(screen.getByRole('button', { name: 'はじめから' })).toBeInTheDocument();
  });

  it('セーブがあれば「つづきから」で保存した場面から再開する', async () => {
    saveExisting();
    render(<GameApp />);

    await userEvent.click(screen.getByRole('button', { name: 'つづきから' }));
    expect(screen.getByText('前回の続き。')).toBeInTheDocument();
    expect(screen.getByText('99G')).toBeInTheDocument();
    expect(screen.getByText('ターン 7 / 30')).toBeInTheDocument();
  });

  it('セーブがあるときの「はじめから」は確認し、キャンセルならタイトルに留まる', async () => {
    saveExisting();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<GameApp />);

    await userEvent.click(screen.getByRole('button', { name: 'はじめから' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText('勇者の名前')).not.toBeInTheDocument();
    expect(loadGame(window.localStorage)?.state.gold).toBe(99);
  });

  it('確認で OK なら新しいゲームを始め、古いセーブを消す', async () => {
    saveExisting();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mockFirstTurn();
    render(<GameApp />);

    await userEvent.click(screen.getByRole('button', { name: 'はじめから' }));
    await userEvent.type(screen.getByLabelText('勇者の名前'), 'ユウ');
    await userEvent.click(screen.getByRole('button', { name: '冒険に出る' }));

    expect(await screen.findByText('冒険が始まった。')).toBeInTheDocument();
    expect(loadGame(window.localStorage)?.state).toMatchObject({ name: 'ユウ', job: 'warrior' });
  });
});
