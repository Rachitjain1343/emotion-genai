import React from "react";
import { Pressable, Text, View, StyleSheet, TextInput } from "react-native";
import Feather from "@expo/vector-icons/Feather";

export const green = "#145942",
  ink = "#143D32",
  paper = "#FAF8F1",
  mint = "#E1F1DF";
export const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  stack: { gap: 16 },
  h1: { fontSize: 31, fontWeight: "800", letterSpacing: -1, color: ink },
  h2: { fontSize: 20, fontWeight: "700", color: ink },
  text: { fontSize: 16, lineHeight: 23, color: ink },
  hint: { fontSize: 14, lineHeight: 21, color: "#516A60" },
  tag: { fontSize: 12, fontWeight: "700", letterSpacing: 1.4, color: green },
  card: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#E6E6DC",
    padding: 20,
    gap: 15,
    borderRadius: 23,
  },
});
export function Button({
  label,
  onPress,
  soft = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  soft?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: "center",
        justifyContent: "center",
        minHeight: 48,
        borderRadius: 26,
        paddingHorizontal: 16,
        backgroundColor: soft ? mint : green,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      <Text
        style={{ fontSize: 16, fontWeight: "700", color: soft ? ink : "white" }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function Field({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
}) {
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={set}
      placeholder={label}
      placeholderTextColor="#62776B"
      maxLength={500}
      multiline
      style={[
        s.text,
        {
          padding: 14,
          minHeight: 60,
          borderRadius: 15,
          backgroundColor: paper,
          textAlignVertical: "top",
        },
      ]}
    />
  );
}
export function Landscape() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={{
          position: "absolute",
          right: 43,
          bottom: 39,
          width: 88,
          height: 88,
          borderRadius: 44,
          backgroundColor: "#FFB572",
        }}
      />
      {["#ADCE99", "#7CAA80", "#508766"].map((color, i) => (
        <View
          key={color}
          style={{
            position: "absolute",
            width: 330,
            height: 165,
            borderRadius: 110,
            right: [-150, -78, -207][i],
            bottom: [-65, -110, -88][i],
            backgroundColor: color,
            transform: [{ rotate: i === 1 ? "20deg" : "-18deg" }],
          }}
        />
      ))}
    </View>
  );
}
export function Brand() {
  return (
    <View style={s.row}>
      <Feather name="feather" size={25} color={green} />
      <Text style={[s.h2, { fontSize: 24, letterSpacing: -1 }]}>Emotion</Text>
    </View>
  );
}
