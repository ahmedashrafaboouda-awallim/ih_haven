import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

type DoorProps = {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  subtitle: string;
  tone: "danger" | "primary" | "verified";
  onPress: () => void;
};

function Door({ icon, title, subtitle, tone, onPress }: DoorProps) {
  const colors = useColors();
  const palette = {
    danger: { bg: colors.destructive, fg: colors.destructiveForeground },
    primary: { bg: colors.primary, fg: colors.primaryForeground },
    verified: { bg: colors.verified, fg: colors.verifiedForeground },
  }[tone];

  const handle = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    onPress();
  };

  return (
    <Pressable
      onPress={handle}
      style={({ pressed }) => [
        styles.door,
        {
          backgroundColor: palette.bg,
          borderRadius: colors.radius + 4,
          opacity: pressed ? 0.92 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
      ]}
    >
      <View style={styles.doorIconBox}>
        <Feather name={icon} size={28} color={palette.fg} />
      </View>
      <View style={styles.doorTextBox}>
        <Text style={[styles.doorTitle, { color: palette.fg }]}>{title}</Text>
        <Text style={[styles.doorSubtitle, { color: palette.fg, opacity: 0.78 }]}>
          {subtitle}
        </Text>
      </View>
      <Feather name="arrow-left" size={22} color={palette.fg} style={{ opacity: 0.7 }} />
    </Pressable>
  );
}

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 84 + 24 : insets.bottom + 90;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={["#0A1716", "#0F2120", colors.background]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: bottomPad, paddingHorizontal: 22 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={[styles.brandDot, { backgroundColor: colors.secondary }]} />
          <Text style={[styles.brandWord, { color: colors.secondary }]}>RahmaCare</Text>
        </View>

        <Text style={[styles.kicker, { color: colors.mutedForeground }]}>
          أوّل دفتر إنساني قابل للتحقّق رياضياً
        </Text>
        <Text style={[styles.headline, { color: "#F5F1E8" }]}>
          ثلاث أبواب.{"\n"}باب واحد يكفي.
        </Text>
        <Text style={[styles.headlineEn, { color: colors.mutedForeground }]}>
          Three doors. One is enough.
        </Text>

        <View style={styles.doors}>
          <Door
            icon="alert-octagon"
            title="طلب نجدة"
            subtitle="SOS — voice in 30 seconds"
            tone="danger"
            onPress={() => router.push("/sos")}
          />
          <Door
            icon="search"
            title="تتبّع حالة"
            subtitle="Track a case by token"
            tone="primary"
            onPress={() => router.push("/track")}
          />
          <Door
            icon="check-circle"
            title="تحقّق من إيصال"
            subtitle="Verify a Truth Receipt"
            tone="verified"
            onPress={() => router.push("/(tabs)/verify")}
          />
          <Door
            icon="edit-3"
            title="تَسجيل طلب مساعدة"
            subtitle="Request aid · for yourself or another"
            tone="primary"
            onPress={() => router.push("/request-aid")}
          />
        </View>

        <View style={[styles.proofCard, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
          <View style={styles.proofRow}>
            <Feather name="shield" size={16} color={colors.primary} />
            <Text style={[styles.proofLabel, { color: colors.mutedForeground }]}>
              Cryptographic provenance
            </Text>
          </View>
          <Text style={[styles.proofTitle, { color: colors.foreground }]}>
            Don't trust. Verify.
          </Text>
          <Text style={[styles.proofBody, { color: colors.mutedForeground }]}>
            كل حدث موقّع بـ Ed25519، ومتسلسل بـ hash، ومثبّت في شجرة Merkle يومياً.
            Open the ledger and prove us wrong.
          </Text>
          <Pressable
            onPress={() => router.push("/(tabs)/ledger")}
            style={({ pressed }) => [
              styles.proofBtn,
              {
                backgroundColor: colors.primary,
                borderRadius: colors.radius - 2,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <Text style={[styles.proofBtnText, { color: colors.primaryForeground }]}>
              Open the live ledger
            </Text>
            <Feather name="arrow-right" size={16} color={colors.primaryForeground} />
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 28 },
  brandDot: { width: 10, height: 10, borderRadius: 5 },
  brandWord: { fontFamily: "Inter_600SemiBold", fontSize: 14, letterSpacing: 0.5 },
  kicker: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    textAlign: "right",
    writingDirection: "rtl",
    marginBottom: 8,
  },
  headline: {
    fontFamily: "Inter_700Bold",
    fontSize: 34,
    lineHeight: 40,
    textAlign: "right",
    writingDirection: "rtl",
    letterSpacing: -0.5,
  },
  headlineEn: {
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    marginTop: 8,
    marginBottom: 28,
  },
  doors: { gap: 12, marginBottom: 28 },
  door: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 20,
    paddingHorizontal: 18,
  },
  doorIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  doorTextBox: { flex: 1 },
  doorTitle: { fontFamily: "Inter_600SemiBold", fontSize: 18, textAlign: "right", writingDirection: "rtl" },
  doorSubtitle: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 2 },
  proofCard: {
    borderWidth: 1,
    padding: 20,
    gap: 10,
  },
  proofRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  proofLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  proofTitle: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.3 },
  proofBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
  },
  proofBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    marginTop: 8,
  },
  proofBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
