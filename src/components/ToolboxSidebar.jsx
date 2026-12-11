import { Command, Image, Stamp } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarRail,
  SidebarMenuItem,
} from './ui/sidebar.tsx';
import ProfileMenu from './ProfileMenu.jsx';
import styles from '../styles/Workbench.module.css';

const tools = [
  { to: '/tools/convert', label: '图标转换', Icon: Image },
  { to: '/tools/stamp', label: 'PDF 盖章', Icon: Stamp },
];

function ToolboxSidebar() {
  const { pathname } = useLocation();

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader>
        <div className={styles.sidebarBrand}>
          <span className={styles.brandMark}><Command size={17} /></span>
          <span className={styles.brandText}>
            <strong>Shadcn Admin</strong>
            <small>Vite + ShadcnUI</small>
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>General</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {tools.map(({ to, label, Icon }) => (
                <SidebarMenuItem key={to}>
                  <SidebarMenuButton asChild isActive={pathname === to} tooltip={label}>
                    <NavLink to={to}>
                      <Icon />
                      <span>{label}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <ProfileMenu inSidebar />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

export default ToolboxSidebar;
