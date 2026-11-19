import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useUser } from "@/hooks/use-user";
import { useUpdateGuardian, useChangePassword } from "@/hooks/use-student";
import { useSubscription } from "@/hooks/useSubscription";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Shield, KeyRound, Phone, Crown, CheckCircle2, User, LogOut, Camera, Loader2, ChevronDown, Wallet } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import InstitutionMembershipCard from "@/components/institution/InstitutionMembershipCard";
import PlatformReviewCard from "@/components/student/PlatformReviewCard";
import { Label } from "@/components/ui/label";
import SubscriptionRenewalDialog from "@/components/SubscriptionRenewalDialog";
import PaymentHistory from "@/components/student/PaymentHistory";

export default function AccountPage() {
  const { user, logout } = useUser();
  const updateGuardian = useUpdateGuardian();
  const changePassword = useChangePassword();
  const {
    subscription: accountSubscription,
    isLoading: subscriptionLoading,
    error: subscriptionError,
    refetchSubscription,
  } = useSubscription();
  const { toast } = useToast();
  const { data: accountReferences } = useQuery<{
    guardianPhone: string | null;
    schoolReferenceNumber: string | null;
  }>({
    queryKey: ["/api/user/guardian"],
    queryFn: async () => {
      const response = await fetch("/api/user/guardian", { credentials: "include" });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "تعذر تحميل بيانات الحساب");
      return data;
    },
  });

  const [guardianPhone, setGuardianPhone] = useState(user?.guardianPhone || "");
  const [schoolReferenceNumber, setSchoolReferenceNumber] = useState("");
  const [notifyOnTest, setNotifyOnTest] = useState(user?.notifyOnTestCompletion || false);
  const [isGuardianDialogOpen, setIsGuardianDialogOpen] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);
  const [subscriptionDialogOpen, setSubscriptionDialogOpen] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState((user as any)?.profilePicture || (user as any)?.avatarUrl || "");
  const accountSubscriptionState = accountSubscription?.isTrialActive
    ? "trial"
    : accountSubscription?.hasActiveSubscription
      ? "active"
      : accountSubscription?.isExpired
        ? "expired"
        : "free";
  const accountSubscriptionLabel =
    subscriptionError
      ? "تعذر تحميل الاشتراك"
      : subscriptionLoading || !accountSubscription
      ? "جارٍ تحميل الاشتراك"
      : accountSubscriptionState === "active"
      ? "نشط"
      : accountSubscriptionState === "trial"
        ? "تجربة مجانية"
        : accountSubscriptionState === "expired"
          ? "انتهت التجربة"
          : "مجاني";
  const subscriptionEndDate = accountSubscription?.isTrialActive && accountSubscription.trialEndDate
    ? new Date(accountSubscription.trialEndDate)
    : accountSubscription?.subscriptionEndDate
    ? new Date(accountSubscription.subscriptionEndDate)
    : null;
  const formattedSubscriptionEndDate =
    subscriptionEndDate && Number.isFinite(subscriptionEndDate.getTime())
      ? subscriptionEndDate.toLocaleDateString("ar-SA", { dateStyle: "medium" })
      : null;

  useEffect(() => {
    if (!accountReferences) return;
    setGuardianPhone(accountReferences.guardianPhone || "");
    setSchoolReferenceNumber(accountReferences.schoolReferenceNumber || "");
  }, [accountReferences]);

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: "ملف غير صالح", description: "اختر صورة فقط.", variant: "destructive" });
      return;
    }
    setAvatarUploading(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file);
      const response = await fetch("/api/user/upload-avatar", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "تعذر رفع الصورة");
      setAvatarUrl(data.avatarUrl);
      toast({ title: "تم تحديث صورتك" });
    } catch (error) {
      toast({
        title: "تعذر رفع الصورة",
        description: error instanceof Error ? error.message : "حاول مرة أخرى.",
        variant: "destructive",
      });
    } finally {
      setAvatarUploading(false);
      event.target.value = "";
    }
  };

  const handleGuardianSubmit = () => {
    updateGuardian.mutate(
      { guardianPhone, schoolReferenceNumber, notifyOnTestCompletion: notifyOnTest },
      { onSuccess: () => setIsGuardianDialogOpen(false) }
    );
  };

  const handlePasswordSubmit = () => {
    if (newPassword !== confirmPassword) {
      toast({
        title: "خطأ",
        description: "كلمات المرور غير متطابقة",
        variant: "destructive"
      });
      return;
    }
    changePassword.mutate(
      { currentPassword, newPassword },
      { onSuccess: () => {
          setIsPasswordDialogOpen(false);
          setCurrentPassword("");
          setNewPassword("");
          setConfirmPassword("");
        }
      }
    );
  };

  if (!user) return null;

  return (
    <div className="mx-auto max-w-4xl p-5 md:p-8 animate-fade-in space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-black text-[#0D1B2A] dark:text-white mb-2">حسابي</h1>
          <p className="text-sm text-muted-foreground">إدارة بياناتك الشخصية واشتراكك وإعدادات الأمان.</p>
        </div>
        <Link
          href="/wallet"
          data-testid="link-account-wallet"
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-primary/20 bg-primary/5 px-4 text-sm font-black text-primary transition-colors hover:bg-primary/10 sm:self-auto"
        >
          <Wallet className="h-4 w-4" aria-hidden="true" />
          محفظة قدراتك
        </Link>
      </header>

      {user.role === "student" && <InstitutionMembershipCard />}
      {user.role === "student" && <PlatformReviewCard studentId={user.id} />}
      {user.role === "student" && <PaymentHistory studentId={String(user.id ?? user._id ?? "")} />}

      <details data-testid="account-profile-details" className="group rounded-2xl border border-border bg-card shadow-sm">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 p-5 font-black text-foreground [&::-webkit-details-marker]:hidden">
          <User className="h-5 w-5 text-primary" aria-hidden="true" />
          <span className="flex-1">معلومات الحساب</span>
          <span className="text-sm font-bold text-muted-foreground">{user.name || user.email}</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <section className="flex flex-col items-center gap-6 border-t border-border bg-white p-6 dark:bg-card md:flex-row">
        <div className="relative">
          <div className="h-24 w-24 overflow-hidden rounded-full bg-muted border-4 border-white dark:border-card shadow-md flex items-center justify-center font-black text-3xl text-[#0D1B2A] dark:text-white">
            {avatarUrl
              ? <img src={avatarUrl} alt="الصورة الشخصية" className="h-full w-full object-cover" />
              : user.name?.charAt(0) || "ط"}
          </div>
          <label htmlFor="account-avatar-upload" className="absolute -bottom-1 -left-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#0D1B2A] text-white shadow-md" aria-label="تغيير الصورة">
            {avatarUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          </label>
          <input id="account-avatar-upload" type="file" accept="image/*" className="hidden" disabled={avatarUploading} onChange={handleAvatarUpload} />
        </div>
        <div className="text-center md:text-right flex-1">
          <h2 className="text-2xl font-black text-foreground">{user.name || "طالب"}</h2>
          <p className="text-sm font-bold text-muted-foreground mt-1">{user.email}</p>
        </div>
        <div className="flex w-full flex-col gap-2 md:w-auto">
          <label htmlFor="account-avatar-upload" className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent">
            تغيير الصورة
          </label>
          <Button variant="outline" className="w-full rounded-xl text-red-500 hover:text-red-600 hover:bg-red-50 border-red-200" onClick={() => logout()}>
            <LogOut className="ml-2 h-4 w-4" /> تسجيل الخروج
          </Button>
        </div>
        </section>
      </details>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Subscription & Guardian */}
        <div className="space-y-6">
          <section data-testid="account-subscription-details" className="rounded-2xl border border-border bg-white p-6 shadow-sm dark:bg-card">
            <div className="flex items-center gap-3 mb-6">
              <Crown className="h-6 w-6 text-amber-500" />
              <h2 className="text-lg font-black text-foreground">الاشتراك</h2>
            </div>
            <div className="rounded-xl bg-[#F7F8FA] dark:bg-slate-900 p-4 border border-border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-muted-foreground">الخطة الحالية</span>
                  <span className={`text-sm font-black px-2 py-0.5 rounded ${
                    accountSubscriptionState === "trial"
                      ? "text-emerald-700 bg-emerald-50"
                      : accountSubscriptionState === "expired"
                        ? "text-amber-700 bg-amber-50"
                        : "text-emerald-700 bg-emerald-50"
                  }`}>
                    {accountSubscriptionLabel}
                 </span>
              </div>
                <p className="text-xl font-black text-foreground">
                  {subscriptionError
                    ? "أعيدي المحاولة لتحميل الحالة"
                    : subscriptionLoading || !accountSubscription
                    ? "جارٍ تحميل التفاصيل"
                    : accountSubscriptionState === "trial"
                    ? "التجربة المجانية · 3 أيام"
                    : accountSubscriptionState === "active"
                      ? accountSubscription.subscriptionType
                      : accountSubscriptionState === "expired"
                        ? "انتهت التجربة المجانية"
                        : "الحساب المجاني"}
                </p>
                {formattedSubscriptionEndDate && (accountSubscriptionState === "trial" || accountSubscriptionState === "active") && (
                  <p className="mt-2 text-xs font-bold text-muted-foreground">
                    {accountSubscriptionState === "trial" ? "تنتهي التجربة في" : "ينتهي الاشتراك في"} {formattedSubscriptionEndDate}
                  </p>
                )}
                {accountSubscriptionState === "trial" && accountSubscription?.daysRemaining !== undefined && (
                  <p className="mt-1 text-xs font-bold text-muted-foreground">
                    متبقي {accountSubscription.daysRemaining} يوم
                  </p>
                )}
                {subscriptionError && (
                  <button
                    type="button"
                    onClick={() => refetchSubscription()}
                    className="mt-3 text-xs font-bold text-primary underline underline-offset-4"
                  >
                    إعادة المحاولة
                  </button>
                )}
            </div>
            <Button onClick={() => setSubscriptionDialogOpen(true)} className="w-full mt-4 rounded-xl font-black bg-[#0D1B2A] text-white hover:bg-[#0D1B2A]/90">
              عرض اشتراكي والاشتراك بـ 39 ريال
            </Button>
          </section>

          <section className="rounded-2xl border border-border bg-white dark:bg-card p-6 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <Phone className="h-6 w-6 text-[#398B79]" />
                <h2 className="text-lg font-black text-foreground">ولي الأمر والمرجع المدرسي</h2>
              </div>
              <Dialog open={isGuardianDialogOpen} onOpenChange={setIsGuardianDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="rounded-lg h-8 text-xs font-bold">تعديل</Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md rounded-2xl" dir="rtl">
                  <DialogHeader>
                    <DialogTitle className="font-black text-xl">بيانات ولي الأمر والمدرسة</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label className="text-sm font-bold text-foreground">رقم الجوال (واتساب)</Label>
                      <Input 
                        value={guardianPhone} 
                        onChange={(e) => setGuardianPhone(e.target.value)} 
                        className="rounded-xl text-left" 
                        dir="ltr"
                        placeholder="05XXXXXXXX"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="school-reference-number" className="text-sm font-bold text-foreground">
                        الرقم المرجعي لدى المدرسة أو المؤسسة
                      </Label>
                      <Input
                        id="school-reference-number"
                        value={schoolReferenceNumber}
                        onChange={(e) => setSchoolReferenceNumber(e.target.value.slice(0, 80))}
                        className="rounded-xl"
                        placeholder="أدخله إذا زودتك به المدرسة"
                        maxLength={80}
                      />
                      <p className="text-xs leading-5 text-muted-foreground">
                        يظهر أيضًا رقم المؤسسة المرتبط بحسابك إذا كنت منضمًا إلى مؤسسة.
                      </p>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/50">
                      <Label className="text-sm font-bold text-foreground cursor-pointer">
                        إرسال تقرير بعد كل اختبار
                      </Label>
                      <Switch checked={notifyOnTest} onCheckedChange={setNotifyOnTest} />
                    </div>
                    <Button 
                      onClick={handleGuardianSubmit} 
                      disabled={updateGuardian.isPending} 
                      className="w-full rounded-xl font-black bg-[#0D1B2A] text-white hover:bg-[#0D1B2A]/90"
                    >
                      حفظ التغييرات
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
            <div className="space-y-3">
              {(accountReferences?.guardianPhone ?? user.guardianPhone) ? (
                <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span dir="ltr">{accountReferences?.guardianPhone ?? user.guardianPhone}</span>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">لم يتم إضافة رقم ولي الأمر بعد.</p>
              )}
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                <p className="text-xs font-bold text-muted-foreground">الرقم المرجعي المدرسي</p>
                <p className="mt-1 break-all text-sm font-black text-foreground">
                  {accountReferences?.schoolReferenceNumber || "لم يُضف بعد"}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Security */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-white dark:bg-card p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <Shield className="h-6 w-6 text-blue-500" />
              <h2 className="text-lg font-black text-foreground">الأمان</h2>
            </div>
            
            <div className="space-y-4">
              <Dialog open={isPasswordDialogOpen} onOpenChange={setIsPasswordDialogOpen}>
                <DialogTrigger asChild>
                  <div className="flex items-center justify-between p-4 rounded-xl border border-border hover:border-[#0D1B2A]/30 cursor-pointer transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
                        <KeyRound className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground">كلمة المرور</p>
                        <p className="text-xs text-muted-foreground mt-0.5">تغيير كلمة المرور الخاصة بك</p>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" className="h-8 text-xs font-bold px-2">تغيير</Button>
                  </div>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md rounded-2xl" dir="rtl">
                  <DialogHeader>
                    <DialogTitle className="font-black text-xl">تغيير كلمة المرور</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label className="text-sm font-bold text-foreground">كلمة المرور الحالية</Label>
                      <Input 
                        type="password"
                        value={currentPassword} 
                        onChange={(e) => setCurrentPassword(e.target.value)} 
                        className="rounded-xl text-left" 
                        dir="ltr"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-bold text-foreground">كلمة المرور الجديدة</Label>
                      <Input 
                        type="password"
                        value={newPassword} 
                        onChange={(e) => setNewPassword(e.target.value)} 
                        className="rounded-xl text-left" 
                        dir="ltr"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-bold text-foreground">تأكيد كلمة المرور الجديدة</Label>
                      <Input 
                        type="password"
                        value={confirmPassword} 
                        onChange={(e) => setConfirmPassword(e.target.value)} 
                        className="rounded-xl text-left" 
                        dir="ltr"
                      />
                    </div>
                    <Button 
                      onClick={handlePasswordSubmit} 
                      disabled={changePassword.isPending || !currentPassword || !newPassword || !confirmPassword} 
                      className="w-full rounded-xl font-black bg-[#0D1B2A] text-white hover:bg-[#0D1B2A]/90"
                    >
                      حفظ التغييرات
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </section>
        </div>
      </div>
      <SubscriptionRenewalDialog open={subscriptionDialogOpen} onOpenChange={setSubscriptionDialogOpen} user={user} />
    </div>
  );
}
