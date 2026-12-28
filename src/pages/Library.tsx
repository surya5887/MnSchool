import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { motion } from 'framer-motion';
import { Library as LibraryIcon, Plus, Search, Book, UserCheck, Clock, Users, ArrowRightLeft, AlertTriangle, DollarSign, Edit, Trash2, RefreshCw } from 'lucide-react';
import Modal from '../components/Modal';
import { 
  getBooks, addBook, updateBook, deleteBook,
  getExternalMembers, addExternalMember, updateExternalMember, deleteExternalMember,
  getCirculationLogs, issueBook, returnBook,
  getReadingRoomLogs, checkInReadingRoom, checkOutReadingRoom
} from '../services/libraryService';
import type { BookData, ExternalMemberData, CirculationLogData, ReadingRoomLogData } from '../services/libraryService';
import { getStudents } from '../services/studentService';
import type { StudentData } from '../services/studentService';
import { getClasses, type ClassData } from '../services/classService';
import { getStaff } from '../services/staffService';
import type { StaffData } from '../services/staffService';

type TabType = 'dashboard' | 'catalog' | 'circulation' | 'readingroom' | 'members';

const Library: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [loading, setLoading] = useState(true);
  
  // Data State
  const [books, setBooks] = useState<BookData[]>([]);
  const [members, setMembers] = useState<ExternalMemberData[]>([]);
  const [circulations, setCirculations] = useState<CirculationLogData[]>([]);
  const [readingLogs, setReadingLogs] = useState<ReadingRoomLogData[]>([]);
  const [students, setStudents] = useState<StudentData[]>([]);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [staffList, setStaffList] = useState<StaffData[]>([]);
  
  // UI State
  const [searchQuery, setSearchQuery] = useState('');
  const [circSearch, setCircSearch] = useState('');
  const [circFilter, setCircFilter] = useState<'all' | 'active' | 'returned'>('all');
  
  // Modals
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [isReadingModalOpen, setIsReadingModalOpen] = useState(false);
  
  // Form State
  const [newBook, setNewBook] = useState<Partial<BookData>>({ totalCopies: 1, availableCopies: 1, category: 'Textbooks (CBSE)' });
  const [newMember, setNewMember] = useState<Partial<ExternalMemberData>>({});
  const [memberFee, setMemberFee] = useState<number>(500);
  const [issueData, setIssueData] = useState<Partial<CirculationLogData>>({ memberType: 'Internal' });
  const [returnData, setReturnData] = useState<{ circId: string; bookId: string; fine: number; memberType: 'Internal' | 'External' | 'Staff'; fineMode: 'cash' | 'student_charge' } | null>(null);
  const [readingData, setReadingData] = useState<Partial<ReadingRoomLogData>>({ memberType: 'Internal' });
  const [submitting, setSubmitting] = useState(false);

  const isMemberValid = (m: ExternalMemberData): boolean => {
    if (!m.isActive) return false;
    if (!m.validTill) return true;
    const parts = m.validTill.split('-');
    const expiry =
      parts.length === 3 && parts[0].length === 4
        ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 23, 59, 59, 999)
        : new Date(m.validTill);
    return isNaN(expiry.getTime()) || expiry >= new Date();
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [b, m, c, r, s, cl, st] = await Promise.all([
        getBooks(), getExternalMembers(), getCirculationLogs(), getReadingRoomLogs(), getStudents(), getClasses(), getStaff()
      ]);
      setBooks(b); setMembers(m); setCirculations(c); setReadingLogs(r);
      setStudents(s.filter(stu => stu.status === 'Active' || !stu.status));
      setClasses(cl);
      setStaffList(st.filter(staff => staff.status !== 'Inactive'));
    } catch (e) {
      console.error("Error fetching library data", e);
    } finally {
      setLoading(false);
    }
  };

  const getStudentClassLabel = (stu: StudentData) =>
    classes.find(c => c.id === stu.classId || c.className === stu.classId)?.className || stu.classId || '';

  useEffect(() => {
    fetchData();
  }, []);

  // Handlers
  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanAcc = String(newBook.bookId || '').trim();
    const cleanTitle = String(newBook.title || '').trim();
    const cleanAuthor = String(newBook.author || '').trim();
    if (!cleanAcc || !cleanTitle || !cleanAuthor) {
      toast.error('Accession No, Title, and Author are required.');
      return;
    }
    const dupBook = books.find(b => b.id !== editingBookId && b.bookId?.trim().toLowerCase() === cleanAcc.toLowerCase());
    if (dupBook) {
      toast.error(`Book Accession No "${cleanAcc}" already exists (${dupBook.title}).`);
      return;
    }
    setSubmitting(true);
    try {
      const safeTotal = Math.max(1, Number(newBook.totalCopies) || 1);
      if (editingBookId) {
        const activeIssuedForBook = circulations.filter(c => c.bookId === editingBookId && c.status !== 'Returned').length;
        if (safeTotal < activeIssuedForBook) {
          toast.error(`Cannot set total copies to ${safeTotal}; ${activeIssuedForBook} copy(s) are currently issued.`);
          setSubmitting(false);
          return;
        }
        await updateBook(editingBookId, {
          ...newBook,
          bookId: cleanAcc,
          title: cleanTitle,
          author: cleanAuthor,
          totalCopies: safeTotal,
          availableCopies: Math.max(0, safeTotal - activeIssuedForBook),
        });
        toast.success('Book updated');
      } else {
        await addBook({ ...newBook, bookId: cleanAcc, title: cleanTitle, author: cleanAuthor, totalCopies: safeTotal, availableCopies: safeTotal } as any);
        toast.success('Book added to catalog');
      }
      setIsBookModalOpen(false);
      setEditingBookId(null);
      setNewBook({ totalCopies: 1, availableCopies: 1, category: 'Textbooks (CBSE)' });
      fetchData();
    } catch (error) {
      toast.error(editingBookId ? "Failed to update book" : "Failed to add book");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteBook = async (book: BookData) => {
    if (!book.id || submitting) return;
    const activeLoans = circulations.filter(c => c.bookId === book.id && c.status !== 'Returned').length;
    if (activeLoans > 0) {
      toast.error(`Cannot delete "${book.title}": ${activeLoans} copy(s) are still issued/unreturned.`);
      return;
    }
    if (!window.confirm(`Delete book "${book.title}" (${book.bookId}) from catalog?`)) return;
    setSubmitting(true);
    try {
      await deleteBook(book.id);
      toast.success('Book deleted');
      fetchData();
    } catch {
      toast.error('Failed to delete book');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanMemberId = String(newMember.memberId || '').trim();
    const cleanName = String(newMember.name || '').trim();
    if (!cleanMemberId || !cleanName) {
      toast.error('Member ID and Name are required.');
      return;
    }
    const dupMember = members.find(m => m.id !== editingMemberId && m.memberId?.trim().toLowerCase() === cleanMemberId.toLowerCase());
    if (dupMember) {
      toast.error(`Member ID "${cleanMemberId}" is already assigned to ${dupMember.name}.`);
      return;
    }
    setSubmitting(true);
    try {
      const cleanFee = Math.max(0, Number(memberFee) || 0);
      if (editingMemberId) {
        await updateExternalMember(
          editingMemberId,
          {
            memberId: cleanMemberId,
            name: cleanName,
            phone: String(newMember.phone || '').trim(),
            address: String(newMember.address || '').trim(),
            validTill: newMember.validTill || '',
            isActive: newMember.isActive ?? true,
          },
          cleanFee
        );
        toast.success('External member updated');
      } else {
        await addExternalMember({ ...newMember, memberId: cleanMemberId, name: cleanName, isActive: true, joinDate: new Date().toISOString() } as any, cleanFee);
        toast.success('External member registered');
      }
      setIsMemberModalOpen(false);
      setEditingMemberId(null);
      setNewMember({});
      setMemberFee(500);
      fetchData();
    } catch (error) {
      toast.error(editingMemberId ? "Failed to update member" : "Failed to add member");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMember = async (m: ExternalMemberData) => {
    if (!m.id || submitting) return;
    const activeLoans = circulations.filter(c => c.memberType === 'External' && c.memberId === m.id && c.status !== 'Returned').length;
    if (activeLoans > 0) {
      toast.error(`Cannot delete ${m.name}: ${activeLoans} unreturned book(s) on record.`);
      return;
    }
    if (!window.confirm(`Remove external member "${m.name}" (${m.memberId})?`)) return;
    setSubmitting(true);
    try {
      await deleteExternalMember(m.id);
      toast.success('Member removed');
      fetchData();
    } catch {
      toast.error('Failed to remove member');
    } finally {
      setSubmitting(false);
    }
  };

  const handleIssueBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const book = books.find(b => b.id === issueData.bookId);
    if (!book) return;
    let mName = '';
    if (issueData.memberType === 'Internal') {
      const stu = students.find(s => s.id === issueData.memberId);
      mName = stu ? `${stu.firstName || ''} ${stu.lastName || ''}`.trim() : '';
    }
    else if (issueData.memberType === 'Staff') mName = staffList.find(s => s.id === issueData.memberId)?.name || '';
    else if (issueData.memberType === 'External') mName = members.find(s => s.id === issueData.memberId)?.name || '';

    const issueDate = new Date().toISOString();
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 14); // 14 days default

    setSubmitting(true);
    try {
      await issueBook({
        bookId: book.id!,
        bookAccessionNo: book.bookId,
        bookTitle: book.title,
        memberType: issueData.memberType as any,
        memberId: issueData.memberId!,
        memberName: mName,
        issueDate,
        dueDate: dueDate.toISOString(),
        status: 'Issued'
      });
      setIsIssueModalOpen(false);
      setIssueData({ memberType: 'Internal' });
      fetchData();
      toast.success('Book issued successfully');
    } catch (error: any) {
      toast.error(error.message || "Failed to issue book");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnData || submitting) return;
    setSubmitting(true);
    try {
      await returnBook(returnData.circId, returnData.bookId, Math.max(0, Number(returnData.fine) || 0), returnData.fineMode);
      setIsReturnModalOpen(false);
      setReturnData(null);
      toast.success('Book returned successfully');
      fetchData();
    } catch(e) {
      toast.error("Failed to return book");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const seatClean = String(readingData.seatNumber || 'Any').trim();
    const unexited = readingLogs.filter(r => !r.outTime);
    if (unexited.some(r => r.memberId === readingData.memberId && r.memberType === readingData.memberType)) {
      toast.error('This member is already checked in to the reading room.');
      return;
    }
    if (seatClean.toLowerCase() !== 'any' && unexited.some(r => (r.seatNumber || '').trim().toLowerCase() === seatClean.toLowerCase())) {
      toast.error(`Seat "${seatClean}" is currently occupied. Please pick another seat.`);
      return;
    }
    let mName = '';
    if (readingData.memberType === 'Internal') {
      const stu = students.find(s => s.id === readingData.memberId);
      mName = stu ? `${stu.firstName || ''} ${stu.lastName || ''}`.trim() : '';
    }
    else if (readingData.memberType === 'Staff') mName = staffList.find(s => s.id === readingData.memberId)?.name || '';
    else if (readingData.memberType === 'External') mName = members.find(s => s.id === readingData.memberId)?.name || '';

    const now = new Date();
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    setSubmitting(true);
    try {
      await checkInReadingRoom({
        date: localToday,
        memberType: readingData.memberType as any,
        memberId: readingData.memberId!,
        memberName: mName,
        seatNumber: seatClean,
        inTime: now.toISOString()
      });
      setIsReadingModalOpen(false);
      setReadingData({ memberType: 'Internal' });
      fetchData();
      toast.success('Reader checked in');
    } catch(e) {
      toast.error("Check in failed");
    } finally {
      setSubmitting(false);
    }
  };

  const getLocalDayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const isOverdueByCalendarDay = (dueDateStr: string) => {
    const due = new Date(dueDateStr);
    if (isNaN(due.getTime())) return false;
    return getLocalDayStart(new Date()) > getLocalDayStart(due);
  };
  const calculateFine = (dueDateStr: string) => {
    const due = new Date(dueDateStr);
    if (isNaN(due.getTime())) return 0;
    const diffMs = getLocalDayStart(new Date()) - getLocalDayStart(due);
    if (diffMs <= 0) return 0;
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    return diffDays * 5; // 5 Rs per day fine
  };

  const activeReaders = readingLogs.filter(r => !r.outTime);
  const activeIssues = circulations.filter(c => c.status !== 'Returned');
  const filteredCirculations = circulations.filter(c => {
    if (circFilter === 'active' && c.status === 'Returned') return false;
    if (circFilter === 'returned' && c.status !== 'Returned') return false;
    const q = circSearch.trim().toLowerCase();
    if (!q) return true;
    return [c.bookTitle, c.bookAccessionNo, c.memberName, c.memberType].some(f => String(f || '').toLowerCase().includes(q));
  });
  
  if (loading) return <div style={{ padding: '40px', textAlign: 'center' }}>Loading Library...</div>;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
        <div>
          <h1 className="page-title"><LibraryIcon size={28} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }}/> Library System</h1>
          <p className="page-subtitle">Inventory, Circulation, Reading Room & Ledger Automation</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', overflowX: 'auto', paddingBottom: '8px' }}>
        <button className={`btn-${activeTab === 'dashboard' ? 'primary' : 'secondary'}`} onClick={() => setActiveTab('dashboard')}><Clock size={16} /> Dashboard</button>
        <button className={`btn-${activeTab === 'catalog' ? 'primary' : 'secondary'}`} onClick={() => setActiveTab('catalog')}><Book size={16} /> Catalog</button>
        <button className={`btn-${activeTab === 'circulation' ? 'primary' : 'secondary'}`} onClick={() => setActiveTab('circulation')}><ArrowRightLeft size={16} /> Circulation</button>
        <button className={`btn-${activeTab === 'readingroom' ? 'primary' : 'secondary'}`} onClick={() => setActiveTab('readingroom')}><UserCheck size={16} /> Reading Room</button>
        <button className={`btn-${activeTab === 'members' ? 'primary' : 'secondary'}`} onClick={() => setActiveTab('members')}><Users size={16} /> Ext. Members</button>
      </div>

      {activeTab === 'dashboard' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '24px' }}>
          <div className="glass-panel" style={{ padding: '24px', textAlign: 'center' }}>
            <div style={{ width: '48px', height: '48px', background: 'rgba(99, 102, 241, 0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: 'var(--primary-color)' }}><Book size={24} /></div>
            <h3 style={{ fontSize: '2rem', margin: '0 0 8px 0' }}>{books.reduce((acc, b) => acc + (Number(b.totalCopies ?? 1)), 0)}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Total Books in Inventory</p>
          </div>
          <div className="glass-panel" style={{ padding: '24px', textAlign: 'center' }}>
            <div style={{ width: '48px', height: '48px', background: 'rgba(245, 158, 11, 0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: '#f59e0b' }}><ArrowRightLeft size={24} /></div>
            <h3 style={{ fontSize: '2rem', margin: '0 0 8px 0' }}>{activeIssues.length}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Books Currently Issued</p>
          </div>
          <div className="glass-panel" style={{ padding: '24px', textAlign: 'center' }}>
            <div style={{ width: '48px', height: '48px', background: 'rgba(34, 197, 94, 0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: '#22c55e' }}><UserCheck size={24} /></div>
            <h3 style={{ fontSize: '2rem', margin: '0 0 8px 0' }}>{activeReaders.length}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Active Readers in Room</p>
          </div>
          <div className="glass-panel" style={{ padding: '24px', textAlign: 'center' }}>
            <div style={{ width: '48px', height: '48px', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: '#ef4444' }}><AlertTriangle size={24} /></div>
            <h3 style={{ fontSize: '2rem', margin: '0 0 8px 0' }}>{activeIssues.filter(c => isOverdueByCalendarDay(c.dueDate)).length}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Overdue Returns</p>
          </div>
        </div>
      )}

      {activeTab === 'catalog' && (
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
            <div className="search-bar" style={{ margin: 0, width: 'min(300px, 100%)', flex: '1 1 220px' }}>
              <Search size={18} />
              <input type="text" placeholder="Search books..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
            </div>
            <button className="btn-primary" onClick={() => { setEditingBookId(null); setNewBook({ totalCopies: 1, availableCopies: 1, category: 'Textbooks (CBSE)' }); setIsBookModalOpen(true); }}><Plus size={18} /> Add Book</button>
          </div>
          <div className="glass-table-container">
            <table>
              <thead>
                <tr>
                  <th>Acc. No</th>
                  <th>Title & Author</th>
                  <th>Category</th>
                  <th>Rack</th>
                  <th>Copies (Avail/Total)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {books.filter(b => {
                  const q = searchQuery.toLowerCase().trim();
                  if (!q) return true;
                  return [b.title, b.bookId, b.author, b.category, b.isbn, b.rackNumber]
                    .some(field => (field || '').toLowerCase().includes(q));
                }).map(book => (
                  <tr key={book.id}>
                    <td>{book.bookId}</td>
                    <td><div style={{ fontWeight: 600 }}>{book.title}</div><div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{book.author} {book.publisher && `• ${book.publisher}`}</div></td>
                    <td>{book.category}</td>
                    <td>{book.rackNumber || '-'}</td>
                    <td>
                      <span style={{ color: (book.availableCopies ?? 0) > 0 ? 'var(--success)' : 'var(--danger)', fontWeight: 'bold' }}>{book.availableCopies ?? 0}</span> / {book.totalCopies ?? 0}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button className="btn-secondary" style={{ padding: '4px 10px' }} title="Edit Book" onClick={() => { setEditingBookId(book.id || null); setNewBook({ ...book }); setIsBookModalOpen(true); }}><Edit size={14} /></button>
                        <button className="btn-secondary" style={{ padding: '4px 10px', color: 'var(--danger)' }} title="Delete Book" onClick={() => handleDeleteBook(book)}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'circulation' && (
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
              <div className="search-bar" style={{ margin: 0, width: 'min(280px, 100%)' }}>
                <Search size={18} />
                <input type="text" placeholder="Search book or borrower..." value={circSearch} onChange={e => setCircSearch(e.target.value)} />
              </div>
              <select className="glass-input" style={{ width: 'auto' }} value={circFilter} onChange={e => setCircFilter(e.target.value as any)}>
                <option value="all">All Status</option>
                <option value="active">Issued / Overdue</option>
                <option value="returned">Returned</option>
              </select>
            </div>
            <button className="btn-primary" onClick={() => setIsIssueModalOpen(true)}><ArrowRightLeft size={18} /> Issue Book</button>
          </div>
          <div className="glass-table-container">
            <table>
              <thead>
                <tr>
                  <th>Book</th>
                  <th>Issued To</th>
                  <th>Issue Date</th>
                  <th>Due Date</th>
                  <th>Status & Fine</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredCirculations.map(circ => {
                  const isActiveLoan = circ.status !== 'Returned';
                  return (
                  <tr key={circ.id}>
                    <td><div style={{ fontWeight: 600 }}>{circ.bookTitle}</div><div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{circ.bookAccessionNo}</div></td>
                    <td><div style={{ fontWeight: 600 }}>{circ.memberName}</div><div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{circ.memberType}</div></td>
                    <td>{new Date(circ.issueDate).toLocaleDateString()}</td>
                    <td style={{ color: isOverdueByCalendarDay(circ.dueDate) && isActiveLoan ? 'var(--danger)' : 'inherit' }}>{new Date(circ.dueDate).toLocaleDateString()}</td>
                    <td>
                      {isActiveLoan ? (
                         isOverdueByCalendarDay(circ.dueDate) ? <span className="badge warning">Overdue (₹{calculateFine(circ.dueDate)})</span> : <span className="badge success">Issued</span>
                      ) : (
                         <span className="badge" style={{ background: 'var(--glass-border)' }}>Returned (Fine: ₹{circ.fineAmount || 0})</span>
                      )}
                    </td>
                    <td>
                      {isActiveLoan && (
                        <button className="btn-secondary" style={{ padding: '4px 12px' }} onClick={() => {
                          setReturnData({ circId: circ.id!, bookId: circ.bookId, fine: calculateFine(circ.dueDate), memberType: circ.memberType, fineMode: 'cash' });
                          setIsReturnModalOpen(true);
                        }}>Return</button>
                      )}
                    </td>
                  </tr>
                );})}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'readingroom' && (
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
            <h3 style={{ margin: 0 }}>Today's Active Readers</h3>
            <button className="btn-primary" onClick={() => setIsReadingModalOpen(true)}><UserCheck size={18} /> Check-In Reader</button>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
            {activeReaders.map(reader => (
              <div key={reader.id} style={{ padding: '16px', background: 'rgba(99, 102, 241, 0.05)', borderRadius: '12px', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                <div style={{ fontWeight: 600, fontSize: '1.1rem' }}>{reader.memberName}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '8px' }}>{reader.memberType}</div>
                <div style={{ fontSize: '0.9rem', marginBottom: '12px' }}>Seat: <strong>{reader.seatNumber}</strong></div>
                <div style={{ fontSize: '0.8rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '4px' }}><Clock size={14}/> In: {new Date(reader.inTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
                <button className="btn-secondary" style={{ width: '100%', padding: '6px', fontSize: '0.85rem' }} onClick={async () => {
                  try {
                    await checkOutReadingRoom(reader.id!);
                    toast.success('Reader checked out');
                    fetchData();
                  } catch (err) {
                    console.error('Check-out failed:', err);
                    toast.error('Failed to check out reader.');
                  }
                }}>Check-Out</button>
              </div>
            ))}
            {activeReaders.length === 0 && <div style={{ color: 'var(--text-muted)', padding: '20px 0' }}>No active readers in the room currently.</div>}
          </div>
        </div>
      )}

      {activeTab === 'members' && (
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '20px' }}>
            <button className="btn-primary" onClick={() => { setEditingMemberId(null); setNewMember({ isActive: true }); setMemberFee(500); setIsMemberModalOpen(true); }}><Plus size={18} /> Register Ext. Member</button>
          </div>
          <div className="glass-table-container">
            <table>
              <thead>
                <tr>
                  <th>Member ID</th>
                  <th>Name & Phone</th>
                  <th>Join Date</th>
                  <th>Valid Till</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map(m => {
                  const activeNow = isMemberValid(m);
                  const statusLabel = !m.isActive ? 'Inactive' : activeNow ? 'Active' : 'Expired';
                  return (
                    <tr key={m.id}>
                      <td style={{ fontWeight: 600 }}>{m.memberId}</td>
                      <td><div style={{ fontWeight: 600 }}>{m.name}</div><div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{m.phone}</div></td>
                      <td>{new Date(m.joinDate).toLocaleDateString()}</td>
                      <td>{m.validTill ? new Date(m.validTill).toLocaleDateString() : '-'}</td>
                      <td><span className={`badge ${statusLabel === 'Active' ? 'success' : statusLabel === 'Inactive' ? 'warning' : 'danger'}`}>{statusLabel}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button className="btn-secondary" style={{ padding: '4px 10px' }} title="Edit / Renew Member" onClick={() => { setEditingMemberId(m.id || null); setNewMember({ ...m, validTill: (m.validTill || '').split('T')[0] }); setMemberFee(0); setIsMemberModalOpen(true); }}><RefreshCw size={14} /></button>
                          <button className="btn-secondary" style={{ padding: '4px 10px', color: 'var(--danger)' }} title="Delete Member" onClick={() => handleDeleteMember(m)}><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODALS */}
      <Modal isOpen={isBookModalOpen} onClose={() => { setIsBookModalOpen(false); setEditingBookId(null); }} title={editingBookId ? "Edit Book" : "Add New Book"}>
        <form onSubmit={handleAddBook} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div><label>Accession No / Book ID</label><input required className="glass-input" value={newBook.bookId || ''} onChange={e => setNewBook({...newBook, bookId: e.target.value})} /></div>
            <div><label>ISBN (Optional)</label><input className="glass-input" value={newBook.isbn || ''} onChange={e => setNewBook({...newBook, isbn: e.target.value})} /></div>
          </div>
          <div><label>Title</label><input required className="glass-input" value={newBook.title || ''} onChange={e => setNewBook({...newBook, title: e.target.value})} /></div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div><label>Author</label><input required className="glass-input" value={newBook.author || ''} onChange={e => setNewBook({...newBook, author: e.target.value})} /></div>
            <div><label>Publisher</label><input className="glass-input" value={newBook.publisher || ''} onChange={e => setNewBook({...newBook, publisher: e.target.value})} /></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label>Category</label>
              <select className="glass-input" value={newBook.category} onChange={e => setNewBook({...newBook, category: e.target.value})}>
                <option>Textbooks (CBSE)</option><option>Science Fiction</option><option>History</option><option>Fiction</option><option>Reference</option><option>Literature</option><option>Magazines/Journals</option>
              </select>
            </div>
            <div><label>Rack / Shelf No</label><input className="glass-input" value={newBook.rackNumber || ''} onChange={e => setNewBook({...newBook, rackNumber: e.target.value})} /></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div><label>Total Copies</label><input type="number" required className="glass-input" min="1" value={newBook.totalCopies} onChange={e => setNewBook({...newBook, totalCopies: Math.max(1, Number(e.target.value) || 1)})} /></div>
            <div><label>Price (₹)</label><input type="number" min="0" className="glass-input" value={newBook.price || ''} onChange={e => setNewBook({...newBook, price: Math.max(0, Number(e.target.value) || 0)})} /></div>
          </div>
          <button type="submit" disabled={submitting} className="btn-primary">{submitting ? 'Saving...' : (editingBookId ? 'Update Book' : 'Add Book')}</button>
        </form>
      </Modal>

      <Modal isOpen={isMemberModalOpen} onClose={() => { setIsMemberModalOpen(false); setEditingMemberId(null); }} title={editingMemberId ? "Edit / Renew External Member" : "Register External Member"}>
        <form onSubmit={handleAddMember} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ background: 'rgba(245, 158, 11, 0.1)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(245, 158, 11, 0.3)', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
            <DollarSign size={20} color="#d97706" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '0.85rem', color: '#b45309' }}>
              {editingMemberId ? 'Any renewal fee entered below (> ₹0) will be recorded in the Master Ledger as Income.' : 'Membership fee will automatically be posted to the Master Ledger as Income.'}
            </div>
          </div>
          <div><label>Member ID</label><input required className="glass-input" value={newMember.memberId || ''} onChange={e => setNewMember({...newMember, memberId: e.target.value})} /></div>
          <div><label>Full Name</label><input required className="glass-input" value={newMember.name || ''} onChange={e => setNewMember({...newMember, name: e.target.value})} /></div>
          <div><label>Phone Number</label><input required className="glass-input" value={newMember.phone || ''} onChange={e => setNewMember({...newMember, phone: e.target.value})} /></div>
          <div><label>Address</label><textarea className="glass-input" value={newMember.address || ''} onChange={e => setNewMember({...newMember, address: e.target.value})} /></div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div><label>Valid Till</label><input type="date" required className="glass-input" value={newMember.validTill || ''} onChange={e => setNewMember({...newMember, validTill: e.target.value})} /></div>
            <div><label>{editingMemberId ? 'Renewal Fee (₹)' : 'Registration Fee (₹)'}</label><input type="number" min="0" required className="glass-input" value={memberFee} onChange={e => setMemberFee(Math.max(0, Number(e.target.value) || 0))} /></div>
          </div>
          {editingMemberId && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600 }}>
              <input type="checkbox" checked={newMember.isActive ?? true} onChange={e => setNewMember({ ...newMember, isActive: e.target.checked })} />
              Membership Active
            </label>
          )}
          <button type="submit" disabled={submitting} className="btn-primary">{submitting ? 'Saving...' : (editingMemberId ? 'Save Changes' : 'Register Member')}</button>
        </form>
      </Modal>

      <Modal isOpen={isIssueModalOpen} onClose={() => setIsIssueModalOpen(false)} title="Issue Book">
        <form onSubmit={handleIssueBook} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label>Select Book</label>
            <select required className="glass-input" value={issueData.bookId || ''} onChange={e => setIssueData({...issueData, bookId: e.target.value})}>
              <option value="">-- Select Available Book --</option>
              {books.filter(b => b.availableCopies > 0).map(b => (
                <option key={b.id} value={b.id}>{b.bookId} - {b.title} (Avail: {b.availableCopies})</option>
              ))}
            </select>
          </div>
          <div>
            <label>Member Type</label>
            <select className="glass-input" value={issueData.memberType} onChange={e => setIssueData({...issueData, memberType: e.target.value as any, memberId: ''})}>
              <option value="Internal">School Student</option>
              <option value="Staff">School Staff</option>
              <option value="External">External Member</option>
            </select>
          </div>
          <div>
            <label>Select Member</label>
            <select required className="glass-input" value={issueData.memberId || ''} onChange={e => setIssueData({...issueData, memberId: e.target.value})}>
              <option value="">-- Select --</option>
              {issueData.memberType === 'Internal' && students.map(s => <option key={s.id} value={s.id}>{`${s.firstName || ''} ${s.lastName || ''}`.trim()} ({getStudentClassLabel(s)} {s.sectionId})</option>)}
              {issueData.memberType === 'Staff' && staffList.map(s => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
              {issueData.memberType === 'External' && members.filter(isMemberValid).map(s => <option key={s.id} value={s.id}>{s.name} ({s.memberId})</option>)}
            </select>
          </div>
          <button type="submit" disabled={submitting} className="btn-primary">{submitting ? 'Issuing...' : 'Issue Book'}</button>
        </form>
      </Modal>

      <Modal isOpen={isReturnModalOpen} onClose={() => { setIsReturnModalOpen(false); setReturnData(null); }} title="Return Book">
        {returnData && (
          <form onSubmit={handleReturnBook} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ background: 'rgba(99, 102, 241, 0.1)', padding: '16px', borderRadius: '12px', textAlign: 'center' }}>
              <h2 style={{ margin: 0, color: 'var(--primary-color)' }}>Late Fine: ₹{returnData.fine}</h2>
              <p style={{ margin: '8px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                {returnData.fineMode === 'student_charge'
                  ? 'Fine will be posted as an unpaid Charge on the student’s Fee Ledger.'
                  : 'Fine will be recorded in the Ledger as Cash Income.'}
              </p>
            </div>
            <div>
              <label>Adjust Fine Amount (if waived)</label>
              <input type="number" min={0} className="glass-input" value={returnData.fine} onChange={e => setReturnData({...returnData, fine: Math.max(0, Number(e.target.value) || 0)})} />
            </div>
            {returnData.memberType === 'Internal' && returnData.fine > 0 && (
              <div>
                <label style={{ display: 'block', marginBottom: '6px' }}>Fine Collection Mode</label>
                <select className="glass-input" value={returnData.fineMode} onChange={e => setReturnData({ ...returnData, fineMode: e.target.value as 'cash' | 'student_charge' })}>
                  <option value="cash">Collected Now (Cash Income)</option>
                  <option value="student_charge">Post to Student Fee Dues (Unpaid Charge)</option>
                </select>
              </div>
            )}
            <button type="submit" disabled={submitting} className="btn-primary">{submitting ? 'Returning...' : 'Confirm Return'}</button>
          </form>
        )}
      </Modal>

      <Modal isOpen={isReadingModalOpen} onClose={() => setIsReadingModalOpen(false)} title="Reading Room Check-In">
        <form onSubmit={handleCheckIn} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label>Member Type</label>
              <select className="glass-input" value={readingData.memberType} onChange={e => setReadingData({...readingData, memberType: e.target.value as any, memberId: ''})}>
                <option value="Internal">School Student</option>
                <option value="Staff">School Staff</option>
                <option value="External">External Member</option>
              </select>
            </div>
            <div>
              <label>Seat Number</label>
              <input required className="glass-input" value={readingData.seatNumber || ''} onChange={e => setReadingData({...readingData, seatNumber: e.target.value})} placeholder="e.g. S-12 or Table 4" />
            </div>
          </div>
          <div>
            <label>Select Member</label>
            <select required className="glass-input" value={readingData.memberId || ''} onChange={e => setReadingData({...readingData, memberId: e.target.value})}>
              <option value="">-- Select --</option>
              {readingData.memberType === 'Internal' && students.map(s => <option key={s.id} value={s.id}>{`${s.firstName || ''} ${s.lastName || ''}`.trim()} ({getStudentClassLabel(s)} {s.sectionId})</option>)}
              {readingData.memberType === 'Staff' && staffList.map(s => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
              {readingData.memberType === 'External' && members.filter(isMemberValid).map(s => <option key={s.id} value={s.id}>{s.name} ({s.memberId})</option>)}
            </select>
          </div>
          <button type="submit" disabled={submitting} className="btn-primary">{submitting ? 'Checking In...' : 'Check-In'}</button>
        </form>
      </Modal>

    </motion.div>
  );
};

export default Library;
