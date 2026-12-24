import { NavLink } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

// Como o NavProjects do sidebar-07, mas sem dropdown (pedido do Diogo).
export function NavProjects({
  label,
  items,
}: {
  label: string;
  items: { title: string; url: string; icon: LucideIcon; end?: boolean }[];
}) {
  return (
    <SidebarGroup className="py-3 group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu className="gap-1.5">
        {items.map((item) => (
          <SidebarMenuItem key={item.url}>
            <NavLink to={item.url} end={item.end}>
              {({ isActive }) => (
                <SidebarMenuButton isActive={isActive}>
                  <item.icon />
                  <span>{item.title}</span>
                </SidebarMenuButton>
              )}
            </NavLink>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
}
