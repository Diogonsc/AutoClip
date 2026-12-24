import { useState } from "react";
import {
  Bell,
  CalendarDays,
  Clapperboard,
  History,
  LayoutDashboard,
  Library,
  Radio,
  ScrollText,
  FileText,
  Send,
  Settings,
  Store,
  CreditCard,
  Users,
  ShieldCheck,
} from "lucide-react";
import { NavMain } from "@/components/nav-main";
import { NavProjects } from "@/components/nav-projects";
import { NavUser } from "@/components/nav-user";
import { TeamSwitcher } from "@/components/team-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import { useAuth } from "../auth/AuthProvider";
import { useWorkspace } from "../auth/WorkspaceProvider";
import { usePlatformOwner } from "../lib/hooks";
import { roleLabel } from "../lib/format";
import { ErrorBox, Field, Modal } from "./ui";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { errorMessage } from "../lib/api";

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


export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user, signOut } = useAuth();
  const { workspaces, current, setCurrentId, role, canAdmin } = useWorkspace();
  const isPlatformOwner = usePlatformOwner(user?.id);
  const [creating, setCreating] = useState(false);
  const extraGroups = [
    ...(canAdmin ? [WORKSPACE_ADMIN_GROUP] : []),
    ...(isPlatformOwner.data ? [PLATFORM_GROUP] : []),
  ];
  const toItems = (g: NavGroup) => g.items.map((i) => ({ title: i.label, url: i.to, icon: i.icon, end: i.end }));
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TeamSwitcher
          workspaces={workspaces}
          current={current}
          roleLabelText={role ? roleLabel[role] : "workspace"}
          onSelect={setCurrentId}
          onCreate={() => setCreating(true)}
        />
      </SidebarHeader>
      <SidebarContent>
        {USER_GROUPS.map((g) => (
          <NavMain key={g.label} label={g.label} items={toItems(g)} />
        ))}
        {extraGroups.map((g) => (
          <NavProjects key={g.label} label={g.label} items={toItems(g)} />
        ))}
      </SidebarContent>
      <SidebarFooter>
        <NavUser
          user={{ name: isPlatformOwner.data ? "Owner da plataforma" : role ? roleLabel[role] : "Membro", email: user?.email ?? "" }}
          onSignOut={() => void signOut()}
        />
      </SidebarFooter>
      <SidebarRail />
      {creating && <NewWorkspaceModal onClose={() => setCreating(false)} />}
    </Sidebar>
  );
}
