import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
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

import { useColors } from "@/hooks/useColors";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";

export default function LoginScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError("الرجاء إدخال البريد وكلمة المرور");
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
      router.replace("/(tabs)/account");
    } catch (e) {
      const status = (e as ApiError).status;
      if (status === 401) setError("البريد أو كلمة المرور غير صحيحة");
      else if (status === 429) setError("محاولات كثيرة. أعد المحاولة بعد دقائق.");
      else setError("تعذّر تسجيل الدخول. تحقّق من اتّصال الإنترنت.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 32,
          paddingHorizontal: 22,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={{ marginBottom: 24, alignSelf: "flex-end" }}
        >
          <Feather name="x" size={24} color={colors.mutedForeground} />
        </Pressable>

        <Text style={[styles.kicker, { color: colors.mutedForeground }]}>دخول للفريق</Text>
        <Text style={[styles.headline, { color: colors.foreground }]}>أهلاً بعودتك</Text>
        <Text style={[styles.sub, { color: colors.mutedForeground }]}>
          سجّل دخولك للوصول لحالاتك ولوحة مؤسّستك.
        </Text>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>البريد الإلكتروني</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            editable={!submitting}
            placeholder="you@example.org"
            placeholderTextColor={colors.mutedForeground + "80"}
            style={[
              styles.input,
              {
                backgroundColor: colors.card,
                color: colors.foreground,
                borderColor: colors.border,
                borderRadius: colors.radius,
              },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>كلمة المرور</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            textContentType="password"
            editable={!submitting}
            placeholder="••••••••"
            placeholderTextColor={colors.mutedForeground + "80"}
            style={[
              styles.input,
              {
                backgroundColor: colors.card,
                color: colors.foreground,
                borderColor: colors.border,
                borderRadius: colors.radius,
              },
            ]}
          />
        </View>

        {error && (
          <View
            style={{
              backgroundColor: colors.destructive + "22",
              borderColor: colors.destructive + "55",
              borderWidth: 1,
              borderRadius: colors.radius,
              padding: 12,
              marginBottom: 16,
            }}
          >
            <Text style={{ color: colors.destructive, fontFamily: "Inter_500Medium", fontSize: 13, textAlign: "right" }}>
              {error}
            </Text>
          </View>
        )}

        <Pressable
          onPress={submit}
          disabled={submitting}
          style={({ pressed }) => [
            styles.btn,
            {
              backgroundColor: colors.primary,
              borderRadius: colors.radius,
              opacity: pressed || submitting ? 0.85 : 1,
            },
          ]}
        >
          {submitting ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : (
            <Text style={[styles.btnText, { color: colors.primaryForeground }]}>تسجيل الدخول</Text>
          )}
        </Pressable>

        <Text
          style={{
            marginTop: 20,
            fontSize: 12,
            textAlign: "center",
            color: colors.mutedForeground,
            fontFamily: "Inter_400Regular",
          }}
        >
          لا تَملك حساباً؟ تواصل مع مسؤول مؤسّستك ليُرسل لك دعوة.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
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
    fontSize: 28,
    textAlign: "right",
    writingDirection: "rtl",
    marginBottom: 4,
  },
  sub: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    textAlign: "right",
    writingDirection: "rtl",
    marginBottom: 28,
  },
  field: { marginBottom: 14 },
  label: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    marginBottom: 6,
    textAlign: "right",
    writingDirection: "rtl",
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
    writingDirection: "rtl",
  },
  btn: { paddingVertical: 16, alignItems: "center", justifyContent: "center" },
  btnText: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
});
