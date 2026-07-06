import { Feather } from "@expo/vector-icons";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { ApiError, IntakePayload, submitOrgIntake } from "@/lib/api";

const NEED_TYPES = [
  { value: "food", label: "طعام" },
  { value: "water", label: "ماء" },
  { value: "shelter", label: "مأوى" },
  { value: "medical", label: "طبّي" },
  { value: "clothing", label: "ملابس" },
  { value: "fuel", label: "وَقود" },
  { value: "documents", label: "مستندات" },
  { value: "other", label: "أُخرى" },
];

const URGENCY: { value: IntakePayload["urgencyLevel"]; label: string; color: string }[] = [
  { value: "critical", label: "حرج", color: "#DC2626" },
  { value: "high", label: "عالٍ", color: "#EA580C" },
  { value: "medium", label: "متوسّط", color: "#CA8A04" },
  { value: "low", label: "منخفض", color: "#16A34A" },
];

export default function RequestAidScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [orgSlug, setOrgSlug] = useState("rahma-demo");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [area, setArea] = useState("");
  const [familySize, setFamilySize] = useState("");
  const [childrenCount, setChildrenCount] = useState("");
  const [urgencyLevel, setUrgencyLevel] =
    useState<IntakePayload["urgencyLevel"]>("medium");
  const [needTypes, setNeedTypes] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [consent, setConsent] = useState(false);

  const [success, setSuccess] = useState<{
    code: string;
    orgAr: string;
  } | null>(null);

  const mut = useMutation({
    mutationFn: () =>
      submitOrgIntake(orgSlug.trim(), {
        fullName: fullName.trim(),
        phone: phone.trim(),
        governorate: governorate.trim(),
        area: area.trim(),
        familySize: familySize ? Number(familySize) : undefined,
        childrenCount: childrenCount ? Number(childrenCount) : undefined,
        urgencyLevel,
        needTypes,
        description: description.trim(),
        consentGiven: true,
      }),
    onSuccess: (data) => {
      setSuccess({ code: data.trackingCode, orgAr: data.organizationName.ar });
    },
  });

  const toggleNeed = (v: string) => {
    setNeedTypes((cur) => (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]));
  };

  const canSubmit =
    !!orgSlug.trim() &&
    !!fullName.trim() &&
    !!phone.trim() &&
    !!governorate.trim() &&
    !!area.trim() &&
    needTypes.length > 0 &&
    description.trim().length >= 10 &&
    consent &&
    !mut.isPending;

  if (success) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, padding: 22, paddingTop: insets.top + 24 }}>
        <Pressable onPress={() => router.replace("/(tabs)")} hitSlop={12} style={{ alignSelf: "flex-end" }}>
          <Feather name="x" size={24} color={colors.mutedForeground} />
        </Pressable>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 16 }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: colors.verified + "33",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Feather name="check" size={36} color={colors.verified} />
          </View>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 24, color: colors.foreground }}>
            تمّ إرسال طلبك
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 14,
              color: colors.mutedForeground,
              textAlign: "center",
              writingDirection: "rtl",
            }}
          >
            وصل طلبك إلى {success.orgAr}. احتفظ برمز التتبّع:
          </Text>
          <View
            style={{
              borderWidth: 2,
              borderColor: colors.primary,
              borderRadius: colors.radius,
              paddingHorizontal: 24,
              paddingVertical: 16,
              backgroundColor: colors.primary + "11",
            }}
          >
            <Text
              style={{
                fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
                fontSize: 24,
                color: colors.primary,
                letterSpacing: 1,
              }}
              selectable
            >
              {success.code}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              router.replace({ pathname: "/track", params: { code: success.code } });
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              backgroundColor: colors.primary,
              paddingHorizontal: 24,
              paddingVertical: 14,
              borderRadius: colors.radius,
              marginTop: 8,
            }}
          >
            <Feather name="search" size={16} color={colors.primaryForeground} />
            <Text style={{ color: colors.primaryForeground, fontFamily: "Inter_600SemiBold", fontSize: 14 }}>
              تتبّع الحالة الآن
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Feather name="arrow-right" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>تَسجيل طلب</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={{
            padding: 12,
            backgroundColor: "#FBBF2422",
            borderColor: "#FBBF2455",
            borderWidth: 1,
            borderRadius: colors.radius,
            marginBottom: 16,
          }}
        >
          <Text
            style={{
              color: colors.foreground,
              fontFamily: "Inter_500Medium",
              fontSize: 12,
              textAlign: "right",
              writingDirection: "rtl",
              lineHeight: 17,
            }}
          >
            هذا طَلب يُرسَل لمؤسّسة إنسانيّة. لا نَضمن المُساعدة، لكن نَضمن وصول الطَلب وحفظ بياناتك بأمان.
          </Text>
        </View>

        <Field label="رمز المؤسّسة" colors={colors}>
          <TextInput
            value={orgSlug}
            onChangeText={setOrgSlug}
            autoCapitalize="none"
            placeholder="rahma-demo"
            placeholderTextColor={colors.mutedForeground + "80"}
            style={inputStyle(colors)}
          />
        </Field>

        <Field label="الاسم الكامل" colors={colors}>
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder="مثال: محمّد أحمد"
            placeholderTextColor={colors.mutedForeground + "80"}
            style={inputStyle(colors)}
          />
        </Field>

        <Field label="رقم الهاتف" colors={colors}>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="+970…"
            placeholderTextColor={colors.mutedForeground + "80"}
            style={inputStyle(colors)}
          />
        </Field>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field label="المحافظة" colors={colors}>
              <TextInput
                value={governorate}
                onChangeText={setGovernorate}
                placeholder="غزّة"
                placeholderTextColor={colors.mutedForeground + "80"}
                style={inputStyle(colors)}
              />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label="المنطقة" colors={colors}>
              <TextInput
                value={area}
                onChangeText={setArea}
                placeholder="الرمال"
                placeholderTextColor={colors.mutedForeground + "80"}
                style={inputStyle(colors)}
              />
            </Field>
          </View>
        </View>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field label="عدد الأسرة" colors={colors}>
              <TextInput
                value={familySize}
                onChangeText={setFamilySize}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.mutedForeground + "80"}
                style={inputStyle(colors)}
              />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label="عدد الأطفال" colors={colors}>
              <TextInput
                value={childrenCount}
                onChangeText={setChildrenCount}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.mutedForeground + "80"}
                style={inputStyle(colors)}
              />
            </Field>
          </View>
        </View>

        <Text style={[styles.label, { color: colors.mutedForeground }]}>الإلحاح</Text>
        <View style={styles.urgencyRow}>
          {URGENCY.map((u) => {
            const active = urgencyLevel === u.value;
            return (
              <Pressable
                key={u.value}
                onPress={() => setUrgencyLevel(u.value)}
                style={[
                  styles.urgencyBtn,
                  {
                    backgroundColor: active ? u.color : colors.card,
                    borderColor: active ? u.color : colors.border,
                    borderRadius: colors.radius - 2,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? "#fff" : colors.foreground,
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 12,
                  }}
                >
                  {u.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.mutedForeground }]}>نَوع الاحتياج</Text>
        <View style={styles.needGrid}>
          {NEED_TYPES.map((n) => {
            const active = needTypes.includes(n.value);
            return (
              <Pressable
                key={n.value}
                onPress={() => toggleNeed(n.value)}
                style={[
                  styles.needBtn,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                    borderRadius: colors.radius - 2,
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
                  {n.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Field label="وَصف الحالة (لا يَقلّ عن ١٠ أحرف)" colors={colors}>
          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
            placeholder="اشرح حاجَتك بإيجاز…"
            placeholderTextColor={colors.mutedForeground + "80"}
            style={[
              inputStyle(colors),
              { minHeight: 90, textAlignVertical: "top" },
            ]}
          />
        </Field>

        <View style={styles.consent}>
          <Switch
            value={consent}
            onValueChange={setConsent}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor="#fff"
          />
          <Text
            style={{
              flex: 1,
              fontFamily: "Inter_400Regular",
              fontSize: 12,
              color: colors.foreground,
              textAlign: "right",
              writingDirection: "rtl",
              lineHeight: 17,
            }}
          >
            أُوافق على إرسال هذه البيانات للمؤسّسة المُختارة لمُعالجة طلبي.
          </Text>
        </View>

        {mut.isError && (
          <View
            style={{
              padding: 10,
              backgroundColor: colors.destructive + "22",
              borderColor: colors.destructive + "55",
              borderWidth: 1,
              borderRadius: colors.radius,
              marginBottom: 12,
            }}
          >
            <Text
              style={{
                color: colors.destructive,
                fontFamily: "Inter_500Medium",
                fontSize: 12,
                textAlign: "right",
              }}
            >
              {(mut.error as ApiError).status === 404
                ? "رمز المؤسّسة غير صحيح."
                : (mut.error as ApiError).status === 429
                  ? "محاولات كثيرة. حاول بعد ساعة."
                  : "تعذّر إرسال الطلب. تأكّد من البيانات."}
            </Text>
          </View>
        )}

        <Pressable
          onPress={() => mut.mutate()}
          disabled={!canSubmit}
          style={({ pressed }) => [
            styles.submitBtn,
            {
              backgroundColor: colors.primary,
              borderRadius: colors.radius,
              opacity: pressed || !canSubmit ? 0.7 : 1,
            },
          ]}
        >
          {mut.isPending ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : (
            <Text style={[styles.submitText, { color: colors.primaryForeground }]}>
              إرسال الطَلب
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  colors,
  children,
}: {
  label: string;
  colors: ReturnType<typeof useColors>;
  children: React.ReactNode;
}) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={[styles.label, { color: colors.mutedForeground }]}>{label}</Text>
      {children}
    </View>
  );
}

function inputStyle(colors: ReturnType<typeof useColors>) {
  return {
    backgroundColor: colors.card,
    color: colors.foreground,
    borderColor: colors.border,
    borderRadius: colors.radius - 2,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "right" as const,
    writingDirection: "rtl" as const,
  };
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
  label: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    marginBottom: 6,
    textAlign: "right",
    writingDirection: "rtl",
  },
  urgencyRow: { flexDirection: "row", gap: 6, marginBottom: 12 },
  urgencyBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderWidth: 1,
  },
  needGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  needBtn: { paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1 },
  consent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  submitBtn: { paddingVertical: 16, alignItems: "center", justifyContent: "center" },
  submitText: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
});
