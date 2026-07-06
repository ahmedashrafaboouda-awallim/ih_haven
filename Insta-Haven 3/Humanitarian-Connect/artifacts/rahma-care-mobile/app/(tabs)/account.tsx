import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/hooks/useAuth";

type RowProps = {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  subtitle?: string;
  onPress: () => void;
  destructive?: boolean;
};

function Row({ icon, title, subtitle, onPress, destructive }: RowProps) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderRadius: colors.radius,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.rowIcon,
          { backgroundColor: (destructive ? colors.destructive : colors.primary) + "22" },
        ]}
      >
        <Feather
          name={icon}
          size={18}
          color={destructive ? colors.destructive : colors.primary}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={[
            styles.rowTitle,
            { color: destructive ? colors.destructive : colors.foreground },
          ]}
        >
          {title}
        </Text>
        {subtitle && (
          <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>{subtitle}</Text>
        )}
      </View>
      <Feather name="chevron-left" size={20} color={colors.mutedForeground} />
    </Pressable>
  );
}

export default function AccountScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, loading, signOut } = useAuth();
  const isWeb = Platform.OS === "web";
  const bottomPad = isWeb ? 84 + 24 : insets.bottom + 90;

  const confirmSignOut = () => {
    if (Platform.OS === "web") {
      // eslint-disable-next-line no-alert
      if (typeof window !== "undefined" && window.confirm("تأكيد تسجيل الخروج؟")) {
        void signOut();
      }
      return;
    }
    Alert.alert("تأكيد تسجيل الخروج", "هل أنت متأكّد؟", [
      { text: "إلغاء", style: "cancel" },
      { text: "خروج", style: "destructive", onPress: () => void signOut() },
    ]);
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 24,
          paddingBottom: bottomPad,
          paddingHorizontal: 22,
        }}
      >
        <Text style={[styles.kicker, { color: colors.mutedForeground }]}>حسابي</Text>
        <Text style={[styles.headline, { color: colors.foreground }]}>
          {user ? user.fullName ?? user.email : "غير مسجّل دخول"}
        </Text>
        {user && (
          <Text style={[styles.sub, { color: colors.mutedForeground }]}>
            {user.email} · {user.role}
          </Text>
        )}

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>عام</Text>
          <Row
            icon="search"
            title="تتبّع حالة"
            subtitle="بواسطة رمز التتبّع"
            onPress={() => router.push("/track")}
          />
          <Row
            icon="edit-3"
            title="تَسجيل طلب مساعدة"
            subtitle="لِنفسك أو لِشخص آخر"
            onPress={() => router.push("/request-aid")}
          />
        </View>

        {user ? (
          <>
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
                لوحة الفريق
              </Text>
              <Row
                icon="folder"
                title="الحالات"
                subtitle="عرض وتحديث الحالات المُسنَدة"
                onPress={() => router.push("/cases")}
              />
              <Row
                icon="briefcase"
                title="مؤسّستي"
                subtitle="رابط التَسجيل، الأعضاء، التَصدير"
                onPress={() => router.push("/orgs")}
              />
            </View>

            <View style={styles.section}>
              <Row
                icon="log-out"
                title="تسجيل الخروج"
                onPress={confirmSignOut}
                destructive
              />
            </View>
          </>
        ) : (
          <View style={styles.section}>
            <Pressable
              onPress={() => router.push("/login")}
              style={({ pressed }) => [
                styles.cta,
                {
                  backgroundColor: colors.primary,
                  borderRadius: colors.radius,
                  opacity: pressed ? 0.9 : 1,
                },
              ]}
            >
              <Feather name="log-in" size={18} color={colors.primaryForeground} />
              <Text style={[styles.ctaText, { color: colors.primaryForeground }]}>
                تسجيل الدخول كعضو فريق
              </Text>
            </Pressable>
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 12,
                color: colors.mutedForeground,
                textAlign: "center",
                marginTop: 12,
                writingDirection: "rtl",
              }}
            >
              للوصول لِلوحة الحالات وإدارة مؤسّستك.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  kicker: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    letterSpacing: 1,
    textTransform: "uppercase",
    textAlign: "right",
    writingDirection: "rtl",
    marginBottom: 6,
  },
  headline: {
    fontFamily: "Inter_700Bold",
    fontSize: 24,
    textAlign: "right",
    writingDirection: "rtl",
  },
  sub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    textAlign: "right",
    writingDirection: "rtl",
    marginTop: 4,
    marginBottom: 8,
  },
  section: { marginTop: 28, gap: 10 },
  sectionLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
    textAlign: "right",
    writingDirection: "rtl",
    marginBottom: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    textAlign: "right",
    writingDirection: "rtl",
  },
  rowSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 2,
    textAlign: "right",
    writingDirection: "rtl",
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
  },
  ctaText: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
});
