import { useState, useEffect, useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Wallet, Trophy, Gift, RefreshCw, Plus, Search, Star, UserCheck, X, Minus, CheckCircle2, Clock3 } from 'lucide-react';
import {
  getGetMonthlyLeaderboardTop3QueryKey,
  useAwardMonthlyLeaderboard,
  useGetMonthlyLeaderboardTop3,
} from '@workspace/api-client-react';

type MonthlyRewardInput = {
  userId: string;
  rank: number;
  rewardType: 'wallet' | 'subscription';
  amount?: number;
  months?: number;
};

interface Props {
  walletsData: any[];
  walletsLoading: boolean;
  refetchWallets: () => void;
  toast: (opts: any) => void;
  queryClient: any;
}

export default function AdminWalletsTab({ walletsData = [], walletsLoading, refetchWallets, toast, queryClient }: Props) {
  const [search, setSearch] = useState('');
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showRewardDialog, setShowRewardDialog] = useState(false);
  const [confirmAwards, setConfirmAwards] = useState(false);
  const currentDate = new Date();
  const [awardMonth, setAwardMonth] = useState(currentDate.getMonth() + 1);
  const [awardYear, setAwardYear] = useState(currentDate.getFullYear());
  const [addForm, setAddForm] = useState({ userId: '', username: '', amount: '', description: '' });
  const [rewards, setRewards] = useState<Record<string, { rewardType: 'wallet' | 'subscription'; amount: string; months: string }>>({});

  const [studentSearch, setStudentSearch] = useState('');
  const [studentResults, setStudentResults] = useState<any[]>([]);
  const [studentLoading, setStudentLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showDeductDialog, setShowDeductDialog] = useState(false);
  const [deductForm, setDeductForm] = useState({ userId: '', username: '', amount: '', description: '' });
  const monthlyTop3Query = useGetMonthlyLeaderboardTop3(
    { month: awardMonth, year: awardYear },
    { query: { queryKey: getGetMonthlyLeaderboardTop3QueryKey({ month: awardMonth, year: awardYear }), staleTime: 15_000 } },
  );
  const top3 = monthlyTop3Query.data;
  const winners = top3?.winners ?? [];
  const alreadyAwarded = (userId: string) => top3?.awards?.some((award) =>
    award.userId === userId && !['failed'].includes(award.status.toLowerCase()),
  ) ?? false;

  useEffect(() => {
    setRewards({});
    setConfirmAwards(false);
  }, [awardMonth, awardYear]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchStudents = (q: string) => {
    setStudentSearch(q);
    if (!q.trim()) { setStudentResults([]); setShowDropdown(false); return; }
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(async () => {
      setStudentLoading(true);
      try {
        const res = await fetch(`/api/admin/users?search=${encodeURIComponent(q)}&limit=10`, { credentials: 'include' });
        const data = await res.json();
        const users = Array.isArray(data) ? data : (data.users || []);
        setStudentResults(users);
        setShowDropdown(true);
      } catch {
        setStudentResults([]);
      } finally {
        setStudentLoading(false);
      }
    }, 300);
  };

  const selectStudent = (student: any) => {
    setSelectedStudent(student);
    setAddForm(f => ({ ...f, userId: String(student.id || student._id || ''), username: student.name || student.username || '' }));
    setStudentSearch(student.name || student.username || '');
    setShowDropdown(false);
  };

  const clearStudent = () => {
    setSelectedStudent(null);
    setStudentSearch('');
    setAddForm(f => ({ ...f, userId: '', username: '' }));
  };

  const openAddDialog = (prefill?: { userId: string; username: string }) => {
    if (prefill) {
      setAddForm(f => ({ ...f, userId: prefill.userId, username: prefill.username }));
      setStudentSearch(prefill.username);
      setSelectedStudent({ id: prefill.userId, name: prefill.username });
    } else {
      setAddForm({ userId: '', username: '', amount: '', description: '' });
      setStudentSearch('');
      setSelectedStudent(null);
    }
    setShowAddDialog(true);
  };

  const addMoneyMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch('/api/admin/wallet/add', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), credentials: 'include' });
      return res.json();
    },
    onSuccess: (d) => {
      if (d.success) {
        toast({ title: 'تم إضافة الرصيد', description: `تمت إضافة ${addForm.amount} ر.س بنجاح` });
        refetchWallets();
        setShowAddDialog(false);
        setAddForm({ userId: '', username: '', amount: '', description: '' });
        setStudentSearch('');
        setSelectedStudent(null);
      } else {
        toast({ title: 'خطأ', description: d.error, variant: 'destructive' });
      }
    },
    onError: () => toast({ title: 'فشل', variant: 'destructive' }),
  });

  const rewardTop3Mutation = useAwardMonthlyLeaderboard({
    mutation: {
      onSuccess: (result) => {
        const applied = result.results.filter((item) => item.success && !item.alreadyInProgress).length;
        const failures = result.results.filter((item) => !item.success);
        const inProgress = result.results.filter((item) => item.alreadyInProgress);
        refetchWallets();
        void monthlyTop3Query.refetch();
        void queryClient.invalidateQueries({ queryKey: getGetMonthlyLeaderboardTop3QueryKey({ month: awardMonth, year: awardYear }) });
        if (failures.length) {
          toast({
            title: 'تعذر اعتماد بعض المكافآت',
            description: `${applied} تمت، وتعذر اعتماد ${failures.length}. ${failures[0]?.error || ''}`,
            variant: 'destructive',
          });
        } else if (inProgress.length) {
          toast({ title: 'المكافآت قيد المعالجة', description: 'حدّث القائمة بعد قليل للتأكد من حالتها.' });
        } else {
          toast({ title: 'تم اعتماد المكافآت', description: `تمت معالجة ${applied} مكافأة` });
          setShowRewardDialog(false);
          setConfirmAwards(false);
        }
      },
      onError: (error) => toast({ title: 'فشل في اعتماد المكافآت', description: error.message, variant: 'destructive' }),
    },
  });

  const deductMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch('/api/admin/wallet/deduct', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), credentials: 'include' });
      return res.json();
    },
    onSuccess: (d) => {
      if (d.success) {
        toast({ title: 'تم الخصم', description: `تم خصم ${deductForm.amount} ر.س بنجاح` });
        refetchWallets();
        setShowDeductDialog(false);
        setDeductForm({ userId: '', username: '', amount: '', description: '' });
      } else {
        toast({ title: 'خطأ', description: d.error, variant: 'destructive' });
      }
    },
    onError: () => toast({ title: 'فشل', variant: 'destructive' }),
  });

  const filtered = (walletsData || []).filter((w: any) =>
    !search || w.username?.includes(search) || w.userId?.includes(search)
  );

  const rewardPayload = (): { month: number; year: number; awards: MonthlyRewardInput[] } => {
    const awards: MonthlyRewardInput[] = [];
    winners.forEach((winner, index) => {
      if (alreadyAwarded(winner.userId)) return;
      const setting = rewards[winner.userId];
      if (!setting) return;
      if (setting.rewardType === 'wallet') {
        const amount = Number(setting.amount);
        if (Number.isFinite(amount) && amount > 0) awards.push({ userId: winner.userId, rank: index + 1, rewardType: 'wallet', amount });
        return;
      }
      const months = Number(setting.months);
      if (Number.isInteger(months) && months > 0) awards.push({ userId: winner.userId, rank: index + 1, rewardType: 'subscription', months });
    });
    return { month: awardMonth, year: awardYear, awards };
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-white text-xl font-bold flex items-center gap-2">
            <Wallet className="w-5 h-5 text-yellow-400" /> المحافظ والمكافآت
          </h2>
          <p className="text-slate-400 text-sm mt-1">إدارة محافظ الطلاب وتوزيع المكافآت الشهرية</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button size="sm" variant="outline" className="border-slate-700 text-slate-300 hover:bg-slate-800 gap-1" onClick={() => { refetchWallets(); void monthlyTop3Query.refetch(); }}>
            <RefreshCw className="w-3.5 h-3.5" /> تحديث
          </Button>
          <Button size="sm" className="bg-yellow-600 hover:bg-yellow-700 gap-1" onClick={() => openAddDialog()}>
            <Plus className="w-3.5 h-3.5" /> إضافة رصيد
          </Button>
          <Button size="sm" className="bg-red-700 hover:bg-red-800 gap-1" onClick={() => { setDeductForm({ userId: '', username: '', amount: '', description: '' }); setShowDeductDialog(true); }}>
            <Minus className="w-3.5 h-3.5" /> خصم رصيد
          </Button>
          <Button size="sm" className="bg-amber-600 hover:bg-amber-700 gap-1" onClick={() => { setConfirmAwards(false); setShowRewardDialog(true); }}>
            <Trophy className="w-3.5 h-3.5" /> مكافأة المتصدرين
          </Button>
        </div>
      </div>

      {/* Verified monthly results and award review */}
      <Card className="rounded-2xl border border-[#dfe4df] bg-[var(--admin-panel)] p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="mb-1 text-xs font-bold tracking-wide text-[#75807a]">ترتيب موثق من نشاط المنصة</p>
            <h3 className="flex items-center gap-2 text-lg font-bold text-[#173834]">
              <Star className="h-4 w-4 text-[#a77b35]" /> أفضل ثلاثة حسب متوسط الدرجات
            </h3>
            <p className="mt-1 text-sm text-[#75807a]">{top3?.monthLabel || 'الترتيب الشهري'} · {top3?.totalEligibleStudents ?? '—'} طالب مؤهل</p>
            <p className="mt-1 text-xs font-semibold text-[#8a6a30]">
              {top3?.isClosed ? 'أُغلق الشهر ويمكن اعتماد الجوائز بعد مراجعتها.' : 'الترتيب مؤقت حتى نهاية الشهر؛ اعتماد الجوائز غير متاح بعد.'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:w-auto">
            <label className="space-y-1 text-xs font-semibold text-[#75807a]">
              <span>الشهر</span>
              <select aria-label="شهر الترتيب" value={awardMonth} onChange={(event) => setAwardMonth(Number(event.target.value))} className="h-10 w-full rounded-lg border border-[#dfe4df] bg-[var(--admin-panel-muted)] px-3 text-sm text-[#173834]">
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>{new Date(2025, index, 1).toLocaleDateString('ar-SA', { month: 'long' })}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#75807a]">
              <span>السنة</span>
              <Input aria-label="سنة الترتيب" type="number" min="2020" max={currentDate.getFullYear()} value={awardYear} onChange={(event) => setAwardYear(Number(event.target.value))} className="h-10 border-[#dfe4df] bg-[var(--admin-panel-muted)] text-[#173834]" />
            </label>
          </div>
        </div>

        {monthlyTop3Query.isLoading ? (
          <div className="mt-5 space-y-3" aria-label="جاري تحميل المتصدرين">
            {[0, 1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-xl bg-[#edf1ec]" />)}
          </div>
        ) : monthlyTop3Query.isError ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ead6cf] bg-[#fff8f6] p-4 text-sm text-[#8a4938]">
            <span>تعذر تحميل بيانات الترتيب الشهري.</span>
            <Button size="sm" variant="outline" onClick={() => void monthlyTop3Query.refetch()}>إعادة المحاولة</Button>
          </div>
        ) : winners.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-[#cdd9d1] px-4 py-8 text-center text-sm text-[#75807a]">لا توجد نتائج مؤهلة لهذا الشهر.</div>
        ) : (
          <div className="mt-5 grid gap-3 lg:grid-cols-3">
            {winners.slice(0, 3).map((entry, index) => {
              const awarded = alreadyAwarded(entry.userId);
              return (
                <article key={entry.userId} className="min-w-0 rounded-xl border border-[#dfe4df] bg-[var(--admin-panel-muted)] p-4" data-testid={`monthly-winner-${index + 1}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#e8eeea] font-black text-[#52635a]">{index + 1}</span>
                      <div className="min-w-0">
                        <p className="break-words font-bold text-[#173834]">{entry.username}</p>
                        <p className="break-all font-mono text-[10px] text-[#89948d]" dir="ltr">{entry.userId}</p>
                      </div>
                    </div>
                    {awarded && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e7f2eb] px-2 py-1 text-[10px] font-bold text-[#287666]"><CheckCircle2 className="h-3 w-3" /> مكافأة مسجلة</span>}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-[#e9f2ee] p-2.5">
                      <p className="text-[10px] font-semibold text-[#75807a]">متوسط الدرجات</p>
                      <p className="mt-0.5 text-xl font-black tabular-nums text-[#287666]" dir="ltr">{Number(entry.averageScore).toFixed(1)}%</p>
                    </div>
                    <div className="rounded-lg bg-[#edf1ec] p-2.5">
                      <p className="text-[10px] font-semibold text-[#75807a]">الاختبارات</p>
                      <p className="mt-0.5 text-xl font-black tabular-nums text-[#173834]">{entry.testCount}</p>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-[#75807a]">رصيد المحفظة: {Number(entry.walletBalance || 0).toFixed(2)} ر.س</p>
                  <div className="mt-3 border-t border-[#dfe4df] pt-3">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#52635a]"><Clock3 className="h-3.5 w-3.5" /> أحدث النتائج</p>
                    {entry.recentResults?.length ? entry.recentResults.slice(0, 2).map((result, resultIndex) => (
                      <div key={`${result.testName}-${result.completedAt}-${resultIndex}`} className="flex min-w-0 items-start justify-between gap-2 py-1.5 text-xs">
                        <span className="min-w-0 break-words text-[#52635a]">{result.testName}<span className="mt-0.5 block text-[10px] text-[#89948d]">{result.completedAt ? new Date(result.completedAt).toLocaleDateString('ar-SA', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</span></span>
                        <span className="shrink-0 font-bold tabular-nums text-[#287666]" dir="ltr">{Number(result.percentage).toFixed(1)}%</span>
                      </div>
                    )) : <p className="text-xs text-[#89948d]">لا توجد نتائج حديثة.</p>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Card>

      {/* Search */}
      <div className="relative">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <Input
          placeholder="بحث بالاسم أو المعرف..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 pr-9"
        />
      </div>

      {/* Wallets list */}
      {walletsLoading ? (
        <div className="text-center py-16 text-slate-400">جارٍ التحميل...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <Wallet className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>لا توجد محافظ</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((w: any, idx: number) => (
            <Card key={w._id || idx} className="bg-slate-800/50 border-slate-700 rounded-xl px-4 py-3 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-yellow-500/20 flex items-center justify-center text-yellow-400 font-bold">
                {w.username?.[0]?.toUpperCase() || '؟'}
              </div>
              <div className="flex-1">
                <p className="text-white font-medium">{w.username || 'مستخدم'}</p>
                <p className="text-slate-500 text-xs">ID: {w.userId}</p>
              </div>
              <div className="text-left">
                <p className="text-emerald-400 font-bold">{(w.balance || 0).toFixed(2)} ر.س</p>
                <p className="text-slate-500 text-xs">الكل: {(w.totalEarned || 0).toFixed(2)} ر.س</p>
              </div>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-yellow-600/40 text-yellow-400 hover:bg-yellow-600/10 gap-1"
                  onClick={() => openAddDialog({ userId: w.userId, username: w.username || '' })}
                >
                  <Plus className="w-3 h-3" /> إضافة
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-red-700/40 text-red-400 hover:bg-red-700/10 gap-1"
                  onClick={() => { setDeductForm({ userId: w.userId, username: w.username || '', amount: '', description: '' }); setShowDeductDialog(true); }}
                >
                  <Minus className="w-3 h-3" /> خصم
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add Money Dialog */}
      <Dialog open={showAddDialog} onOpenChange={(open) => { setShowAddDialog(open); if (!open) { clearStudent(); setAddForm({ userId: '', username: '', amount: '', description: '' }); } }}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Gift className="w-5 h-5 text-yellow-400" /> إضافة رصيد للمحفظة
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">

            {/* Student selector */}
            <div>
              <p className="text-slate-400 text-xs mb-1">اختر الطالب *</p>
              {selectedStudent ? (
                <div className="flex items-center gap-2 bg-slate-800 border border-yellow-600/40 rounded-md px-3 py-2">
                  <UserCheck className="w-4 h-4 text-yellow-400 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium truncate">{selectedStudent.name || selectedStudent.username}</p>
                    <p className="text-slate-500 text-xs">ID: {selectedStudent.id || selectedStudent._id}</p>
                  </div>
                  <button onClick={clearStudent} className="text-slate-500 hover:text-red-400 flex-shrink-0">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="relative" ref={dropdownRef}>
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                  <Input
                    value={studentSearch}
                    onChange={e => searchStudents(e.target.value)}
                    onFocus={() => { if (studentResults.length > 0) setShowDropdown(true); }}
                    className="bg-slate-800 border-slate-700 text-white pr-9"
                    placeholder="ابحث بالاسم أو البريد..."
                  />
                  {showDropdown && (
                    <div className="absolute z-50 top-full right-0 left-0 mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                      {studentLoading ? (
                        <div className="text-slate-400 text-sm text-center py-3">جارٍ البحث...</div>
                      ) : studentResults.length === 0 ? (
                        <div className="text-slate-400 text-sm text-center py-3">لا توجد نتائج</div>
                      ) : studentResults.map((s: any) => (
                        <button
                          key={s.id || s._id}
                          className="w-full text-right px-3 py-2.5 hover:bg-slate-700 flex items-center gap-2 transition-colors"
                          onClick={() => selectStudent(s)}
                        >
                          <div className="w-7 h-7 rounded-full bg-yellow-500/20 flex items-center justify-center text-yellow-400 text-xs font-bold flex-shrink-0">
                            {(s.name || s.username || '؟')[0]}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-white text-sm truncate">{s.name || s.username}</p>
                            <p className="text-slate-500 text-xs truncate">{s.email} · ID: {s.id}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <p className="text-slate-400 text-xs mb-1">المبلغ (ر.س) *</p>
              <Input type="number" value={addForm.amount} onChange={e => setAddForm(f => ({ ...f, amount: e.target.value }))} className="bg-slate-800 border-slate-700 text-white" placeholder="0.00" min="0.01" step="0.01" />
            </div>
            <div>
              <p className="text-slate-400 text-xs mb-1">سبب الإضافة</p>
              <Input value={addForm.description} onChange={e => setAddForm(f => ({ ...f, description: e.target.value }))} className="bg-slate-800 border-slate-700 text-white" placeholder="مثال: مكافأة المركز الأول" />
            </div>
            <div className="flex gap-2 pt-1">
              <Button
                className="flex-1 bg-yellow-600 hover:bg-yellow-700"
                disabled={addMoneyMutation.isPending || !addForm.userId || !addForm.amount}
                onClick={() => addMoneyMutation.mutate({ userId: addForm.userId, username: addForm.username, amount: parseFloat(addForm.amount), description: addForm.description || 'إضافة رصيد من الإدارة' })}
              >
                {addMoneyMutation.isPending ? 'جارٍ الإضافة...' : 'إضافة الرصيد'}
              </Button>
              <Button variant="outline" className="border-slate-700 text-slate-300 hover:bg-slate-800" onClick={() => setShowAddDialog(false)}>إلغاء</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Deduct Money Dialog */}
      <Dialog open={showDeductDialog} onOpenChange={(open) => { setShowDeductDialog(open); if (!open) setDeductForm({ userId: '', username: '', amount: '', description: '' }); }}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Minus className="w-5 h-5 text-red-400" /> خصم رصيد من المحفظة
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <p className="text-slate-400 text-xs mb-1">معرف الطالب *</p>
              <Input value={deductForm.userId} onChange={e => setDeductForm(f => ({ ...f, userId: e.target.value }))} className="bg-slate-800 border-slate-700 text-white font-mono text-sm" placeholder="userId" dir="ltr" />
            </div>
            {deductForm.username && (
              <div className="bg-slate-800 border border-red-600/30 rounded-lg px-3 py-2 text-sm text-white">
                الطالب: <span className="font-bold text-red-300">{deductForm.username}</span>
              </div>
            )}
            <div>
              <p className="text-slate-400 text-xs mb-1">المبلغ (ر.س) *</p>
              <Input type="number" value={deductForm.amount} onChange={e => setDeductForm(f => ({ ...f, amount: e.target.value }))} className="bg-slate-800 border-slate-700 text-white" placeholder="0.00" min="0.01" step="0.01" />
            </div>
            <div>
              <p className="text-slate-400 text-xs mb-1">سبب الخصم</p>
              <Input value={deductForm.description} onChange={e => setDeductForm(f => ({ ...f, description: e.target.value }))} className="bg-slate-800 border-slate-700 text-white" placeholder="مثال: استرداد رسوم" />
            </div>
            <div className="flex gap-2 pt-1">
              <Button
                className="flex-1 bg-red-700 hover:bg-red-800"
                disabled={deductMutation.isPending || !deductForm.userId || !deductForm.amount}
                onClick={() => deductMutation.mutate({ userId: deductForm.userId, amount: parseFloat(deductForm.amount), description: deductForm.description || 'خصم من الإدارة' })}
              >
                {deductMutation.isPending ? 'جارٍ الخصم...' : 'تأكيد الخصم'}
              </Button>
              <Button variant="outline" className="border-slate-700 text-slate-300 hover:bg-slate-800" onClick={() => setShowDeductDialog(false)}>إلغاء</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reward Top 3 Dialog */}
      <Dialog open={showRewardDialog} onOpenChange={(open) => { setShowRewardDialog(open); if (!open) setConfirmAwards(false); }}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" /> توزيع مكافآت المتصدرين الشهريين
            </DialogTitle>
          </DialogHeader>
          {!confirmAwards ? (
            <div className="max-h-[65dvh] space-y-3 overflow-y-auto pt-2">
              <div className="rounded-xl border border-slate-700 bg-slate-800/70 p-3 text-sm leading-6 text-slate-300">
                الفترة المحددة: <span className="font-bold text-white">{top3?.monthLabel || `${awardMonth}/${awardYear}`}</span>.
                اختر مكافأة كل فائز. سيتم إرسال الاختيارات الصالحة فقط بعد مراجعتها.
              </div>
              {winners.slice(0, 3).map((entry, index) => {
                const setting = rewards[entry.userId] ?? { rewardType: 'wallet' as const, amount: '', months: '1' };
                const awarded = alreadyAwarded(entry.userId);
                return (
                  <section key={entry.userId} className="rounded-xl border border-slate-700 bg-slate-800 p-3">
                    <div className="mb-3 flex min-w-0 items-center gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-700 text-sm font-black text-amber-300">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-bold text-white">{entry.username}</p>
                        <p className="text-xs text-slate-400">{Number(entry.averageScore).toFixed(1)}% · {entry.testCount} اختبار</p>
                      </div>
                      {awarded && <span className="text-xs font-bold text-emerald-300">تمت المكافأة</span>}
                    </div>
                    {awarded ? (
                      <p className="rounded-lg bg-slate-700/60 px-3 py-2 text-xs text-slate-300">تم تسجيل مكافأة لهذا الطالب في هذه الفترة.</p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-[1fr_1fr]">
                        <label className="space-y-1 text-xs text-slate-400">
                          <span>نوع المكافأة</span>
                          <select value={setting.rewardType} onChange={(event) => setRewards((current) => ({ ...current, [entry.userId]: { ...setting, rewardType: event.target.value as 'wallet' | 'subscription' } }))} className="h-10 w-full rounded-md border border-slate-600 bg-slate-700 px-3 text-sm text-white">
                            <option value="wallet">رصيد للمحفظة</option>
                            <option value="subscription">أشهر مجانية</option>
                          </select>
                        </label>
                        {setting.rewardType === 'wallet' ? (
                          <label className="space-y-1 text-xs text-slate-400">
                            <span>المبلغ (ر.س)</span>
                            <Input type="number" min="0.01" max="10000" step="0.01" placeholder="0.00" value={setting.amount} onChange={(event) => setRewards((current) => ({ ...current, [entry.userId]: { ...setting, amount: event.target.value } }))} className="h-10 border-slate-600 bg-slate-700 text-white" />
                          </label>
                        ) : (
                          <label className="space-y-1 text-xs text-slate-400">
                            <span>عدد الأشهر المجانية</span>
                            <Input type="number" min="1" max="12" step="1" value={setting.months} onChange={(event) => setRewards((current) => ({ ...current, [entry.userId]: { ...setting, months: event.target.value } }))} className="h-10 border-slate-600 bg-slate-700 text-white" />
                          </label>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
              {winners.length === 0 && <p className="rounded-xl bg-slate-800 p-4 text-sm text-slate-300">لا يوجد فائزون مؤهلون لمراجعة مكافآتهم.</p>}
              <div className="flex gap-2 pt-1">
                <Button className="flex-1 bg-amber-600 hover:bg-amber-700" disabled={!top3?.isClosed || rewardPayload().awards.length === 0} onClick={() => setConfirmAwards(true)}>
                  مراجعة الاختيارات ({rewardPayload().awards.length})
                </Button>
                <Button variant="outline" className="border-slate-700 text-slate-300 hover:bg-slate-800" onClick={() => setShowRewardDialog(false)}>إلغاء</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                <p className="font-bold text-amber-200">تأكيد نهائي قبل الإرسال</p>
                <p className="mt-1 text-sm leading-6 text-slate-300">ستُرسل هذه المكافآت للفترة {top3?.monthLabel || `${awardMonth}/${awardYear}`}، ولا يمكن التراجع عنها من هذه الشاشة.</p>
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {rewardPayload().awards.map((award) => {
                  const winner = winners.find((item) => item.userId === award.userId);
                  return (
                    <div key={award.userId} className="flex items-center justify-between gap-3 rounded-lg bg-slate-800 p-3 text-sm">
                      <span className="min-w-0 break-words font-semibold text-white">{winner?.username} · المركز {award.rank}</span>
                      <span className="shrink-0 text-amber-200">{award.rewardType === 'wallet' ? `${award.amount} ر.س` : `${award.months} ${award.months === 1 ? 'شهر مجاني' : 'أشهر مجانية'}`}</span>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Button className="flex-1 bg-amber-600 hover:bg-amber-700" disabled={rewardTop3Mutation.isPending} onClick={() => rewardTop3Mutation.mutate({ data: rewardPayload() })}>
                  {rewardTop3Mutation.isPending ? 'جارٍ الاعتماد...' : 'تأكيد وإرسال المكافآت'}
                </Button>
                <Button variant="outline" className="border-slate-700 text-slate-300 hover:bg-slate-800" onClick={() => setConfirmAwards(false)}>عودة للتعديل</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
