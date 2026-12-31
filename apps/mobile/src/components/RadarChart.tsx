import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Line,
  Polygon,
  Text as SvgText,
} from "react-native-svg";
import { useAppTheme } from "../theme";
import type { DimensionScore } from "../types";

const SHORT_LABELS: Record<string, string> = {
  trust: "信任建立",
  pacing: "节奏把控",
  anchor: "锚点保护",
  probing: "追问深度",
  riskControl: "防套路",
  cta: "推进动作",
};

interface RadarChartProps {
  dimensions: DimensionScore[];
  size?: number;
}

export function RadarChart({ dimensions, size = 280 }: RadarChartProps) {
  const theme = useAppTheme();
  const cx = size / 2;
  const cy = size / 2;
  const maxRadius = size * 0.31;
  const labelRadius = size * 0.43;
  const levels = [0.2, 0.4, 0.6, 0.8, 1.0];

  const ordered =
    dimensions.length === 6
      ? dimensions
      : [
          { key: "trust", label: "信任建立", score: 60, comment: "" },
          { key: "pacing", label: "节奏把控", score: 60, comment: "" },
          { key: "anchor", label: "锚点保护", score: 60, comment: "" },
          { key: "probing", label: "追问深度", score: 60, comment: "" },
          { key: "riskControl", label: "防套路", score: 60, comment: "" },
          { key: "cta", label: "推进动作", score: 60, comment: "" },
        ];

  const getPoint = (index: number, ratio: number, radius = maxRadius) => {
    const angle = (Math.PI * 2 * index) / 6 - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };

  const ringPoints = (level: number) =>
    ordered
      .map((_, i) => {
        const p = getPoint(i, level);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(" ");

  const dataPoints = ordered.map((d, i) =>
    getPoint(i, Math.max(0.08, Math.min(1, d.score / 100)))
  );
  const dataPolygon = dataPoints
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  return (
    <View style={styles.wrap}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {levels.map((lv) => (
          <Polygon
            key={lv}
            points={ringPoints(lv)}
            fill={lv === 1 ? theme.colors.chartRadarRingFill : "none"}
            stroke={lv === 1 ? theme.colors.chartAxis : theme.colors.chartGrid}
            strokeWidth={lv === 1 ? 1.2 : 1}
          />
        ))}

        {ordered.map((d, i) => {
          const outer = getPoint(i, 1);
          return (
            <Line
              key={`axis-${d.key}`}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke={theme.colors.chartGrid}
              strokeWidth={1}
            />
          );
        })}

        <Polygon
          points={dataPolygon}
          fill={theme.colors.chartRadarFill}
          stroke={theme.colors.primary}
          strokeWidth={2}
        />

        {dataPoints.map((p, i) => (
          <Circle
            key={`dot-${ordered[i].key}`}
            cx={p.x}
            cy={p.y}
            r={3.5}
            fill={theme.colors.primary}
            stroke={theme.colors.surface}
            strokeWidth={1.5}
          />
        ))}

        {ordered.map((d, i) => {
          const lp = getPoint(i, 1, labelRadius);
          const textAnchor =
            Math.abs(lp.x - cx) < 10
              ? "middle"
              : lp.x > cx
                ? "start"
                : "end";
          const yOffset = lp.y < cy - 20 ? -2 : lp.y > cy + 20 ? 10 : 4;
          const shortTitle = SHORT_LABELS[d.key] || d.label;

          return (
            <React.Fragment key={`lbl-${d.key}`}>
              <SvgText
                x={lp.x}
                y={lp.y + yOffset - 6}
                fill={theme.colors.textSecondary}
                fontSize={11}
                fontWeight="600"
                textAnchor={textAnchor}
              >
                {shortTitle}
              </SvgText>
              <SvgText
                x={lp.x}
                y={lp.y + yOffset + 8}
                fill={theme.colors.primary}
                fontSize={11}
                fontWeight="700"
                textAnchor={textAnchor}
              >
                {String(d.score)}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
  },
});
