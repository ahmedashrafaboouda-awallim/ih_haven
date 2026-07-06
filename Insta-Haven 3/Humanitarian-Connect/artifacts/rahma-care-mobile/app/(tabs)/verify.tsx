import { Feather } from "@expo/vector-icons";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { verifyLedgerEvent, type LedgerVerifyResponse } from "@/lib/api";

function CheckRow({
  label,
  state,
}: {
  label: string;
  state: "ok" | "fail" | "pending" | "skip";
}) {
  const colors = useColors();
  const tone =
    state === "ok"
      ? { icon: "check-circle" as const, color: colors.verified }
      : state === "fail"
        ? { icon: "x-circle" as const, color: colors.destructive }
        : state === "pending"
          ? { icon: "clock" as const, color: colors.mutedForeground }
          : { icon: "minus-circle" as const, color: colors.mutedForeground };

  return (
    <View style={styles.checkRow}>
      <Feather name={tone.icon} size={20} color={tone.color} />
      <Text style={[styles.checkLabel, { color: colors.foreground }]}>{label}</Text>
      <Text style={[styles.checkState, { color: tone.color }]}>
        {state === "ok"
          ? "Verified"
          : state === "fail"
            ? "Failed"
            : state === "pending"
              ? "Pending anchor"
              : "—"}
      </Text>
    </View>
  );
}

export default function VerifyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const [eventId, setEventId] = useState("");

  const mutation = useMutation<LedgerVerifyResponse, Error, string>({
    mutationFn: (id) => verifyLedgerEvent(id),
    onSuccess: () => {
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    },
    onError: () => {
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    },
  });

  const handleVerify = () => {
    const id = eventId.trim();
    if (!id) return;
    mutation.mutate(id);
  };

  const result = mutation.data;
  const allGood =
    result &&
    result.signatureValid &&
    result.hashChainValid &&
    (result.merkleProofValid !== false);

  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 84 + 24 : insets.bottom + 90;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingTop: topPad + 12, paddingBottom: bottomPad, paddingHorizontal: 22 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.title, { color: colors.foreground }]}>Verify Receipt</Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        ألصق معرّف الإيصال (Event ID) أدناه. التحقق يتمّ عبر التواقيع المنشورة علناً.
      </Text>

      <View
        style={[
          styles.inputBox,
          { borderColor: colors.border, backgroundColor: colors.card, borderRadius: colors.radius },
        ]}
      >
        <TextInput
          value={eventId}
          onChangeText={setEventId}
          placeholder="event-id-uuid…"
          placeholderTextColor={colors.mutedForeground}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: colors.foreground }]}
        />
        <Feather name="hash" size={16} color={colors.mutedForeground} />
      </View>

      <Pressable
        onPress={handleVerify}
        disabled={!eventId.trim() || mutation.isPending}
        style={({ pressed }) => [
          styles.cta,
          {
            backgroundColor: colors.primary,
            borderRadius: colors.radius - 2,
            opacity: !eventId.trim() || mutation.isPending ? 0.5 : pressed ? 0.9 : 1,
          },
        ]}
      >
        {mutation.isPending ? (
          <ActivityIndicator color={colors.primaryForeground} />
        ) : (
          <>
            <Feather name="shield" size={16} color={colors.primaryForeground} />
            <Text style={[styles.ctaText, { color: colors.primaryForeground }]}>
              Verify cryptographically
            </Text>
          </>
        )}
      </Pressable>

      {mutation.isError ? (
        <View style={[styles.errorBox, { backgroundColor: colors.muted, borderRadius: colors.radius }]}>
          <Feather name="alert-circle" size={16} color={colors.destructive} />
          <Text style={[styles.errorText, { color: colors.foreground }]}>
            Could not verify. Check the ID and your connection.
          </Text>
        </View>
      ) : null}

      {result ? (
        <View
          style={[
            styles.resultCard,
            {
              backgroundColor: colors.card,
              borderColor: allGood ? colors.verified : colors.destructive,
              borderRadius: colors.radius,
            },
          ]}
        >
          <View style={styles.resultHeader}>
            <Feather
              name={allGood ? "check-circle" : "alert-triangle"}
              size={28}
              color={allGood ? colors.verified : colors.destructive}
            />
            <Text style={[styles.resultTitle, { color: colors.foreground }]}>
              {allGood ? "Receipt is authentic" : "Receipt failed verification"}
            </Text>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <CheckRow label="Ed25519 signature" state={result.signatureValid ? "ok" : "fail"} />
          <CheckRow label="Hash chain" state={result.hashChainValid ? "ok" : "fail"} />
          <CheckRow
            label="Merkle anchor"
            state={
              result.merkleProofValid === true
                ? "ok"
                : result.merkleProofValid === false
                  ? "fail"
                  : "pending"
            }
          />

          {result.anchoredAt ? (
            <Text style={[styles.anchorTime, { color: colors.mutedForeground }]}>
              Anchored {new Date(result.anchoredAt).toLocaleString()}
            </Text>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: "Inter_700Bold", fontSize: 26, letterSpacing: -0.4 },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 22,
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
    fontSize: 13,
    paddingVertical: 14,
  },
  cta: {
    marginTop: 12,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ctaText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  errorBox: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
  },
  errorText: { fontFamily: "Inter_500Medium", fontSize: 13, flex: 1 },
  resultCard: {
    marginTop: 20,
    padding: 18,
    borderWidth: 1.5,
    gap: 12,
  },
  resultHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  resultTitle: { fontFamily: "Inter_700Bold", fontSize: 18, flex: 1, letterSpacing: -0.2 },
  divider: { height: 0.5 },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  checkLabel: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 14 },
  checkState: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  anchorTime: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    marginTop: 4,
  },
});
