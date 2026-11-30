// Your own name with a small edit button; saves through useAuth().setName (website: ProfilePage
// NameEditor). Used on the profile header and in Settings > Profile.
import { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { authErrorMessage } from "../../lib/auth";
import { NAME_RULE, cleanName } from "../../lib/profiles";
import { Btn, IconBtn, ui } from "../../components/ui";
import { C, F } from "../../theme";
import { acct } from "./common";

export function NameEditor({ name, guest, onSave, size = 22 }: { name: string; guest: boolean; onSave: (name: string) => Promise<unknown>; size?: number }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!editing) setValue(name);
  }, [name, editing]);

  async function submit() {
    const v = cleanName(value);
    if (!v) {
      setError(NAME_RULE);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave(v);
      setEditing(false);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <View style={st.row}>
        <Text style={[st.name, { fontSize: size, lineHeight: size * 1.18 }]} numberOfLines={1}>
          {name}
        </Text>
        <IconBtn name="edit" size={16} color={C.pencil} label={guest ? "Change your guest name" : "Change your name"} onPress={() => setEditing(true)} />
      </View>
    );
  }
  return (
    <View style={st.form}>
      <TextInput
        style={[ui.input, st.input]}
        value={value}
        onChangeText={setValue}
        maxLength={20}
        autoFocus
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel="Your name"
        returnKeyType="done"
        onSubmitEditing={submit}
        placeholderTextColor={C.disabledText}
      />
      <View style={st.actions}>
        <Btn title="Save" small kind="primary" onPress={submit} busy={busy} />
        <Btn
          title="Cancel"
          small
          kind="ghost"
          onPress={() => {
            setEditing(false);
            setError(null);
          }}
        />
      </View>
      {error ? <Text style={acct.error}>{error}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", minWidth: 0, marginVertical: -8 },
  name: { flexShrink: 1, fontFamily: F.display, color: C.chalk, letterSpacing: -0.4 },
  form: { gap: 8, alignSelf: "stretch" },
  input: { height: 42, fontSize: 15 },
  actions: { flexDirection: "row", gap: 8 },
});
