import { useEffect } from "react";
import { Link, useSearch } from "wouter";
import { CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Invoice } from "@/components/Invoice";
import { GEIDEA_RETURN_MESSAGE, formatArDate, statusCopy, useGeideaPaymentStatus } from "@/lib/geidea";

export default function GeideaPaymentReturnPage() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const paymentId = params.get("paymentId") || "";
  const walletTopUp = params.get("kind") === "wallet_topup";
  const embedded = params.get("embedded") === "1";
  const popup = params.get("popup") === "1";
  const paymentQuery = useGeideaPaymentStatus(paymentId, walletTopUp ? "wallet_topup" : "subscription");
  const status = paymentQuery.data?.status;
  const isPaid = status === "paid";
  const isBad = status === "failed" || status === "refunded" || status === "refund_failed" || status === "refund_pending";

  // Hint only: the parent polls the server itself.
  useEffect(() => {
    if (!paymentId) return;
    try {
      const message = { type: GEIDEA_RETURN_MESSAGE, paymentId, status: status || null };
      if (embedded && window.parent !== window) {
        window.parent.postMessage(message, window.location.origin);
      }
      if (popup && window.opener && window.opener !== window) {
        window.opener.postMessage(message, window.location.origin);
      }
    } catch {
      // Cross-origin parent or opener: ignore; the server status remains authoritative.
    }
  }, [embedded, popup, paymentId, status]);

  const subscriptionCopy = !paymentId
    ? { title: "رابط العودة غير مكتمل", body: "لا يوجد رقم عملية يمكن التحقق منه." }
    : paymentQuery.isError && !status
      ? { title: "تعذر الوصول إلى حالة الدفع", body: "يمكنك إعادة المحاولة؛ لن يتم التفعيل دون تأكيد من Geidea." }
      : statusCopy(status, paymentQuery.pollingExhausted);
  const copy = walletTopUp
    ? !paymentId
      ? { title: "رابط الشحن غير مكتمل", body: "لا يوجد رقم عملية يمكن التحقق منه." }
      : isPaid
        ? { title: "تم شحن المحفظة", body: "أكد الخادم نجاح الدفع، وأضيف الرصيد إلى محفظتك. ارجع إلى صفحة المحفظة لإكمال الإهداء." }
        : status === "failed"
          ? { title: "لم يكتمل شحن المحفظة", body: "لم تؤكد Geidea نجاح العملية، ولم يُضف رصيد. إذا ظهر مبلغ معلّق لدى البنك، تواصل مع الدعم قبل تكرار الدفع." }
          : paymentQuery.isError && !status
            ? { title: "تعذر الوصول إلى حالة الشحن", body: "يمكنك إعادة المحاولة؛ لن يُضف الرصيد دون تأكيد من Geidea." }
            : paymentQuery.pollingExhausted
              ? { title: "لم يصل التأكيد بعد", body: "لم نتمكن من حسم العملية خلال عشر دقائق. لا تكرر الدفع؛ أعد التحقق من المحفظة لاحقًا." }
              : { title: "نتحقق من شحن المحفظة", body: "لن يُضاف الرصيد إلا بعد التحقق من Geidea. لا تكرر الدفع أثناء التحقق." }
    : subscriptionCopy;

  return (
    <main dir="rtl" className={`flex min-h-[100dvh] items-center justify-center bg-background px-4 text-foreground ${embedded ? "py-4" : "py-10"}`}>
      <section className="w-full max-w-3xl space-y-5">
        <div className="mx-auto max-w-lg rounded-[2rem] border border-border bg-card p-7 text-center text-card-foreground shadow-xl sm:p-10">
          <div className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl ${isPaid ? "bg-emerald-500/10 text-emerald-500" : isBad || !paymentId ? "bg-red-500/10 text-red-500" : "bg-[#FF8A70]/15 text-[#FF8A70]"}`}>
            {isPaid ? <CheckCircle2 className="h-8 w-8" /> : isBad || !paymentId ? <XCircle className="h-8 w-8" /> : <Loader2 className="h-8 w-8 animate-spin" />}
          </div>
          <p className="text-xs font-black tracking-[0.16em] text-emerald-500">قدراتك · الدفع بالبطاقة</p>
          <h1 className="mt-3 text-2xl font-black sm:text-3xl">{copy.title}</h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-muted-foreground">{copy.body}</p>
          {popup && (
            <p className="mx-auto mt-4 max-w-sm rounded-xl bg-muted px-4 py-3 text-xs font-bold leading-6 text-muted-foreground">
              يمكنك العودة إلى تبويب قدراتك؛ حالة الدفع تُراجع من الخادم ولا تعتمد على هذه الصفحة.
            </p>
          )}

          {paymentQuery.data && (
            <div className="mt-6 space-y-2 rounded-2xl bg-muted p-4 text-right text-sm">
              <div className="flex justify-between gap-4"><span className="text-muted-foreground">{walletTopUp ? "العملية" : "الخطة"}</span><span className="font-bold">{paymentQuery.data.plan}</span></div>
              <div className="flex justify-between gap-4"><span className="text-muted-foreground">المبلغ</span><span className="font-bold">{Number(paymentQuery.data.amount).toLocaleString("ar-SA")} ر.س</span></div>
              {isPaid && paymentQuery.data.endDate && (
                <div className="flex justify-between gap-4"><span className="text-muted-foreground">الاشتراك فعال حتى</span><span className="font-bold">{formatArDate(paymentQuery.data.endDate)}</span></div>
              )}
            </div>
          )}

          {paymentId && !isPaid && !isBad && (paymentQuery.isError || paymentQuery.pollingExhausted) && (
            <Button type="button" variant="outline" onClick={() => paymentQuery.recheck()} className="mt-6 rounded-xl border-border">
              <RefreshCw className="ml-2 h-4 w-4" /> إعادة التحقق
            </Button>
          )}

          {!embedded && (
            <div>
              <Link href={walletTopUp ? "/wallet" : "/"} className="mt-7 inline-flex rounded-xl bg-[#FF8A70] px-5 py-3 text-sm font-black text-[#17202C] transition hover:bg-[#ff9b83]">
                {walletTopUp ? "العودة إلى المحفظة" : "العودة إلى قدراتك"}
              </Link>
            </div>
          )}
        </div>

        {!walletTopUp && isPaid && paymentQuery.data?.invoice && <Invoice {...paymentQuery.data.invoice} />}
      </section>
    </main>
  );
}
