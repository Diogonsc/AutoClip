import { NavLink, Outlet } from "react-router-dom";
import { AppSidebar } from "./app-sidebar";
import { ModeToggle } from "./mode-toggle";
import { Notice } from "./ui";
import { Separator } from "./ui/separator";
import {
  SidebarInset,
  SidebarProvider,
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
import { useWorkspace } from "../auth/WorkspaceProvider";
import { usePlatformFlags } from "../lib/hooks";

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
                    <NavLink to="/app">AutoClipe</NavLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden md:block" />
                  <BreadcrumbItem>
                    <BreadcrumbPage>{current?.name}</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </div>
            <div className="ml-auto flex items-center gap-2 px-4">
              <ModeToggle />
            </div>
          </header>
          <main className="mx-auto flex w-full h-full flex-1 flex-col gap-5 p-4 md:p-8">
            {platformFlags.data?.test_mode !== false && (
              <Notice tone="warning">
                <strong>Modo de teste do TikTok.</strong> O aplicativo ainda não
                está marcado como auditado. Publicações diretas ficam restritas a
                “Somente eu”; use o modo rascunho/INBOX para concluir a publicação
                no TikTok. A cobrança está desativada neste projeto.
              </Notice>
            )}
            {platformFlags.isError && (
              <Notice tone="warning">
                Não foi possível verificar o estado da auditoria do TikTok. Por
                segurança, considere o aplicativo em modo de teste e não publique
                publicamente.
              </Notice>
            )}
            {loading ? <Loading /> : current ? <Outlet key={current.id} /> : <Loading label="Nenhum workspace encontrado." />}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
