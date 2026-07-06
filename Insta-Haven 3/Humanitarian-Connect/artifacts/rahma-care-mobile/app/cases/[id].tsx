import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/hooks/useAuth";
import { useColors } from "@/hooks/useColors";
import { addCaseNote, getCase, updateCase } from "@/lib/api";

const STATUS_OPTIONS = [
  { value: "pending", label: "قيد الانتظار" },
  { value: "in_review", label: "مراجعة" },
  { value: "in_progress", label: "قيد التَنفيذ" },
  { value: "fulfilled", label: "مكتملة" },
  { value: "rejected", label: "مرفوضة" },
];

export default function CaseDetailScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const id = String(params.id ?? "");
  const qc = useQueryClient();
  const { user, loading: authLoading } = useAuth();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["case", id],
    queryFn: () => getCase(id),
    enabled: !!id && !!user,
  });

  const [note, setNote] = useState("");

  const statusMut = useMutation({
    mutationFn: (status: string) => updateCase(id, { status }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["case", id] });
      void qc.invalidateQueries({ queryKey: ["cases"] });
    },
    onError: () => Alert.alert("خَطأ", "تعذّر تحديث الحالة. تحقّق من صَلاحيّاتك."),
  });

  const noteMut = useMutation({
    mutationFn: () => addCaseNote(id, note.trim()),
    onSuccess: () => {
      setNote("");
      void refetch();
    },
    onError: () => Alert.alert("خَطأ", "تعذّر إضافة الملاحظة."),
  });

  if (!authLoading && !user) {
    return <Redirect href="/login" />;
  }
  if (!id) return null;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Feather name="arrow-right" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>تفاصيل الحالة</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 24,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {isLoading && (
          <View style={{ padding: 40, alignItems: "center" }}>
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
            <Text style={{ color: colors.destructive, fontFamily: "Inter_500Medium", textAlign: "right" }}>
              تعذّر تحميل الحالة.
            </Text>
          </View>
        )}

        {data?.case && (
          <>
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
              <Text style={[styles.code, { color: colors.foreground }]}>
                {data.case.trackingCode}
              </Text>
              <Text style={[styles.name, { color: colors.foreground }]}>
                {(data.case.fullName as string) ?? "—"}
              </Text>
              <View style={styles.metaRow}>
                <Meta label="الإلحاح" value={data.case.urgencyLevel} colors={colors} />
                <Meta label="الأولويّة" value={data.case.priorityLevel} colors={colors} />
                <Meta label="المحافظة" value={data.case.governorate ?? "—"} colors={colors} />
              </View>
              {(data.case.description as string) && (
                <Text style={[styles.desc, { color: colors.mutedForeground }]}>
                  {data.case.description as string}
                </Text>
              )}
            </View>

            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
              تَحديث الحالة
            </Text>
            <View style={styles.statusRow}>
              {STATUS_OPTIONS.map((opt) => {
                const active = data.case.status === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => statusMut.mutate(opt.value)}
                    disabled={statusMut.isPending}
                    style={[
                      styles.statusBtn,
                      {
                        backgroundColor: active ? colors.primary : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                        borderRadius: colors.radius - 2,
                        opacity: statusMut.isPending ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? colors.primaryForeground : colors.foreground,
                        fontFamily: "Inter_500Medium",
                        fontSize: 12,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
              إضافة ملاحظة
            </Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              multiline
              numberOfLines={4}
              placeholder="اكتب ملاحظة على الحالة (تظهر فقط للفريق وتُسجَّل في دفتر التَدقيق)…"
              placeholderTextColor={colors.mutedForeground + "80"}
              style={[
                styles.noteInput,
                {
                  backgroundColor: colors.card,
                  color: colors.foreground,
                  borderColor: colors.border,
                  borderRadius: colors.radius,
                },
              ]}
            />
            <Pressable
              onPress={() => note.trim().length > 0 && noteMut.mutate()}
              disabled={noteMut.isPending || note.trim().length === 0}
              style={({ pressed }) => [
                styles.btn,
                {
                  backgroundColor: colors.primary,
                  borderRadius: colors.radius,
                  opacity:
                    pressed || noteMut.isPending || note.trim().length === 0 ? 0.7 : 1,
                },
              ]}
            >
              {noteMut.isPending ? (
                <ActivityIndicator color={colors.primaryForeground} />
              ) : (
                <Text style={[styles.btnText, { color: colors.primaryForeground }]}>
                  حفظ الملاحظة
                </Text>
              )}
            </Pressable>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Meta({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View>
      <Text
        style={{
          fontFamily: "Inter_500Medium",
          fontSize: 10,
          color: colors.mutedForeground,
          textTransform: "uppercase",
          letterSpacing: 0.5,
        }}
      >
        {label}
      </Text>
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: colors.foreground }}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerTitle: { fontFamily: "Inter_700Bold", fontSize: 18 },
  card: { padding: 16, borderWidth: 1, marginBottom: 20, gap: 8 },
  code: { fontFamily: "Inter_600SemiBold", fontSize: 13, letterSpacing: 0.5 },
  name: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    textAlign: "right",
    writingDirection: "rtl",
  },
  metaRow: {
    flexDirection: "row",
    gap: 16,
    marginTop: 8,
    flexWrap: "wrap",
  },
  desc: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
    textAlign: "right",
    writingDirection: "rtl",
    marginTop: 8,
  },
  sectionLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
    textAlign: "right",
    writingDirection: "rtl",
    marginBottom: 8,
    marginTop: 8,
  },
  statusRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 18 },
  statusBtn: { paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1 },
  noteInput: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
    writingDirection: "rtl",
    minHeight: 90,
    textAlignVertical: "top",
    marginBottom: 12,
  },
  btn: { paddingVertical: 14, alignItems: "center", justifyContent: "center" },
  btnText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
