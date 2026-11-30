import React, { useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Building2, Eye, EyeOff, KeyRound, Lock, Mail, Server } from "lucide-react-native";
import { emailProblem, loginSchema, type CompanyChoice } from "@biometric/shared";
import { BrandLogo } from "@/components/Logo";
import { Button, Field, ListCard, Notice, Row, Sheet, T } from "@/components/ui";
import { DEFAULT_SERVER, api, errorMessage, parseServer } from "@/lib/api";
import { useSession } from "@/lib/session";
import { colors } from "@/theme";

export default function SignIn() {
  const { signIn, signInWithCode, server, setServer } = useSession();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [companies, setCompanies] = useState<CompanyChoice[] | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [serverOpen, setServerOpen] = useState(false);
  const [serverText, setServerText] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);

  const run = async (work: () => Promise<void>) => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const send = (companyId?: string) =>
    run(async () => {
      const next = await signIn({ identifier: identifier.trim(), password, companyId });
      if (next && "ticket" in next) setTicket(next.ticket);
      else if (next) setCompanies(next.companies);
    });

  const submit = () => {
    const result = loginSchema.safeParse({ identifier: identifier.trim(), password });
    const problems: { identifier?: string; password?: string } = {};
    for (const issue of result.error?.issues ?? []) problems[issue.path[0] as "identifier" | "password"] ??= issue.message;
    setFieldErrors(problems);
    if (result.success) void send();
  };

  const forgot = () => {
    const problem = emailProblem(identifier);
    if (problem) return setFieldErrors({ identifier: problem });
    void run(async () => {
      const answer = await api<{ message?: string }>("/auth/password-reset/request", { method: "POST", body: { identifier: identifier.trim() } });
      setMessage(answer?.message ?? "If the account exists, an email with a reset link is on its way.");
    });
  };

  const startOver = () => {
    setTicket(null);
    setCompanies(null);
    setPassword("");
    setCode("");
    setError(null);
  };

  const saveServer = async (text: string) => {
    const parsed = parseServer(text);
    if ("problem" in parsed) return setServerError(parsed.problem);
    await setServer(parsed.url);
    startOver();
    setServerOpen(false);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.page }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, width: "100%", maxWidth: 440, alignSelf: "center" }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: "center", marginTop: "12%", marginBottom: 44 }}>
            <BrandLogo height={68} />
          </View>

          <View style={{ gap: 14 }}>
            <Notice message={error} />
            <Notice tone="success" message={message} />

            {ticket ? (
              <>
                <T size={20} weight="semibold" center>
                  Two-step sign-in
                </T>
                <T color={colors.ink2} center>
                  Enter the code from your authenticator app, or a recovery code.
                </T>
                <Field pill icon={KeyRound} placeholder="Code" value={code} onChangeText={setCode} autoCapitalize="none" autoComplete="one-time-code" autoCorrect={false} autoFocus />
                <Button size="lg" label="Sign in" loading={busy} disabled={!code.trim()} onPress={() => void run(() => signInWithCode(ticket, code.trim()))} />
                <Button label="Back to sign in" variant="ghost" onPress={startOver} />
              </>
            ) : companies ? (
              <>
                <T size={20} weight="semibold" center>
                  Choose your company
                </T>
                <ListCard>
                  {companies.map((c) => (
                    <Row key={c.companyId} icon={Building2} title={c.name} onPress={busy ? undefined : () => void send(c.companyId)} />
                  ))}
                </ListCard>
                <Button label="Back to sign in" variant="ghost" onPress={startOver} />
              </>
            ) : (
              <>
                <Field
                  pill
                  icon={Mail}
                  placeholder="Enter your email"
                  value={identifier}
                  onChangeText={(v) => {
                    setIdentifier(v);
                    setFieldErrors((f) => ({ ...f, identifier: undefined }));
                  }}
                  error={fieldErrors.identifier}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  editable={!busy}
                />
                <Field
                  pill
                  icon={Lock}
                  placeholder="Enter your password"
                  value={password}
                  onChangeText={(v) => {
                    setPassword(v);
                    setFieldErrors((f) => ({ ...f, password: undefined }));
                  }}
                  error={fieldErrors.password}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="current-password"
                  autoCorrect={false}
                  editable={!busy}
                  returnKeyType="go"
                  onSubmitEditing={submit}
                  trailing={
                    <Pressable onPress={() => setShowPassword((s) => !s)} accessibilityRole="button" accessibilityLabel={showPassword ? "Hide password" : "Show password"} hitSlop={10}>
                      {showPassword ? <EyeOff size={18} color={colors.ink3} /> : <Eye size={18} color={colors.ink3} />}
                    </Pressable>
                  }
                />
                <Pressable onPress={forgot} disabled={busy} accessibilityRole="button" style={{ alignSelf: "flex-end", paddingHorizontal: 8 }}>
                  <T size={13} weight="semibold" color={colors.primary}>
                    Forgot password?
                  </T>
                </Pressable>
                <Button size="lg" label="Sign in" loading={busy} onPress={submit} />
              </>
            )}
          </View>

          <View style={{ flex: 1, justifyContent: "flex-end", alignItems: "center", gap: 6, paddingTop: 32 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setServerText(server);
                setServerError(null);
                setServerOpen(true);
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, padding: 6 }}
            >
              <Server size={14} color={colors.ink2} />
              <T size={12} color={colors.ink2}>
                {server.replace(/^https?:\/\//, "").replace(/\/api$/, "")}
              </T>
            </Pressable>
            <T size={12} color={colors.ink2}>
              © {new Date().getFullYear()} BioTrack. All rights reserved.
            </T>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Sheet visible={serverOpen} title="Server address" onClose={() => setServerOpen(false)}>
        <T size={13} color={colors.ink2}>
          The web address your company uses for BioTrack.
        </T>
        <Field value={serverText} onChangeText={setServerText} error={serverError} placeholder="biotrack.yourcompany.com" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Button label="Save" onPress={() => void saveServer(serverText)} />
        <Button label="Use the standard server" variant="ghost" onPress={() => void saveServer(DEFAULT_SERVER)} />
      </Sheet>
    </SafeAreaView>
  );
}
