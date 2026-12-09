import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { IconLock, IconPearl } from '../../components/Icons';
import { Mullie, type MullieMood } from '../../components/Mullie';
import { DemoBanner } from '../../components/Screen';
import { Txt } from '../../components/Txt';
import { palette, space } from '../../design/tokens';
import type { User } from '../../domain/types';
import { repo } from '../../data';
import { feedback } from '../../services/feedback';
import { SHOP, pearlBalance, useWardrobe, type HatId, type ItemId, type ShopItem } from '../../state/wardrobe';

/**
 * 꾸미기: Mullie's little room. Pearls come from studying (1 XP = 1 pearl) and
 * buy hats and things for the room. Buying never touches XP or level.
 */
export default function Room() {
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState<User | null>(null);
  const w = useWardrobe();
  const [mood, setMood] = useState<MullieMood>('happy');
  const [reaction, setReaction] = useState(0);
  const [msg, setMsg] = useState<string>('뭐로 꾸며 볼까?');

  useFocusEffect(
    useCallback(() => {
      repo.getUser().then(setUser);
    }, []),
  );
  const xp = user?.progress.xp ?? 0;
  const level = user?.progress.level ?? 1;
  const pearls = pearlBalance(xp, w.spent);
  const has = (id: ItemId) => w.owned.includes(id);

  const cheer = (m: MullieMood, text: string) => {
    setMood(m);
    setMsg(text);
    setReaction((r) => r + 1);
  };

  function act(item: ShopItem) {
    if (has(item.id)) {
      if (item.kind === 'hat') {
        const next = w.hat === item.id ? null : (item.id as HatId);
        w.wear(next);
        feedback.tap();
        cheer('happy', next ? `${item.name} 쓰니까 어때?` : '모자 벗으니 시원하다!');
      }
      return;
    }
    if (item.minLevel && level < item.minLevel) {
      feedback.tap();
      cheer('encourage', `Lv.${item.minLevel}가 되면 살 수 있어요`);
      return;
    }
    if (pearls < item.price) {
      feedback.tap();
      cheer('encourage', `진주가 ${item.price - pearls}개 더 필요해요. 문제 풀면 모여요!`);
      return;
    }
    if (w.buy(item, pearls)) {
      feedback.correct();
      cheer('celebrate', `${item.name}! 고마워!`);
    }
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {repo.mode === 'demo' && <DemoBanner />}
      <View style={styles.head}>
        <Txt variant="title">멀리의 방</Txt>
        <View style={styles.pearls} accessible accessibilityLabel={`진주 ${pearls}개`}>
          <IconPearl />
          <Txt variant="heading" style={{ color: palette.blueDeep, fontSize: 18 }}>
            {pearls.toLocaleString('ko-KR')}
          </Txt>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: space.xl }} showsVerticalScrollIndicator={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="멀리 쓰다듬기"
          onPress={() => {
            feedback.tap();
            cheer('happy', ['방이 좋아!', '뿌우~', '여기 너무 아늑해'][reaction % 3]);
          }}
          style={styles.stage}
        >
          <RoomScene owned={w.owned} />
          <View style={styles.whale} pointerEvents="none">
            <Mullie size={128} mood={mood} reaction={reaction} />
          </View>
          <View style={styles.tubFront} pointerEvents="none">
            <TubFront />
          </View>
          {has('rubber_duck') && (
            <View style={styles.duck} pointerEvents="none">
              <Duck />
            </View>
          )}
          <View style={styles.say} pointerEvents="none">
            <Txt variant="heading" style={{ fontSize: 15, lineHeight: 20 }}>
              {msg}
            </Txt>
          </View>
        </Pressable>

        <View style={styles.shopHead}>
          <Txt variant="heading">진주 상점</Txt>
          <Txt variant="caption" tone="muted">
            문제 1개 맞히면 진주 10개 · 레벨은 줄지 않아요
          </Txt>
        </View>

        <View style={styles.grid}>
          {SHOP.map((item) => {
            const owned = has(item.id);
            const locked = !owned && !!item.minLevel && level < item.minLevel;
            const wearing = item.kind === 'hat' && w.hat === item.id;
            const short = !owned && !locked && pearls < item.price;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`${item.name}, ${owned ? (item.kind === 'hat' ? (wearing ? '쓰는 중' : '갖고 있음, 누르면 쓰기') : '방에 있음') : locked ? `레벨 ${item.minLevel} 필요` : `진주 ${item.price}개`}`}
                onPress={() => act(item)}
                style={[styles.item, wearing && styles.itemOn]}
              >
                <View style={[styles.thumb, locked && { opacity: 0.45 }]}>
                  <ItemArt id={item.id} />
                </View>
                <Txt variant="bodyStrong" numberOfLines={1}>
                  {item.name}
                </Txt>
                {owned ? (
                  <Txt variant="label" style={{ color: wearing ? palette.blueDeep : palette.limeDeep }}>
                    {item.kind === 'hat' ? (wearing ? '쓰는 중' : '쓰기') : '방에 있어요'}
                  </Txt>
                ) : locked ? (
                  <View style={styles.row}>
                    <IconLock size={16} />
                    <Txt variant="label" tone="muted">
                      Lv.{item.minLevel}
                    </Txt>
                  </View>
                ) : (
                  <View style={styles.row}>
                    <IconPearl size={16} />
                    <Txt variant="label" style={{ color: short ? palette.muted : palette.blueDeep }}>
                      {item.price}
                    </Txt>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

/** An isometric corner of a room: two walls, a porthole, a rug, the tub. */
function RoomScene({ owned }: { owned: ItemId[] }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 340 280" preserveAspectRatio="xMidYMid meet">
      {/* walls */}
      <Path d="M170 10 L20 85 V200 L170 125 Z" fill={palette.peach} stroke={palette.ink} strokeWidth={2.5} strokeLinejoin="round" />
      <Path d="M170 10 L320 85 V200 L170 125 Z" fill={palette.sunTint} stroke={palette.ink} strokeWidth={2.5} strokeLinejoin="round" />
      {/* wallpaper stripes */}
      {[0, 1, 2, 3].map((i) => (
        <Path key={i} d={`M${200 + i * 30} ${25 + i * 15} V${140 + i * 15}`} stroke={palette.sand} strokeWidth={6} />
      ))}
      {/* floor */}
      <Path d="M170 125 L20 200 L170 275 L320 200 Z" fill="#E8C79A" stroke={palette.ink} strokeWidth={2.5} strokeLinejoin="round" />
      {[1, 2, 3].map((i) => (
        <Path key={i} d={`M${170 - i * 37.5} ${125 + i * 18.75} L${320 - i * 37.5} ${200 + i * 18.75}`} stroke="#D3AE7C" strokeWidth={2} />
      ))}
      {/* porthole */}
      <Circle cx={95} cy={92} r={27} fill={palette.sunDeep} stroke={palette.ink} strokeWidth={2.5} />
      <Circle cx={95} cy={92} r={19} fill={palette.seaFar} stroke={palette.ink} strokeWidth={2.5} />
      <Path d="M77 98 q6 -6 12 0 q6 -6 12 0 q6 -6 12 0" stroke={palette.paper} strokeWidth={2.5} fill="none" />
      {/* rug */}
      <Ellipse cx={170} cy={215} rx={100} ry={42} fill={palette.coralTint} stroke={palette.ink} strokeWidth={2.5} />
      <Ellipse cx={170} cy={215} rx={78} ry={30} fill="none" stroke={palette.coral} strokeWidth={3} strokeDasharray="6 8" />
      {/* tub back */}
      <Ellipse cx={170} cy={196} rx={78} ry={22} fill={palette.sea} stroke={palette.ink} strokeWidth={2.5} />
      {owned.includes('plant') && (
        <>
          <Path d="M268 150 q-14 -30 0 -50 q6 26 0 50 M268 150 q10 -26 28 -34 q-8 24 -28 34 M268 150 q-20 -12 -30 -32 q22 6 30 32" fill={palette.lime} stroke={palette.ink} strokeWidth={2.2} strokeLinejoin="round" />
          <Path d="M252 150 H284 L280 178 H256 Z" fill={palette.coral} stroke={palette.ink} strokeWidth={2.5} strokeLinejoin="round" />
        </>
      )}
      {owned.includes('lamp') && (
        <>
          <Circle cx={56} cy={130} r={22} fill={palette.sunTint} opacity={0.8} />
          <Path d="M56 182 V140" stroke={palette.ink} strokeWidth={3} />
          <Ellipse cx={56} cy={184} rx={14} ry={5} fill={palette.navy} stroke={palette.ink} strokeWidth={2} />
          <Path d="M42 140 L48 118 H64 L70 140 Z" fill={palette.sun} stroke={palette.ink} strokeWidth={2.5} strokeLinejoin="round" />
        </>
      )}
    </Svg>
  );
}

function TubFront() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 160 60">
      <Path d="M2 8 Q 80 40 158 8 L150 42 Q 80 66 10 42 Z" fill={palette.paper} stroke={palette.ink} strokeWidth={2.5} strokeLinejoin="round" />
      <Path d="M20 30 Q 80 50 140 30" stroke={palette.blueTint} strokeWidth={5} fill="none" strokeLinecap="round" />
      <Rect x={30} y={44} width={10} height={12} rx={3} fill={palette.sunDeep} stroke={palette.ink} strokeWidth={2} />
      <Rect x={120} y={44} width={10} height={12} rx={3} fill={palette.sunDeep} stroke={palette.ink} strokeWidth={2} />
    </Svg>
  );
}

function Duck() {
  return (
    <Svg width={40} height={34} viewBox="0 0 40 34">
      <Path d="M6 20 Q 6 32 22 32 Q 36 32 36 20 Q 30 22 26 18 Z" fill={palette.sun} stroke={palette.ink} strokeWidth={2.2} strokeLinejoin="round" />
      <Circle cx={14} cy={13} r={8} fill={palette.sun} stroke={palette.ink} strokeWidth={2.2} />
      <Path d="M5 13 L0 15 L6 17" fill={palette.coral} stroke={palette.ink} strokeWidth={2} strokeLinejoin="round" />
      <Circle cx={12} cy={11} r={1.6} fill={palette.ink} />
    </Svg>
  );
}

function ItemArt({ id }: { id: ItemId }) {
  if (id === 'captain_hat' || id === 'beanie') {
    return <Mullie size={64} mood="idle" accessory={id} bob={false} />;
  }
  if (id === 'rubber_duck') return <Duck />;
  if (id === 'plant')
    return (
      <Svg width={44} height={52} viewBox="0 0 44 52">
        <Path d="M22 30 q-12 -18 0 -28 q5 16 0 28 M22 30 q8 -16 20 -20 q-6 16 -20 20 M22 30 q-14 -6 -20 -18 q14 2 20 18" fill={palette.lime} stroke={palette.ink} strokeWidth={2} strokeLinejoin="round" />
        <Path d="M8 30 H36 L32 50 H12 Z" fill={palette.coral} stroke={palette.ink} strokeWidth={2.2} strokeLinejoin="round" />
      </Svg>
    );
  return (
    <Svg width={36} height={56} viewBox="0 0 36 56">
      <Circle cx={18} cy={18} r={16} fill={palette.sunTint} />
      <Path d="M18 52 V24" stroke={palette.ink} strokeWidth={3} />
      <Ellipse cx={18} cy={52} rx={11} ry={3.5} fill={palette.navy} stroke={palette.ink} strokeWidth={2} />
      <Path d="M6 24 L11 6 H25 L30 24 Z" fill={palette.sun} stroke={palette.ink} strokeWidth={2.2} strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.cream },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.sm },
  pearls: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: palette.blueTint },
  stage: { height: 300, marginHorizontal: space.md, borderRadius: 24, backgroundColor: '#FDEFD9', overflow: 'hidden' },
  whale: { position: 'absolute', left: '50%', marginLeft: -64, top: 112 },
  tubFront: { position: 'absolute', left: '50%', marginLeft: -84, top: 196, width: 168, height: 64 },
  duck: { position: 'absolute', left: '50%', marginLeft: 36, top: 196 },
  say: { position: 'absolute', top: space.sm, alignSelf: 'center', backgroundColor: palette.paper, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 7 },
  shopHead: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm, gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.md },
  item: {
    width: '31%',
    alignItems: 'center',
    gap: 4,
    padding: space.sm,
    borderRadius: 18,
    backgroundColor: palette.paper,
    borderWidth: 2,
    borderColor: palette.sand,
    borderBottomWidth: 5,
  },
  itemOn: { borderColor: palette.blueDeep, backgroundColor: '#EEF2FD' },
  thumb: { height: 64, justifyContent: 'center', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
