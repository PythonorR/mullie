import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { IconCapture } from '../../components/Icons';
import { Mullie } from '../../components/Mullie';
import { PlayButton } from '../../components/PlayButton';
import { Screen } from '../../components/Screen';
import { Txt } from '../../components/Txt';
import { palette, radius, space, stroke } from '../../design/tokens';
import type { CaptureSource } from '../../domain/types';
import { repo } from '../../data';

/**
 * Capture (§3). Two taps from Home to a stored mistake.
 * Phase 1: camera, photo/screenshot, typed text. PDF + Share Sheet arrive in Phase 2.
 */
export default function Capture() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const [mode, setMode] = useState<'pick' | 'text'>('pick');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function submit(uris: string[], source: CaptureSource, typed?: string) {
    setBusy(true);
    try {
      const m = await repo.captureMistake({ uris, source, text: typed });
      router.push({ pathname: '/mistake/[id]', params: { id: m.id } });
    } catch {
      setNote('업로드가 잠깐 막혔어요. 다시 해볼까요?');
    } finally {
      setBusy(false);
    }
  }

  async function fromCamera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return setNote('카메라 권한이 있어야 찍을 수 있어요. 사진 선택은 바로 할 수 있어요.');
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled) submit(r.assets.map((a) => a.uri), 'camera');
  }

  async function fromLibrary() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: true, selectionLimit: 3 });
    if (!r.canceled) submit(r.assets.map((a) => a.uri), 'photo');
  }

  if (mode === 'text') {
    return (
      <Screen
        footer={
          <View style={{ gap: space.sm }}>
            <PlayButton size="lg" label="이 문제로 시작" disabled={text.trim().length < 5 || busy} onPress={() => submit([], 'text', text.trim())} />
            <PlayButton size="sm" tone="plain" label="사진으로 할게요" onPress={() => setMode('pick')} />
          </View>
        }
      >
        <Txt variant="title">틀린 문제를 적어줘</Txt>
        <TextInput
          multiline
          autoFocus
          value={text}
          onChangeText={setText}
          placeholder="문제를 그대로 적어주세요. 내 답과 정답도 함께 적으면 더 정확해져요."
          placeholderTextColor={palette.inkFaint}
          style={styles.textArea}
        />
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <View style={{ gap: space.sm }}>
          <PlayButton size="lg" tone="retry" icon={<IconCapture active />} label="찍기" disabled={busy} onPress={fromCamera} />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <PlayButton style={{ flex: 1 }} size="sm" tone="plain" label="사진 · 스크린샷" disabled={busy} onPress={fromLibrary} />
            <PlayButton style={{ flex: 1 }} size="sm" tone="plain" label="직접 입력" disabled={busy} onPress={() => setMode('text')} />
          </View>
        </View>
      }
    >
      <View style={{ alignItems: 'center', gap: space.md, paddingTop: space.lg }}>
        <Mullie size={150} mood={busy ? 'thinking' : 'encourage'} reaction={1} />
        <Txt variant="title" style={{ textAlign: 'center' }}>
          {first ? '첫 오답을 보여줘!' : '어떤 문제가 헷갈렸어?'}
        </Txt>
        <Txt tone="muted" style={{ textAlign: 'center' }}>
          문제와 내 풀이가 같이 보이게 찍으면{'\n'}왜 틀렸는지까지 찾아볼 수 있어요.
        </Txt>
      </View>
      <View style={styles.tips}>
        <Txt variant="label">잘 찍는 법</Txt>
        <Txt variant="caption" tone="muted">· 한 장에 한 문제 · 그림자 없이 밝게 · 내 답에 동그라미</Txt>
      </View>
      {note && (
        <Txt variant="caption" tone="muted" style={{ textAlign: 'center' }}>
          {note}
        </Txt>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  textArea: {
    minHeight: 220,
    borderWidth: stroke.width,
    borderColor: stroke.color,
    borderRadius: radius.lg,
    backgroundColor: palette.paper,
    padding: space.md,
    fontSize: 17,
    lineHeight: 25,
    color: palette.ink,
    textAlignVertical: 'top',
  },
  tips: {
    borderWidth: stroke.width,
    borderColor: stroke.color,
    borderStyle: 'dashed',
    borderRadius: radius.md,
    padding: space.md,
    gap: space.xxs,
  },
});
