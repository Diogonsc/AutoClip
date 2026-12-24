import { NavLink, useLocation } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

export type NavMainItem = { title: string; url: string; icon: LucideIcon; end?: boolean };

export function NavMain({ label, items }: { label: string; items: NavMainItem[] }) {
  const { pathname } = useLocation();
  return (
    <SidebarGroup className="py-3">
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu className="gap-1.5">
        {items.map((item) => (
          <SidebarMenuItem key={item.url}>
            <SidebarMenuButton
              tooltip={item.title}
              isActive={item.end ? pathname === item.url : pathname.startsWith(item.url)}
              render={<NavLink to={item.url} end={item.end} />}
            >
              <item.icon />
              <span>{item.title}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
}
