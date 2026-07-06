import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/hooks/useAuth";
import { useColors } from "@/hooks/useColors";
import { listCases } from "@/lib/api";

const URGENCY_COLORS: Record<string, string> = {
  critical: "#DC2626",
  high: "#EA580C",
  medium: "#CA8A04",
  low: "#16A34A",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "قيد الانتظار",
  in_review: "قيد المراجعة",
  in_progress: "قيد التَنفيذ",
  fulfilled: "مكتملة",
  resolved: "محلولة",
  rejected: "مرفوضة",
  closed: "مغلقة",
};

export default function CasesListScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, loading: authLoading } = useAuth();
  const [mineOnly, setMineOnly] = useState(false);

  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ["cases", { mineOnly }],
    queryFn: () => listCases({ limit: 100, mineOnly }),
    enabled: !!user,
  });

  if (!authLoading && !user) {
    return <Redirect href="/login" />;
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Feather name="arrow-right" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>الحالات</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.toggleRow}>
        <Pressable
          onPress={() => setMineOnly(false)}
          style={[
            styles.toggle,
            {
              backgroundColor: !mineOnly ? colors.primary : colors.card,
              borderColor: colors.border,
              borderRadius: colors.radius - 2,
            },
          ]}
        >
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              fontSize: 13,
              color: !mineOnly ? colors.primaryForeground : colors.foreground,
            }}
          >
            الكلّ
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setMineOnly(true)}
          style={[
            styles.toggle,
            {
              backgroundColor: mineOnly ? colors.primary : colors.card,
              borderColor: colors.border,
              borderRadius: colors.radius - 2,
            },
          ]}
        >
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              fontSize: 13,
              color: mineOnly ? colors.primaryForeground : colors.foreground,
            }}
          >
            المسنَدة لي
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }
      >
        {isLoading && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}

        {error && (
          <View
            style={{
              padding: 16,
              borderWidth: 1,
              borderColor: colors.destructive + "55",
              backgroundColor: colors.destructive + "11",
              borderRadius: colors.radius,
              marginTop: 16,
            }}
          >
            <Text
              style={{
                color: colors.destructive,
                fontFamily: "Inter_500Medium",
                textAlign: "right",
                fontSize: 13,
              }}
            >
              تعذّر تحميل الحالات. تأكّد من تسجيل الدخول والصَلاحيّات.
            </Text>
          </View>
        )}

        {data?.cases.length === 0 && !isLoading && (
          <View style={styles.center}>
            <Feather name="inbox" size={36} color={colors.mutedForeground} />
            <Text
              style={{
                color: colors.mutedForeground,
                fontFamily: "Inter_400Regular",
                fontSize: 13,
                marginTop: 8,
              }}
            >
              لا حالات بعد.
            </Text>
          </View>
        )}

        {data?.cases.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => router.push(`/cases/${c.id}`)}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: colors.radius,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={styles.cardTop}>
              <View
                style={[
                  styles.urgencyDot,
                  { backgroundColor: URGENCY_COLORS[c.urgencyLevel] ?? colors.mutedForeground },
                ]}
              />
              <Text style={[styles.code, { color: colors.foreground }]}>{c.trackingCode}</Text>
              <Text style={[styles.statusBadge, { color: colors.mutedForeground }]}>
                {STATUS_LABELS[c.status] ?? c.status}
              </Text>
            </View>
            <Text
              style={[styles.cardLine, { color: colors.foreground }]}
              numberOfLines={1}
            >
              {c.fullName ?? "—"}
            </Text>
            <Text
              style={[styles.cardLine, { color: colors.mutedForeground, fontSize: 12 }]}
              numberOfLines={1}
            >
              {c.governorate ?? "?"} · {c.area ?? "?"} · {c.urgencyLevel}
            </Text>
            {c.needTypes && c.needTypes.length > 0 && (
              <View style={styles.tags}>
                {c.needTypes.slice(0, 4).map((t) => (
                  <View
                    key={t}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      backgroundColor: colors.primary + "22",
                      borderRadius: 999,
                    }}
                  >
                    <Text
                      style={{
                        color: colors.primary,
                        fontFamily: "Inter_500Medium",
                        fontSize: 10,
                      }}
                    >
                      {t}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerTitle: { fontFamily: "Inter_700Bold", fontSize: 18 },
  toggleRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  toggle: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  center: { padding: 40, alignItems: "center", justifyContent: "center" },
  card: {
    padding: 14,
    borderWidth: 1,
    marginBottom: 10,
    gap: 4,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  urgencyDot: { width: 10, height: 10, borderRadius: 5 },
  code: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    letterSpacing: 0.3,
  },
  statusBadge: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  cardLine: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    textAlign: "right",
    writingDirection: "rtl",
  },
  tags: { flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 6 },
});
