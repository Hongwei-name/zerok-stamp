import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import DesktopLayout from './layouts/DesktopLayout.jsx';
import MobileLayout from './layouts/MobileLayout.jsx';
import useDeviceLayout from './hooks/useDeviceLayout.js';

const StampTool = lazy(() => import('./features/stamp/StampTool.jsx'));
const ImageConverter = lazy(() => import('./features/image-converter/ImageConverter.jsx'));

function DeviceLayout() {
  const isDesktop = useDeviceLayout();
  const Layout = isDesktop ? DesktopLayout : MobileLayout;
  return (
    <Layout>
      <Outlet />
    </Layout>
  );
}

function LoadingView() {
  return <div className="loading-view" role="status">正在加载</div>;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<DeviceLayout />}>
          <Route index element={<Navigate to="/tools/convert" replace />} />
          <Route
            path="/tools/convert"
            element={
              <Suspense fallback={<LoadingView />}>
                <ImageConverter />
              </Suspense>
            }
          />
          <Route
            path="/tools/stamp"
            element={
              <Suspense fallback={<LoadingView />}>
                <StampTool />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/tools/convert" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
