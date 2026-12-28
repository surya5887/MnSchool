import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Save, User, Phone, Camera, Edit3 } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getStaffById, updateStaff } from '../services/staffService';
import { getStudentById, updateStudent } from '../services/studentService';
import { compressImageToDataUrl } from '../lib/imageUtils';
import toast from 'react-hot-toast';

interface ProfileSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  authUser: any;
}

const ProfileSidebar: React.FC<ProfileSidebarProps> = ({ isOpen, onClose, authUser }) => {
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [profileData, setProfileData] = useState({
    name: '',
    phone: '',
    photoUrl: ''
  });
  const [isArchivedStudent, setIsArchivedStudent] = useState(false);

  const isStudentRole = authUser?.role === 'Student';

  useEffect(() => {
    const fetchProfile = async () => {
      if (!isOpen || !authUser?.id) return;
      try {
        if (isStudentRole) {
          const studentData = await getStudentById(authUser.id);
          if (studentData) {
            setIsArchivedStudent(studentData.status === 'Inactive' || Boolean(studentData.alumniStatus));
            setProfileData({
              name: `${studentData.firstName || ''} ${studentData.lastName || ''}`.trim(),
              phone: studentData.phone || '',
              photoUrl: studentData.photoUrl || ''
            });
          }
        } else {
          // Staff & Admin roles are stored in 'staff'; fall back to legacy 'admins' only if not in 'staff'
          const staffData = await getStaffById(authUser.id);
          if (staffData) {
            setProfileData({
              name: staffData.name || '',
              phone: staffData.phone || '',
              photoUrl: staffData.photoUrl || ''
            });
          } else {
            const legacySnap = await getDoc(doc(db, 'admins', authUser.id));
            if (legacySnap.exists()) {
              const data = legacySnap.data();
              setProfileData({
                name: data.name || '',
                phone: data.phone || data.mobile || '',
                photoUrl: data.photoUrl || data.photo || ''
              });
            }
          }
        }
      } catch (error) {
        console.error("Error fetching profile", error);
      }
    };
    fetchProfile();
  }, [isOpen, authUser?.id, isStudentRole]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxWidth: 300,
        maxHeight: 300,
        quality: 0.72,
        maxChars: 60_000,
      });
      setProfileData((prev) => ({ ...prev, photoUrl: compressed }));
    } catch {
      toast.error('Failed to process profile image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    if (isStudentRole && isArchivedStudent) {
      toast.error('Inactive/Archived student profiles are view-only.');
      return;
    }
    const trimmedName = profileData.name.trim();
    const trimmedPhone = profileData.phone.trim();
    if (!trimmedName) {
      toast.error('Name cannot be empty.');
      return;
    }

    setLoading(true);
    try {
      if (isStudentRole) {
        // Students can update contact phone and profile photo; official admission name remains managed by admin
        const payload: Record<string, any> = {
          phone: trimmedPhone,
        };
        if (profileData.photoUrl) payload.photoUrl = profileData.photoUrl;
        await updateStudent(authUser.id, payload);
      } else {
        const staffSnap = await getDoc(doc(db, 'staff', authUser.id));
        const payload: Record<string, any> = {
          name: trimmedName,
          phone: trimmedPhone,
        };
        if (profileData.photoUrl) payload.photoUrl = profileData.photoUrl;

        if (staffSnap.exists()) {
          await updateStaff(authUser.id, payload);
        } else {
          await setDoc(doc(db, 'admins', authUser.id), payload, { merge: true });
        }
      }

      const updatedUser = {
        ...authUser,
        name: isStudentRole ? authUser.name : trimmedName,
        phone: trimmedPhone,
      };
      if (profileData.photoUrl) updatedUser.photoUrl = profileData.photoUrl;

      try {
        const hasLocal = !!localStorage.getItem('authUser');
        const hasSession = !!sessionStorage.getItem('authUser');
        if (hasLocal) localStorage.setItem('authUser', JSON.stringify(updatedUser));
        if (hasSession || !hasLocal) sessionStorage.setItem('authUser', JSON.stringify(updatedUser));
      } catch { /* ignore storage restrictions */ }
      window.dispatchEvent(new Event('storage'));

      toast.success("Profile updated successfully!");
      onClose();
    } catch (error) {
      console.error("Failed to update profile", error);
      toast.error("Failed to update profile");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{
              position: 'fixed',
              top: 0, left: 0, right: 0, bottom: 0,
              background: 'rgba(15, 23, 42, 0.4)',
              backdropFilter: 'blur(4px)',
              zIndex: 99998
            }}
          />
          <motion.div
            initial={{ x: '100%', opacity: 0.8 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0.8 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            style={{
              position: 'fixed',
              top: 0, right: 0, bottom: 0,
              width: '100%', maxWidth: '400px',
              background: '#ffffff',
              boxShadow: '-10px 0 40px rgba(0,0,0,0.2)',
              zIndex: 99999,
              display: 'flex', flexDirection: 'column'
            }}
          >
            {/* Simple Clean Header */}
            <div style={{ 
              padding: '24px', 
              borderBottom: '1px solid #e2e8f0',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-main)', fontWeight: 600 }}>
                <User size={22} color="var(--primary-color)" /> My Profile
              </h2>
              <button 
                onClick={onClose} 
                style={{ 
                  background: 'var(--glass-bg)', border: 'none', 
                  cursor: 'pointer', color: 'var(--text-muted)', borderRadius: '50%', width: '32px', height: '32px', 
                  display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s' 
                }} 
                onMouseOver={e => e.currentTarget.style.background = '#e2e8f0'} 
                onMouseOut={e => e.currentTarget.style.background = 'var(--glass-bg)'}
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '32px 24px', display: 'flex', flexDirection: 'column' }} className="hide-scrollbar">
              
              {/* Avatar Section */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '32px' }}>
                <div 
                  style={{ position: 'relative', cursor: 'pointer', borderRadius: '50%', padding: '4px', background: 'var(--primary-gradient)', transition: 'transform 0.2s' }}
                  onClick={() => fileInputRef.current?.click()}
                  onMouseOver={e => (e.currentTarget.style.transform = 'scale(1.05)')}
                  onMouseOut={e => (e.currentTarget.style.transform = 'scale(1)')}
                >
                  <img 
                    src={profileData.photoUrl || `https://ui-avatars.com/api/?name=${profileData.name || 'U'}&background=ffffff&color=6366f1&size=150`}
                    alt="Profile" 
                    style={{ 
                      width: '110px', height: '110px', borderRadius: '50%', objectFit: 'cover', border: '4px solid white'
                    }}
                  />
                  <div style={{ 
                    position: 'absolute', bottom: '0px', right: '0px', 
                    background: 'var(--primary-color)', color: 'white', 
                    width: '32px', height: '32px', borderRadius: '50%', 
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: '3px solid white', boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                  }}>
                    <Camera size={14} />
                  </div>
                </div>
                <h3 style={{ margin: '16px 0 4px 0', fontSize: '1.4rem', color: 'var(--text-main)', fontWeight: 700 }}>
                  {profileData.name || authUser.name}
                </h3>
                <span style={{ 
                  color: 'var(--primary-color)', 
                  background: 'rgba(99, 102, 241, 0.1)',
                  padding: '4px 12px',
                  borderRadius: '12px',
                  fontSize: '0.85rem', fontWeight: 600
                }}>
                  {authUser.role}{isStudentRole && isArchivedStudent ? ' (Inactive • View Only)' : ''}
                </span>
                
                <input 
                  type="file" ref={fileInputRef} style={{ display: 'none' }} 
                  accept="image/jpeg, image/png, image/webp" onChange={handleImageUpload}
                  disabled={isStudentRole && isArchivedStudent}
                />
              </div>

              {/* Form Fields container */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <div>
                  <label style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Edit3 size={16} color="var(--primary-color)" /> Full Name
                  </label>
                  <input 
                    type="text" 
                    readOnly={isStudentRole}
                    disabled={isStudentRole}
                    title={isStudentRole ? 'Contact school office to update official student name' : undefined}
                    style={{ 
                      width: '100%', padding: '14px 16px', borderRadius: '12px', 
                      border: '1px solid #cbd5e1', background: isStudentRole ? '#f1f5f9' : 'white', fontSize: '1rem',
                      color: 'var(--text-main)', transition: 'all 0.2s', outline: 'none',
                      cursor: isStudentRole ? 'not-allowed' : 'text'
                    }}
                    value={profileData.name}
                    onChange={(e) => setProfileData({...profileData, name: e.target.value})}
                    onFocus={e => { e.target.style.borderColor = 'var(--primary-color)'; e.target.style.boxShadow = '0 0 0 3px rgba(99, 102, 241, 0.1)'; }}
                    onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                  />
                </div>
                
                <div>
                  <label style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Phone size={16} color="var(--primary-color)" /> Phone Number
                  </label>
                  <input 
                    type="text" 
                    readOnly={isStudentRole && isArchivedStudent}
                    disabled={isStudentRole && isArchivedStudent}
                    style={{ 
                      width: '100%', padding: '14px 16px', borderRadius: '12px', 
                      border: '1px solid #cbd5e1', background: isStudentRole && isArchivedStudent ? '#f1f5f9' : 'white', fontSize: '1rem',
                      color: 'var(--text-main)', transition: 'all 0.2s', outline: 'none'
                    }}
                    value={profileData.phone}
                    onChange={(e) => setProfileData({...profileData, phone: e.target.value})}
                    placeholder="e.g. +91 9876543210"
                    onFocus={e => { e.target.style.borderColor = 'var(--primary-color)'; e.target.style.boxShadow = '0 0 0 3px rgba(99, 102, 241, 0.1)'; }}
                    onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                  />
                </div>
              </div>
            </div>

            {/* Footer */}
            <div style={{ padding: '24px', background: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
              <button 
                style={{ 
                  width: '100%', padding: '16px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', 
                  fontSize: '1.05rem', fontWeight: 600, color: 'white', border: 'none', borderRadius: '14px',
                  background: isStudentRole && isArchivedStudent ? '#94a3b8' : 'var(--primary-gradient)', cursor: loading || (isStudentRole && isArchivedStudent) ? 'not-allowed' : 'pointer',
                  opacity: loading ? 0.8 : 1, transition: 'all 0.2s',
                  boxShadow: isStudentRole && isArchivedStudent ? 'none' : '0 4px 12px rgba(99, 102, 241, 0.3)'
                }}
                onMouseOver={e => { if(!loading && !(isStudentRole && isArchivedStudent)) { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 6px 16px rgba(99, 102, 241, 0.4)'; } }}
                onMouseOut={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = isStudentRole && isArchivedStudent ? 'none' : '0 4px 12px rgba(99, 102, 241, 0.3)'; }}
                onClick={handleSave}
                disabled={loading || (isStudentRole && isArchivedStudent)}
              >
                <Save size={20} /> {isStudentRole && isArchivedStudent ? 'Archived Account (View Only)' : loading ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default ProfileSidebar;
