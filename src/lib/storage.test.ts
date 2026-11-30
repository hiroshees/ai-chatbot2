import { beforeEach, describe, expect, it } from 'vitest';
import type { GameUIMessage } from '@/lib/ai/tools';
import { createInitialState } from '@/lib/game/state';
import { clearSave, hasSave, loadGame, SAVE_KEY, SAVE_VERSION, saveGame } from './storage';
import type { StorageLike } from './storage';

/** localStorage と同じ振る舞いをするメモリ上のストレージ */
class MemoryStorage implements StorageLike {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

/** 容量超過などで書き込みに失敗するストレージ */
class FullStorage extends MemoryStorage {
  setItem(): void {
    throw new Error('QuotaExceededError');
  }
}

const state = createInitialState('アレン', 'warrior');
const messages: GameUIMessage[] = [
  { id: 'u1', role: 'user', parts: [{ type: 'text', text: '冒険を始める' }] },
  {
    id: 'a1',
    role: 'assistant',
    parts: [{ type: 'text', text: 'ハルナ村の朝。' }],
    metadata: { state: { ...state, turn: 2 }, turnComplete: true },
  },
];
const now = new Date('2026-12-01T09:00:00Z');

let storage: MemoryStorage;
beforeEach(() => {
  storage = new MemoryStorage();
});

/** 保存済みの JSON を書き換えて、不正なセーブデータを作る */
function writeRaw(value: unknown) {
  storage.setItem(SAVE_KEY, typeof value === 'string' ? value : JSON.stringify(value));
}

describe('saveGame / loadGame', () => {
  it('保存した状態と会話履歴をそのまま読み込める', () => {
    expect(saveGame(storage, { state, messages }, now)).toBe(true);
    expect(loadGame(storage)).toEqual({
      version: SAVE_VERSION,
      state,
      messages,
      savedAt: now.toISOString(),
    });
  });

  it('保存し直すと上書きされる（セーブは1つだけ）', () => {
    saveGame(storage, { state, messages }, now);
    saveGame(storage, { state: { ...state, turn: 5 }, messages: [] }, now);
    expect(loadGame(storage)?.state.turn).toBe(5);
    expect(loadGame(storage)?.messages).toEqual([]);
  });

  it('書き込みに失敗したら false を返し、例外は投げない', () => {
    expect(saveGame(new FullStorage(), { state, messages }, now)).toBe(false);
  });

  it('セーブがなければ null', () => {
    expect(loadGame(storage)).toBeNull();
  });
});

describe('loadGame: 不正なデータは破棄する', () => {
  const valid = () => ({ version: SAVE_VERSION, state, messages, savedAt: now.toISOString() });

  it('壊れた JSON', () => {
    writeRaw('{not json');
    expect(loadGame(storage)).toBeNull();
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });

  it('バージョン違い（旧形式）', () => {
    writeRaw({ ...valid(), version: SAVE_VERSION - 1 });
    expect(loadGame(storage)).toBeNull();
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });

  it('状態の必須項目が欠けている', () => {
    const withoutHp: Record<string, unknown> = { ...state };
    delete withoutHp.hp;
    writeRaw({ ...valid(), state: withoutHp });
    expect(loadGame(storage)).toBeNull();
  });

  it('状態の値が範囲外（HP が最大値超え）', () => {
    writeRaw({ ...valid(), state: { ...state, hp: 999 } });
    expect(loadGame(storage)).toBeNull();
  });

  it('会話履歴の形が違う', () => {
    writeRaw({ ...valid(), messages: [{ id: 'x', role: 'narrator', parts: [] }] });
    expect(loadGame(storage)).toBeNull();
  });

  it('保存日時が日付として読めない', () => {
    writeRaw({ ...valid(), savedAt: 'yesterday' });
    expect(loadGame(storage)).toBeNull();
  });

  it('終了済みのゲームは続きから遊べないので破棄する', () => {
    writeRaw({ ...valid(), state: { ...state, hp: 0, status: 'gameover' } });
    expect(loadGame(storage)).toBeNull();
  });
});

describe('hasSave / clearSave', () => {
  it('有効なセーブがあるときだけ true', () => {
    expect(hasSave(storage)).toBe(false);
    saveGame(storage, { state, messages }, now);
    expect(hasSave(storage)).toBe(true);
  });

  it('不正なセーブしかなければ false', () => {
    writeRaw('{not json');
    expect(hasSave(storage)).toBe(false);
  });

  it('clearSave でセーブを消す', () => {
    saveGame(storage, { state, messages }, now);
    clearSave(storage);
    expect(hasSave(storage)).toBe(false);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });
});
