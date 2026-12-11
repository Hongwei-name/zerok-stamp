import { BadgeCheck, ChevronsUpDown, CreditCard, LogOut } from 'lucide-react';
import { Avatar, AvatarFallback } from './ui/avatar.tsx';
import { Button } from './ui/button.tsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu.tsx';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from './ui/sidebar.tsx';

function ProfileMenu({ inSidebar = false }) {
  const { isMobile } = useSidebar();
  const avatar = <Avatar className="rounded-lg"><AvatarFallback className="rounded-lg">ZK</AvatarFallback></Avatar>;
  const trigger = inSidebar ? (
    <SidebarMenuButton
      size="lg"
      className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
      aria-label="打开用户菜单"
    >
      {avatar}
      <div className="grid flex-1 text-start text-sm leading-tight">
        <span className="truncate font-semibold">本地用户</span>
        <span className="truncate text-xs">ZeroK 工具箱</span>
      </div>
      <ChevronsUpDown className="ms-auto size-4" />
    </SidebarMenuButton>
  ) : (
    <Button variant="ghost" size="icon" className="rounded-full" aria-label="打开用户菜单">
      {avatar}
    </Button>
  );

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side={inSidebar && !isMobile ? 'right' : 'bottom'}
        className="w-56"
      >
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">本地用户</span>
            <span className="text-xs text-muted-foreground">ZeroK 工具箱</span>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem><BadgeCheck />Account</DropdownMenuItem>
          <DropdownMenuItem><CreditCard />Billing</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive"><LogOut />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default ProfileMenu;
