import { WORLD_TITLE } from '@/lib/game/world';

type Props = {
  canContinue: boolean;
  onNewGame: () => void;
  onContinue: () => void;
};

export function TitleScreen({ canContinue, onNewGame, onContinue }: Props) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-10 px-6 py-16">
      <div className="text-center">
        <p className="text-sm tracking-[0.3em] text-gold/80">AI TRPG</p>
        <h1 className="mt-3 text-4xl font-bold tracking-wider text-gold drop-shadow-[0_2px_8px_rgb(242_193_78/0.35)] sm:text-5xl">
          {WORLD_TITLE}
        </h1>
        <p className="mt-4 text-sm text-white/70">黒い霧に覆われた王国で、奪われた宝珠を取り戻せ</p>
      </div>

      <nav className="rpg-window flex w-full max-w-xs flex-col gap-3 p-5" aria-label="メニュー">
        <button type="button" className="rpg-button text-center" onClick={onNewGame}>
          はじめから
        </button>
        <button
          type="button"
          className="rpg-button text-center"
          onClick={onContinue}
          disabled={!canContinue}
        >
          つづきから
        </button>
      </nav>
    </main>
  );
}
