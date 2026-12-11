import { PanelTop } from 'lucide-react';
import ToolNavigation from '../components/ToolNavigation.jsx';
import styles from '../styles/Workbench.module.css';

function MobileLayout({ children }) {
  return (
    <div className={styles.mobileShell}>
      <header className={styles.mobileHeader}>
        <span className={styles.brandMark}><PanelTop size={20} /></span>
        <span>ZeroK 工具箱</span>
        <span className={styles.mobileStatus} aria-label="本地服务"><i /></span>
      </header>
      <main className={styles.mobileContent}>{children}</main>
      <ToolNavigation />
    </div>
  );
}

export default MobileLayout;
