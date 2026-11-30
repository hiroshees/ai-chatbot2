'use client';

import { useState, useSyncExternalStore } from 'react';
import type { GameUIMessage } from '@/lib/ai/tools';
import { createInitialState } from '@/lib/game/state';
import type { GameState } from '@/lib/game/state';
import type { JobId } from '@/lib/game/world';
import { clearSave, hasSave, loadGame } from '@/lib/storage';
import { Adventure } from './Adventure';
import { CharacterCreate } from './CharacterCreate';
import { TitleScreen } from './TitleScreen';

type Screen =
  | { name: 'title' }
  | { name: 'create' }
  | { name: 'play'; id: string; state: GameState; messages: GameUIMessage[] };

// 別タブでセーブが変わったときにも「つづきから」の可否を更新する
const subscribeStorage = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
};

export function GameApp() {
  const [screen, setScreen] = useState<Screen>({ name: 'title' });
  // サーバー描画時はセーブなし扱いにし、ブラウザで localStorage を読む
  const saveExists = useSyncExternalStore(
    subscribeStorage,
    () => hasSave(window.localStorage),
    () => false,
  );

  const handleNewGame = () => {
    if (saveExists && !window.confirm('セーブデータを上書きして、はじめから始めますか？')) return;
    setScreen({ name: 'create' });
  };

  const handleContinue = () => {
    const save = loadGame(window.localStorage);
    if (!save) return;
    setScreen({
      name: 'play',
      id: crypto.randomUUID(),
      state: save.state,
      messages: save.messages,
    });
  };

  const handleStart = (name: string, job: JobId) => {
    clearSave(window.localStorage);
    setScreen({
      name: 'play',
      id: crypto.randomUUID(),
      state: createInitialState(name, job),
      messages: [],
    });
  };

  switch (screen.name) {
    case 'title':
      return (
        <TitleScreen
          canContinue={saveExists}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
        />
      );
    case 'create':
      return <CharacterCreate onStart={handleStart} onBack={() => setScreen({ name: 'title' })} />;
    case 'play':
      return (
        // key を変えて、新しいゲームごとに会話の状態を作り直す
        <Adventure
          key={screen.id}
          initialState={screen.state}
          initialMessages={screen.messages}
          onExit={() => setScreen({ name: 'title' })}
        />
      );
  }
}
