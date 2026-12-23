import { Privacy } from "./Privacy";
import { Planner } from "./Planner";
import { Reports } from "./Reports";
import { Reflection } from "./Reflection";
import { Summary, RoutinePanel, Week, useAlerts } from "./RoutinePanel";
import { dayOf } from "./routine";
import { Login, Session, useHistory } from "./Account";
import React, { useState, useEffect } from "react";
import {
  Text,
  View,
  ScrollView,
  Pressable,
  useWindowDimensions,
  BackHandler,
  AppState,
  StatusBar,
} from "react-native";
import { SafeAreaView, SafeAreaProvider } from "react-native-safe-area-context";
import Feather from "@expo/vector-icons/Feather";
import { s, paper, green, mint, Brand, Button, Landscape } from "./ui";
import { CheckIn, Entry } from "./CheckIn";
import { Goal, Goals, Journal, Insights, Companion } from "./Panels";

const tabs = ["Home", "Goals", "Companion", "Journal", "Insights"] as const;
const icons = [
  "home",
  "target",
  "message-circle",
  "book-open",
  "bar-chart-2",
] as const;
type Page = (typeof tabs)[number] | "Check in" | "Routine" | "Privacy";
function Shell({ session, exit }: { session: Session; exit: () => void }) {
  const wide = useWindowDimensions().width >= 860;
  const [page, go] = useState<Page>(wide ? "Home" : "Check in");
  const {
    entries,
    goals,
    add,
    remove,
    change,
    controls,
    refresh,
    settings,
    marks,
    save,
    mark,
  } = useHistory(session, exit, () => go("Privacy"));
  const [now, tick] = useState(new Date());
  const alerts = useAlerts(settings, marks, dayOf(now));
  const hour = now.getHours();
  const mood = entries.find((e) => e.mood)?.mood;
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 60000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        tick(new Date());
        if (page === "Home") go("Check in");
      }
    });
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (page === "Home") return false;
      go("Home");
      return true;
    });
    return () => {
      clearInterval(timer);
      sub.remove();
      back.remove();
    };
  }, [page]);
  const nav = (
    <View
      style={{
        flexDirection: wide ? "column" : "row",
        gap: wide ? 10 : 0,
        padding: wide ? 20 : 4,
        width: wide ? 210 : "100%",
        backgroundColor: "white",
      }}
    >
      {wide && (
        <View style={{ paddingVertical: 24 }}>
          <Brand />
        </View>
      )}
      {tabs.map((tab, i) => {
        const active = page === tab;
        return (
          <Pressable
            key={tab}
            accessibilityLabel={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => go(tab)}
            style={({ pressed }) => ({
              flexDirection: wide ? "row" : "column",
              flex: wide ? undefined : 1,
              alignItems: "center",
              gap: wide ? 12 : 5,
              paddingVertical: 12,
              paddingHorizontal: wide ? 14 : 0,
              borderRadius: 16,
              backgroundColor: active || pressed ? mint : "transparent",
            })}
          >
            <Feather name={icons[i]} color={green} size={21} />
            <Text
              style={{
                fontSize: wide ? 16 : 11,
                fontWeight: active ? "700" : "500",
                color: green,
              }}
            >
              {!wide && tab === "Companion" ? "Reflect" : tab}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: paper,
        flexDirection: wide ? "row" : "column",
      }}
    >
      <StatusBar barStyle="dark-content" />
      {wide && nav}
      <ScrollView
        key={page}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ alignItems: "center" }}
      >
        <View
          style={[
            s.stack,
            {
              padding: wide ? 36 : 19,
              width: "100%",
              maxWidth: page === "Home" ? 1120 : 740,
            },
          ]}
        >
          {!wide && <Brand />}
          {controls}
          {page === "Check in" ? (
            <CheckIn
              skip={() => go("Home")}
              save={async (e) => {
                if (await add(e)) go("Companion");
              }}
            />
          ) : page === "Home" ? (
            <>
              <Text style={s.h1}>
                Good{" "}
                {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}
              </Text>
              <View
                style={{
                  backgroundColor: mint,
                  borderRadius: 24,
                  padding: 24,
                  minHeight: 195,
                  overflow: "hidden",
                }}
              >
                <Landscape />
                <View
                  style={{ gap: 16, alignItems: "flex-start", maxWidth: "70%" }}
                >
                  <Text style={s.tag}>
                    {mood ? "LAST MOOD · " + mood.toUpperCase() : "DAILY PAUSE"}
                  </Text>
                  <Text style={s.h2}>Take a moment for yourself</Text>
                  <Button label="Check in" onPress={() => go("Check in")} />
                </View>
              </View>
              <Summary
                now={now}
                settings={settings}
                marks={marks}
                open={() => go("Routine")}
              />
              <View style={{ flexDirection: wide ? "row" : "column", gap: 16 }}>
                <View style={{ flex: wide ? 1 : undefined }}>
                  <Insights entries={entries} />
                </View>
                <View style={{ flex: wide ? 1 : undefined, gap: 12 }}>
                  <Goals compact goals={goals} change={change} />
                  <Button
                    soft
                    label="Manage goals"
                    onPress={() => go("Goals")}
                  />
                </View>
              </View>
            </>
          ) : (
            <>
              <Text style={s.h1}>{page}</Text>
              {page === "Routine" && (
                <RoutinePanel
                  now={now}
                  settings={settings}
                  marks={marks}
                  mark={mark}
                  save={save}
                  alerts={alerts}
                  go={go}
                />
              )}
              {page === "Goals" && (
                <Button
                  soft
                  label="View routine"
                  onPress={() => go("Routine")}
                />
              )}
              {page === "Insights" &&
                (session.token ? (
                  <Reports
                    token={session.token}
                    day={dayOf(now)}
                    entries={entries}
                    goals={goals}
                    marks={marks}
                  />
                ) : (
                  <>
                    <Text style={s.hint}>
                      Sign in for daily and weekly reports.
                    </Text>
                    <Week now={now} marks={marks} />
                  </>
                ))}
              {page === "Privacy" && <Privacy session={session} exit={exit} />}
              {page === "Goals" && <Goals goals={goals} change={change} />}
              {page === "Journal" && (
                <Journal entries={entries} add={add} remove={remove} />
              )}
              {page === "Insights" && !session.token && (
                <Insights entries={entries} />
              )}
              {page === "Companion" && (
                <>
                  <Companion
                    mood={mood}
                    check={() => go("Check in")}
                    journal={() => go("Journal")}
                  />
                  {session.token ? (
                    <Reflection mood={mood} token={session.token} />
                  ) : null}
                  {session.token ? (
                    <Planner token={session.token} refresh={refresh} />
                  ) : null}
                </>
              )}
            </>
          )}
        </View>
      </ScrollView>
      {!wide && nav}
    </SafeAreaView>
  );
}
export default function App() {
  const [session, enter] = useState<Session>();
  return (
    <SafeAreaProvider>
      {session ? (
        <Shell session={session} exit={() => enter(undefined)} />
      ) : (
        <Login enter={enter} />
      )}
    </SafeAreaProvider>
  );
}
