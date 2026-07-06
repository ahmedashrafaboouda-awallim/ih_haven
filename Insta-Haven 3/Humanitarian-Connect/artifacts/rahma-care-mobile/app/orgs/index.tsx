import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/hooks/useAuth";
import { useColors } from "@/hooks/useColors";
import { listMyOrgs } from "@/lib/api";

export default function MyOrgsScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, loading: authLoading } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ["orgs", "mine"],
    queryFn: listMyOrgs,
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
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>مؤسّساتي</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
      >
        {isLoading && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}
        {error && (
          <View
            style={{
              padding: 14,
              borderWidth: 1,
              borderColor: colors.destructive + "55",
              backgroundColor: colors.destructive + "11",
              borderRadius: colors.radius,
              marginTop: 12,
            }}
          >
            <Text style={{ color: colors.destructive, textAlign: "right", fontFamily: "Inter_500Medium" }}>
              تعذّر التَحميل. تحقّق من تسجيل الدخول.
            </Text>
          </View>
        )}
        {data?.organizations.length === 0 && (
          <View style={styles.center}>
            <Feather name="briefcase" size={36} color={colors.mutedForeground} />
            <Text
              style={{
                color: colors.mutedForeground,
                fontFamily: "Inter_400Regular",
                marginTop: 8,
              }}
            >
              لست عضواً في أيّ مؤسّسة بعد.
            </Text>
          </View>
        )}
        {data?.organizations.map((o) => (
          <Pressable
            key={o.id}
            onPress={() => router.push(`/orgs/${o.slug}`)}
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
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: colors.foreground }]}>
                {o.nameAr ?? o.nameEn ?? o.slug}
              </Text>
              <Text style={[styles.role, { color: colors.mutedForeground }]}>
                {o.role} · {o.slug}
              </Text>
            </View>
            <Feather name="chevron-left" size={20} color={colors.mutedForeground} />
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
  center: { padding: 40, alignItems: "center", justifyContent: "center" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderWidth: 1,
    marginBottom: 10,
    gap: 12,
  },
  name: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    textAlign: "right",
    writingDirection: "rtl",
  },
  role: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 2,
    textAlign: "right",
    writingDirection: "rtl",
  },
});
