import React, { useState } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Polyline,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import { useAppTheme, useThemedStyles, type AppTheme } from "../theme";

interface ScoreTrendChartProps {
  scores: number[];
  startIndex?: number;
  height?: number;
}

export function ScoreTrendChart({
  scores,
  startIndex = 1,
  height = 132,
}: ScoreTrendChartProps) {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [measuredWidth, setMeasuredWidth] = useState(0);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 0 && w !== measuredWidth) {
      setMeasuredWidth(w);
    }
  };

  if (scores.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>完成首场谈判复盘后自动生成总分趋势</Text>
      </View>
    );
  }

  const width = Math.max(200, measuredWidth);
  const padLeft = 28;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 22;
  const innerW = Math.max(20, width - padLeft - padRight);
  const innerH = Math.max(20, height - padTop - padBottom);
  const baseY = padTop + innerH;

  const pts = scores.map((score, idx) => {
    const clamped = Math.max(0, Math.min(100, score));
    const x =
      scores.length === 1
        ? padLeft + innerW / 2
        : padLeft + (innerW * idx) / (scores.length - 1);
    const y = padTop + innerH * (1 - clamped / 100);
    return { x, y, score: clamped, idx };
  });

  const polyline = pts
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    pts.length > 1
      ? [
          `M ${pts[0].x.toFixed(1)} ${baseY.toFixed(1)}`,
          ...pts.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`),
          `L ${pts[pts.length - 1].x.toFixed(1)} ${baseY.toFixed(1)}`,
          "Z",
        ].join(" ")
      : "";

  const lastIdx = pts.length - 1;

  return (
    <View style={styles.wrap} onLayout={handleLayout}>
      {measuredWidth > 0 ? (
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <Defs>
            <LinearGradient id="tactaiTrendArea" x1="0" y1="0" x2="0" y2="1">
              <Stop
                offset="0%"
                stopColor={theme.colors.primary}
                stopOpacity="0.28"
              />
              <Stop
                offset="100%"
                stopColor={theme.colors.primary}
                stopOpacity="0"
              />
            </LinearGradient>
          </Defs>

          {[0, 50, 100].map((v) => {
            const y = padTop + innerH * (1 - v / 100);
            return (
              <React.Fragment key={v}>
                <Line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={theme.colors.chartGrid}
                  strokeDasharray="3,3"
                  strokeWidth={1}
                />
                <SvgText
                  x={padLeft - 6}
                  y={y + 3}
                  fill={theme.colors.textTertiary}
                  fontSize={9}
                  textAnchor="end"
                >
                  {String(v)}
                </SvgText>
              </React.Fragment>
            );
          })}

          {areaPath ? <Path d={areaPath} fill="url(#tactaiTrendArea)" /> : null}

          {pts.length > 1 ? (
            <Polyline
              points={polyline}
              fill="none"
              stroke={theme.colors.primary}
              strokeWidth={2.2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}

          {pts.map((p) => {
            const isLatest = p.idx === lastIdx;
            return (
              <React.Fragment key={p.idx}>
                {isLatest ? (
                  <Circle
                    cx={p.x}
                    cy={p.y}
                    r={9}
                    fill={theme.colors.primary}
                    fillOpacity={0.2}
                  />
                ) : null}
                <Circle
                  cx={p.x}
                  cy={p.y}
                  r={isLatest ? 4.5 : 3.5}
                  fill={theme.colors.primary}
                  stroke={theme.colors.surface}
                  strokeWidth={1.8}
                />
                <SvgText
                  x={p.x}
                  y={Math.max(12, p.y - (isLatest ? 11 : 8))}
                  fill={
                    isLatest
                      ? theme.colors.primaryBright
                      : theme.colors.textPrimary
                  }
                  fontSize={isLatest ? 10.5 : 9.5}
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
                  {`#${startIndex + p.idx}`}
                </SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
      ) : (
        <View style={{ height }} />
      )}
    </View>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    wrap: {
      width: "100%",
      alignItems: "center",
      justifyContent: "center",
    },
    empty: {
      height: 92,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyText: {
      color: theme.colors.textTertiary,
      fontSize: 12,
    },
  });
