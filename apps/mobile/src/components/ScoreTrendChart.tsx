import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import { theme } from "../theme";

interface ScoreTrendChartProps {
  scores: number[];
  width?: number;
  height?: number;
}

export function ScoreTrendChart({
  scores,
  width = 320,
  height = 110,
}: ScoreTrendChartProps) {
  if (scores.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>完成首场谈判复盘后自动生成总分趋势</Text>
      </View>
    );
  }

  const padX = 24;
  const padTop = 20;
  const padBottom = 22;
  const innerW = Math.max(10, width - padX * 2);
  const innerH = Math.max(10, height - padTop - padBottom);

  const pts = scores.map((score, idx) => {
    const x =
      scores.length === 1
        ? width / 2
        : padX + (innerW * idx) / (scores.length - 1);
    const y = padTop + innerH * (1 - Math.max(0, Math.min(100, score)) / 100);
    return { x, y, score, idx };
  });

  const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <View style={styles.wrap}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 50, 100].map((v) => {
          const y = padTop + innerH * (1 - v / 100);
          return (
            <Line
              key={v}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="#2A2A2A"
              strokeDasharray="3,3"
              strokeWidth={1}
            />
          );
        })}

        {scores.length > 1 ? (
          <Polyline
            points={polyline}
            fill="none"
            stroke={theme.colors.primary}
            strokeWidth={2.2}
          />
        ) : null}

        {pts.map((p) => (
          <React.Fragment key={p.idx}>
            <Circle
              cx={p.x}
              cy={p.y}
              r={4}
              fill={theme.colors.primary}
              stroke={theme.colors.surface}
              strokeWidth={1.5}
            />
            <SvgText
              x={p.x}
              y={Math.max(12, p.y - 8)}
              fill={theme.colors.textPrimary}
              fontSize={10}
              fontWeight="700"
              textAnchor="middle"
            >
              {String(p.score)}
            </SvgText>
            <SvgText
              x={p.x}
              y={height - 5}
              fill={theme.colors.textTertiary}
              fontSize={9}
              textAnchor="middle"
            >
              {`#${p.idx + 1}`}
            </SvgText>
          </React.Fragment>
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    height: 76,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    color: theme.colors.textTertiary,
    fontSize: 12,
  },
});
