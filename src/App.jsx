import { ConfigProvider, theme } from "antd";
import { MotionConfig } from "motion/react";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import AppRoutes from "./routes/AppRoutes";

const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif';

function AppContent() {
  const { dark } = useTheme();

  return (
    <ConfigProvider
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: dark ? "#3B82F6" : "#1D4ED8",
          colorInfo: dark ? "#3B82F6" : "#1D4ED8",
          colorSuccess: dark ? "#4ADE80" : "#15803D",
          colorWarning: dark ? "#FBBF24" : "#B45309",
          colorError: dark ? "#F87171" : "#B91C1C",
          colorSuccessBg: dark ? "#0F2A1A" : "#F0FDF4",
          colorSuccessBorder: dark ? "#1E5631" : "#BBF7D0",
          colorWarningBg: dark ? "#2B2110" : "#FFFBEB",
          colorWarningBorder: dark ? "#6B4E16" : "#FDE68A",
          colorErrorBg: dark ? "#2C1215" : "#FEF2F2",
          colorErrorBorder: dark ? "#6B2329" : "#FECACA",
          colorInfoBg: dark ? "#111C33" : "#EEF3FE",
          colorInfoBorder: dark ? "#1E3A6B" : "#C7D7FB",
          colorLink: dark ? "#60A5FA" : "#1D4ED8",
          borderRadius: 6,
          borderRadiusLG: 8,
          borderRadiusSM: 4,
          fontFamily: FONT_SANS,
          fontSize: 14,
          controlHeight: 34,
          colorBgLayout: dark ? "#0B0D12" : "#F5F7FA",
          colorBgContainer: dark ? "#12151B" : "#FFFFFF",
          colorBgElevated: dark ? "#1A1E26" : "#FFFFFF",
          colorBorder: dark ? "#353B47" : "#CBD3DE",
          colorBorderSecondary: dark ? "#262B35" : "#E3E8EF",
          colorSplit: dark ? "#262B35" : "#E3E8EF",
          colorText: dark ? "#E8EAED" : "#0F1B2D",
          colorTextSecondary: dark ? "#B0B6C1" : "#44506A",
          colorTextTertiary: dark ? "#8B93A1" : "#5F6B82",
          colorFillAlter: dark ? "#161A21" : "#F7F9FC",
          colorBgMask: dark ? "rgba(0, 0, 0, 0.6)" : "rgba(7, 18, 38, 0.5)",
          boxShadow: "none",
          boxShadowTertiary: dark ? "none" : "0 1px 2px rgba(10,26,51,0.04), 0 2px 8px -2px rgba(10,26,51,0.06)",
          boxShadowSecondary: dark
            ? "0 12px 32px -8px rgba(0,0,0,0.6), 0 2px 6px rgba(0,0,0,0.4)"
            : "0 12px 32px -8px rgba(10,26,51,0.2), 0 2px 6px rgba(10,26,51,0.06)",
          motionDurationMid: "0.15s",
          motionDurationSlow: "0.2s",
        },
        components: {
          Table: {
            headerBg: dark ? "#161A21" : "#F7F9FC",
            headerColor: dark ? "#B0B6C1" : "#44506A",
            headerSplitColor: "transparent",
            rowHoverBg: dark ? "#161A21" : "#F7F9FC",
            borderColor: dark ? "#262B35" : "#E3E8EF",
            cellPaddingBlock: 12,
            cellPaddingInline: 16,
          },
          Button: {
            fontWeight: 500,
            primaryShadow: "none",
            defaultShadow: "none",
            dangerShadow: "none",
          },
          Card: {
            headerFontSize: 15,
            paddingLG: 20,
          },
          Modal: {
            titleFontSize: 16,
          },
          Tabs: {
            titleFontSize: 14,
          },
          Tag: {
            defaultBg: dark ? "#1A1E26" : "#EEF2F6",
          },
          Menu: {
            itemBorderRadius: 6,
          },
        },
      }}
    >
      {/* Motion follows the system "reduce motion" setting everywhere */}
      <MotionConfig reducedMotion="user" transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>
        <AppRoutes />
      </MotionConfig>
    </ConfigProvider>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

export default App;
