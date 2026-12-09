import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { IconClose } from '../components/Icons';
import { Mullie } from '../components/Mullie';
import { PlayButton } from '../components/PlayButton';
import { Screen } from '../components/Screen';
import { Txt } from '../components/Txt';
import { palette, radius, space, stroke } from '../design/tokens';
import type { User } from '../domain/types';
import { repo } from '../data';
import { useSettings } from '../state/settings';

export default function Profile() {
  const [user, setUser] = useState<User | null>(null);
  const s = useSettings();
  useFocusEffect(
    useCallback(() => {
      repo.getUser().then(setUser);
    }, []),
  );

  function wipe() {
    Alert.alert('모든 기록을 지울까요?', '올린 사진, 오답, 학습 기록이 모두 지워지고 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '모두 지우기',
        style: 'destructive',
        onPress: async () => {
          await repo.deleteAllMyData();
          router.replace('/');
        },
      },
    ]);
  }

  return (
    <Screen>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="뒤로" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/records'))} style={styles.back} hitSlop={8}>
          <IconClose />
        </Pressable>
        <Txt variant="heading">설정</Txt>
        <View style={{ width: 44 }} />
      </View>
      <View style={{ alignItems: 'center', gap: space.xs }}>
        <Mullie size={110} mood="wave" reaction={1} />
        <Txt variant="title">{user?.displayName ?? ''}</Txt>
        {user && (
          <Txt tone="muted">
            Lv.{user.progress.level} · {user.progress.xp} XP · 최장 {user.progress.streak.longest}일 연속
          </Txt>
        )}
      </View>

      <View style={styles.group}>
        <Txt variant="label" tone="muted">
          움직임과 소리
        </Txt>
        <Toggle label="움직임 줄이기" value={s.reduceMotion === 'on'} onChange={(v) => s.set({ reduceMotion: v ? 'on' : 'system' })} />
        <Toggle label="효과음" value={s.sound} onChange={(v) => s.set({ sound: v })} />
        <Toggle label="진동" value={s.haptics} onChange={(v) => s.set({ haptics: v })} />
      </View>

      <PlayButton tone="plain" size="sm" label="내 데이터 모두 지우기" onPress={wipe} />
    </Screen>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => onChange(!value)}
      style={styles.toggleRow}
    >
      <Txt variant="bodyStrong">{label}</Txt>
      <View style={[styles.track, { backgroundColor: value ? palette.lime : palette.creamDeep }]}>
        <View style={[styles.knob, { alignSelf: value ? 'flex-end' : 'flex-start' }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 44, height: 44, borderRadius: 14, backgroundColor: palette.paper, borderWidth: 2, borderColor: palette.sand, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center' },
  group: { gap: space.xs, backgroundColor: palette.paper, borderRadius: 20, borderWidth: 2, borderColor: palette.sand, borderBottomWidth: 5, padding: space.md },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.sm },
  track: {
    width: 56,
    height: 32,
    borderRadius: radius.pill,
    borderWidth: stroke.width,
    borderColor: stroke.color,
    padding: 3,
    justifyContent: 'center',
  },
  knob: { width: 22, height: 22, borderRadius: radius.pill, backgroundColor: palette.paper, borderWidth: 2, borderColor: stroke.color },
});
