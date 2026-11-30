import { fail, ok } from './state';
import type { GameState, ItemStack, Result } from './state';
import { INN_PRICE, ITEMS, SHOP_DISCOUNT_RATE } from './world';
import type { FlagId, ItemId } from './world';

/** 状態の増減。AI のツール引数（updateStatus）からも作られる */
export type Effect = {
  hp?: number;
  mp?: number;
  gold?: number;
  items?: ReadonlyArray<{ id: ItemId; delta: number }>;
  flags?: Partial<Record<FlagId, boolean>>;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const isGameOver = (state: GameState): boolean =>
  state.status === 'gameover' || state.hp === 0;

/** アイテムの個数を増減する。足りない場合はエラー、0 になったら一覧から消す */
function changeItems(
  items: ReadonlyArray<ItemStack>,
  changes: NonNullable<Effect['items']>,
): Result<ItemStack[]> {
  const next = items.map((item) => ({ ...item }));
  for (const { id, delta } of changes) {
    if (!Number.isInteger(delta)) return fail(`アイテムの増減は整数で指定してください: ${delta}`);
    const current = next.find((item) => item.id === id);
    const count = (current?.count ?? 0) + delta;
    if (count < 0) {
      return fail(`${ITEMS[id].name}が足りません（所持 ${current?.count ?? 0} 個）`);
    }
    if (current) {
      current.count = count;
    } else if (count > 0) {
      next.push({ id, count });
    }
  }
  return ok(next.filter((item) => item.count > 0));
}

/**
 * 状態に増減を適用する純粋関数。
 * - HP・MP は 0〜最大値に収める（超過回復・過剰ダメージは丸める）
 * - ゴールド・アイテムの不足はエラー（勝手に 0 にしない）
 * - 一部でも失敗したら何も適用しない
 * - HP が 0 になったらゲームオーバーを確定し、戦闘も終える
 */
export function applyEffect(state: GameState, effect: Effect): Result<GameState> {
  if (state.status !== 'playing') return fail('ゲームはすでに終了しています');

  const deltas = [effect.hp, effect.mp, effect.gold].filter((v) => v !== undefined);
  if (deltas.some((v) => !Number.isInteger(v)))
    return fail('HP・MP・ゴールドの増減は整数で指定してください');

  const gold = state.gold + (effect.gold ?? 0);
  if (gold < 0) return fail(`ゴールドが足りません（所持 ${state.gold}G）`);

  const items = changeItems(state.items, effect.items ?? []);
  if (!items.ok) return items;

  const hp = clamp(state.hp + (effect.hp ?? 0), 0, state.maxHp);
  const mp = clamp(state.mp + (effect.mp ?? 0), 0, state.maxMp);
  const knockedOut = hp === 0;

  return ok({
    ...state,
    hp,
    mp,
    gold,
    items: items.value,
    flags: { ...state.flags, ...effect.flags },
    status: knockedOut ? 'gameover' : state.status,
    battle: knockedOut ? null : state.battle,
  });
}

/** 回復アイテムを1個使う。効果量は world.ts の定義に従う */
export function consumeItem(state: GameState, itemId: ItemId): Result<GameState> {
  const item = ITEMS[itemId];
  const owned = state.items.some((stack) => stack.id === itemId);
  if (!owned) return fail(`${item.name}を持っていません`);

  const used = [{ id: itemId, delta: -1 }];
  switch (item.effect.type) {
    case 'healHp':
      return applyEffect(state, { hp: item.effect.amount, items: used });
    case 'healMp':
      return applyEffect(state, { mp: item.effect.amount, items: used });
    case 'escape':
      return fail(`${item.name}は戦闘から逃げるときに使います`);
    case 'key':
      return fail(`${item.name}はここでは使えません`);
  }
}

type BuyOptions = { quantity?: number; discounted?: boolean };

/** 道具屋で買う。値切りに成功していれば2割引き（1個ごとに四捨五入） */
export function buyItem(
  state: GameState,
  itemId: ItemId,
  { quantity = 1, discounted = false }: BuyOptions = {},
): Result<GameState> {
  const item = ITEMS[itemId];
  if (item.price === null) return fail(`${item.name}は売っていません`);
  if (!Number.isInteger(quantity) || quantity < 1)
    return fail('個数は1以上の整数で指定してください');

  const unitPrice = discounted ? Math.round(item.price * (1 - SHOP_DISCOUNT_RATE)) : item.price;
  return applyEffect(state, {
    gold: -unitPrice * quantity,
    items: [{ id: itemId, delta: quantity }],
  });
}

/** 宿屋に泊まり、HP・MP を全回復する */
export function restAtInn(state: GameState): Result<GameState> {
  if (state.battle) return fail('戦闘中は宿屋に泊まれません');
  return applyEffect(state, { gold: -INN_PRICE, hp: state.maxHp, mp: state.maxMp });
}
