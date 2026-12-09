import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * 꾸미기 (decorate). Pearls are earned 1:1 with XP and spent on things for
 * Mullie and its room. Spending never lowers XP or level — the learning record
 * stays untouched; only the pearl balance (xp − spent) moves.
 *
 * Kept on the device for Phase 1; it is cosmetic and holds no learning data.
 */
export type ItemId = 'captain_hat' | 'beanie' | 'rubber_duck' | 'plant' | 'lamp';
export type HatId = 'captain_hat' | 'beanie';

export interface ShopItem {
  id: ItemId;
  name: string;
  price: number;
  kind: 'hat' | 'room';
  minLevel?: number;
}

export const SHOP: ShopItem[] = [
  { id: 'captain_hat', name: '선장 모자', price: 0, kind: 'hat' },
  { id: 'rubber_duck', name: '고무 오리', price: 120, kind: 'room' },
  { id: 'plant', name: '바다 화분', price: 160, kind: 'room' },
  { id: 'beanie', name: '코랄 비니', price: 240, kind: 'hat', minLevel: 4 },
  { id: 'lamp', name: '등대 램프', price: 320, kind: 'room', minLevel: 8 },
];

interface WardrobeState {
  owned: ItemId[];
  hat: HatId | null;
  spent: number;
  buy: (item: ShopItem, balance: number) => boolean;
  wear: (hat: HatId | null) => void;
}

export const useWardrobe = create<WardrobeState>()(
  persist(
    (set, get) => ({
      owned: ['captain_hat'],
      hat: 'captain_hat',
      spent: 0,
      buy: (item, balance) => {
        const s = get();
        if (s.owned.includes(item.id) || balance < item.price) return false;
        set({
          owned: [...s.owned, item.id],
          spent: s.spent + item.price,
          ...(item.kind === 'hat' ? { hat: item.id as HatId } : null),
        });
        return true;
      },
      wear: (hat) => set({ hat }),
    }),
    { name: 'mullie.wardrobe', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

export const pearlBalance = (xp: number, spent: number) => Math.max(0, xp - spent);
