import { Feeling, feelings } from "./Feeling";
import React, { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { moods } from "./api";
import { s, Button, Field, green, ink, mint } from "./ui";

export type Mood = (typeof moods)[number];
export type Entry = {
  id?: number;
  at: Date;
  mood?: Mood;
  intensity?: number;
  rating?: number;
  note: string;
};
export const faces = ["😊", "😔", "🤩", "😴", "😌", "😣"];
export function CheckIn({
  save,
  skip,
}: {
  save: (entry: Entry) => void;
  skip: () => void;
}) {
  const [choice, choose] = useState<Mood>();
  const [details, show] = useState(false);
  const [note, set] = useState("");
  const [rating, score] = useState<number>();
  const [level, rate] = useState<number>();
  return (
    <View
      style={[s.stack, { maxWidth: 580, alignSelf: "center", width: "100%" }]}
    >
      <Text style={s.tag}>
        {details ? "A LITTLE MORE · OPTIONAL" : "A MOMENT FOR YOU"}
      </Text>
      {details && choice ? (
        <>
          <View style={s.row}>
            <Feeling mood={choice} />
            <Text style={s.h1}>{choice}</Text>
          </View>
          <Text style={s.text}>{feelings[choice][2]}</Text>
          <View style={s.card}>
            <Text style={s.h2}>How strong is this feeling?</Text>
            <Text style={s.hint}>Optional · 1 is mild and 10 is intense</Text>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                rowGap: 8,
              }}
            >
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <Pressable
                  key={n}
                  accessibilityRole="button"
                  accessibilityState={{ selected: level === n }}
                  onPress={() => rate(n === level ? undefined : n)}
                  style={{
                    width: "18%",
                    minHeight: 46,
                    justifyContent: "center",
                    alignItems: "center",
                    borderRadius: 15,
                    backgroundColor: n === level ? green : mint,
                  }}
                >
                  <Text
                    style={[s.text, { color: n === level ? "white" : ink }]}
                  >
                    {n}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={s.h2}>How is your overall mood?</Text>
            <Text style={s.hint}>
              Optional · 1 is very low and 5 is very good
            </Text>
            <View
              style={{ flexDirection: "row", justifyContent: "space-between" }}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable
                  key={n}
                  accessibilityLabel={"Mood rating " + n}
                  accessibilityRole="button"
                  accessibilityState={{ selected: rating === n }}
                  onPress={() => score(rating === n ? undefined : n)}
                  style={{
                    width: "18%",
                    alignItems: "center",
                    justifyContent: "center",
                    minHeight: 46,
                    borderRadius: 15,
                    backgroundColor: rating === n ? green : mint,
                  }}
                >
                  <Text
                    style={[s.text, { color: rating === n ? "white" : ink }]}
                  >
                    {n}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Field
              label="What’s on your mind? (optional)"
              value={note}
              set={set}
            />
          </View>
          <Button
            label="Save check-in"
            onPress={() =>
              save({
                at: new Date(),
                mood: choice,
                note: note.trim(),
                intensity: level,
                rating,
              })
            }
          />
          <Button soft label="Change mood" onPress={() => show(false)} />
        </>
      ) : (
        <>
          <Text style={s.h1}>How are you feeling right now?</Text>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "space-between",
              rowGap: 12,
            }}
          >
            {moods.map((m, i) => (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityLabel={m}
                accessibilityState={{ selected: choice === m }}
                onPress={() => {
                  if (choice !== m) rate(undefined);
                  choose(m);
                }}
                style={({ pressed }) => ({
                  width: "48%",
                  alignItems: "center",
                  paddingVertical: 10,
                  gap: 5,
                  borderRadius: 22,
                  borderWidth: 2,
                  borderColor: m === choice ? green : "transparent",
                  opacity: pressed ? 0.75 : 1,
                  backgroundColor: feelings[m][0],
                })}
              >
                <Feeling mood={m} />
                {choice === m && (
                  <Text
                    style={{
                      position: "absolute",
                      right: 12,
                      top: 8,
                      fontWeight: "bold",
                      color: green,
                    }}
                  >
                    ✓
                  </Text>
                )}
                <Text style={[s.text, { fontWeight: "700" }]}>{m}</Text>
              </Pressable>
            ))}
          </View>
          <Button
            label="Continue"
            disabled={!choice}
            onPress={() => show(true)}
          />
        </>
      )}
      <Button soft label="Skip for now" onPress={skip} />
    </View>
  );
}
