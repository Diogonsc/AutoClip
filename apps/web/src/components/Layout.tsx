import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  Clapperboard,
  History,
  LayoutDashboard,
  Library,
  LogOut,
  ShieldCheck,
  Plus,
  Radio,
  ScrollText,
  FileText,
  Send,
  Settings,
  Store,
  CreditCard,
  Users,
} from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { usePlatformFlags, usePlatformOwner } from "../lib/hooks";
import { useWorkspace } from "../auth/WorkspaceProvider";
import { errorMessage } from "../lib/api";
import { roleLabel } from "../lib/format";
import { cn } from "@/lib/utils";
import { ModeToggle } from "./mode-toggle";
import { SelectField } from "./select-field";
import { ErrorBox, Field, Modal, Notice } from "./ui";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Separator } from "./ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "./ui/sidebar";
import { TooltipProvider } from "./ui/tooltip";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./ui/breadcrumb";
import Loading from "./loading";

type NavItem = { to: string; label: string; end?: boolean; icon: typeof Radio };
type NavGroup = { label: string; items: NavItem[] };

// Todo usuário: o fluxo de criador (canais → vídeos → publicar → acompanhar).
const USER_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { to: "/app", label: "Visão geral", end: true, icon: LayoutDashboard },
      { to: "/canais", label: "Canais", icon: Radio },
      { to: "/tiktok-shop", label: "Loja e afiliados", icon: Store },
      { to: "/biblioteca", label: "Biblioteca de vídeos", icon: Library },
      { to: "/editor", label: "Editor de vídeo", icon: Clapperboard },
    ],
  },
  {
    label: "Publicação",
    items: [
      { to: "/publicacoes", label: "Publicações", icon: Send },
      { to: "/lotes", label: "Lotes", icon: Clapperboard },
      { to: "/calendario", label: "Agendamentos", icon: CalendarDays },
      { to: "/historico", label: "Histórico e logs", icon: History },
      { to: "/relatorios", label: "Relatório semanal", icon: FileText },
      { to: "/notificacoes", label: "Notificações", icon: Bell },
      { to: "/plano", label: "Plano e consumo", icon: CreditCard },
    ],
  },
];

// Só quem administra o workspace (OWNER/ADMIN do workspace): equipe, regras de publicação e auditoria.
const WORKSPACE_ADMIN_GROUP: NavGroup = {
  label: "Gestão do workspace",
  items: [
    { to: "/membros", label: "Membros", icon: Users },
    { to: "/configuracoes", label: "Configurações", icon: Settings },
    { to: "/auditoria", label: "Auditoria", icon: ScrollText },
  ],
};

// Só o dono do SaaS (platform_owners).
const PLATFORM_GROUP: NavGroup = {
  label: "Administração",
  items: [
    {
      to: "/owner/usuarios",
      label: "Usuários da plataforma",
      icon: ShieldCheck,
    },
  ],
};


function AppSidebar() {
  const { user, signOut } = useAuth();
  const { workspaces, current, setCurrentId, role, canAdmin } = useWorkspace();
  const isPlatformOwner = usePlatformOwner(user?.id);
  const groups = [
    ...USER_GROUPS,
    ...(canAdmin ? [WORKSPACE_ADMIN_GROUP] : []),
    ...(isPlatformOwner.data ? [PLATFORM_GROUP] : []),
  ];
  const [creating, setCreating] = useState(false);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="AutoClipe">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <Clapperboard className="size-4" aria-hidden="true" />
              </span>
              <span className="grid flex-1 text-left leading-tight">
                <strong className="truncate font-heading text-sm">AutoClipe</strong>
                <small className="truncate text-xs text-sidebar-foreground/70">workspace</small>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="grid gap-1.5 px-2 group-data-[collapsible=icon]:hidden">
          <span className="text-xs font-medium text-sidebar-foreground/70">Workspace ativo</span>
          <SelectField
            aria-label="Workspace"
            value={current?.id ?? ""}
            onValueChange={setCurrentId}
            options={workspaces.map((w) => ({ value: w.id, label: w.name }))}
            placeholder="Selecione um workspace"
          />
          {role && <small className="text-xs text-sidebar-foreground/70">Seu papel: {roleLabel[role]}</small>}
          <Button type="button" variant="ghost" size="sm" className="justify-start text-sidebar-foreground/70" onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" /> Novo workspace
          </Button>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map(({ to, label, end, icon: Icon }) => (
                <SidebarMenuItem key={to}>
                  <NavLink to={to} end={end}>
                    {({ isActive }) => (
                      <SidebarMenuButton tooltip={label} isActive={isActive}>
                        <Icon aria-hidden="true" />
                        <span>{label}</span>
                      </SidebarMenuButton>
                    )}
                  </NavLink>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip={user?.email ?? "Conta"}>
              <Avatar aria-hidden="true">
                <AvatarFallback>{(user?.email?.[0] ?? "U").toUpperCase()}</AvatarFallback>
              </Avatar>
              <span className="grid flex-1 text-left leading-tight">
                <strong className="truncate text-sm font-medium" title={user?.email ?? ""}>{user?.email}</strong>
                <small className="truncate text-xs text-sidebar-foreground/70">
                  {isPlatformOwner.data ? "Owner da plataforma" : role ? roleLabel[role] : "Membro"}
                </small>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Sair" onClick={() => void signOut()}>
              <LogOut aria-hidden="true" />
              <span>Sair</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
      {creating && <NewWorkspaceModal onClose={() => setCreating(false)} />}
    </Sidebar>
  );
}

function NewWorkspaceModal({ onClose }: { onClose: () => void }) {
  const { createWorkspace } = useWorkspace();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await createWorkspace(name.trim());
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal title="Novo workspace" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Nome">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
            autoFocus
          />
        </Field>
        <ErrorBox error={error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!name.trim()}>
            Criar
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function TestModeBanner() {
  const flags = usePlatformFlags();
  if (!flags.data || flags.data.tiktok_audited) return null;
  return (
    <Notice tone="warning">
      <strong>Modo de teste do TikTok.</strong> Enquanto o AutoClipe aguarda a
      aprovação do TikTok, as publicações diretas ficam visíveis apenas para
      você (privadas). Quando a aprovação sair, este aviso desaparece.
    </Notice>
  );
}


export default function Layout() {
  const { current, loading } = useWorkspace();
  const platformFlags = usePlatformFlags();

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b bg-background/80 backdrop-blur transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
            <div className="flex items-center gap-2 px-4">
              <SidebarTrigger className="-ml-1" aria-label="Abrir ou fechar menu lateral" />
              <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
              <Breadcrumb>
                <BreadcrumbList>
                  <BreadcrumbItem className="hidden md:block">
                    <span>AutoClipe</span>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden md:block" />
                  <BreadcrumbItem>
                    <BreadcrumbPage>{current?.name}</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <ModeToggle />
            </div>
          </header>
          <main className="mx-auto flex w-full h-full flex-1 flex-col gap-5 p-4 md:p-8">
            {platformFlags.data?.test_mode !== false && (
              <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
                <strong>Modo de teste do TikTok.</strong> O aplicativo ainda não
                está marcado como auditado. Publicações diretas ficam restritas a
                “Somente eu”; use o modo rascunho/INBOX para concluir a publicação
                no TikTok. A cobrança está desativada neste projeto.
              </div>
            )}
            {platformFlags.isError && (
              <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
                Não foi possível verificar o estado da auditoria do TikTok. Por
                segurança, considere o aplicativo em modo de teste e não publique
                publicamente.
              </div>
            )}
            {loading ? (
              <Loading />
            ) : current ? (
              <Outlet key={current.id} />
            ) : (
              <Loading label="Nenhum workspace encontrado." />
            )}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
