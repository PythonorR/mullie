import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { palette, radius, space } from '../design/tokens';
import { pearlBalance, useWardrobe } from '../state/wardrobe';
import { IconPearl, IconStreak } from './Icons';
import { Txt } from './Txt';

/** Top bar used on Home and 학습 지도: the subject you're on, streak, and pearls. */
export function Hud({ subject, streak, xp }: { subject: string; streak: number; xp: number }) {
  const spent = useWardrobe((s) => s.spent);
  const pearls = pearlBalance(xp, spent);
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`지금 과목 ${subject}, 학습 지도 열기`}
        onPress={() => router.navigate('/(tabs)/map')}
        style={styles.chip}
      >
        <View style={styles.lambda}>
          <Txt variant="heading" style={{ color: palette.blueDeep, fontSize: 16, lineHeight: 20, fontStyle: 'italic' }}>
            λ
          </Txt>
        </View>
        <Txt variant="heading" style={{ fontSize: 15, lineHeight: 20 }} numberOfLines={1}>
          {subject}
        </Txt>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={styles.stat} accessible accessibilityLabel={`${streak}일 연속 학습`}>
          <IconStreak lit={streak > 0} />
          <Txt variant="heading" style={{ color: '#E0623F', fontSize: 18 }}>
            {streak}
          </Txt>
        </View>
        <View style={styles.stat} accessible accessibilityLabel={`진주 ${pearls}개`}>
          <IconPearl />
          <Txt variant="heading" style={{ color: palette.blueDeep, fontSize: 18 }}>
            {pearls.toLocaleString('ko-KR')}
          </Txt>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingTop: space.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    height: 40,
    maxWidth: 190,
    paddingLeft: 6,
    paddingRight: space.sm,
    borderRadius: 14,
    backgroundColor: palette.paper,
    borderWidth: 2,
    borderColor: palette.sand,
    borderBottomWidth: 5,
  },
  lambda: { width: 26, height: 26, borderRadius: 9, backgroundColor: '#EEF2FD', alignItems: 'center', justifyContent: 'center' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.75)' },
});
