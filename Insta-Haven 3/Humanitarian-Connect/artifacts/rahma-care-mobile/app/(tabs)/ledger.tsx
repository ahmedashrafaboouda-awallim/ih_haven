import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import React from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { listLedgerEvents, type LedgerEvent } from "@/lib/api";

function shortHash(h: string) {
  if (!h) return "";
  return h.length > 16 ? `${h.slice(0, 8)}…${h.slice(-6)}` : h;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function EventRow({ event }: { event: LedgerEvent }) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius },
      ]}
    >
      <View style={styles.rowHeader}>
        <View style={[styles.seqBadge, { backgroundColor: colors.secondary }]}>
          <Text style={[styles.seqText, { color: colors.secondaryForeground }]}>
            #{event.seq}
          </Text>
        </View>
        <Text style={[styles.action, { color: colors.foreground }]} numberOfLines={1}>
          {event.action}
        </Text>
        <Text style={[styles.time, { color: colors.mutedForeground }]}>
          {timeAgo(event.ts)}
        </Text>
      </View>

      {event.subject ? (
        <Text style={[styles.subject, { color: colors.mutedForeground }]} numberOfLines={1}>
          {event.subject}
        </Text>
      ) : null}

      <View style={[styles.hashBox, { backgroundColor: colors.muted }]}>
        <Feather name="hash" size={11} color={colors.mutedForeground} />
        <Text style={[styles.hash, { color: colors.mutedForeground }]} numberOfLines={1}>
          {shortHash(event.hash)}
        </Text>
      </View>
    </View>
  );
}

export default function LedgerScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";

  const query = useQuery({
    queryKey: ["ledger", "list"],
    queryFn: () => listLedgerEvents(40),
    refetchInterval: 8000,
  });

  const onRefresh = () => {
    if (Platform.OS !== "web") {
      Haptics.selectionAsync();
    }
    query.refetch();
  };

  const events = query.data?.events ?? [];
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 84 + 24 : insets.bottom + 90;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 12, borderColor: colors.border }]}>
        <View>
          <Text style={[styles.title, { color: colors.foreground }]}>Public Ledger</Text>
          <View style={styles.liveRow}>
            <View style={[styles.livePulse, { backgroundColor: colors.verified }]} />
            <Text style={[styles.liveText, { color: colors.mutedForeground }]}>
              Live · auto-refresh 8s
            </Text>
          </View>
        </View>
        <Pressable onPress={onRefresh} hitSlop={12}>
          <Feather
            name="refresh-cw"
            size={18}
            color={colors.primary}
            style={query.isFetching ? { opacity: 0.4 } : undefined}
          />
        </Pressable>
      </View>

      {query.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : query.isError ? (
        <View style={styles.center}>
          <Feather name="wifi-off" size={28} color={colors.mutedForeground} />
          <Text style={[styles.errorTitle, { color: colors.foreground }]}>
            Cannot reach the ledger
          </Text>
          <Text style={[styles.errorBody, { color: colors.mutedForeground }]}>
            تأكّد من اتصال الإنترنت ثم حاول مرّة أخرى.
          </Text>
          <Pressable
            onPress={() => query.refetch()}
            style={[styles.retryBtn, { backgroundColor: colors.primary, borderRadius: colors.radius - 2 }]}
          >
            <Text style={[styles.retryText, { color: colors.primaryForeground }]}>Retry</Text>
          </Pressable>
        </View>
      ) : events.length === 0 ? (
        <View style={styles.center}>
          <Feather name="inbox" size={28} color={colors.mutedForeground} />
          <Text style={[styles.errorTitle, { color: colors.foreground }]}>
            No events yet
          </Text>
        </View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(e) => e.id}
          renderItem={({ item }) => <EventRow event={item} />}
          contentContainerStyle={{ padding: 16, paddingBottom: bottomPad, gap: 10 }}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: 22,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    borderBottomWidth: 0.5,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 26, letterSpacing: -0.4 },
  liveRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  livePulse: { width: 6, height: 6, borderRadius: 3 },
  liveText: { fontFamily: "Inter_500Medium", fontSize: 11, letterSpacing: 0.4 },
  row: { borderWidth: 1, padding: 14, gap: 8 },
  rowHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  seqBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  seqText: { fontFamily: "Inter_600SemiBold", fontSize: 11 },
  action: { flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 14 },
  time: { fontFamily: "Inter_400Regular", fontSize: 11 },
  subject: { fontFamily: "Inter_400Regular", fontSize: 12 },
  hashBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  hash: { fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontSize: 11 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  errorTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  errorBody: { fontFamily: "Inter_400Regular", fontSize: 13, textAlign: "center" },
  retryBtn: { paddingVertical: 10, paddingHorizontal: 22, marginTop: 4 },
  retryText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
});
