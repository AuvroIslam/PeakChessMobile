// Sign in / Create account / Reset password (the website's SignInPage). Email and password only:
// Google sign-in needs the native Google SDK, which the app doesn't have yet. A guest who creates an
// account keeps their PLO, runs and matches; signing into an account that already existed says that
// the guest's progress stayed behind, before going back.
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { authErrorMessage, useAuth, type AuthOutcome } from "../lib/auth";
import { NAME_RULE, cleanName } from "../lib/profiles";
import { Btn, Card, Seg, TopBar, ui } from "../components/ui";
import { C, PAD } from "../theme";
import type { StackScreen } from "../nav";
import { Label, Msg, acct } from "./account/common";

type Mode = "signin" | "signup" | "reset";

export function SignInScreen({ navigation, route }: StackScreen<"SignIn">) {
  const { user, profile, isGuest, loading, available, signInEmail, signUpEmail, resetPassword, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>(route.params?.mode === "signup" ? "signup" : "signin");
  const [name, setNameValue] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // signed into an account that already existed: the guest progress stayed behind, so say so first
  const [switched, setSwitched] = useState(false);
  const emailRef = useRef<TextInputInstance>(null);
  const passRef = useRef<TextInputInstance>(null);

  const back = () => (navigation.canGoBack() ? navigation.goBack() : navigation.popTo("Tabs", { screen: "Home" }));

  function finish(outcome: AuthOutcome) {
    if (outcome.switched) setSwitched(true);
    else back();
  }

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setInfo(null);
  }

  async function submit() {
    if (busy) return;
    setError(null);
    setInfo(null);
    const mail = email.trim();
    if (!mail) return setError("Type your email address.");
    if (mode === "reset") {
      setBusy(true);
      try {
        await resetPassword(mail);
        setInfo("Check your inbox. We sent a link to set a new password.");
      } catch (err) {
        setError(authErrorMessage(err));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!password) return setError("Type your password.");
    const goodName = cleanName(name);
    if (mode === "signup" && !goodName) return setError(NAME_RULE);
    if (mode === "signup" && password.length < 6) return setError("Pick a longer password. It needs at least 6 characters.");
    setBusy(true);
    try {
      finish(mode === "signup" ? await signUpEmail(goodName ?? name, mail, password) : await signInEmail(mail, password));
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  let body;
  if (switched) {
    body = (
      <Card style={st.card}>
        <Text style={acct.title}>Welcome back</Text>
        <Text style={acct.lead}>
          You're signed in as <Text style={st.who}>{profile?.name ?? user?.email ?? "you"}</Text>. This account already existed, so your games as a guest stay with the guest.
        </Text>
        <Btn title="Continue" icon="forward" kind="primary" onPress={back} />
      </Card>
    );
  } else if (!loading && user && !isGuest) {
    // already signed in with a real account
    body = (
      <Card style={st.card}>
        <Text style={acct.title}>You're signed in</Text>
        <Text style={acct.lead}>
          Signed in as <Text style={st.who}>{profile?.name ?? user.email ?? "you"}</Text>.
        </Text>
        <View style={{ gap: 8, marginTop: 4 }}>
          <Btn title="Go to Home" icon="home" kind="primary" onPress={() => navigation.popTo("Tabs", { screen: "Home" })} />
          <Btn title="Sign out" icon="signOut" kind="ghost" onPress={() => void signOut().catch(() => undefined)} />
        </View>
      </Card>
    );
  } else {
    const disabled = busy || !available;
    body = (
      <>
        <Card style={st.card}>
          <Text style={acct.title}>{mode === "signup" ? "Create your account" : mode === "reset" ? "Reset your password" : "Sign in"}</Text>
          {available ? (
            <Text style={[acct.lead, { marginTop: -4 }]}>
              {mode === "reset" ? "Type your email and we'll send you a link to set a new password." : "Keep your PLO and runs on every device, and get on the leaderboard."}
            </Text>
          ) : (
            <Msg tone="bad" icon="offline">
              Accounts are offline right now. You can still play as a guest.
            </Msg>
          )}

          {mode !== "reset" && (
            <Seg
              tone="dark"
              options={[
                { key: "signin", label: "Sign in" },
                { key: "signup", label: "Create account" },
              ]}
              value={mode}
              onChange={switchMode}
            />
          )}

          <View style={st.form}>
            {mode === "signup" && (
              <View style={st.field}>
                <Label>Name</Label>
                <TextInput
                  style={ui.input}
                  value={name}
                  onChangeText={setNameValue}
                  maxLength={20}
                  autoComplete="nickname"
                  autoCorrect={false}
                  placeholder="3 to 20 letters or numbers"
                  placeholderTextColor={C.disabledText}
                  returnKeyType="next"
                  onSubmitEditing={() => emailRef.current?.focus()}
                  submitBehavior="submit"
                />
              </View>
            )}
            <View style={st.field}>
              <Label>Email</Label>
              <TextInput
                ref={emailRef}
                style={ui.input}
                value={email}
                onChangeText={setEmail}
                autoComplete="email"
                textContentType="emailAddress"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType={mode === "reset" ? "send" : "next"}
                onSubmitEditing={() => (mode === "reset" ? submit() : passRef.current?.focus())}
                submitBehavior={mode === "reset" ? "blurAndSubmit" : "submit"}
              />
            </View>
            {mode !== "reset" && (
              <View style={st.field}>
                <View style={st.labelRow}>
                  <Label>Password</Label>
                  {mode === "signin" && (
                    <Pressable onPress={() => switchMode("reset")} hitSlop={10} accessibilityRole="button">
                      <Text style={st.link}>Forgot password?</Text>
                    </Pressable>
                  )}
                </View>
                <TextInput
                  ref={passRef}
                  style={ui.input}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  textContentType={mode === "signup" ? "newPassword" : "password"}
                  placeholder={mode === "signup" ? "At least 6 characters" : undefined}
                  placeholderTextColor={C.disabledText}
                  returnKeyType="go"
                  onSubmitEditing={submit}
                />
              </View>
            )}
            {error && (
              <Msg tone="bad" icon="warning">
                {error}
              </Msg>
            )}
            {info && (
              <Msg tone="good" icon="mail">
                {info}
              </Msg>
            )}
            <Btn
              title={busy ? "One moment" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
              icon={mode === "reset" ? "mail" : "signIn"}
              kind="primary"
              onPress={submit}
              disabled={disabled}
              busy={busy}
            />
            {mode === "reset" && <Btn title="Back to sign in" icon="back" kind="ghost" onPress={() => switchMode("signin")} />}
          </View>

          {isGuest && mode !== "reset" && (
            <Text style={acct.tiny}>
              {mode === "signup" ? "Your guest PLO, runs and matches move to the new account." : "New here? Create an account and your guest progress comes with you."}
            </Text>
          )}
        </Card>
        <Btn title="Keep playing as guest" kind="ghost" onPress={back} style={{ alignSelf: "center" }} />
      </>
    );
  }

  return (
    <View style={[st.screen, { paddingTop: insets.top }]}>
      <TopBar onBack={back} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={[st.scroll, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
          {body}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.hall },
  scroll: { padding: PAD, paddingTop: 4, gap: 10 },
  card: { gap: 12, paddingVertical: 18, paddingHorizontal: 16 },
  who: { color: C.chalk, fontWeight: "700" },
  form: { gap: 10 },
  field: { gap: 5 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  link: { color: C.chalk2, fontSize: 13, fontWeight: "600", textDecorationLine: "underline" },
});
