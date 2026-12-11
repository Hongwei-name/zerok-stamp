import { useEffect, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from './ui/button.tsx';
import { Separator } from './ui/separator.tsx';
import { SidebarTrigger } from './ui/sidebar.tsx';
import CommandMenu from './CommandMenu.jsx';
import ProfileMenu from './ProfileMenu.jsx';
import ThemeSwitch from './ThemeSwitch.jsx';
import styles from '../styles/Workbench.module.css';

const pageTitles = {
  '/tools/convert': '图标转换',
  '/tools/stamp': 'PDF 盖章',
};

function WorkspaceHeader() {
  const { pathname } = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(open => !open);
      }
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  return (
    <header className={styles.desktopHeader}>
      <div className={styles.headerLeading}>
        <SidebarTrigger variant="outline" aria-label="切换侧边栏" />
        <Separator orientation="vertical" className="h-6" />
        <nav aria-label="面包屑">
          <ol className={styles.breadcrumbs}>
            <li><Link to="/tools/convert">Shadcn Admin</Link></li>
            <li aria-hidden="true"><ChevronRight size={14} /></li>
            <li aria-current="page">{pageTitles[pathname] || '工作台'}</li>
          </ol>
        </nav>
      </div>
      <div className={styles.headerActions}>
        <Button
          type="button"
          variant="outline"
          className={styles.searchButton}
          aria-keyshortcuts="Meta+K Control+K"
          onClick={() => setSearchOpen(true)}
        >
          <Search size={16} aria-hidden="true" />
          <span>搜索工具</span>
          <kbd>⌘K</kbd>
        </Button>
        <ThemeSwitch />
        <ProfileMenu />
      </div>
      <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} />
    </header>
  );
}

export default WorkspaceHeader;
