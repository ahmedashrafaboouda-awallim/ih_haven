import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

const MAX_SECONDS = 30;

export default function SosScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!recording) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [recording, pulse]);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= MAX_SECONDS) {
          setRecording(false);
          setSubmitted(true);
          if (Platform.OS !== "web") {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }
          return MAX_SECONDS;
        }
        return s + 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [recording]);

  const start = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
    setSubmitted(false);
    setSeconds(0);
    setRecording(true);
  };

  const stop = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setRecording(false);
    setSubmitted(true);
  };

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });

  return (
    <View style={[styles.root, { backgroundColor: "#0A1716", paddingTop: insets.top, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={14}>
          <Feather name="x" size={24} color="#F5F1E8" />
        </Pressable>
        <Text style={styles.topTitle}>SOS</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.center}>
        {submitted ? (
          <>
            <View style={[styles.successBadge, { backgroundColor: colors.verified }]}>
              <Feather name="check" size={42} color="#0A1716" />
            </View>
            <Text style={styles.title}>تم الإرسال</Text>
            <Text style={styles.subtitle}>
              نداؤك دخل الدفتر الموقّع. ستصلك رسالة تأكيد قريباً.
            </Text>
            <Pressable onPress={() => router.back()} style={styles.doneBtn}>
              <Text style={styles.doneText}>تمّ</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.helpText}>
              {recording ? "اضغط لإيقاف التسجيل" : "اضغط مطوّلاً للنجدة"}
            </Text>
            <View style={styles.buttonWrap}>
              {recording ? (
                <Animated.View
                  style={[
                    styles.pulse,
                    { backgroundColor: colors.destructive, transform: [{ scale }], opacity },
                  ]}
                />
              ) : null}
              <Pressable
                onPress={recording ? stop : start}
                style={({ pressed }) => [
                  styles.bigBtn,
                  {
                    backgroundColor: colors.destructive,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  },
                ]}
              >
                <Feather name={recording ? "square" : "mic"} size={56} color="#FFFFFF" />
              </Pressable>
            </View>
            <Text style={styles.timer}>
              {String(Math.floor(seconds / 60)).padStart(1, "0")}:
              {String(seconds % 60).padStart(2, "0")} / 0:30
            </Text>
            <Text style={styles.disclaimer}>
              هذه نسخة عرض. الإرسال الفعلي يتطلب تفعيل الميكروفون والمعلومات الأساسية.
            </Text>
          </>
        )}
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
  topTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#F5F1E8",
    letterSpacing: 2,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 22 },
  helpText: {
    fontFamily: "Inter_500Medium",
    fontSize: 15,
    color: "#A8B0AF",
    textAlign: "center",
  },
  buttonWrap: {
    width: 220,
    height: 220,
    alignItems: "center",
    justifyContent: "center",
  },
  pulse: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 100,
  },
  bigBtn: {
    width: 200,
    height: 200,
    borderRadius: 100,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#C4392B",
    shadowOpacity: 0.45,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 12 },
  },
  timer: {
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 28,
    color: "#F5F1E8",
    letterSpacing: 2,
  },
  disclaimer: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "#6B7674",
    textAlign: "center",
    paddingHorizontal: 30,
    lineHeight: 17,
  },
  successBadge: {
    width: 110,
    height: 110,
    borderRadius: 55,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 28,
    color: "#F5F1E8",
    textAlign: "center",
  },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: "#A8B0AF",
    textAlign: "center",
    paddingHorizontal: 24,
    lineHeight: 20,
  },
  doneBtn: {
    marginTop: 12,
    paddingVertical: 14,
    paddingHorizontal: 48,
    backgroundColor: "#1A2F2D",
    borderRadius: 14,
  },
  doneText: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#F5F1E8" },
});
