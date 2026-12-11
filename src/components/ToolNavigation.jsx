import { NavLink } from 'react-router-dom';
import { Image, Stamp } from 'lucide-react';
import styles from '../styles/Workbench.module.css';

const tools = [
  { to: '/tools/convert', label: '图标转换', Icon: Image },
  { to: '/tools/stamp', label: 'PDF 盖章', Icon: Stamp },
];

function ToolNavigation() {
  return (
    <nav className={styles.mobileNavigation} aria-label="工具导航">
      {tools.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
        >
          <Icon size={19} strokeWidth={1.8} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export default ToolNavigation;
