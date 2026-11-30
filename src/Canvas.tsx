import React, { useRef, useState } from "react";
import {
  PanResponder,
  View,
  type ViewStyle,
  type GestureResponderEvent,
} from "react-native";
import { MAX_POINTS, MAX_STROKES, type Point, type Stroke } from "./domain";

// Continuous vector segments use native Views on Android, iOS and Web.
export function Drawing({
  strokes,
  side,
}: {
  strokes: Stroke[];
  side: number;
}) {
  const scale = side / 1000;
  return (
    <View
      pointerEvents="none"
      style={{
        width: side,
        height: side,
        backgroundColor: "#FFFFFF",
        overflow: "hidden",
      }}
    >
      {strokes.flatMap((s, i) =>
        s.points.map((p, j) => {
          const a = s.points[j - 1] ?? p,
            dx = (p.x - a.x) * scale,
            dy = (p.y - a.y) * scale;
          const width = s.width * scale,
            length = Math.hypot(dx, dy);
          return (
            <React.Fragment key={`${i}:${j}`}>
              {!!length && (
                <View
                  style={{
                    position: "absolute",
                    backgroundColor: s.color,
                    width: length,
                    height: width,
                    left: ((a.x + p.x) / 2) * scale - length / 2,
                    top: ((a.y + p.y) / 2) * scale - width / 2,
                    transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
                  }}
                />
              )}
              <View
                style={{
                  position: "absolute",
                  backgroundColor: s.color,
                  borderRadius: width / 2,
                  width,
                  height: width,
                  left: p.x * scale - width / 2,
                  top: p.y * scale - width / 2,
                }}
              />
            </React.Fragment>
          );
        }),
      )}
    </View>
  );
}
export function Canvas(props: {
  strokes: Stroke[];
  side: number;
  color: string;
  width: number;
  disabled: boolean;
  onStroke: (stroke: Stroke) => void;
  onDrawing: (active: boolean) => void;
  onLimit: (text: string) => void;
}) {
  const [pending, setPending] = useState<Stroke | null>(null),
    active = useRef<Stroke | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const point = (event: GestureResponderEvent): Point => ({
    x: Math.round(
      Math.max(
        0,
        Math.min(
          1000,
          (event.nativeEvent.locationX / latest.current.side) * 1000,
        ),
      ),
    ),
    y: Math.round(
      Math.max(
        0,
        Math.min(
          1000,
          (event.nativeEvent.locationY / latest.current.side) * 1000,
        ),
      ),
    ),
  });
  const finish = () => {
    if (active.current) latest.current.onStroke(active.current);
    active.current = null;
    setPending(null);
    latest.current.onDrawing(false);
  };
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.disabled,
      onMoveShouldSetPanResponder: () => !latest.current.disabled,
      onPanResponderGrant: (event) => {
        const p = latest.current;
        if (p.strokes.length >= MAX_STROKES) {
          p.onLimit("Limit of 40 strokes. Undo a stroke or clear the canvas.");
          return;
        }
        const stroke = {
          color: p.color,
          width: p.width,
          points: [point(event)],
        };
        active.current = stroke;
        setPending(stroke);
        p.onDrawing(true);
      },
      onPanResponderMove: (event) => {
        const s = active.current;
        if (!s) return;
        const next = point(event),
          last = s.points.at(-1)!;
        if (Math.hypot(next.x - last.x, next.y - last.y) < 5) return;
        if (s.points.length >= MAX_POINTS) {
          latest.current.onLimit(
            "Limit of 100 points: finish this stroke and start a new one.",
          );
          return;
        }
        active.current = { ...s, points: [...s.points, next] };
        setPending(active.current);
      },
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
    }),
  ).current;
  return (
    <View
      {...responder.panHandlers}
      testID="drawing-canvas"
      accessibilityLabel="Drawing canvas"
      style={{
        width: props.side,
        height: props.side,
        backgroundColor: "#FFFFFF",
        overflow: "hidden",
        ...({ touchAction: "none" } as ViewStyle),
      }}
    >
      <Drawing
        strokes={pending ? [...props.strokes, pending] : props.strokes}
        side={props.side}
      />
    </View>
  );
}
