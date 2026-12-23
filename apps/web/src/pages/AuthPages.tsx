import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Clapperboard, Eye, EyeOff } from "lucide-react";
import { ModeToggle } from "../components/mode-toggle";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { errorMessage } from "../lib/api";
import { ErrorBox, Field } from "../components/ui";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";

const authInputClassName = "h-11 px-3.5 text-base md:text-base";
const authButtonClassName = "h-11 w-full px-4 text-base";

function PasswordInput({
  value,
  onChange,
  autoComplete,
  required,
  minLength,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  required?: boolean;
  minLength?: number;
  autoFocus?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        className={`${authInputClassName} pr-12`}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        autoFocus={autoFocus}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {visible ? (
          <EyeOff className="size-5" aria-hidden="true" />
        ) : (
          <Eye className="size-5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="relative grid min-h-screen place-items-center p-4">
      <div className="absolute top-4 right-4">
        <ModeToggle />
      </div>
      <div className="flex w-full max-w-md flex-col gap-6">
        <div className="flex items-center justify-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Clapperboard className="size-5" aria-hidden="true" />
          </span>
          <strong className="font-heading text-xl">AutoClipe</strong>
        </div>
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="text-2xl">{title}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </CardHeader>
          <CardContent className="grid gap-4">{children}</CardContent>
        </Card>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/app" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn(email.trim(), password);
      navigate("/app", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Entrar">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="E-mail">
          <Input
            className={authInputClassName}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            autoFocus
          />
        </Field>
        <Field label="Senha">
          <PasswordInput
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            required
          />
        </Field>
        <ErrorBox error={error} />
        <Button type="submit" disabled={busy} className={authButtonClassName}>{busy ? "Entrando…" : "Entrar"}</Button>
      </form>
      <p className="m-0 text-center text-sm text-muted-foreground">
        <Link to="/esqueci-senha">Esqueci minha senha</Link> ·{" "}
        <Link to="/cadastro">Criar conta</Link>
      </p>
    </AuthShell>
  );
}

export function SignupPage() {
  const { user, signUp } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<null | { needsConfirmation: boolean }>(null);
  const [busy, setBusy] = useState(false);

  if (user && !done) return <Navigate to="/app" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Use uma senha com pelo menos 8 caracteres.");
      return;
    }
    setBusy(true);
    try {
      setDone(await signUp(email.trim(), password, name.trim()));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (done?.needsConfirmation) {
    return (
      <AuthShell title="Confira seu e-mail">
        <p>
          Enviamos um link de confirmação para <strong>{email}</strong>. Depois
          de confirmar, é só <Link to="/login">entrar</Link>.
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Criar conta">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Nome">
          <Input
            className={authInputClassName}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
            maxLength={80}
            autoFocus
          />
        </Field>
        <Field label="E-mail">
          <Input
            className={authInputClassName}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </Field>
        <Field label="Senha" hint="Mínimo de 8 caracteres.">
          <PasswordInput
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            required
            minLength={8}
          />
        </Field>
        <ErrorBox error={error} />
        <Button type="submit" disabled={busy} className={authButtonClassName}>{busy ? "Criando…" : "Criar conta"}</Button>
      </form>
      <p className="m-0 text-center text-sm text-muted-foreground">
        Já tem conta? <Link to="/login">Entrar</Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Recuperar senha">
      {sent ? (
        <p>
          Se existir uma conta para <strong>{email}</strong>, você receberá um
          link para redefinir a senha.
        </p>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <Field label="E-mail">
            <Input
              className={authInputClassName}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </Field>
          <ErrorBox error={error} />
          <Button type="submit" disabled={busy} className={authButtonClassName}>{busy ? "Enviando…" : "Enviar link"}</Button>
        </form>
      )}
      <p className="m-0 text-center text-sm text-muted-foreground">
        <Link to="/login">Voltar</Link>
      </p>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const { session, loading, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) return null;
  if (!session) {
    return (
      <AuthShell title="Link inválido ou expirado">
        <p>
          Peça um novo link em <Link to="/esqueci-senha">Recuperar senha</Link>.
        </p>
      </AuthShell>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Use uma senha com pelo menos 8 caracteres.");
      return;
    }
    setBusy(true);
    try {
      await updatePassword(password);
      navigate("/app", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Nova senha">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Nova senha">
          <PasswordInput
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            required
            minLength={8}
            autoFocus
          />
        </Field>
        <ErrorBox error={error} />
        <Button type="submit" disabled={busy} className={authButtonClassName}>{busy ? "Salvando…" : "Salvar senha"}</Button>
      </form>
    </AuthShell>
  );
}
