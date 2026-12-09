import { StyleSheet, View } from 'react-native';
import { radius, space } from '../design/tokens';
import { Txt } from './Txt';

/** Compact HUD counter (streak, XP, level). */
export function StatPill({ icon, value, label, tint }: { icon: React.ReactNode; value: string | number; label: string; tint?: string }) {
  return (
    <View style={styles.pill} accessible accessibilityLabel={`${label} ${value}`}>
      {icon}
      <Txt variant="heading" style={tint ? { color: tint } : null}>
        {typeof value === 'number' ? value.toLocaleString('ko-KR') : value}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xxs,
    paddingHorizontal: space.sm,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
});
