import type { GameState } from '@/lib/game/state';
import { FINAL_TURN } from '@/lib/game/turn';
import { ENEMIES, ITEMS, JOBS } from '@/lib/game/world';

function Gauge({
  label,
  value,
  max,
  color,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
}) {
  const ratio = max === 0 ? 0 : value / max;
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="font-bold">{label}</span>
        <span className="tabular-nums">
          {value} / {max}
        </span>
      </div>
      <div
        className="mt-1 h-2.5 overflow-hidden rounded-full bg-night"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${color}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}

export function StatusPanel({ state }: { state: GameState }) {
  const hpRatio = state.hp / state.maxHp;
  // HP が 3 割を切ったら赤で警告する
  const hpColor = hpRatio <= 0.3 ? 'bg-hp' : 'bg-hp-safe';
  const battle = state.battle;

  return (
    <aside className="rpg-window flex flex-col gap-4 p-4" aria-label="ステータス">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="truncate text-lg font-bold">{state.name}</h2>
        <span className="shrink-0 text-sm text-white/70">{JOBS[state.job].name}</span>
      </div>
      <p className="-mt-3 text-xs text-white/60">
        {/* 30ターンを超えても結末まで続くことがあるので、実際のターン数をそのまま出す */}
        {state.turn <= FINAL_TURN
          ? `ターン ${state.turn} / ${FINAL_TURN}`
          : `ターン ${state.turn}（終幕）`}
      </p>

      <Gauge label="HP" value={state.hp} max={state.maxHp} color={hpColor} />
      <Gauge label="MP" value={state.mp} max={state.maxMp} color="bg-mp" />

      <dl className="grid grid-cols-3 gap-2 text-center text-sm">
        <div>
          <dt className="text-xs text-white/60">攻撃</dt>
          <dd className="tabular-nums">{state.attack}</dd>
        </div>
        <div>
          <dt className="text-xs text-white/60">防御</dt>
          <dd className="tabular-nums">{state.defense}</dd>
        </div>
        <div>
          <dt className="text-xs text-white/60">ゴールド</dt>
          <dd className="tabular-nums text-gold">{state.gold}G</dd>
        </div>
      </dl>

      <div>
        <h3 className="text-xs text-white/60">所持品</h3>
        {state.items.length === 0 ? (
          <p className="text-sm text-white/50">なし</p>
        ) : (
          <ul className="mt-1 space-y-0.5 text-sm">
            {state.items.map((item) => (
              <li key={item.id} className="flex justify-between">
                <span>{ITEMS[item.id].name}</span>
                <span className="tabular-nums">×{item.count}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {battle && (
        <div className="rounded-md border border-hp/60 bg-hp/10 p-3" aria-live="polite">
          <p className="text-xs text-hp">戦闘中</p>
          <p className="font-bold">{ENEMIES[battle.enemyId].name}</p>
          <p
            className="mt-1 text-sm"
            aria-label={`撃破まで ${battle.required - battle.successes} 回`}
          >
            {/* 撃破までの進み具合: ● 成功済み / ○ 残り */}
            <span className="tracking-widest text-gold">
              {'●'.repeat(battle.successes)}
              {'○'.repeat(battle.required - battle.successes)}
            </span>
          </p>
          <p className="mt-1 text-xs text-white/60">
            {battle.fleeable ? '逃走可' : '逃げられない'}
            {battle.shielded && '・氷壁あり'}
          </p>
        </div>
      )}
    </aside>
  );
}
