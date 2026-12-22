import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopBar  from './TopBar';
import { usePlan } from '../context/PlanContext';

export default function Layout() {
  const { activePlan } = usePlan();
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar />
      <div className="flex flex-col flex-1 overflow-hidden">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-6">
          {/* Al cambiar de plan la página se monta de nuevo: no quedan filtros,
              formularios ni datos del plan anterior */}
          <Outlet key={activePlan?.id ?? 'sin-plan'} />
        </main>
      </div>
    </div>
  );
}
