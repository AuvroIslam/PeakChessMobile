import { registerRootComponent } from "expo";
import { createElement, useEffect, useState, type ComponentType } from "react";
import { View } from "react-native";
import { hydrateStorage } from "./src/lib/storage";

// Saved settings, linked accounts and run bests must be in memory before the shared code (which reads
// localStorage as it loads) is imported, so App is required only once storage is ready.
const ready: Promise<ComponentType> = hydrateStorage().then(() => require("./App").default as ComponentType);

function Boot() {
  const [App, setApp] = useState<ComponentType | null>(null);
  useEffect(() => {
    void ready.then((A) => setApp(() => A));
  }, []);
  return App ? createElement(App) : createElement(View, { style: { flex: 1, backgroundColor: "#161513" } });
}

registerRootComponent(Boot);
