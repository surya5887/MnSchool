import React, { useEffect, useState, useMemo } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Users, IndianRupee, TrendingUp, Clock, FileText, CheckCircle2, BarChart2, Activity, PieChart as PieChartIcon, School, UserCheck, Shield } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { getStudents, type StudentData } from '../services/studentService';
import { getTransactions, type TransactionData } from '../services/financeService';
import { getStaff, type StaffData } from '../services/staffService';
import { getClasses, type ClassData } from '../services/classService';
import { getAttendanceForDate } from '../services/attendanceService';
import { getSchoolSettings, saveSchoolSettings, type SchoolSettingsData } from '../services/settingsService';
import {
  getAllTimetables,
  getAllTimetableStructures,
  doesEntryMatchTeacher,
  type TimetableEntry,
  type TimetableStructure,
} from '../services/timetableService';
import TeacherLectureModal from '../components/TeacherLectureModal';
import { getStoredAuthUser } from '../services/authService';
import { runAutomatedBilling } from '../services/billingService';
import toast from 'react-hot-toast';

const toLocalDateStr = (d: Date = new Date()) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const StatCard = ({ title, value, icon: Icon, bgGradient, delay }: {title: string, value: string, icon: any, bgGradient: string, delay: number}) => (
  <motion.div 
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay }}
    style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '24px 20px', background: bgGradient, color: 'white', borderRadius: '20px', boxShadow: '0 10px 25px rgba(0,0,0,0.1)' }}
  >
    <div style={{ padding: '12px', borderRadius: '16px', background: 'rgba(255,255,255,0.2)', color: 'white', flexShrink: 0 }}>
      <Icon size={36} />
    </div>
    <div style={{ minWidth: 0, flex: 1 }}>
      <p style={{ color: 'rgba(255,255,255,0.9)', fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 600, marginBottom: '4px', whiteSpace: 'normal', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: '1.2' }}>{title}</p>
      <h3 style={{ fontSize: '1.8rem', margin: 0, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</h3>
    </div>
  </motion.div>
);

const ChartCard = ({ title, icon: Icon, children, delay }: {title: string, icon: any, children: React.ReactNode, delay: number}) => (
  <motion.div 
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay }}
    style={{ background: 'white', padding: '24px', borderRadius: '20px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}
  >
    <h4 style={{ margin: '0 0 24px 0', color: 'var(--text-main)', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
      <Icon size={18} color="var(--primary-color)"/> {title}
    </h4>
    <div style={{ flex: 1, minHeight: '280px', height: '280px', width: '100%', position: 'relative' }}>
      {children}
    </div>
  </motion.div>
);

const Dashboard: React.FC = () => {
  const [students, setStudents] = useState<StudentData[]>([]);
  const [transactions, setTransactions] = useState<TransactionData[]>([]);
  const [staff, setStaff] = useState<StaffData[]>([]);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [todayAttendance, setTodayAttendance] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<SchoolSettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [allTimetables, setAllTimetables] = useState<TimetableEntry[]>([]);
  const [allStructures, setAllStructures] = useState<Record<string, TimetableStructure>>({});
  const [showLectureModal, setShowLectureModal] = useState(false);

  const authUser = getStoredAuthUser();
  const role = String(authUser.role || 'Admin').trim();
  const isTeacher = role.toLowerCase() === 'teacher';
  const isStudent = role.toLowerCase() === 'student';

  const [timeRange, setTimeRange] = useState('30d');

  const refreshDashboardAdminData = async () => {
    try {
      const [studentsData, txnsData] = await Promise.all([getStudents(), getTransactions()]);
      setStudents(studentsData);
      setTransactions(txnsData);
    } catch { /* ignore */ }
  };

  const handleToggleAutoFee = async () => {
    if (!settings) return;
    const prev = settings;
    const nextEnabled = !(settings.autoFeeEnabled ?? false);
    const updated = { ...settings, autoFeeEnabled: nextEnabled };
    setSettings(updated);
    try {
      await saveSchoolSettings(updated);
      if (nextEnabled) {
        const billedCount = await runAutomatedBilling();
        if (billedCount > 0) {
          toast.success(`Auto Monthly Fee enabled & generated charges for ${billedCount} student(s).`);
          await refreshDashboardAdminData();
        } else {
          toast.success('Auto Monthly Fee enabled.');
        }
      }
    } catch (err) {
      console.error('Failed to update auto fee setting:', err);
      setSettings(prev);
      toast.error('Failed to update Auto Monthly Fee setting.');
    }
  };

  const handleToggleAutoTransport = async () => {
    if (!settings) return;
    const prev = settings;
    const nextEnabled = !(settings.autoTransportFeeEnabled ?? false);
    const updated = { ...settings, autoTransportFeeEnabled: nextEnabled };
    setSettings(updated);
    try {
      await saveSchoolSettings(updated);
      if (nextEnabled) {
        const billedCount = await runAutomatedBilling();
        if (billedCount > 0) {
          toast.success(`Auto Transport Fee enabled & generated charges for ${billedCount} student(s).`);
          await refreshDashboardAdminData();
        } else {
          toast.success('Auto Transport Fee enabled.');
        }
      }
    } catch (err) {
      console.error('Failed to update auto transport setting:', err);
      setSettings(prev);
      toast.error('Failed to update Auto Transport Fee setting.');
    }
  };

  useEffect(() => {
    if (isStudent) return;
    const fetchData = async () => {
      try {
        const today = toLocalDateStr();

        if (isTeacher) {
          const [studentsData, classesData, settingsData, ttData, structData, dailyAtt] = await Promise.all([
            getStudents(),
            getClasses(),
            getSchoolSettings(),
            getAllTimetables(),
            getAllTimetableStructures(),
            getAttendanceForDate(today),
          ]);
          setStudents(studentsData);
          setClasses(classesData);
          setSettings(settingsData);
          setAllTimetables(ttData);
          setAllStructures(structData);

          const activeSet = new Set(studentsData.filter(s => s.status !== 'Inactive' && s.id).map(s => s.id!));
          const activeSessionStr = settingsData?.activeSession || '';
          const attendanceMap: Record<string, string> = {};
          dailyAtt.forEach(record => {
            if (activeSessionStr && record.session && record.session !== activeSessionStr) return;
            if (record.records) {
              Object.entries(record.records).forEach(([studentId, status]) => {
                if (activeSet.size === 0 || activeSet.has(studentId)) {
                  attendanceMap[studentId] = status as string;
                }
              });
            }
          });
          setTodayAttendance(attendanceMap);
        } else {
          const [studentsData, staffData, txnsData, classesData, settingsData, dailyAtt] = await Promise.all([
            getStudents(),
            getStaff(),
            getTransactions(),
            getClasses(),
            getSchoolSettings(),
            getAttendanceForDate(today),
          ]);

          setStudents(studentsData);
          setStaff(staffData);
          setTransactions(txnsData);
          setClasses(classesData);
          setSettings(settingsData);

          const activeSet = new Set(studentsData.filter(s => s.status !== 'Inactive' && s.id).map(s => s.id!));
          const activeSessionStr = settingsData?.activeSession || '';
          const attendanceMap: Record<string, string> = {};
          dailyAtt.forEach(record => {
            if (activeSessionStr && record.session && record.session !== activeSessionStr) return;
            if (record.records) {
              Object.entries(record.records).forEach(([studentId, status]) => {
                if (activeSet.size === 0 || activeSet.has(studentId)) {
                  attendanceMap[studentId] = status as string;
                }
              });
            }
          });
          setTodayAttendance(attendanceMap);
        }
      } catch (error) {
        console.error("Error fetching dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
    const handleBillingDone = () => {
      if (!isTeacher) refreshDashboardAdminData();
    };
    window.addEventListener('billingCompleted', handleBillingDone);
    return () => window.removeEventListener('billingCompleted', handleBillingDone);
  }, []);

  const analyticsData = useMemo(() => {
    if (isTeacher) return null;

    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    let cutoff = new Date(0);
    if (timeRange === '7d') cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    if (timeRange === '30d') cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
    if (timeRange === '2m') cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 60);
    if (timeRange === '3m') cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90);
    if (timeRange === '6m') cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 180);
    if (timeRange === '1y') cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 365);

    const round2 = (n: number) => Math.round(n * 100) / 100;
    const filteredTxns = transactions.filter(t => {
      const d = parseLocalDateSafe(t.date);
      return !isNaN(d.getTime()) && d >= cutoff && (timeRange === 'all' || d <= endOfToday);
    });
    const filteredStudents = students.filter(s => {
      const admDateRaw = s.admissionDate || s.createdAt;
      if (!admDateRaw) return timeRange === 'all';
      const d = parseLocalDateSafe(admDateRaw);
      return !isNaN(d.getTime()) && d >= cutoff && (timeRange === 'all' || d <= endOfToday);
    });
    
    // Financial Metrics
    let totalIncome = 0;
    let totalExpense = 0;
    const revenueMap = new Map<string, number>();

    const dateMap = new Map<string, { name: string; Income: number; Expense: number }>();
    filteredTxns.forEach(t => {
      const amt = Number(t.amount) || 0;
      if (t.type === 'Income') {
         totalIncome += amt;
         const method = t.paymentMethod || 'Cash';
         revenueMap.set(method, round2((revenueMap.get(method) || 0) + amt));
      }
      if (t.type === 'Expense') totalExpense += amt;

      const dateObj = parseLocalDateSafe(t.date);
      if (isNaN(dateObj.getTime())) return;
      const key = (timeRange === '6m' || timeRange === '1y' || timeRange === 'all') 
        ? `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}`
        : toLocalDateStr(dateObj);

      if (!dateMap.has(key)) dateMap.set(key, { name: key, Income: 0, Expense: 0 });
      const entry = dateMap.get(key)!;
      if (t.type === 'Income') entry.Income = round2(entry.Income + amt);
      if (t.type === 'Expense') entry.Expense = round2(entry.Expense + amt);
    });
    totalIncome = round2(totalIncome);
    totalExpense = round2(totalExpense);

    const chartData = Array.from(dateMap.values()).sort((a, b) => a.name.localeCompare(b.name));
    const revenueData = Array.from(revenueMap.entries()).map(([k, v]) => ({ name: k, value: v })).filter(d => d.value > 0);

    // Demographic Analytics
    let activeStudents = students.filter(s => s.status !== 'Inactive');
    
    // Gender Distribution
    let boys = activeStudents.filter(s => s.gender === 'Male').length;
    let girls = activeStudents.filter(s => s.gender === 'Female').length;
    let otherGender = activeStudents.filter(s => s.gender !== 'Male' && s.gender !== 'Female').length;
    const genderData = [
      { name: 'Boys', value: boys },
      { name: 'Girls', value: girls },
      ...(otherGender > 0 ? [{ name: 'Other', value: otherGender }] : [])
    ];

    // Class Distribution
    const classCountMap = new Map();
    activeStudents.forEach(s => {
      let clsName = 'Unassigned';
      if (s.classId) {
        const foundCls = classes.find(c => c.id === s.classId || c.className === s.classId);
        clsName = foundCls ? foundCls.className : s.classId;
      }
      classCountMap.set(clsName, (classCountMap.get(clsName) || 0) + 1);
    });
    const classDistData = Array.from(classCountMap.entries()).map(([k, v]) => ({ name: k, Students: v })).sort((a, b) => b.Students - a.Students).slice(0, 8); // Top 8 classes

    // Attendance Analytics (Today)
    let present = 0; let absent = 0; let halfday = 0; let holiday = 0;
    const activeIds = new Set(activeStudents.map(s => s.id).filter(Boolean));
    Object.entries(todayAttendance).forEach(([sid, status]) => {
      if (!activeIds.has(sid)) return;
      if (status === 'Present') present++;
      if (status === 'Absent') absent++;
      if (status === 'Half Day') halfday++;
      if (status === 'Holiday') holiday++;
    });
    let unmarked = activeStudents.length - (present + absent + halfday + holiday);
    if (unmarked < 0) unmarked = 0;
    
    const attendanceData = [
      { name: 'Present', value: present },
      { name: 'Absent', value: absent },
      { name: 'Half Day', value: halfday },
      { name: 'Holiday', value: holiday },
      { name: 'Unmarked', value: unmarked }
    ].filter(d => d.value > 0);
    const PIE_COLORS_ATT = ['#10b981', '#ef4444', '#f59e0b', '#3b82f6', '#9ca3af'];

    // Staff Roles
    const staffRoleMap = new Map();
    staff.filter(s => s.status === 'Active').forEach(s => {
      const roleName = s.role || 'Unassigned';
      staffRoleMap.set(roleName, (staffRoleMap.get(roleName) || 0) + 1);
    });
    const staffRoleData = Array.from(staffRoleMap.entries()).map(([k, v]) => ({ name: k, value: v }));

    // Colors
    const PIE_COLORS_REV = ['#6366f1', '#10b981', '#f59e0b', '#ec4899'];
    const PIE_COLORS_GEN = ['#3b82f6', '#ec4899', '#8b5cf6'];
    const PIE_COLORS_STAFF = ['#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#3b82f6'];

    return { 
      totalIncome, totalExpense, chartData, revenueData, genderData, classDistData, attendanceData, staffRoleData,
      PIE_COLORS_REV, PIE_COLORS_GEN, PIE_COLORS_ATT, PIE_COLORS_STAFF,
      newAdmissions: filteredStudents.length
    };
  }, [transactions, students, classes, staff, todayAttendance, timeRange, isTeacher]);

  function parseLocalDateSafe(raw?: string): Date {
    if (!raw) return new Date(NaN);
    const trimmed = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) {
      const [d, m, y] = trimmed.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    return new Date(trimmed);
  }

  // General Metrics
  const today = toLocalDateStr();
  const todaysCollection = Math.round(
    transactions
      .filter(t => {
        if (t.type !== 'Income') return false;
        const d = parseLocalDateSafe(t.date);
        return !isNaN(d.getTime()) ? toLocalDateStr(d) === today : (t.date || '').startsWith(today);
      })
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0) * 100
  ) / 100;

  const totalPendingDues = useMemo(() => {
    if (isTeacher) return 0;
    const balMap = new Map<string, number>();
    transactions.forEach(t => {
      if (!t.studentId) return;
      const amt = Number(t.amount) || 0;
      const prev = balMap.get(t.studentId) || 0;
      if (t.type === 'Charge') balMap.set(t.studentId, prev + amt);
      else if (t.type === 'Income' || t.type === 'Discount') balMap.set(t.studentId, prev - amt);
    });
    let total = 0;
    students.forEach(student => {
      if (student.status === 'Inactive' || !student.id) return;
      const bal = Math.round((balMap.get(student.id) || 0) * 100) / 100;
      if (bal > 0) total += bal;
    });
    return Math.round(total * 100) / 100;
  }, [isTeacher, students, transactions]);

  const recentActivities = transactions.slice(0, 5).map(t => {
    let actionLabel = 'Transaction';
    if (t.type === 'Income') actionLabel = 'Fee Collected';
    else if (t.type === 'Charge') actionLabel = 'Dues Generated';
    else if (t.type === 'Expense') actionLabel = 'Expense Logged';
    else if (t.type === 'Discount') actionLabel = 'Discount Given';
    const d = parseLocalDateSafe(t.date);
    return { time: isNaN(d.getTime()) ? 'N/A' : d.toLocaleDateString(), action: actionLabel, details: `${t.description} (₹${(Number(t.amount) || 0).toLocaleString()})` };
  });

  // Teacher Logic
  const teacherFallback = useMemo(() => {
    if (!isTeacher) return { class: '', section: '' };
    const normTeacher = String(authUser.name || '').trim().toLowerCase();
    const assignedNorm = String(authUser.assignedClass || '').trim().toLowerCase();
    const matchingClasses = classes.filter(c => String(c.classTeacher || '').trim().toLowerCase() === normTeacher);
    const isValidAssigned = Boolean(assignedNorm && classes.some(c => c.className?.trim().toLowerCase() === assignedNorm || c.id === authUser.assignedClass));
    const chosenClass = isValidAssigned
      ? authUser.assignedClass
      : (matchingClasses[0]?.className || authUser.assignedClass || '');
    return {
      class: chosenClass,
      section: authUser.assignedSection || (matchingClasses.length === 1 ? (matchingClasses[0]?.sections?.[0] || '') : '')
    };
  }, [classes, isTeacher, authUser.name, authUser.assignedClass, authUser.assignedSection]);
  const myStudentsList = students.filter(s => (() => { const tfC = classes.find(c => c.id === teacherFallback.class || c.className.trim().toLowerCase() === String(teacherFallback.class || '').trim().toLowerCase()); return tfC ? (s.classId === tfC.id || (s.classId && s.classId.trim().toLowerCase() === tfC.className.trim().toLowerCase())) : false; })() && (!teacherFallback.section || String(s.sectionId || '').trim().toLowerCase() === String(teacherFallback.section).trim().toLowerCase()) && s.status !== 'Inactive');
  const myStudentsCount = myStudentsList.length;
  const presentCount = myStudentsList.filter(s => s.id && todayAttendance[s.id] === 'Present').length;
  const absentCount = myStudentsList.filter(s => s.id && todayAttendance[s.id] === 'Absent').length;
  const unmarkedCount = myStudentsCount - presentCount - absentCount;

  const todayDayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()];
  const todayLecturesCount = useMemo(() => {
    if (!isTeacher) return 0;
    return allTimetables.filter((entry) => {
      if (entry.day?.toLowerCase() !== todayDayName.toLowerCase()) return false;
      if (!doesEntryMatchTeacher(entry, authUser.name || '', authUser.id)) return false;
      const struct = allStructures[entry.classId];
      if (struct) {
        const dayObj = struct.days?.find((d: any) =>
          (typeof d === 'string' ? d : d?.name)?.toLowerCase() === todayDayName.toLowerCase()
        );
        if (dayObj && typeof dayObj === 'object' && dayObj.isHoliday) return false;
        const slot = struct.periods?.[entry.periodIndex];
        if (slot?.isBreak) return false;
      }
      return true;
    }).length;
  }, [isTeacher, allTimetables, allStructures, todayDayName, authUser.name, authUser.id]);

  if (isStudent && authUser.id) {
    return <Navigate to={`/student/${authUser.id}`} replace />;
  }

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto', paddingBottom: '40px', paddingTop: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexWrap: 'wrap', gap: '20px' }}>
            <div>
              <h1 className="page-title">Dashboard Overview</h1>
              
              <p className="page-subtitle" style={{ margin: 0 }}>
                {isTeacher 
                    ? "Welcome back, manage your classes, attendance and students." 
                    : "Welcome back, here's what's happening at MN Public School today."}
                </p>
            </div>
          
          {!isTeacher && settings && (
            <div style={{ display: 'flex', gap: '20px', background: 'white', padding: '16px 24px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--glass-border)', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#475569' }}>Auto Monthly Fee</span>
                <div onClick={handleToggleAutoFee} style={{ width: '44px', height: '24px', background: settings.autoFeeEnabled ? '#16a34a' : '#cbd5e1', borderRadius: '20px', position: 'relative', cursor: 'pointer', transition: 'background 0.3s', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.1)' }}>
                  <div style={{ width: '20px', height: '20px', background: 'white', borderRadius: '50%', position: 'absolute', top: '2px', left: settings.autoFeeEnabled ? '22px' : '2px', transition: 'left 0.3s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                </div>
              </div>
              <div style={{ width: '1px', height: '30px', background: '#e2e8f0' }}></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#475569' }}>Auto Transport Fee</span>
                <div onClick={handleToggleAutoTransport} style={{ width: '44px', height: '24px', background: settings.autoTransportFeeEnabled ? '#16a34a' : '#cbd5e1', borderRadius: '20px', position: 'relative', cursor: 'pointer', transition: 'background 0.3s', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.1)' }}>
                  <div style={{ width: '20px', height: '20px', background: 'white', borderRadius: '50%', position: 'absolute', top: '2px', left: settings.autoTransportFeeEnabled ? '22px' : '2px', transition: 'left 0.3s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                </div>
              </div>
            </div>
          )}
        </div>

      {!isTeacher && (
        <div className="dashboard-grid" style={{ marginBottom: "40px" }}>
          <StatCard title="Total Students" value={loading ? "..." : students.filter(s => s.status !== 'Inactive').length.toString()} icon={Users} bgGradient="linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)" delay={0.1} />
          <StatCard title="Staff Members" value={loading ? "..." : staff.filter(s => s.status === 'Active').length.toString()} icon={Shield} bgGradient="linear-gradient(135deg, #db2777 0%, #e11d48 100%)" delay={0.2} />
          <StatCard title="Today's Collection" value={loading ? "..." : `₹${todaysCollection.toLocaleString()}`} icon={IndianRupee} bgGradient="linear-gradient(135deg, #059669 0%, #10b981 100%)" delay={0.3} />
          <StatCard title="Pending Dues" value={loading ? "..." : `₹${totalPendingDues.toLocaleString()}`} icon={TrendingUp} bgGradient="linear-gradient(135deg, #d97706 0%, #f59e0b 100%)" delay={0.4} />
        </div>
      )}

      {isTeacher ? (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel" style={{ padding: '32px' }}>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '24px' }}>
            
            {/* Today's Attendance Metrics (Left Side) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h4 style={{ margin: 0, color: 'var(--text-main)', fontSize: '1.2rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={20} color="var(--primary-color)" /> Today's Attendance ({new Date().toLocaleDateString('en-GB')})
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div style={{ background: 'rgba(99, 102, 241, 0.08)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(99,102,241,0.2)' }}><div style={{ fontSize: '0.85rem', color: '#6366f1', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>My Students</div><div style={{ fontSize: '2rem', fontWeight: 800, color: '#6366f1' }}>{myStudentsCount}</div></div>
                <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(16,185,129,0.2)' }}><div style={{ fontSize: '0.85rem', color: '#10b981', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>Present</div><div style={{ fontSize: '2rem', fontWeight: 800, color: '#10b981' }}>{presentCount}</div></div>
                <div style={{ background: 'rgba(239, 68, 68, 0.08)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(239,68,68,0.2)' }}><div style={{ fontSize: '0.85rem', color: '#ef4444', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>Absent</div><div style={{ fontSize: '2rem', fontWeight: 800, color: '#ef4444' }}>{absentCount}</div></div>
                <div style={{ background: 'rgba(107, 114, 128, 0.08)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(107,114,128,0.2)' }}><div style={{ fontSize: '0.85rem', color: '#6b7280', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>Unmarked</div><div style={{ fontSize: '2rem', fontWeight: 800, color: '#6b7280' }}>{unmarkedCount}</div></div>
              </div>
            </div>

            {/* Quick Actions (Right Side) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h4 style={{ margin: 0, color: 'var(--text-muted)', fontSize: '1.2rem', fontWeight: 700 }}>Quick Actions</h4>
              <button
                type="button"
                onClick={() => setShowLectureModal(true)}
                style={{
                  background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.14) 0%, rgba(124, 58, 237, 0.1) 100%)',
                  padding: '16px 20px',
                  borderRadius: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  border: '1.5px solid rgba(99, 102, 241, 0.35)',
                  color: 'var(--text-main)',
                  fontWeight: 600,
                  cursor: 'pointer',
                  width: '100%',
                  textAlign: 'left',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <div style={{ background: '#4f46e5', color: 'white', padding: '12px', borderRadius: '12px', display: 'flex' }}>
                    <Clock size={24} />
                  </div>
                  <div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#1e1b4b' }}>My Lecture Timetable</div>
                    <div style={{ fontSize: '0.82rem', color: '#4338ca', fontWeight: 600 }}>
                      Dekhein kis time &amp; kis class mein Lecture hai
                    </div>
                  </div>
                </div>
                <span style={{ background: '#4f46e5', color: 'white', padding: '5px 12px', borderRadius: '20px', fontSize: '0.78rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                  {todayLecturesCount} {todayLecturesCount === 1 ? 'Lecture' : 'Lectures'} Today
                </span>
              </button>

              <Link to="/attendance" style={{ textDecoration: 'none', background: 'rgba(255,255,255,0.6)', padding: '16px 20px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '16px', border: '1px solid var(--glass-border)', color: 'var(--text-main)', fontWeight: 600 }}>
                <div style={{ background: '#dcfce7', color: '#166534', padding: '12px', borderRadius: '12px' }}><CheckCircle2 size={24} /></div>
                <span style={{ fontSize: '1.1rem' }}>Mark Daily Attendance</span>
              </Link>
              <Link to="/students" style={{ textDecoration: 'none', background: 'rgba(255,255,255,0.6)', padding: '16px 20px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '16px', border: '1px solid var(--glass-border)', color: 'var(--text-main)', fontWeight: 600 }}>
                <div style={{ background: '#e0e7ff', color: '#4f46e5', padding: '12px', borderRadius: '12px' }}><Users size={24} /></div>
                <span style={{ fontSize: '1.1rem' }}>View Students Directory</span>
              </Link>
            </div>
            
          </div>

          <TeacherLectureModal
            isOpen={showLectureModal}
            onClose={() => setShowLectureModal(false)}
            teacherName={authUser.name || 'Teacher'}
            teacherId={authUser.id}
            classes={classes}
            timetables={allTimetables}
            structures={allStructures}
            schoolName={settings?.schoolName}
          />
          
        </motion.div>
      ) : (
        <>
          {analyticsData && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
              
              {/* --- DEMOGRAPHICS & ATTENDANCE SECTION --- */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
                <School size={24} color="var(--primary-color)" />
                <h3 style={{ margin: 0, fontSize: '1.4rem', color: 'var(--text-main)' }}>Demographics & Attendance</h3>
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: '24px', marginBottom: '40px' }}>
                <ChartCard title="Today's Attendance" icon={UserCheck} delay={0.6}>
                  {analyticsData.attendanceData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={analyticsData.attendanceData} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={5} dataKey="value">
                          {analyticsData.attendanceData.map((_e, i) => <Cell key={i} fill={analyticsData.PIE_COLORS_ATT[i % analyticsData.PIE_COLORS_ATT.length]} />)}
                        </Pie>
                        <RechartsTooltip formatter={(val) => [val, 'Students']} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}/>
                        <Legend verticalAlign="bottom" height={36}/>
                      </PieChart>
                    </ResponsiveContainer>
                  ) : <div style={{ color: 'var(--text-muted)' }}>No data</div>}
                </ChartCard>

                <ChartCard title="Class Distribution (Top 8)" icon={Users} delay={0.7}>
                  {analyticsData.classDistData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analyticsData.classDistData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                        <XAxis type="number" stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} />
                        <YAxis type="category" dataKey="name" stroke="#9ca3af" fontSize={11} tickLine={false} axisLine={false} width={110} tickFormatter={(val) => val.length > 15 ? val.substring(0,12)+'..' : val} />
                        <RechartsTooltip cursor={{fill: '#f9fafb'}} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}/>
                        <Bar dataKey="Students" fill="#6366f1" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : <div style={{ color: 'var(--text-muted)' }}>No data</div>}
                </ChartCard>

                <ChartCard title="Gender Ratio" icon={PieChartIcon} delay={0.8}>
                  {analyticsData.genderData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={analyticsData.genderData} cx="50%" cy="50%" outerRadius={70} dataKey="value" label={({name, percent}) => `${name} ${(percent * 100).toFixed(0)}%`}>
                          {analyticsData.genderData.map((_e, i) => <Cell key={i} fill={analyticsData.PIE_COLORS_GEN[i % analyticsData.PIE_COLORS_GEN.length]} />)}
                        </Pie>
                        <RechartsTooltip formatter={(val) => [val, 'Students']} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}/>
                      </PieChart>
                    </ResponsiveContainer>
                  ) : <div style={{ color: 'var(--text-muted)' }}>No data</div>}
                </ChartCard>
              </div>

              {/* --- FINANCIAL ANALYTICS SECTION --- */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
                <h3 style={{ margin: 0, fontSize: '1.4rem', display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--text-main)' }}>
                  <BarChart2 size={24} color="var(--primary-color)" /> Financial Analytics
                </h3>
                <div style={{ display: 'flex', background: 'rgba(255,255,255,0.7)', padding: '8px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.8)', boxShadow: '0 8px 32px rgba(0,0,0,0.05)', overflowX: 'auto', WebkitOverflowScrolling: 'touch', maxWidth: '100%', gap: '4px' }} className="hide-scrollbar">
                  {['7d', '30d', '2m', '3m', '6m', '1y', 'all'].map(r => (
                    <button key={r} onClick={() => setTimeRange(r)} style={{ padding: '8px 16px', background: timeRange === r ? 'var(--primary-gradient)' : 'transparent', color: timeRange === r ? 'white' : 'var(--text-muted)', border: 'none', borderRadius: '10px', cursor: 'pointer', fontWeight: 700, transition: 'all 0.3s ease', fontSize: '0.9rem', whiteSpace: 'nowrap', boxShadow: timeRange === r ? '0 4px 12px rgba(99,102,241,0.3)' : 'none' }}>{r.toUpperCase()}</button>
                  ))}
                </div>
              </div>

              <div className="dashboard-grid" style={{ marginBottom: '24px' }}>
                <div style={{ background: 'white', padding: '24px', borderRadius: '20px', border: '1px solid var(--glass-border)', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                  <div style={{ fontSize: '0.85rem', color: '#059669', textTransform: 'uppercase', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}><TrendingUp size={16}/> Period Income</div>
                  <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#059669' }}>₹{analyticsData.totalIncome.toLocaleString()}</div>
                </div>
                <div style={{ background: 'white', padding: '24px', borderRadius: '20px', border: '1px solid var(--glass-border)', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                  <div style={{ fontSize: '0.85rem', color: '#b91c1c', textTransform: 'uppercase', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}><TrendingUp size={16} style={{transform: 'scaleY(-1)'}}/> Period Expense</div>
                  <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#b91c1c' }}>₹{analyticsData.totalExpense.toLocaleString()}</div>
                </div>
                <div style={{ background: 'white', padding: '24px', borderRadius: '20px', border: '1px solid var(--glass-border)', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                  <div style={{ fontSize: '0.85rem', color: '#4338ca', textTransform: 'uppercase', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}><Activity size={16}/> Net Profit</div>
                  <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#4338ca' }}>₹{(Math.round((analyticsData.totalIncome - analyticsData.totalExpense) * 100) / 100).toLocaleString()}</div>
                </div>
                <div style={{ background: 'white', padding: '24px', borderRadius: '20px', border: '1px solid var(--glass-border)', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                  <div style={{ fontSize: '0.85rem', color: '#b45309', textTransform: 'uppercase', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}><Users size={16}/> New Admissions</div>
                  <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#b45309' }}>{analyticsData.newAdmissions}</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: '24px', marginBottom: '40px' }}>
                <ChartCard title="Income vs Expense Trend" icon={IndianRupee} delay={0.9}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analyticsData.chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                      <XAxis dataKey="name" stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `₹${val}`} />
                      <RechartsTooltip cursor={{fill: '#f9fafb'}} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
                      <Legend wrapperStyle={{ paddingTop: '20px' }}/>
                      <Bar dataKey="Income" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={50} />
                      <Bar dataKey="Expense" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={50} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Revenue Source (Payment Methods)" icon={PieChartIcon} delay={1.0}>
                  {analyticsData.revenueData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={analyticsData.revenueData} cx="50%" cy="50%" innerRadius={70} outerRadius={100} paddingAngle={5} dataKey="value">
                          {analyticsData.revenueData.map((_e, i) => <Cell key={i} fill={analyticsData.PIE_COLORS_REV[i % analyticsData.PIE_COLORS_REV.length]} />)}
                        </Pie>
                        <RechartsTooltip formatter={(val) => `₹${val}`} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}/>
                        <Legend verticalAlign="bottom" height={36}/>
                      </PieChart>
                    </ResponsiveContainer>
                  ) : <div style={{ color: 'var(--text-muted)' }}>No income data for this period</div>}
                </ChartCard>
              </div>

              {/* --- STAFF & ACTIVITIES SECTION --- */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: '24px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
                    <Shield size={24} color="var(--primary-color)" />
                    <h3 style={{ margin: 0, fontSize: '1.4rem', color: 'var(--text-main)' }}>Staff Distribution</h3>
                  </div>
                  <div style={{ height: '360px', width: '100%', display: 'flex' }}><ChartCard title="Staff by Role" icon={UserCheck} delay={1.1}>
                    {analyticsData.staffRoleData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={analyticsData.staffRoleData} cx="50%" cy="50%" outerRadius={70} dataKey="value" label={({name, percent}) => `${name} ${(percent * 100).toFixed(0)}%`}>
                            {analyticsData.staffRoleData.map((_e, i) => <Cell key={i} fill={analyticsData.PIE_COLORS_STAFF[i % analyticsData.PIE_COLORS_STAFF.length]} />)}
                          </Pie>
                          <RechartsTooltip formatter={(val) => [val, 'Staff']} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}/>
                          <Legend verticalAlign="bottom" height={36}/>
                        </PieChart>
                      </ResponsiveContainer>
                    ) : <div style={{ color: 'var(--text-muted)' }}>No data</div>}
                  </ChartCard></div></div><div><div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
                    <Clock size={24} color="var(--primary-color)" />
                    <h3 style={{ margin: 0, fontSize: '1.4rem', color: 'var(--text-main)' }}>Timeline & Recent Activities</h3>
                  </div>
                  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }} style={{ background: 'white', padding: '24px', borderRadius: '20px', border: '1px solid var(--glass-border)', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', height: '360px', overflowY: 'auto' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', position: 'relative' }}>
                      <div style={{ position: 'absolute', left: '23px', top: '20px', bottom: '20px', width: '2px', background: 'rgba(99,102,241,0.2)', zIndex: 0 }}></div>
                      {recentActivities.length > 0 ? recentActivities.map((act, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '20px', position: 'relative', zIndex: 1 }}>
                          <div style={{ padding: '12px', borderRadius: '50%', background: act.action === 'Fee Collected' ? '#dcfce7' : act.action === 'Expense Logged' ? '#fee2e2' : '#e0e7ff', color: act.action === 'Fee Collected' ? '#166534' : act.action === 'Expense Logged' ? '#991b1b' : '#3730a3', flexShrink: 0, border: '4px solid white' }}>
                            {act.action === 'Fee Collected' ? <IndianRupee size={18} /> : act.action === 'Expense Logged' ? <TrendingUp size={18} style={{transform: 'scaleY(-1)'}}/> : <FileText size={18} />}
                          </div>
                          <div style={{ flex: 1, padding: '16px', background: 'rgba(249,250,251,0.5)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                              <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-main)' }}>{act.action}</div>
                              <div style={{ fontSize: '0.8rem', color: '#6366f1', fontWeight: 600 }}>{act.time}</div>
                            </div>
                            <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>{act.details}</div>
                          </div>
                        </div>
                      )) : <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>No activities.</div>}
                    </div>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          )}
        </>
      )}
    </div>
  );
};

export default Dashboard;
