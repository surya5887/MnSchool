import { Toaster } from 'react-hot-toast';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import InstallPrompt from './components/InstallPrompt';
import Dashboard from './pages/Dashboard';
import Students from './pages/Students';
import Login from './pages/Login';
import Staff from './pages/Staff';
import StudentProfile from './pages/StudentProfile';
import MasterLedger from './pages/MasterLedger';
import NewAdmission from './pages/NewAdmission';
import Attendance from './pages/Attendance';
import AuditLogs from './pages/AuditLogs';
import SystemSettings from './pages/SystemSettings';
import DefaultersList from './pages/DefaultersList';
import Examination from './pages/Examination';
import Timetable from './pages/Timetable';
import Transport from './pages/Transport';
import Library from './pages/Library';
import Announcements from './pages/Announcements';
import Classes from './pages/Classes';
import ClassDetails from './pages/ClassDetails';
import StaffProfile from './pages/StaffProfile';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LocationEnforcer } from './components/LocationEnforcer';
import { getStoredAuthUser } from './services/authService';

const ADMIN_ROLES = ['Admin', 'Principal', 'Manager', 'Super Admin'];
const STAFF_AND_ADMIN = [...ADMIN_ROLES, 'Teacher'];
const ALL_ROLES = [...STAFF_AND_ADMIN, 'Student'];

const getHomeRoute = (authUser: Record<string, any>): string => {
  const role = String(authUser?.role || '').trim();
  if (!role) return '/login';
  if (role === 'Student') {
    return authUser?.id ? `/student/${authUser.id}` : '/login';
  }
  return '/dashboard';
};

const RoleRoute: React.FC<{ allowedRoles: string[]; children: React.ReactElement }> = ({
  allowedRoles,
  children,
}) => {
  const authUser = getStoredAuthUser();
  const role = String(authUser?.role || '').trim();
  if (!role) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(role)) {
    return <Navigate to={getHomeRoute(authUser)} replace />;
  }
  return children;
};

const IndexRedirect: React.FC = () => {
  const authUser = getStoredAuthUser();
  return <Navigate to={getHomeRoute(authUser)} replace />;
};

function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" toastOptions={{ duration: 4000, style: { background: '#fff', color: '#363636', borderRadius: '12px', padding: '16px', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', fontWeight: 500 } }} />
      <ErrorBoundary>
        <InstallPrompt />
        <LocationEnforcer>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<Layout />}>
              <Route index element={<IndexRedirect />} />
              <Route path="dashboard" element={<RoleRoute allowedRoles={STAFF_AND_ADMIN}><Dashboard /></RoleRoute>} />
              <Route path="students" element={<RoleRoute allowedRoles={STAFF_AND_ADMIN}><Students /></RoleRoute>} />
              <Route path="admission" element={<RoleRoute allowedRoles={STAFF_AND_ADMIN}><NewAdmission /></RoleRoute>} />
              <Route path="student/:id" element={<RoleRoute allowedRoles={ALL_ROLES}><StudentProfile /></RoleRoute>} />
              <Route path="attendance" element={<RoleRoute allowedRoles={ALL_ROLES}><Attendance /></RoleRoute>} />
              <Route path="staff" element={<RoleRoute allowedRoles={ADMIN_ROLES}><Staff /></RoleRoute>} />
              <Route path="staff/:id" element={<RoleRoute allowedRoles={STAFF_AND_ADMIN}><StaffProfile /></RoleRoute>} />
              <Route path="ledger" element={<RoleRoute allowedRoles={ADMIN_ROLES}><MasterLedger /></RoleRoute>} />
              <Route path="announcements" element={<RoleRoute allowedRoles={ADMIN_ROLES}><Announcements /></RoleRoute>} />
              <Route path="classes" element={<RoleRoute allowedRoles={ADMIN_ROLES}><Classes /></RoleRoute>} />
              <Route path="classes/:id" element={<RoleRoute allowedRoles={ADMIN_ROLES}><ClassDetails /></RoleRoute>} />
              <Route path="exam" element={<RoleRoute allowedRoles={STAFF_AND_ADMIN}><Examination /></RoleRoute>} />
              <Route path="timetable" element={<RoleRoute allowedRoles={ALL_ROLES}><Timetable /></RoleRoute>} />
              <Route path="transport" element={<RoleRoute allowedRoles={ADMIN_ROLES}><Transport /></RoleRoute>} />
              <Route path="library" element={<RoleRoute allowedRoles={ADMIN_ROLES}><Library /></RoleRoute>} />
              <Route path="audit" element={<RoleRoute allowedRoles={['Super Admin']}><AuditLogs /></RoleRoute>} />
              <Route path="settings" element={<RoleRoute allowedRoles={ADMIN_ROLES}><SystemSettings /></RoleRoute>} />
              <Route path="defaulters" element={<RoleRoute allowedRoles={ADMIN_ROLES}><DefaultersList /></RoleRoute>} />
              <Route path="*" element={<IndexRedirect />} />
            </Route>
            <Route path="*" element={<IndexRedirect />} />
          </Routes>
        </LocationEnforcer>
      </ErrorBoundary>
    </BrowserRouter>
  );
}

export default App;
