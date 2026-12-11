import { SidebarInset, SidebarProvider } from '../components/ui/sidebar.tsx';
import ToolboxSidebar from '../components/ToolboxSidebar.jsx';
import WorkspaceHeader from '../components/WorkspaceHeader.jsx';
import styles from '../styles/Workbench.module.css';

const EXPANDED_SIDEBAR_QUERY = '(min-width: 1024px)';

function DesktopLayout({ children }) {
  return (
    <SidebarProvider defaultOpen={window.matchMedia(EXPANDED_SIDEBAR_QUERY).matches}>
      <ToolboxSidebar />
      <SidebarInset className={styles.desktopMain}>
        <WorkspaceHeader />
        <main className={styles.desktopContent}>{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default DesktopLayout;
