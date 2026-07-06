import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
// SDK 54 moved cacheDirectory/writeAsStringAsync/EncodingType to the legacy
// subpath (the default export is now the class-based File/Paths API).
import * as FileSystem from "expo-file-system/legacy";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import * as WebBrowser from "expo-web-browser";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/hooks/useAuth";
import { useColors } from "@/hooks/useColors";
import { apiBase, getToken, listOrgIntake, orgCsvUrl } from "@/lib/api";

const URGENCY_COLORS: Record<string, string> = {
  critical: "#DC2626",
  high: "#EA580C",
  medium: "#CA8A04",
  low: "#16A34A",
};

const PUBLIC_BASE = apiBase.replace(/\/api$/, "");

export default function OrgAdminScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ slug: string }>();
  const slug = String(params.slug ?? "");
  const { user, loading: authLoading } = useAuth();
  const [copied, setCopied] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);

  const intakeUrl = `${PUBLIC_BASE}/r/${slug}`;

  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ["org", slug, "intake"],
    queryFn: () => listOrgIntake(slug),
    enabled: !!slug && !!user,
  });

  if (!authLoading && !user) {
    return <Redirect href="/login" />;
  }

  const copy = async () => {
    await Clipboard.setStringAsync(intakeUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const share = async () => {
    try {
      await Share.share({ message: intakeUrl, url: intakeUrl });
    } catch {
      /* user cancelled */
    }
  };

  const downloadCsv = async () => {
    setCsvBusy(true);
    setCsvError(null);
    try {
      const token = getToken();
      const res = await fetch(orgCsvUrl(slug), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.status === 401 || res.status === 403) {
        setCsvError("ليس لديك صَلاحيّة التَصدير.");
        return;
      }
      if (res.status === 429) {
        setCsvError("محاولات كثيرة. حاول بعد دقيقة.");
        return;
      }
      if (!res.ok) {
        setCsvError("فشل التَنزيل.");
        return;
      }
      if (Platform.OS === "web") {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `rahmacare-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } else {
        // On native, write the CSV to the app's private cache directory and hand
        // the OS a *file* — a deliberate "save / share file" action. We never put
        // the CSV body into Share.share({ message }), which would also copy the
        // full export into the clipboard and into whatever app the user taps,
        // leaking team/case data far beyond the intended single destination.
        const text = await res.text();
        const fileUri = `${FileSystem.cacheDirectory}rahmacare-${slug}-${new Date()
          .toISOString()
          .slice(0, 10)}.csv`;
        await FileSystem.writeAsStringAsync(fileUri, text, {
          encoding: FileSystem.EncodingType.UTF8,
        });

        const canShare = await Sharing.isAvailableAsync();
        if (!canShare) {
          // No share targets available (e.g. some emulators / locked-down devices).
          // Be honest: the file is saved in the app sandbox but we can't hand it off.
          setCsvError("المُشاركة غير مُتاحة على هذا الجهاز. تَعذّر فتح ملفّ CSV.");
          return;
        }
        await Sharing.shareAsync(fileUri, {
          mimeType: "text/csv",
          UTI: "public.comma-separated-values-text",
          dialogTitle: `RahmaCare CSV — ${slug}`,
        });
      }
    } catch {
      setCsvError("فشل التَنزيل. تحقّق من الاتّصال.");
    } finally {
      setCsvBusy(false);
    }
  };

  const openAsVisitor = async () => {
    if (Platform.OS === "web") {
      window.open(intakeUrl, "_blank");
      return;
    }
    await WebBrowser.openBrowserAsync(intakeUrl);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Feather name="arrow-right" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.foreground }]} numberOfLines={1}>
          {slug}
        </Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }
      >
        {/* Public registration link */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderRadius: colors.radius,
            },
          ]}
        >
          <View style={styles.cardHeader}>
            <Feather name="link" size={16} color={colors.primary} />
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>
              رابط التَسجيل العامّ
            </Text>
          </View>
          <Text style={[styles.cardSub, { color: colors.mutedForeground }]}>
            شارِكه في منشوراتك. أيّ زائر يَستطيع تَسجيل طلب يَصلك مُباشرةً.
          </Text>
          <View
            style={{
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: colors.radius - 2,
              padding: 10,
              marginBottom: 10,
            }}
          >
            <Text
              style={{
                fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
                fontSize: 11,
                color: colors.foreground,
              }}
              selectable
            >
              {intakeUrl}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <SmallBtn icon="copy" label={copied ? "نُسِخ" : "انسخ"} onPress={copy} colors={colors} primary />
            <SmallBtn icon="share-2" label="مشاركة" onPress={share} colors={colors} />
            <SmallBtn icon="external-link" label="افتح" onPress={openAsVisitor} colors={colors} />
          </View>
        </View>

        {/* CSV export */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderRadius: colors.radius,
            },
          ]}
        >
          <View style={styles.cardHeader}>
            <Feather name="download" size={16} color={colors.primary} />
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>
              تَصدير بيانات اليَوم
            </Text>
          </View>
          <Text style={[styles.cardSub, { color: colors.mutedForeground }]}>
            ملفّ CSV بأعضاء فَريقك وحالات اليَوم. لا يَحوي أسماء أو هواتف لحماية المُستفيدين.
          </Text>
          <Pressable
            onPress={downloadCsv}
            disabled={csvBusy}
            style={({ pressed }) => [
              styles.btn,
              {
                backgroundColor: colors.primary,
                borderRadius: colors.radius - 2,
                opacity: pressed || csvBusy ? 0.85 : 1,
              },
            ]}
          >
            {csvBusy ? (
              <ActivityIndicator color={colors.primaryForeground} />
            ) : (
              <>
                <Feather name="download" size={16} color={colors.primaryForeground} />
                <Text style={[styles.btnText, { color: colors.primaryForeground }]}>
                  {Platform.OS === "web" ? "حَمِّل CSV" : "صدِّر وشارك CSV"}
                </Text>
              </>
            )}
          </Pressable>
          {csvError && (
            <Text
              style={{
                color: colors.destructive,
                fontFamily: "Inter_500Medium",
                fontSize: 12,
                marginTop: 8,
                textAlign: "right",
              }}
            >
              {csvError}
            </Text>
          )}
        </View>

        {/* Recent intake */}
        <View style={styles.sectionHeader}>
          <Feather name="inbox" size={14} color={colors.mutedForeground} />
          <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
            آخر التَسجيلات (٢٤ ساعة)
          </Text>
        </View>

        {isLoading && (
          <View style={{ padding: 24, alignItems: "center" }}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}
        {error && (
          <Text
            style={{
              color: colors.destructive,
              fontFamily: "Inter_500Medium",
              padding: 12,
              textAlign: "right",
            }}
          >
            تعذّر التَحميل.
          </Text>
        )}
        {data?.submissions.length === 0 && (
          <Text
            style={{
              color: colors.mutedForeground,
              padding: 16,
              textAlign: "center",
              fontFamily: "Inter_400Regular",
              fontSize: 13,
            }}
          >
            لا تَسجيلات بعد. شارك الرابط أعلاه.
          </Text>
        )}
        {data?.submissions.map((s) => (
          <Pressable
            key={s.id}
            onPress={() => router.push(`/cases/${s.caseId}`)}
            style={({ pressed }) => [
              styles.subRow,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: colors.radius - 2,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.urgencyDot,
                { backgroundColor: URGENCY_COLORS[s.urgencyLevel] ?? colors.mutedForeground },
              ]}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.subCode, { color: colors.foreground }]}>{s.caseId}</Text>
              <Text style={[styles.subMeta, { color: colors.mutedForeground }]}>
                {s.governorate} · {s.urgencyLevel} · {s.status}
              </Text>
            </View>
            <Text style={[styles.subTime, { color: colors.mutedForeground }]}>
              {new Date(s.submittedAt).toLocaleTimeString("ar", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function SmallBtn({
  icon,
  label,
  onPress,
  colors,
  primary,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  onPress: () => void;
  colors: ReturnType<typeof useColors>;
  primary?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.smallBtn,
        {
          backgroundColor: primary ? colors.primary : colors.background,
          borderColor: primary ? colors.primary : colors.border,
          borderRadius: colors.radius - 4,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Feather
        name={icon}
        size={13}
        color={primary ? colors.primaryForeground : colors.foreground}
      />
      <Text
        style={{
          fontFamily: "Inter_600SemiBold",
          fontSize: 12,
          color: primary ? colors.primaryForeground : colors.foreground,
        }}
      >
        {label}
      </Text>
    </Pressable>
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
  headerTitle: { fontFamily: "Inter_700Bold", fontSize: 16, flex: 1, textAlign: "center" },
  card: { padding: 14, borderWidth: 1, marginBottom: 14 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  cardTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    textAlign: "right",
    writingDirection: "rtl",
  },
  cardSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
    textAlign: "right",
    writingDirection: "rtl",
  },
  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
  },
  btnText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    marginBottom: 8,
  },
  sectionLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderWidth: 1,
    marginBottom: 6,
  },
  urgencyDot: { width: 8, height: 8, borderRadius: 4 },
  subCode: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  subMeta: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    marginTop: 2,
    textAlign: "right",
    writingDirection: "rtl",
  },
  subTime: { fontFamily: "Inter_400Regular", fontSize: 11 },
});
