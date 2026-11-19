import { BookOpenCheck, PlayCircle } from "lucide-react";
import { RoleGuideFilm } from "@/components/RoleGuideFilm";
import type { GuideAudience } from "@/lib/guideViewer";

export function RoleGuidesPanel({
  audience,
  viewerId,
}: {
  audience: Extract<GuideAudience, "admin" | "institution">;
  viewerId: unknown;
}) {
  const isAdmin = audience === "admin";

  return (
    <section
      className="mx-auto w-full max-w-5xl space-y-5"
      dir="rtl"
      data-testid={`role-guides-${audience}`}
    >
      <header className="rounded-3xl border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-7">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
            <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-black text-primary">
              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
              أدلة الاستخدام
            </p>
            <h1 className="mt-1 text-xl font-black sm:text-2xl">
              {isAdmin ? "دليل لوحة الإدارة" : "دليل لوحة المؤسسة"}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              شاهد الشرح من هنا فقط؛ لن يظهر الفيديو التعريفي داخل بقية صفحات هذه اللوحة.
            </p>
          </div>
        </div>
      </header>
      <RoleGuideFilm audience={audience} viewerId={viewerId} />
    </section>
  );
}
