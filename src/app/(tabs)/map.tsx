import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";
import { Hud } from "../../components/Hud";
import { IconLock, IconRetry } from "../../components/Icons";
import { Mullie } from "../../components/Mullie";
import { PlayButton } from "../../components/PlayButton";
import { DemoBanner } from "../../components/Screen";
import { Txt } from "../../components/Txt";
import { palette, space } from "../../design/tokens";
import type { Concept, Mastery, Mistake, User } from "../../domain/types";
import { repo } from "../../data";
import { feedback } from "../../services/feedback";

/**
 * 학습 지도: the concepts of your subject as islands on one sea route, in
 * prerequisite order. Islands you've got solid carry a flag, the one to work on
 * now has Mullie waiting on it, and ones whose basics aren't solid yet are
 * shown as rocks with a lock. Every island comes from your own mistakes'
 * concepts — nothing here is a fixed curriculum.
 */
type Stop =
  | {
      kind: "island";
      concept: Concept;
      status: "done" | "now" | "open" | "locked";
      score: number;
    }
  | { kind: "chest"; open: boolean }
  | { kind: "exam" };

const DONE: Mastery["state"][] = ["solid", "mastered"];

function order(concepts: Concept[]): Concept[] {
  const out: Concept[] = [];
  const seen = new Set<string>();
  const visit = (c: Concept) => {
    if (seen.has(c.id)) return;
    seen.add(c.id);
    c.prerequisiteIds.forEach((p) => {
      const pc = concepts.find((x) => x.id === p);
      if (pc) visit(pc);
    });
    out.push(c);
  };
  concepts.forEach(visit);
  return out;
}

function buildStops(
  concepts: Concept[],
  mastery: Mastery[],
  focusId: string | null,
): Stop[] {
  const m = (id: string) => mastery.find((x) => x.conceptId === id);
  const isDone = (id: string) => DONE.includes(m(id)?.state ?? "new");
  const ordered = order(concepts);
  let nowId = focusId && !isDone(focusId) ? focusId : null;
  if (!nowId)
    nowId =
      ordered.find((c) => !isDone(c.id) && c.prerequisiteIds.every(isDone))
        ?.id ??
      ordered.find((c) => !isDone(c.id))?.id ??
      null;

  const stops: Stop[] = [];
  ordered.forEach((c, i) => {
    // Something you're already practising (it came from your own mistake) is never locked.
    const touched = (m(c.id)?.attempts ?? 0) > 0;
    const status = isDone(c.id)
      ? "done"
      : c.id === nowId
        ? "now"
        : touched || c.prerequisiteIds.every(isDone)
          ? "open"
          : "locked";
    stops.push({
      kind: "island",
      concept: c,
      status,
      score: m(c.id)?.score ?? 0,
    });
    if (i % 2 === 1 && i < ordered.length - 1)
      stops.push({
        kind: "chest",
        open: ordered.slice(0, i + 1).every((x) => isDone(x.id)),
      });
  });
  stops.push({ kind: "exam" });
  return stops;
}

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{
    user: User;
    subject: string;
    stops: Stop[];
    retry: Mistake[];
  } | null>(null);
  const [W, setW] = useState(0);
  const [note, setNote] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        const [home, subjects, mastery, mistakes] = await Promise.all([
          repo.home(new Date()),
          repo.listSubjects(),
          repo.listMastery(),
          repo.listMistakes(),
        ]);
        const subj =
          subjects.find((s) => home.user.subjectIds.includes(s.id)) ??
          subjects[0];
        const concepts = await repo.listConcepts(subj?.id);
        // Only concepts that touch the user's own work: their mistakes' concepts and those concepts' prerequisites.
        const mine = new Set(
          mistakes.flatMap((x) => [
            ...x.conceptIds,
            ...x.prerequisiteConceptIds,
          ]),
        );
        mastery.forEach((x) => mine.add(x.conceptId));
        const shown = concepts.filter((c) => mine.has(c.id));
        if (!alive) return;
        setData({
          user: home.user,
          subject: subj?.name.ko ?? "",
          stops: buildStops(
            shown,
            mastery,
            home.mission[0]?.conceptIds[0] ?? null,
          ),
          retry: mistakes.filter((x) => x.status === "ready" && !x.overcome),
        });
      })();
      return () => {
        alive = false;
      };
    }, []),
  );

  const say = (t: string) => {
    setNote(t);
    feedback.tap();
  };

  const islands = data?.stops.filter((s) => s.kind === "island") ?? [];
  const done = islands.filter(
    (s) => s.kind === "island" && s.status === "done",
  ).length;

  return (
    <View
      style={styles.root}
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
    >
      <View style={{ paddingTop: insets.top, backgroundColor: palette.sky }}>
        {repo.mode === "demo" && <DemoBanner />}
        {data && (
          <Hud
            subject={data.subject}
            streak={data.user.progress.streak.current}
            xp={data.user.progress.xp}
          />
        )}
      </View>
      {data && W > 0 && (
        <ScrollView
          contentContainerStyle={{ paddingBottom: space.xl }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.banner}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="label" style={{ color: "#DCE6FF" }}>
                1항로 · {data.subject}
              </Txt>
              <Txt
                variant="title"
                style={{ color: palette.paper, fontSize: 21, lineHeight: 27 }}
              >
                {islands.length === 0
                  ? "아직 지도가 비어 있어요"
                  : `섬 ${islands.length}개 중 ${done}개 정복`}
              </Txt>
            </View>
            <Svg width={44} height={44} viewBox="0 0 44 44">
              <Circle
                cx={22}
                cy={22}
                r={18}
                fill={palette.paper}
                stroke={palette.navy}
                strokeWidth={2.5}
              />
              <Path
                d="M22 8 L26 22 L22 36 L18 22 Z"
                fill={palette.coral}
                stroke={palette.ink}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              <Circle cx={22} cy={22} r={2.5} fill={palette.ink} />
            </Svg>
          </View>

          {islands.length === 0 ? (
            <View style={styles.empty}>
              <Mullie size={110} mood="encourage" />
              <Txt variant="heading" style={{ textAlign: "center" }}>
                오답을 찍으면 그 개념이 섬으로 생겨요
              </Txt>
              <PlayButton
                tone="retry"
                label="오답 찍기"
                onPress={() => router.navigate("/(tabs)/capture")}
              />
            </View>
          ) : (
            <Route W={W} stops={data.stops} onSay={say} />
          )}

          {note && (
            <Pressable onPress={() => setNote(null)} style={styles.note}>
              <Txt variant="bodyStrong">{note}</Txt>
            </Pressable>
          )}

          <View style={styles.retry}>
            <View style={styles.retryIcon}>
              <IconRetry size={30} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="heading">다시 도전</Txt>
              <Txt variant="caption" tone="muted">
                {data.retry.length > 0
                  ? `아직 못 잡은 내 오답 ${data.retry.length}개`
                  : "지금은 다시 붙을 오답이 없어요"}
              </Txt>
            </View>
            <PlayButton
              size="sm"
              tone="retry"
              label="시작"
              disabled={data.retry.length === 0}
              onPress={() =>
                router.push({
                  pathname: "/session",
                  params: { mode: "revenge" },
                })
              }
            />
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const ROW = 150;

function Route({
  W,
  stops,
  onSay,
}: {
  W: number;
  stops: Stop[];
  onSay: (t: string) => void;
}) {
  const xs = [0.3, 0.7];
  const pts = stops.map((s, i) => ({
    x: W * (s.kind === "chest" || s.kind === "exam" ? 0.5 : xs[i % 2]),
    y: 90 + i * ROW,
  }));
  const H = pts[pts.length - 1].y + 110;
  const d = pts.reduce((acc, p, i) => {
    if (i === 0) return `M${p.x} ${p.y}`;
    const q = pts[i - 1];
    const my = (q.y + p.y) / 2;
    return `${acc} C ${q.x} ${my} ${p.x} ${my} ${p.x} ${p.y}`;
  }, "");

  return (
    <View style={{ height: H }}>
      <Svg
        width={W}
        height={H}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        {/* little wave marks on the water */}
        {Array.from({ length: Math.ceil(H / 120) }, (_, i) => (
          <Path
            key={i}
            d={`M${(i % 2 ? 0.08 : 0.8) * W} ${60 + i * 120} q6 -6 12 0 q6 -6 12 0`}
            stroke={palette.paper}
            strokeWidth={2.5}
            fill="none"
            strokeLinecap="round"
            opacity={0.7}
          />
        ))}
        <Path
          d={d}
          stroke={palette.paper}
          strokeWidth={6}
          strokeDasharray="2 14"
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
      {stops.map((s, i) => {
        const p = pts[i];
        if (s.kind === "chest")
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={s.open ? "열린 보물상자" : "잠긴 보물상자"}
              onPress={() =>
                onSay(
                  s.open
                    ? "보물상자를 열었어요! 이 앞의 섬을 모두 정복했어요."
                    : "앞의 섬 두 개를 정복하면 열려요.",
                )
              }
              style={[styles.abs, { left: p.x - 34, top: p.y - 30 }]}
            >
              <Chest open={s.open} />
            </Pressable>
          );
        if (s.kind === "exam")
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel="등대 시험, 곧 열려요"
              onPress={() =>
                onSay("등대 시험은 모든 섬을 정복하면 열려요. 곧 만나요!")
              }
              style={[
                styles.abs,
                {
                  left: p.x - 60,
                  top: p.y - 70,
                  width: 120,
                  alignItems: "center",
                },
              ]}
            >
              <Lighthouse />
              <Txt variant="heading" style={{ fontSize: 15 }}>
                등대 시험
              </Txt>
              <Txt variant="caption" tone="muted">
                곧 열려요
              </Txt>
            </Pressable>
          );
        return (
          <IslandStop
            key={s.concept.id}
            stop={s}
            x={p.x}
            y={p.y}
            onSay={onSay}
          />
        );
      })}
    </View>
  );
}

const STATUS_KO = {
  done: "정복!",
  now: "지금 할 차례",
  open: "열려 있어요",
  locked: "앞 섬을 먼저",
} as const;

function IslandStop({
  stop,
  x,
  y,
  onSay,
}: {
  stop: Extract<Stop, { kind: "island" }>;
  x: number;
  y: number;
  onSay: (t: string) => void;
}) {
  const { status, concept, score } = stop;
  const name = concept.name.ko;
  const press = () => {
    if (status === "now" || status === "open")
      router.push({ pathname: "/session", params: { mode: "daily_mission" } });
    else if (status === "done")
      onSay(`${name}은(는) 정복했어요. 잊을 때쯤 멀리가 다시 물어볼게요.`);
    else onSay(`${name} 섬은 앞의 기초 개념을 먼저 다지면 열려요.`);
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${STATUS_KO[status]}`}
      onPress={press}
      style={[
        styles.abs,
        { left: x - 70, top: y - 62, width: 140, alignItems: "center" },
      ]}
    >
      {status === "now" && (
        <View style={styles.startTag}>
          <Txt variant="label" style={{ color: palette.paper }}>
            여기서 시작!
          </Txt>
        </View>
      )}
      <View style={{ width: 140, height: 92 }}>
        <Island status={status} />
        {status === "now" && (
          <View style={{ position: "absolute", left: 36, top: -26 }}>
            <Mullie size={68} mood="wave" bob />
          </View>
        )}
        {status === "locked" && (
          <View style={{ position: "absolute", left: 58, top: 22 }}>
            <IconLock size={24} />
          </View>
        )}
      </View>
      <View style={styles.label}>
        <Txt
          variant="heading"
          style={{
            fontSize: 15,
            color: status === "locked" ? palette.muted : palette.ink,
          }}
          numberOfLines={1}
        >
          {name}
        </Txt>
        <Txt
          variant="caption"
          style={{
            color:
              status === "done"
                ? palette.limeDeep
                : status === "now"
                  ? palette.coralDeep
                  : palette.muted,
          }}
        >
          {status === "done" || status === "locked"
            ? STATUS_KO[status]
            : score > 0
              ? `${STATUS_KO[status]} · ${Math.round(score)}%`
              : status === "open"
                ? "아직 안 풀어 봤어요"
                : STATUS_KO[status]}
        </Txt>
      </View>
    </Pressable>
  );
}

function Island({ status }: { status: "done" | "now" | "open" | "locked" }) {
  const top =
    status === "locked"
      ? "#C9C3B6"
      : status === "done"
        ? palette.lime
        : "#F3E3BF";
  const side =
    status === "locked"
      ? "#A8A193"
      : status === "done"
        ? palette.limeDeep
        : palette.sandDeep;
  return (
    <Svg width={140} height={92} viewBox="0 0 140 92">
      <Ellipse
        cx={70}
        cy={66}
        rx={66}
        ry={18}
        fill={palette.seaLip}
        opacity={0.35}
      />
      <Path
        d="M10 50 Q 10 74 70 76 Q 130 74 130 50 Z"
        fill={side}
        stroke={palette.ink}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <Ellipse
        cx={70}
        cy={50}
        rx={60}
        ry={20}
        fill={top}
        stroke={palette.ink}
        strokeWidth={2.5}
      />
      {status === "done" && (
        <>
          <Path
            d="M92 48 V18"
            stroke={palette.ink}
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Path
            d="M92 19 L110 25 L92 31 Z"
            fill={palette.coral}
            stroke={palette.ink}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Circle cx={44} cy={46} r={5} fill={palette.limeDeep} />
          <Circle cx={54} cy={53} r={3.5} fill={palette.limeDeep} />
        </>
      )}
      {status === "open" && (
        <>
          <Path
            d="M78 46 V24"
            stroke={palette.ink}
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Path
            d="M78 25 q-14 -6 -20 4 q10 -2 20 -4 q10 -8 20 0 q-10 -2 -20 0 q4 -12 16 -12 q-10 4 -16 12"
            fill={palette.lime}
            stroke={palette.ink}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Circle cx={52} cy={50} r={3} fill={palette.sandDeep} />
        </>
      )}
      {status === "locked" && (
        <>
          <Circle
            cx={40}
            cy={47}
            r={7}
            fill="#B5AE9F"
            stroke={palette.ink}
            strokeWidth={2}
          />
          <Circle
            cx={100}
            cy={51}
            r={5}
            fill="#B5AE9F"
            stroke={palette.ink}
            strokeWidth={2}
          />
        </>
      )}
    </Svg>
  );
}

function Chest({ open }: { open: boolean }) {
  return (
    <Svg width={68} height={60} viewBox="0 0 68 60">
      <Ellipse
        cx={34}
        cy={52}
        rx={30}
        ry={7}
        fill={palette.seaLip}
        opacity={0.35}
      />
      <Rect
        x={10}
        y={26}
        width={48}
        height={26}
        rx={5}
        fill={palette.sunDeep}
        stroke={palette.ink}
        strokeWidth={2.5}
      />
      {open ? (
        <Path
          d="M10 26 L14 8 H54 L58 26 Z"
          fill={palette.sun}
          stroke={palette.ink}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
      ) : (
        <Path
          d="M10 28 Q 10 12 34 12 Q 58 12 58 28 Z"
          fill={palette.sun}
          stroke={palette.ink}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
      )}
      <Rect
        x={29}
        y={30}
        width={10}
        height={10}
        rx={2}
        fill={palette.paper}
        stroke={palette.ink}
        strokeWidth={2}
      />
      {open && (
        <Circle
          cx={34}
          cy={22}
          r={5}
          fill={palette.paper}
          stroke={palette.ink}
          strokeWidth={2}
        />
      )}
    </Svg>
  );
}

function Lighthouse() {
  return (
    <Svg width={70} height={92} viewBox="0 0 70 92">
      <Ellipse
        cx={35}
        cy={84}
        rx={32}
        ry={7}
        fill={palette.sandDeep}
        stroke={palette.ink}
        strokeWidth={2.5}
      />
      <Path
        d="M24 82 L28 26 H42 L46 82 Z"
        fill={palette.paper}
        stroke={palette.ink}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <Path
        d="M26.5 50 H43.5 L44.6 64 H25.4 Z"
        fill={palette.coral}
        stroke={palette.ink}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Rect
        x={25}
        y={14}
        width={20}
        height={13}
        rx={3}
        fill={palette.sunTint}
        stroke={palette.ink}
        strokeWidth={2.5}
      />
      <Path
        d="M23 14 L35 4 L47 14 Z"
        fill={palette.coral}
        stroke={palette.ink}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.seaMid },
  abs: { position: "absolute" },
  label: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.85)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  banner: {
    margin: space.md,
    marginBottom: 0,
    padding: space.md,
    borderRadius: 20,
    backgroundColor: palette.blueDeep,
    borderBottomWidth: 5,
    borderBottomColor: palette.navy,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  startTag: {
    position: "absolute",
    top: -58,
    zIndex: 2,
    backgroundColor: palette.coral,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomWidth: 3,
    borderBottomColor: palette.coralDeep,
  },
  empty: {
    alignItems: "center",
    gap: space.md,
    padding: space.xl,
    margin: space.md,
    borderRadius: 24,
    backgroundColor: palette.paper,
  },
  note: {
    marginHorizontal: space.md,
    padding: space.md,
    borderRadius: 16,
    backgroundColor: palette.paper,
    borderBottomWidth: 4,
    borderBottomColor: palette.seaLip,
  },
  retry: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    margin: space.md,
    padding: space.md,
    borderRadius: 20,
    backgroundColor: palette.paper,
    borderBottomWidth: 5,
    borderBottomColor: palette.seaLip,
  },
  retryIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: palette.coralTint,
    alignItems: "center",
    justifyContent: "center",
  },
});
