import { useEffect, useState } from 'react';

const DESKTOP_QUERY = '(min-width: 768px)';

function useDeviceLayout() {
  const [isDesktop, setDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const updateLayout = event => setDesktop(event.matches);
    media.addEventListener('change', updateLayout);
    return () => media.removeEventListener('change', updateLayout);
  }, []);

  return isDesktop;
}

export default useDeviceLayout;
