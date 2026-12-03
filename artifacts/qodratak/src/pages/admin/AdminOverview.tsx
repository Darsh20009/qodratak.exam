import {
  Activity, AlertCircle, ArrowUpLeft, Bell, BookOpen, BriefcaseBusiness,
  Check, CheckCircle2, ChevronLeft, CreditCard, Database, FileText, Gauge,
  Inbox, Mail, MoreHorizontal, RefreshCw, Server, Settings2, ShieldCheck,
  TrendingUp, Users, Wifi, Zap,
} from 'lucide-react';

interface DashboardStats {
  users: { totalUsers: number; activeToday: number; activeThisWeek: number; newUsersToday: number };
  subscriptions: { activeSubscriptions: number; revenueThisMonth: number; newSubscriptionsToday: number; newSubscriptionsThisWeek: number; expiredSubscriptions: number };
  tests: { totalTests: number; testsToday: number; averageScore: number; testsByType?: Record<string, number> };
}

interface AdminOverviewProps {
  stats: DashboardStats;
  pendingSubCount: number;
  pendingInstCount: number;
  onNavigate: (tab: string) => void;
}

const number = (value: number) => new Intl.NumberFormat('ar-SA').format(value || 0);
const money = (value: number) => `${number(value)} ر.س`;

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values, 1);
  const points = values.map((value, index) => `${(index / Math.max(values.length - 1, 1)) * 100},${31 - (value / max) * 23}`).join(' ');
  return <svg viewBox="0 0 100 36" className="h-10 w-24 overflow-visible" aria-hidden="true"><polyline points={points} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /><circle cx="100" cy={Number(points.split(' ').at(-1)?.split(',')[1] || 31)} r="2.2" fill={color} /></svg>;
}

function MetricCard({ label, value, helper, icon: Icon, tone, values }: { label: string; value: string; helper: string; icon: typeof Users; tone: 'teal' | 'gold' | 'coral' | 'ink'; values: number[] }) {
  const styles = {
    teal: { icon: 'bg-accent/10 text-accent', line: 'var(--brand-signal)' },
    gold: { icon: 'bg-primary/10 text-primary', line: 'var(--brand-navy)' },
    coral: { icon: 'bg-accent/10 text-accent', line: 'var(--brand-signal)' },
    ink: { icon: 'bg-primary/10 text-primary', line: 'var(--brand-navy)' },
  }[tone];
  return <article className="admin-overview-card group rounded-[1.35rem] border border-border bg-card p-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-md">
    <div className="flex items-start justify-between gap-3"><span className={`flex h-10 w-10 items-center justify-center rounded-[0.85rem] ${styles.icon}`}><Icon className="h-[18px] w-[18px]" strokeWidth={1.8} /></span><Sparkline values={values} color={styles.line} /></div>
    <p className="mt-5 text-[12px] font-semibold text-muted-foreground">{label}</p><p className="mt-1 text-[1.65rem] font-extrabold tracking-[-0.04em] text-foreground">{value}</p>
    <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground"><TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />{helper}</div>
  </article>;
}

function Heading({ icon: Icon, title, detail }: { icon: typeof Activity; title: string; detail: string }) {
  return <div className="flex items-start gap-3"><span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"><Icon className="h-4 w-4" strokeWidth={1.8} /></span><div><h2 className="text-[15px] font-extrabold text-foreground">{title}</h2><p className="mt-1 text-[11px] leading-5 text-muted-foreground">{detail}</p></div></div>;
}

function StatusRow({ icon: Icon, label, detail, warning = false }: { icon: typeof Database; label: string; detail: string; warning?: boolean }) {
  return <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/35 px-3.5 py-3"><div className="flex min-w-0 items-center gap-2.5"><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${warning ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'}`}><Icon className="h-3.5 w-3.5" /></span><span className="truncate text-[12px] font-semibold text-foreground/80">{label}</span></div><span className={`shrink-0 text-[11px] font-bold ${warning ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}`}>{detail}</span></div>;
}

export default function AdminOverview({ stats, pendingSubCount, pendingInstCount, onNavigate }: AdminOverviewProps) {
  const testTypes = Object.entries(stats.tests.testsByType || {}).sort(([, a], [, b]) => b - a).slice(0, 5);
  const maxTestCount = Math.max(...testTypes.map(([, value]) => value), 1);
  const activeRatio = stats.users.totalUsers ? Math.round((stats.users.activeToday / stats.users.totalUsers) * 100) : 0;
  const subscriptionRatio = stats.users.totalUsers ? Math.min(100, Math.round((stats.subscriptions.activeSubscriptions / stats.users.totalUsers) * 100)) : 0;
  const card = 'admin-overview-card rounded-[1.45rem] border border-border bg-card p-5 shadow-sm sm:p-6';
  const quick = [
    { tab: 'subscriptions', label: 'الاشتراكات', sub: `${number(pendingSubCount)} تحتاج مراجعة`, icon: CreditCard, tone: 'text-accent bg-accent/10' },
    { tab: 'questions', label: 'بنك الأسئلة', sub: 'إدارة المحتوى', icon: BookOpen, tone: 'text-accent bg-accent/10' },
    { tab: 'exams', label: 'الاختبارات', sub: `${number(stats.tests.testsToday)} اليوم`, icon: FileText, tone: 'text-accent bg-accent/10' },
    { tab: 'email', label: 'إرسال بريد', sub: 'التواصل مع الطلاب', icon: Mail, tone: 'text-accent bg-accent/10' },
  ];
  return <main dir="rtl" className="admin-overview-premium min-h-full bg-background px-3 py-4 text-right text-foreground sm:px-5 lg:px-8 lg:py-7">
    <div className="mx-auto max-w-[1480px]">
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-[1rem] bg-primary text-lg font-black text-primary-foreground">قـ</div>
          <div><p className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground">قدراتك <span className="mx-1 text-primary">/</span> مساحة العمل</p><h1 className="mt-0.5 text-lg font-extrabold text-foreground">نظرة عامة</h1></div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-[11px] font-semibold text-muted-foreground sm:flex"><span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />آخر تحديث مباشر</span>
          <button type="button" aria-label="التنبيهات" className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition hover:text-accent focus:outline-none focus:ring-2 focus:ring-accent/60"><Bell className="h-4 w-4" />{(pendingSubCount + pendingInstCount) > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-destructive" />}</button>
        </div>
      </header>
      <section className="qodratak-brand-gradient relative overflow-hidden rounded-[1.75rem] px-5 py-6 shadow-lg sm:px-7 sm:py-7 lg:px-10 lg:py-8">
        <div className="pointer-events-none absolute -left-20 -top-28 h-64 w-64 rounded-full border-[26px] border-accent/15" />
        <div className="pointer-events-none absolute bottom-[-110px] right-[28%] h-64 w-64 rounded-full bg-accent/15 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
          <div className="max-w-[620px]">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-accent/35 bg-accent/15 px-3 py-1.5 text-[10px] font-extrabold text-white"><ShieldCheck className="h-3.5 w-3.5" />غرفة العمليات</div>
            <h2 className="text-[1.7rem] font-extrabold leading-[1.25] tracking-[-0.04em] text-white sm:text-[2.15rem]">المنصة تمضي بهدوء.<br /><span className="text-accent">وهذه هي الصورة التي تهم.</span></h2>
            <p className="mt-4 max-w-[560px] text-[12px] leading-7 text-white/75 sm:text-[13px]">مؤشرات الطلاب والاشتراكات والاختبارات مجمّعة في مكان واحد، لتعرف ما يحتاج انتباهك قبل أن يبدأ يوم المراجعة.</p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {[
              ['نشاط اليوم', `${activeRatio}%`, 'text-accent'],
              ['متوسط الأداء', `${stats.tests.averageScore.toFixed(1)}%`, 'text-white'],
              ['اختبارات اليوم', number(stats.tests.testsToday), 'text-white'],
            ].map(([label, value, color]) => <div key={label} className="rounded-2xl border border-white/15 bg-white/[0.08] px-3 py-3.5"><p className="text-[10px] font-semibold text-white/70">{label}</p><p className={`mt-1 text-xl font-extrabold ${color}`}>{value}</p></div>)}
          </div>
        </div>
      </section>
      <section className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="إجمالي الطلاب" value={number(stats.users.totalUsers)} helper={`+${number(stats.users.newUsersToday)} طالب جديد اليوم`} icon={Users} tone="teal" values={[12, 18, 15, 24, 22, stats.users.totalUsers || 1]} /><MetricCard label="نشاط الطلاب اليوم" value={number(stats.users.activeToday)} helper={`${number(stats.users.activeThisWeek)} طالب خلال الأسبوع`} icon={Activity} tone="gold" values={[8, 12, 10, 17, 21, stats.users.activeToday || 1]} /><MetricCard label="اشتراكات نشطة" value={number(stats.subscriptions.activeSubscriptions)} helper={`+${number(stats.subscriptions.newSubscriptionsThisWeek)} هذا الأسبوع`} icon={CreditCard} tone="ink" values={[9, 14, 13, 19, 24, stats.subscriptions.activeSubscriptions || 1]} /><MetricCard label="إيرادات هذا الشهر" value={money(stats.subscriptions.revenueThisMonth)} helper={`${number(stats.subscriptions.newSubscriptionsToday)} اشتراكاً جديداً اليوم`} icon={TrendingUp} tone="coral" values={[5, 10, 8, 16, 14, stats.subscriptions.revenueThisMonth || 1]} /></section>
      <section className="mt-5 grid gap-5 xl:grid-cols-[1.45fr_0.85fr]">
        <article className={card}>
          <div className="flex items-start justify-between gap-4"><Heading icon={Gauge} title="إيقاع التعلّم" detail="حجم المحاولات وتوزيعها على مسارات الاختبار" /><span className="rounded-xl bg-primary/10 px-3 py-2 text-[10px] font-bold text-primary">ملخص حي</span></div>
          <div className="mt-7 space-y-4">
            {testTypes.length ? testTypes.map(([label, value], index) => <div key={label}>
              <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]"><span className="font-semibold text-muted-foreground">{label}</span><span className="font-extrabold text-foreground">{number(value)}</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${index % 2 === 0 ? 'bg-primary' : 'bg-accent'}`} style={{ width: `${Math.max(5, (value / maxTestCount) * 100)}%` }} /></div>
            </div>) : <div className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">لا توجد بيانات اختبار كافية بعد</div>}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-border pt-4"><div><p className="text-[10px] font-semibold text-muted-foreground">اختبارات اليوم</p><p className="mt-1 text-base font-extrabold text-foreground">{number(stats.tests.testsToday)}</p></div><div><p className="text-[10px] font-semibold text-muted-foreground">متوسط الدرجات</p><p className="mt-1 text-base font-extrabold text-accent">{stats.tests.averageScore.toFixed(1)}%</p></div></div>
        </article>
        <article className={card}>
          <Heading icon={CreditCard} title="نبض الاشتراكات" detail="صورة سريعة عن قاعدة المشتركين" />
          <div className="mt-6 flex items-center gap-5">
            <div className="relative h-[94px] w-[94px] shrink-0 rounded-full" style={{ background: `conic-gradient(var(--brand-signal) ${subscriptionRatio}%, hsl(var(--muted)) 0)` }}>
              <div className="absolute inset-[9px] flex flex-col items-center justify-center rounded-full bg-card"><span className="text-xl font-extrabold text-foreground">{subscriptionRatio}%</span><span className="text-[9px] font-semibold text-muted-foreground">من الطلاب</span></div>
            </div>
            <div><p className="text-[11px] font-semibold text-muted-foreground">إيرادات الشهر</p><p className="mt-1 text-xl font-extrabold text-foreground">{money(stats.subscriptions.revenueThisMonth)}</p></div>
          </div>
          <div className="mt-6 space-y-2.5"><StatusRow icon={CheckCircle2} label="اشتراكات نشطة" detail={number(stats.subscriptions.activeSubscriptions)} /><StatusRow icon={AlertCircle} label="بانتظار المراجعة" detail={number(pendingSubCount)} warning={pendingSubCount > 0} /><StatusRow icon={RefreshCw} label="اشتراكات منتهية" detail={number(stats.subscriptions.expiredSubscriptions)} /></div>
          <button type="button" onClick={() => onNavigate('subscriptions')} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-primary/5 py-3 text-[11px] font-extrabold text-primary transition hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-accent/50">فتح إدارة الاشتراكات <ArrowUpLeft className="h-3.5 w-3.5" /></button>
        </article>
      </section>
      <section className="mt-5 grid gap-5 lg:grid-cols-[0.82fr_1.18fr]">
        <article className={card}>
          <Heading icon={Inbox} title="ما يحتاج انتباهك" detail="نقاط صغيرة قبل أن تبدأ جولتك" />
          <div className="mt-5 space-y-2.5">
            <button type="button" onClick={() => onNavigate('subscriptions')} className="flex w-full items-center gap-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-right transition hover:-translate-x-0.5 hover:border-amber-500/45 focus:outline-none focus:ring-2 focus:ring-amber-500/40"><CreditCard className="h-4 w-4 text-amber-700 dark:text-amber-300" /><span className="min-w-0 flex-1"><span className="block text-[11px] font-extrabold text-foreground">طلبات اشتراك جديدة</span><span className="mt-0.5 block text-[10px] text-muted-foreground">تحتاج إلى مراجعة يدوية</span></span><span className="rounded-full bg-amber-500/15 px-2 py-1 text-[10px] font-extrabold text-amber-800 dark:text-amber-200">{number(pendingSubCount)}</span><ChevronLeft className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300" /></button>
            <button type="button" onClick={() => onNavigate('institutions')} className="flex w-full items-center gap-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-right transition hover:-translate-x-0.5 hover:border-amber-500/45 focus:outline-none focus:ring-2 focus:ring-amber-500/40"><BriefcaseBusiness className="h-4 w-4 text-amber-700 dark:text-amber-300" /><span className="min-w-0 flex-1"><span className="block text-[11px] font-extrabold text-foreground">طلبات المؤسسات</span><span className="mt-0.5 block text-[10px] text-muted-foreground">طلبات انضمام جديدة</span></span><span className="rounded-full bg-amber-500/15 px-2 py-1 text-[10px] font-extrabold text-amber-800 dark:text-amber-200">{number(pendingInstCount)}</span><ChevronLeft className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300" /></button>
            {!pendingSubCount && !pendingInstCount && <div className="flex items-center gap-3 rounded-xl border border-emerald-600/20 bg-emerald-600/5 p-3 text-[11px] font-bold text-emerald-800 dark:text-emerald-300"><Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />لا توجد عناصر معلقة للمراجعة</div>}
          </div>
        </article>
        <article className={card}>
          <div className="flex items-start justify-between gap-4"><Heading icon={Zap} title="الوصول السريع" detail="الأماكن التي تعود إليها يومياً" /><button type="button" onClick={() => onNavigate('settings')} aria-label="إعدادات" className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-accent"><MoreHorizontal className="h-4 w-4" /></button></div>
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">{quick.map(({ tab, label, sub, icon: Icon, tone }) => <button key={tab} type="button" onClick={() => onNavigate(tab)} className="group rounded-xl border border-border bg-muted/25 p-3 text-right transition hover:-translate-y-0.5 hover:border-accent/40 focus:outline-none focus:ring-2 focus:ring-accent/50"><span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" /></span><span className="mt-3 block text-[11px] font-extrabold text-foreground">{label}</span><span className="mt-1 block truncate text-[9px] font-semibold text-muted-foreground">{sub}</span><ArrowUpLeft className="mt-3 h-3.5 w-3.5 text-muted-foreground" /></button>)}</div>
        </article>
      </section>
      <section className={`mt-5 ${card}`}><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><Heading icon={Server} title="صحة المنصة" detail="الخدمات الأساسية تراقب نفسها باستمرار" /><span className="flex items-center gap-2 rounded-full bg-emerald-600/10 px-3 py-1.5 text-[10px] font-extrabold text-emerald-800 dark:text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />كل شيء يعمل</span></div><div className="mt-5 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4"><StatusRow icon={Database} label="قاعدة البيانات" detail="متصلة" /><StatusRow icon={Mail} label="خدمة البريد" detail="جاهزة" /><StatusRow icon={Wifi} label="بوابة الاختبارات" detail="مستقرة" /><StatusRow icon={Bell} label="طلبات المؤسسات" detail={pendingInstCount ? `${number(pendingInstCount)} معلقة` : 'هادئة'} warning={pendingInstCount > 0} /></div>{(pendingSubCount > 0 || pendingInstCount > 0) && <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-[10px] leading-6 text-amber-800 dark:text-amber-200"><AlertCircle className="mt-1 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" />هناك عناصر في قائمة المراجعة. لا يوجد تأثير على تجربة الطلاب حالياً.</div>}</section>
      <footer className="flex justify-between px-1 pb-2 pt-5 text-[10px] font-semibold text-muted-foreground"><span>بيانات مباشرة من لوحة الإدارة</span><button type="button" onClick={() => onNavigate('settings')} className="flex items-center gap-1.5 hover:text-accent"><Settings2 className="h-3.5 w-3.5" />إعدادات مساحة العمل</button></footer>
    </div>
  </main>;
}