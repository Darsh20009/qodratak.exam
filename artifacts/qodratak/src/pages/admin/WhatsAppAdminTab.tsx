import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useSendAdminTestInvoice } from "@workspace/api-client-react";
import { BarChart3, CheckCircle2, Link2, Loader2, MessageCircle, Power, RefreshCw, Send, ShieldAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Status = {
  state: "disconnected" | "connecting" | "waiting_for_qr" | "connected" | "reconnecting" | "qr_expired" | "pairing_required" | "error";
  phone: string | null;
  qrDataUrl: string | null;
  updatedAt: string;
  message: string;
  hasSavedSession: boolean;
  qrExpiresAt: string | null;
  retryAt: string | null;
  errorCode: string | null;
  storage: "mongodb" | "local_development" | "unavailable";
  persistent: boolean;
};

async function request(path: string, body?: unknown) {
  const response = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const result = await response.json().catch(() => { throw new Error("تعذر قراءة استجابة الخادم؛ حاول مجددًا."); });
  if (!response.ok) throw new Error(result.error || "تعذر تنفيذ الطلب");
  return result;
}

export default function WhatsAppAdminTab() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [now, setNow] = useState(Date.now());
  const testInvoiceForm = useForm<{ phone: string }>({ defaultValues: { phone: "" } });
  const [campaignForm, setCampaignForm] = useState({
    preset: "custom",
    title: "",
    body: "",
    target: "all" as "all" | "subscribed" | "free",
  });
  const { data: status, isLoading, isError, isFetching, error: statusError, refetch } = useQuery<Status>({
    queryKey: ["/api/admin/whatsapp/status"],
    queryFn: async () => {
      const response = await fetch("/api/admin/whatsapp/status", { credentials: "include", cache: "no-store", signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? "انتهت جلسة الإدارة أو ليست لديك صلاحية. سجّل الدخول مجددًا." : "تعذر قراءة حالة واتساب؛ تحقق من اتصال الخادم.");
      return response.json();
    },
    refetchInterval: (query) => {
      const state = (query.state.data as Status | undefined)?.state;
      return state === "connected" ? 10_000 : 2_000;
    },
  });
  useEffect(() => {
    if (status?.state !== "waiting_for_qr") return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [status?.state, status?.qrExpiresAt]);

  const action = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) => request(path, body),
    onSuccess: (result: Status) => {
      queryClient.setQueryData(["/api/admin/whatsapp/status"], result);
      setConfirmUnlink(false);
      void queryClient.invalidateQueries({ queryKey: ["/api/admin/whatsapp/status"] });
    },
    onError: (error: Error) => {
      toast({ title: "تعذر تنفيذ العملية", description: error.message, variant: "destructive" });
      void refetch();
    },
  });

  const sendTest = useSendAdminTestInvoice({
    mutation: {
      onSuccess: (result) => {
        testInvoiceForm.reset();
        toast({ title: "تم طلب إرسال الفاتورة التجريبية", description: result.message });
      },
      onError: (error) => toast({ title: "تعذر إرسال الفاتورة التجريبية", description: error.message, variant: "destructive" }),
    },
  });

  const sendFinancialReport = useMutation({
    mutationFn: (period: "daily" | "weekly" | "monthly") =>
      request("/api/admin/whatsapp/financial-report", { period }),
    onSuccess: () => toast({ title: "تم إرسال التقرير", description: "وصل التقرير المالي إلى رقم الإدارة." }),
    onError: (error: Error) => toast({ title: "تعذر إرسال التقرير", description: error.message, variant: "destructive" }),
  });

  const sendNotificationTest = useMutation({
    mutationFn: () => request("/api/admin/whatsapp/notification-test"),
    onSuccess: () => toast({ title: "تم إرسال التنبيهات", description: "تم إرسال تنبيهي التسجيل والاشتراك إلى رقم الإدارة." }),
    onError: (error: Error) => toast({ title: "تعذر إرسال التنبيهات", description: error.message, variant: "destructive" }),
  });

  const sendCampaign = useMutation({
    mutationFn: () => request("/api/admin/whatsapp/campaign", {
      title: campaignForm.title.trim(),
      body: campaignForm.body.trim(),
      target: campaignForm.target,
    }),
    onSuccess: (result) => toast({
      title: "تم تنفيذ حملة واتساب",
      description: `تم الإرسال إلى ${result.sent || 0} مستخدم، وتعذر ${result.failed || 0}.`,
    }),
    onError: (error: Error) => toast({ title: "تعذر تنفيذ الحملة", description: error.message, variant: "destructive" }),
  });

  const campaignPresets: Record<string, { title: string; body: string }> = {
    nationalDay: {
      title: "عرض اليوم الوطني 🇸🇦",
      body: "احتفالاً باليوم الوطني، نرافقك في رحلتك التعليمية بعرض خاص لفترة محدودة. افتح قدراتك الآن واستفد من العرض.",
    },
    offer: {
      title: "عرض خاص من قدراتك 🎁",
      body: "لا تفوّت عرضنا الحالي على الاشتراك. ابدأ خطتك التعليمية اليوم وخلّ تقدمك يتكلم عنك.",
    },
    custom: { title: "", body: "" },
  };

  const connected = status?.state === "connected";
  const expiresAt = status?.qrExpiresAt ? Date.parse(status.qrExpiresAt) : 0;
  const qrSeconds = Math.max(0, Math.ceil((expiresAt - now) / 1_000));
  const validQr = !isError && status?.state === "waiting_for_qr" && status.qrDataUrl && qrSeconds > 0;
  const busy = action.isPending || isLoading || isError;
  return (
    <div className="space-y-5 text-foreground" dir="rtl">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <MessageCircle className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
          ربط النظام بواتساب
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">اربط رقم خدمة قدراتك كجهاز مرتبط، ثم استخدمه لرموز التحقق والإشعارات.</p>
      </div>

      {isError && (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <p>{statusError instanceof Error ? statusError.message : "تعذر قراءة حالة الاتصال."}</p>
          <button type="button" disabled={isFetching} onClick={() => void refetch()} className="mt-2 rounded font-bold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground">إعادة قراءة الحالة</button>
        </div>
      )}
      {status && !status.persistent && (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-7 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          {status.storage === "local_development"
            ? "وضع تطوير محلي: الجلسة محفوظة على هذا الجهاز فقط، ولا يضمن نقلها عند النشر. اربط MongoDB ومفتاح تشفير ثابت لتفعيل الحفظ الدائم قبل ربط الرقم الفعلي."
            : "التخزين الدائم غير متاح حاليًا. لم نحذف الجلسة؛ أصلح اتصال قاعدة البيانات قبل إعادة الربط."}
        </div>
      )}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${connected ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}>
              {isLoading || status?.state === "connecting" || status?.state === "reconnecting" ? <Loader2 className="h-5 w-5 animate-spin" /> : connected ? <CheckCircle2 className="h-5 w-5" /> : <Power className="h-5 w-5" />}
            </div>
            <div>
              <p className="font-bold" role="status" data-testid="whatsapp-connection-status">{isError ? "تعذر التحقق من حالة الاتصال" : status?.message || "جاري قراءة الحالة"}</p>
              <p className="mt-0.5 text-xs text-muted-foreground" dir="ltr">{status?.phone || "لا يوجد رقم مرتبط"}</p>
              {status?.persistent && <p className="mt-1 text-xs text-muted-foreground">حفظ دائم مشفّر؛ إعادة تشغيل التطبيق تستعيد الجلسة ولا تحذفها.</p>}
              {status?.errorCode && <p className="mt-1 text-xs text-muted-foreground" data-testid="whatsapp-error-code">رمز الحالة: <span dir="ltr">{status.errorCode}</span></p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {!connected && status?.state !== "pairing_required" && (
              <button
                type="button"
                onClick={() => action.mutate({ path: "/api/admin/whatsapp/connect" })}
                disabled={busy || status?.state === "connecting" || Boolean(validQr)}
                data-testid="whatsapp-connect"
                className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition-colors enabled:hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
              >
                <Link2 className="h-4 w-4" /> {status?.state === "qr_expired" ? "تجديد الرمز" : "اتصال وإظهار QR"}
              </button>
            )}
            <button
              type="button"
              onClick={() => action.mutate({ path: "/api/admin/whatsapp/disconnect", body: { clearSession: false } })}
              disabled={busy || status?.state === "disconnected"}
              data-testid="whatsapp-pause"
              className="flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-muted-foreground"
            >
              <Power className="h-4 w-4" /> إيقاف مؤقت مع حفظ الجلسة
            </button>
            <button
              type="button"
              onClick={() => setConfirmUnlink(true)}
              disabled={busy}
              data-testid="whatsapp-unlink"
              className="flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-bold text-red-700 transition-colors enabled:hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:enabled:hover:bg-red-950/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground"
            >
              <RefreshCw className="h-4 w-4" /> فك الربط وحذف الجلسة
            </button>
          </div>
        </div>

        {validQr && status && (
          <div className="mt-6 grid gap-5 border-t border-border pt-5 md:grid-cols-[360px_1fr]">
            <div className="rounded-2xl border border-border p-3" style={{ backgroundColor: "#fff" }}>
              <img src={status.qrDataUrl!} alt="باركود ربط واتساب" data-testid="whatsapp-qr" className="mx-auto aspect-square w-full max-w-[340px]" />
            </div>
            <div className="space-y-3 text-sm leading-7 text-muted-foreground">
              <p className="font-bold text-foreground">من جوال رقم الخدمة:</p>
              <p data-testid="whatsapp-qr-expiry">صلاحية الرمز المتبقية: {qrSeconds} ثانية. لا تشارك الرمز مع أي شخص.</p>
              <ol className="list-decimal space-y-1 pr-5">
                <li>افتح واتساب ثم الإعدادات.</li>
                <li>اختر الأجهزة المرتبطة ثم ربط جهاز.</li>
                <li>امسح الباركود الظاهر هنا.</li>
              </ol>
              <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                لا ترسل صورة الباركود لأي شخص؛ مسحه يمنح وصولاً إلى رقم واتساب المرتبط.
              </div>
            </div>
          </div>
        )}
        {!isError && status?.state === "waiting_for_qr" && !validQr && (
          <p role="status" className="mt-4 text-sm text-muted-foreground">انتهت صلاحية الرمز. جارٍ انتظار الرمز التالي من واتساب…</p>
        )}
        {action.isError && <p role="alert" className="mt-4 text-sm text-destructive">{action.error.message}</p>}
      </div>
      <AlertDialog open={confirmUnlink} onOpenChange={setConfirmUnlink}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>هل تريد فك الربط وحذف جلسة واتساب؟</AlertDialogTitle>
            <AlertDialogDescription>هذا يحذف بيانات الربط المحفوظة ويستلزم مسح QR من الهاتف من جديد. للتحديث أو الانقطاع المؤقت، ألغِ هذه العملية واستخدم الإيقاف المؤقت؛ فهو يحتفظ بالجلسة.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء والاحتفاظ بالجلسة</AlertDialogCancel>
            <AlertDialogAction
              data-testid="whatsapp-confirm-unlink"
              disabled={action.isPending}
              onClick={() => action.mutate({ path: "/api/admin/whatsapp/disconnect", body: { clearSession: true, confirmUnlink: true } })}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >تأكيد فك الربط والحذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="rounded-2xl border border-border bg-card p-5">
        <h3 className="font-bold" data-testid="text-admin-test-invoice-title">إرسال فاتورة تجريبية</h3>
        <p className="mt-1 text-xs text-muted-foreground" data-testid="text-admin-test-invoice-notice">
          يرسل نموذجًا نصيًا بقيمة صفر، موسومًا «تجريبي — غير مدفوع». لا ينشئ اشتراكًا أو سجل دفع، ومتاح مرة كل 15 دقيقة لكل مدير.
        </p>
        <Form {...testInvoiceForm}>
          <form
            className="mt-4 flex max-w-lg items-start gap-2"
            dir="ltr"
            onSubmit={testInvoiceForm.handleSubmit(({ phone }) => sendTest.mutate({ data: { phone: phone.trim() } }))}
          >
            <FormField
              control={testInvoiceForm.control}
              name="phone"
              rules={{
                required: "أدخل رقم واتساب",
                minLength: { value: 8, message: "أدخل رقمًا صالحًا" },
                maxLength: { value: 20, message: "الرقم طويل جدًا" },
              }}
              render={({ field }) => (
                <FormItem className="min-w-0 flex-1">
                  <FormLabel className="sr-only">رقم واتساب لإرسال الفاتورة التجريبية</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      data-testid="input-admin-test-invoice-phone"
                      aria-label="رقم واتساب لإرسال الفاتورة التجريبية"
                      type="tel"
                      inputMode="tel"
                      autoComplete="off"
                      maxLength={20}
                      placeholder="05XXXXXXXX أو +9665XXXXXXXX"
                      className="h-11 text-foreground"
                    />
                  </FormControl>
                  <FormMessage className="text-right" dir="rtl" />
                </FormItem>
              )}
            />
            <button
              type="submit"
              data-testid="button-admin-test-invoice-send"
              disabled={!testInvoiceForm.watch("phone").trim() || sendTest.isPending}
              className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-emerald-50 transition-colors enabled:hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            >
              {sendTest.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              إرسال الفاتورة
            </button>
          </form>
        </Form>
        <button
          type="button"
          onClick={() => sendNotificationTest.mutate()}
          disabled={!connected || sendNotificationTest.isPending}
          className="mt-3 flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground transition-colors enabled:hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-muted-foreground"
        >
          {sendNotificationTest.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          اختبار تنبيهات التسجيل والاشتراك
        </button>
      </div>

      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-900 dark:bg-emerald-950/20">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold">حملات واتساب للطلاب</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              أرسل رسالة مناسبة للمناسبة أو عرضًا إلى الطلاب الذين يسمحون بإشعارات واتساب. الإرسال يتم من رقم الخدمة المرتبط.
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-sm font-bold">
            القالب
            <select
              value={campaignForm.preset}
              onChange={(event) => {
                const preset = campaignPresets[event.target.value];
                setCampaignForm((current) => ({ ...current, preset: event.target.value, title: preset.title, body: preset.body }));
              }}
              className="mt-1 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="custom">رسالة مخصصة</option>
              <option value="nationalDay">اليوم الوطني</option>
              <option value="offer">عرض اشتراك</option>
            </select>
          </label>
          <label className="text-sm font-bold">
            المستهدفون
            <select
              value={campaignForm.target}
              onChange={(event) => setCampaignForm((current) => ({ ...current, target: event.target.value as "all" | "subscribed" | "free" }))}
              className="mt-1 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">كل الطلاب وأولياء الأمور</option>
              <option value="subscribed">المشتركون النشطون</option>
              <option value="free">الحسابات المجانية</option>
            </select>
          </label>
          <label className="text-sm font-bold md:col-span-2">
            عنوان الرسالة
            <Input
              value={campaignForm.title}
              onChange={(event) => setCampaignForm((current) => ({ ...current, preset: "custom", title: event.target.value }))}
              placeholder="مثال: عرض اليوم الوطني"
              className="mt-1 h-11 bg-background text-foreground"
            />
          </label>
          <label className="text-sm font-bold md:col-span-2">
            نص الرسالة
            <Textarea
              value={campaignForm.body}
              onChange={(event) => setCampaignForm((current) => ({ ...current, preset: "custom", body: event.target.value }))}
              placeholder="اكتب الرسالة التي ستصل عبر واتساب..."
              className="mt-1 min-h-28 resize-y bg-background text-foreground"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={() => sendCampaign.mutate()}
          disabled={!connected || !campaignForm.title.trim() || !campaignForm.body.trim() || sendCampaign.isPending}
          className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-emerald-50 transition-colors enabled:hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
        >
          {sendCampaign.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          إرسال الحملة الآن
        </button>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5">
        <h3 className="flex items-center gap-2 font-bold">
          <BarChart3 className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
          التقارير المالية عبر واتساب
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          أرسل تقريرًا فوريًا إلى رقم الإدارة. تشمل التقارير الطلاب والاختبارات والاشتراكات والإيرادات والمصروفات والصافي.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            { period: "daily" as const, label: "التقرير اليومي" },
            { period: "weekly" as const, label: "التقرير الأسبوعي" },
            { period: "monthly" as const, label: "التقرير الشهري" },
          ].map(({ period, label }) => (
            <button
              key={period}
              type="button"
              onClick={() => sendFinancialReport.mutate(period)}
              disabled={!connected || sendFinancialReport.isPending}
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-800 transition-colors enabled:hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200 dark:enabled:hover:bg-emerald-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground dark:disabled:bg-muted dark:disabled:text-muted-foreground"
            >
              {sendFinancialReport.isPending && sendFinancialReport.variables === period
                ? <Loader2 className="h-4 w-4 animate-spin" />
                : <Send className="h-4 w-4" />}
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}