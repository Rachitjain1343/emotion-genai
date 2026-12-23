import React from "react";
import { Text, View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import type { Mood } from "./CheckIn";
import { ink, s } from "./ui";

export const feelings = {
  Happy: [
    "#FFF1C8",
    "#FFCB52",
    "What made you smile? A few words can help you remember it.",
  ],
  Sad: [
    "#E3EEFC",
    "#99BDF1",
    "It’s okay to feel sad. You can write a little about it or just let this be enough for now.",
  ],
  Motivated: [
    "#FFE7D8",
    "#FF9C64",
    "What would you like to do with that energy? One small step is plenty.",
  ],
  Tired: [
    "#EEE8FB",
    "#C4AEEC",
    "Feeling worn out? You can leave the rest of this for later.",
  ],
  Calm: [
    "#E0F2E7",
    "#89CBA8",
    "Take a moment here. Is there anything you’d like to remember about how this feels?",
  ],
  Stressed: [
    "#FCE2E5",
    "#F4939E",
    "You don’t have to sort everything out right now. What’s taking up the most space?",
  ],
} as const;

export function Feeling({ mood }: { mood: Mood }) {
  const closed = mood === "Calm" || mood === "Tired",
    down = mood === "Sad" || mood === "Stressed";
  return (
    <View
      accessible={false}
      style={{
        width: 54,
        height: 51,
        backgroundColor: feelings[mood][1],
        borderTopLeftRadius: 27,
        borderTopRightRadius: 27,
        borderBottomLeftRadius: 19,
        borderBottomRightRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
      }}
    >
      <View style={{ flexDirection: "row", gap: 13, marginTop: 5 }}>
        {[-1, 1].map((side) => (
          <View
            key={side}
            style={{ height: 7, width: 7, alignItems: "center" }}
          >
            {mood === "Motivated" ? (
              <Feather name="star" color={ink} size={11} />
            ) : (
              <View
                style={{
                  width: closed ? 9 : 5,
                  height: closed ? 5 : 7,
                  backgroundColor: closed ? "transparent" : ink,
                  borderBottomWidth: closed ? 2 : 0,
                  borderColor: ink,
                  borderRadius: 6,
                }}
              />
            )}
            {down && (
              <View
                style={{
                  position: "absolute",
                  top: -5,
                  width: 10,
                  height: 2,
                  borderRadius: 2,
                  backgroundColor: ink,
                  transform: [
                    { rotate: side * (mood === "Sad" ? 25 : -25) + "deg" },
                  ],
                }}
              />
            )}
          </View>
        ))}
      </View>
      <View
        style={{
          width: mood === "Tired" ? 7 : 15,
          height: 7,
          borderColor: ink,
          borderBottomWidth: down ? 0 : 2,
          borderTopWidth: down ? 2 : 0,
          borderBottomLeftRadius: down ? 0 : 9,
          borderBottomRightRadius: down ? 0 : 9,
          borderTopLeftRadius: down || mood === "Tired" ? 9 : 0,
          borderTopRightRadius: down || mood === "Tired" ? 9 : 0,
          backgroundColor:
            mood === "Happy" || mood === "Tired" ? ink : "transparent",
        }}
      />
    </View>
  );
}

export function Welcome() {
  return (
    <View
      style={{
        backgroundColor: "#DFEFE6",
        padding: 22,
        borderRadius: 25,
        overflow: "hidden",
        gap: 8,
      }}
    >
      <Text style={s.tag}>YOUR DAILY CHECK-IN</Text>
      <Text style={[s.h1, { maxWidth: "70%", fontSize: 28 }]}>
        How are you feeling today?
      </Text>
      <View
        style={{
          position: "absolute",
          right: 25,
          bottom: 22,
          transform: [{ rotate: "9deg" }, { scale: 1.22 }],
        }}
      >
        <Feeling mood="Calm" />
      </View>
    </View>
  );
}
