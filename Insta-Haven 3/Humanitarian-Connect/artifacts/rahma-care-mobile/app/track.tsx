import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

type Stage = { label: string; labelEn: string; done: boolean };

export default function TrackScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [token, setToken] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const stages: Stage[] = submitted
    ? [
        { label: "تم استلام الطلب", labelEn: "Received", done: true },
        { label: "قيد المراجعة", labelEn: "Under review", done: true },
        { label: "تم تخصيص شريك", labelEn: "Partner assigned", done: true },
        { label: "قيد التوصيل", labelEn: "In delivery", done: false },
        { label: "تم التسليم", labelEn: "Delivered", done: false },
      ]
    : [];

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + 20 },
      ]}
    >
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={14}>
          <Feather name="x" size={24} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.foreground }]}>Track</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.foreground }]}>تتبّع حالة</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          أدخل رمز التتبّع المرسَل إليك (لا يتطلّب تسجيل دخول).
        </Text>

        <View
          style={[
            styles.inputBox,
            { borderColor: colors.border, backgroundColor: colors.card, borderRadius: colors.radius },
          ]}
        >
          <Feather name="key" size={16} color={colors.mutedForeground} />
          <TextInput
            value={token}
            onChangeText={setToken}
            placeholder="RC-XXXX-XXXX"
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="characters"
            autoCorrect={false}
            style={[styles.input, { color: colors.foreground }]}
          />
        </View>

        <Pressable
          onPress={() => setSubmitted(!!token.trim())}
          disabled={!token.trim()}
          style={({ pressed }) => [
            styles.cta,
            {
              backgroundColor: colors.primary,
              borderRadius: colors.radius - 2,
              opacity: !token.trim() ? 0.5 : pressed ? 0.9 : 1,
            },
          ]}
        >
          <Text style={[styles.ctaText, { color: colors.primaryForeground }]}>
            عرض الحالة
          </Text>
        </Pressable>

        {submitted ? (
          <View
            style={[
              styles.timeline,
              { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius },
            ]}
          >
            <Text style={[styles.timelineHeader, { color: colors.mutedForeground }]}>
              {token.toUpperCase()}
            </Text>
            {stages.map((s, i) => (
              <View key={i} style={styles.stageRow}>
                <View
                  style={[
                    styles.stageDot,
                    {
                      backgroundColor: s.done ? colors.verified : colors.muted,
                      borderColor: s.done ? colors.verified : colors.border,
                    },
                  ]}
                >
                  {s.done ? <Feather name="check" size={11} color="#FFFFFF" /> : null}
                </View>
                <View style={styles.stageBody}>
                  <Text
                    style={[
                      styles.stageLabel,
                      { color: s.done ? colors.foreground : colors.mutedForeground },
                    ]}
                  >
                    {s.label}
                  </Text>
                  <Text style={[styles.stageLabelEn, { color: colors.mutedForeground }]}>
                    {s.labelEn}
                  </Text>
                </View>
              </View>
            ))}
            <Text style={[styles.demoNote, { color: colors.mutedForeground }]}>
              نسخة عرض — البيانات الحقيقية تظهر بعد ربط رمز فعلي.
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 22 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
  },
  topTitle: { fontFamily: "Inter_700Bold", fontSize: 16, letterSpacing: 2 },
  body: { flex: 1, paddingTop: 20 },
  title: { fontFamily: "Inter_700Bold", fontSize: 28, letterSpacing: -0.3, textAlign: "right" },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    marginTop: 6,
    marginBottom: 22,
    textAlign: "right",
    lineHeight: 19,
  },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderWidth: 1,
    gap: 10,
  },
  input: {
    flex: 1,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 14,
    paddingVertical: 14,
    letterSpacing: 1.5,
  },
  cta: {
    marginTop: 12,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  timeline: {
    marginTop: 28,
    padding: 18,
    borderWidth: 1,
    gap: 14,
  },
  timelineHeader: {
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 11,
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  stageRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  stageDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stageBody: { flex: 1 },
  stageLabel: { fontFamily: "Inter_600SemiBold", fontSize: 14, textAlign: "right" },
  stageLabelEn: { fontFamily: "Inter_400Regular", fontSize: 11, marginTop: 1 },
  demoNote: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    fontStyle: "italic",
    marginTop: 8,
    textAlign: "center",
  },
});
