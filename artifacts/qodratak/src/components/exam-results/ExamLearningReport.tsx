import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import type { ExamReportRecord, ExamReportSaveOutput, ExamReportCollection } from '@workspace/api-client-react';
import { apiRequest } from '@/lib/queryClient';
import { completeExamTiming, orderedTimedQuestions } from '@/lib/examTiming';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import RemedialPractice from './RemedialPractice';
import QuestionVideoExplanation from './QuestionVideoExplanation';
import { Link } from 'wouter';
import ReportScoreSummary from './ReportScoreSummary';
import { summarizeReportScores } from '@/lib/reportScores';
import QuestionReportModal from './QuestionReportModal';
import { Flag } from 'lucide-react';

const minutes = (seconds: number) => seconds > 0
  ? `${(seconds / 60).toFixed(2)} دقيقة (${Math.round(seconds)} ثانية)` : 'الزمن غير مقاس';

export function ReportDetails({ report }: { report: ExamReportRecord }) {
  const cache = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'wrong' | 'slow'>('wrong');
  const [practice, setPractice] = useState(false);
  const [explanationNotice, setExplanationNotice] = useState('');
  const [reporting, setReporting] = useState<ExamReportRecord['questions'][number] | null>(null);
  const explanation = useMutation({
    mutationFn: async (questionId: string) => {
      const res = await apiRequest('POST', '/api/student/exam-explanation', { questionId });
      return res.json();
    },
    onSuccess: (result) => {
      setExplanationNotice(result.explanation ? '' : 'تعذر تجهيز شرح موثوق أو قراءة الصورة بوضوح. لم نحفظ تخمينًا؛ يمكنك متابعة التقرير والتدريب.');
      void cache.invalidateQueries({ queryKey: ['/api/student/exam-reports'] });
    },
  });
  const wrong = report.questions.filter((q) => q.selectedOptionIndex !== null && q.isCorrect === false);
  const slow = report.questions.filter((q) => q.isSlow);
  const measured = report.timing.measuredQuestions;
  const visible = report.questions.filter((q) => filter === 'all' || (filter === 'wrong' ? q.isCorrect === false : q.isSlow));
  const correctCount = summarizeReportScores(report.questions).overall.correct;
  const unverified = report.questions.filter((q) => q.selectedOptionIndex !== null && q.isCorrect === null).length;
  const skipped = report.questions.filter((q) => q.selectedOptionIndex === null).length;
  const nextAction = wrong.length > 0
    ? { text: `راجع ${wrong.length} سؤالًا أخطأت فيه أولًا، ثم تدرّب على المجال نفسه.`, kind: 'practice' as const }
    : slow.length > 0
      ? { text: `${slow.length} سؤالًا استغرق وقتًا أطول من المعتاد. راجع طريقة حلها.`, kind: 'practice' as const }
      : unverified > 0
        ? { text: 'تصحيح بعض الإجابات لم يكتمل بعد. أعد فتح التقرير بعد قليل.', kind: 'wait' as const }
        : skipped > 0
          ? { text: `لديك ${skipped} سؤالًا لم تجب عنها. راجعها ثم تابع خطة التحضير.`, kind: 'course' as const }
          : { text: 'أجبت عن جميع الأسئلة بشكل صحيح. تابع مهمتك التالية.', kind: 'course' as const };
  const weaknesses = [...new Set([...wrong, ...slow].map((q) => q.subcategory || q.category || 'عام'))];
  return <Card dir="rtl" className="my-5 text-right">
    <CardHeader><CardTitle>تقرير التعلم والوقت — {report.title}</CardTitle></CardHeader>
    <CardContent className="space-y-5">
      <Link href="/records" className="inline-block text-sm font-bold text-primary underline underline-offset-4">عرض تقاريري المحفوظة في حسابي</Link>
      <ReportScoreSummary questions={report.questions} />
      <div className="rounded-xl border border-primary/30 bg-primary/5 p-4" data-testid="report-next-action">
        <p className="text-xs font-bold text-primary">خطوتك التالية</p>
        <p className="mt-1 font-bold">{nextAction.text}</p>
        {nextAction.kind === 'practice' && weaknesses.length > 0 && <Button className="mt-3" onClick={() => setPractice(true)}>ابدأ تدريبًا من مجالات أخطائي</Button>}
        {nextAction.kind === 'course' && <Link href="/foundation?program=qudrat&view=plan" className="mt-3 inline-block rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">افتح خطة المسار</Link>}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5 text-sm" data-testid="report-summary">
        <div>الإجابات الصحيحة<strong className="block text-lg">{correctCount}</strong></div>
        <div>الإجابات الخاطئة<strong className="block text-lg">{wrong.length}</strong></div>
        <div>الأسئلة المتروكة<strong className="block text-lg">{skipped}</strong></div>
        <div>أبطأ من المعتاد<strong className="block text-lg">{slow.length}</strong></div>
        <div>الوقت النشط<strong className="block text-sm">{minutes(report.timing.totalSeconds)}</strong></div>
      </div>
      {skipped > 0 && <p className="text-xs text-muted-foreground">{skipped} سؤالًا متروكًا. تم قياس {measured} سؤالًا.</p>}
      <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">كيف نحسب الوقت والنسبة؟</summary><p className="mt-2 leading-6">النسبة هي عدد الإجابات الصحيحة ÷ إجمالي أسئلة الاختبار، وتشمل الأسئلة المتروكة. الوقت يُحسب أثناء ظهور السؤال فقط، وتُقارن السرعة بأوقاتك المسجلة، لا بسرعة بقية الطلاب.</p></details>
      {unverified > 0 &&
        <p role="status" className="text-sm text-amber-700 dark:text-amber-300">تصحيح {unverified} إجابة لم يكتمل بعد؛ لن نعرض نسبة نهائية غير دقيقة.</p>}
      {weaknesses.length > 0 && <div className="rounded-xl bg-muted p-4 text-sm space-y-2">
        <h3 className="font-bold">خطة المراجعة من أخطائك</h3>
        {weaknesses.map((area) => <p key={area}>راجع {area}، ثم حل تدريبًا من المجال نفسه وأعد قياس وقتك. الخطأ هنا ملاحظة أداء وليس حكمًا نهائيًا على مستواك.</p>)}
      </div>}
      {practice && <RemedialPractice runId={report.runId} onClose={() => setPractice(false)} />}
      <div className="flex gap-2 flex-wrap">
        {([['all', 'كل الأسئلة'], ['wrong', 'الأخطاء'], ['slow', 'الأسئلة البطيئة']] as const).map(([key, title]) =>
          <Button key={key} size="sm" variant={filter === key ? 'default' : 'outline'} onClick={() => setFilter(key)}>{title}</Button>)}
      </div>
      {visible.length === 0 && <p className="text-muted-foreground">لا توجد أسئلة في هذا التصنيف.</p>}
      {visible.map((q) => <details key={q.id} className="rounded-xl border border-border" data-testid={`report-question-${q.id}`}>
        <summary className="cursor-pointer list-none p-4 text-sm font-bold flex flex-wrap gap-3">
          <span>السؤال {report.questions.indexOf(q) + 1}</span>
          <span>{q.selectedOptionIndex === null ? 'متروك' : q.isCorrect === null ? 'جارٍ التصحيح' : q.isCorrect ? 'صحيح' : 'خطأ'}</span>
          {q.isSlow && <span className="text-amber-700 dark:text-amber-300">بطيء</span>}
          <span className="mr-auto text-xs text-primary">عرض التفاصيل</span>
        </summary>
        <div className="space-y-3 border-t border-border p-4">
        <div className="flex flex-wrap gap-3 text-sm font-bold">
          <span>السؤال {report.questions.indexOf(q) + 1}</span>
          <span>{minutes(q.seconds)}</span>
          <span>{q.selectedOptionIndex === null ? 'متروك' : q.isCorrect === null ? 'جارٍ التصحيح' : q.isCorrect ? 'صحيح' : 'خطأ'}</span>
          {q.isSlow && <span className="text-amber-700 dark:text-amber-300">أطول من المعتاد</span>}
        </div>
        <p className="whitespace-pre-wrap">{q.text}</p>
        {q.passageText && /استيعاب|مقروء|reading/i.test(q.subcategory || '') && <div className="rounded-lg bg-muted p-4 whitespace-pre-wrap text-sm leading-7">{q.passageText}</div>}
        {[...new Set([q.imageUrl, ...(q.imageUrls || [])].filter(Boolean))].map((url) =>
          <img key={url} src={url} alt="صورة السؤال" className="max-h-80 max-w-full object-contain bg-white rounded-lg" />)}
        <p className="text-sm text-muted-foreground">{q.subcategory || q.category}</p>
        {q.category === 'quantitative' && <QuestionVideoExplanation questionId={q.sourceQuestionId || q.id} />}
        {q.baselineSeconds !== null && <p className="text-xs text-muted-foreground">وسيط الوقت المرجعي: {minutes(q.baselineSeconds)} — {q.baselineSource === 'student_history' ? 'من اختباراتك السابقة' : 'من هذا الاختبار'}</p>}
        {q.correctOptionIndex !== null && <p className="text-sm">إجابتك: {q.selectedOptionIndex === null ? 'لم تجب' : q.options[q.selectedOptionIndex]} — الإجابة الصحيحة: {q.options[q.correctOptionIndex]}</p>}
        {q.explanation ? <section className="rounded-lg bg-muted p-3">
          <h4 className="font-bold text-sm">{q.explanationStatus === 'generated' ? 'مصدر الشرح: شرح آلي محفوظ، يحتاج مراجعة علمية' : 'مصدر الشرح: شرح السؤال المحفوظ'}</h4>
          <p className="whitespace-pre-wrap text-sm leading-7 mt-2">{q.explanation}</p>
        </section> : q.isCorrect !== null ? <div className="text-sm space-y-2">
          <p className="text-muted-foreground">لم يتوفر شرح محفوظ بعد. تظل المراجعة والتدريب متاحين.</p>
          <Button size="sm" variant="outline" disabled={explanation.isPending} onClick={() => explanation.mutate(q.sourceQuestionId || q.id)}>تجهيز شرح واحد وحفظه</Button>
        </div> : null}
        {(q.isSlow || q.isCorrect === false) && <div className="text-sm rounded-lg border border-primary/20 p-3">
          <strong>إرشاد لتقليل الوقت: </strong>{q.speedTip}
          <p className="mt-2">افهم الحل أولًا، ثم أعد السؤال دون النظر إلى الشرح. تحسين السرعة لا يعني التخمين.</p>
        </div>}
        <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setReporting(q)} data-testid={`button-report-question-${q.id}`}><Flag className="ml-1 h-4 w-4" aria-hidden />إبلاغ عن خطأ في السؤال</Button>
        </div>
      </details>)}
      {reporting && <QuestionReportModal question={{ id: reporting.sourceQuestionId || reporting.id, text: reporting.text, options: reporting.options, correctOptionIndex: reporting.correctOptionIndex, sourceType: 'exam_report', sourceQuestionId: reporting.sourceQuestionId || undefined }} onClose={() => setReporting(null)} />}
      {explanation.isError && <p role="alert" className="text-destructive text-sm">تعذر تجهيز الشرح. قد يكون حد التوليد أو المصدر غير متاح؛ التقرير لا يتوقف.</p>}
      {explanationNotice && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">{explanationNotice}</p>}
    </CardContent>
  </Card>;
}

export default function ExamLearningReport() {
  const [snapshot] = useState(() => completeExamTiming());
  const cache = useQueryClient();
  const saved = useQuery({
    queryKey: ['/api/student/exam-reports', 'save', snapshot?.runId],
    enabled: Boolean(snapshot && Object.keys(snapshot.questions).length),
    queryFn: async () => {
      const response = await apiRequest('POST', '/api/student/exam-reports', {
        runId: snapshot!.runId, title: snapshot!.title,
        questions: orderedTimedQuestions(snapshot!).map((q) => ({ ...q, seconds: Math.min(7200, q.seconds) })),
      });
      return response.json() as Promise<ExamReportSaveOutput>;
    },
    retry: 1, staleTime: Infinity,
    refetchInterval: (query) => query.state.dataUpdateCount < 4 &&
      query.state.data?.report.questions.some((q) => q.selectedOptionIndex !== null && q.isCorrect === null) ? 2500 : false,
  });
  useEffect(() => {
    if (saved.data) void cache.invalidateQueries({ queryKey: ['/api/student/exam-reports'] });
  }, [saved.data, cache]);
  const refreshed = useQuery<ExamReportCollection>({
    queryKey: ['/api/student/exam-reports', 'history'],
    queryFn: async () => (await apiRequest('GET', '/api/student/exam-reports')).json(),
    enabled: Boolean(saved.data),
    staleTime: 0,
    refetchInterval: (query) => query.state.dataUpdateCount < 10 ? 5000 : false,
  });
  if (!snapshot || !Object.keys(snapshot.questions).length) return null;
  if (saved.isPending) return <p role="status" className="my-4">جارٍ حفظ نتيجتك وتقريرك…</p>;
  if (saved.isError) return <div role="alert" className="my-4 text-destructive">تعذر حفظ التقرير. <Button variant="outline" onClick={() => saved.refetch()}>إعادة المحاولة</Button></div>;
  const report = refreshed.data?.reports.find((r) => r.runId === snapshot.runId) || saved.data?.report;
  return report ? <ReportDetails report={report} /> : null;
}

export function ExamReportHistory() {
  const [openedReports, setOpenedReports] = useState<Record<string, boolean>>({});
  const history = useInfiniteQuery({
    queryKey: ['/api/student/exam-reports', 'all-history'],
    initialPageParam: '',
    queryFn: async ({ pageParam }): Promise<ExamReportCollection> =>
      (await apiRequest('GET', `/api/student/exam-reports${pageParam ? `?before=${encodeURIComponent(pageParam)}` : ''}`)).json(),
    getNextPageParam: (lastPage) => lastPage.nextCursor || undefined,
    staleTime: 10000,
  });
  const reports = history.data?.pages.flatMap((page) => page.reports) || [];
  const reportProgram = (report: ExamReportRecord): 'qudrat' | 'tahsili' => {
    const program = (report as ExamReportRecord & { program?: unknown }).program;
    if (program === 'tahsili' || program === 'qudrat') return program;
    const title = report.title.toLocaleLowerCase();
    const areas = report.questions.map((question) => `${question.category} ${question.subcategory}`).join(' ').toLocaleLowerCase();
    return /تحصيلي|tahsili|فيزياء|كيمياء|أحياء|احياء|علم البيئة|الرياضيات|physics|chemistry|biology/.test(`${title} ${areas}`)
      ? 'tahsili'
      : 'qudrat';
  };
  const reportGroups = [
    { program: 'qudrat' as const, title: 'تقارير القدرات' },
    { program: 'tahsili' as const, title: 'تقارير التحصيلي' },
  ];
  return <section dir="rtl" className="my-6 space-y-4" data-testid="my-results-history">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-bold">التقارير التفصيلية</h2>
      {history.data && <span className="text-sm text-muted-foreground">{history.data.pages[0].totalCount ?? reports.length} تقرير محفوظ</span>}
    </div>
    {history.isPending ? <p>جارٍ تحميل التقارير…</p> : history.isError && !reports.length ? <p role="alert">تعذر تحميل التقارير. <Button onClick={() => history.refetch()}>إعادة المحاولة</Button></p> : reportGroups.map((group) => {
      const groupReports = reports.filter((report) => reportProgram(report) === group.program);
      return <section key={group.program} className="space-y-3" data-testid={`detailed-reports-${group.program}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">{group.title}</h3>
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-bold text-muted-foreground">{groupReports.length} تقرير</span>
        </div>
        {groupReports.length ? groupReports.map((report) => {
          const score = summarizeReportScores(report.questions).overall;
          return <details key={report.runId} className="overflow-hidden rounded-xl border border-border bg-card" data-testid="saved-result-card" onToggle={(event) => {
            if (event.currentTarget.open) setOpenedReports((opened) => opened[report.runId] ? opened : { ...opened, [report.runId]: true });
          }}>
            <summary className="cursor-pointer list-none space-y-4 p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h4 className="font-bold text-foreground">{report.title}</h4><p className="mt-1 text-xs text-muted-foreground">{report.createdAt ? new Date(report.createdAt).toLocaleString('ar-SA') : 'التاريخ غير متوفر'}</p></div>
                <span className="rounded-lg bg-primary/10 px-3 py-2 text-xs font-bold text-primary">عرض التقرير التفصيلي</span>
              </div>
              <ReportScoreSummary questions={report.questions} />
              <p className="text-sm text-muted-foreground">{score.correct} صحيحة · {score.wrong} خاطئة · {score.skipped} متروكة · الوقت: {minutes(report.timing.totalSeconds)}</p>
            </summary>
            {openedReports[report.runId] && <div className="border-t border-border px-2 sm:px-4"><ReportDetails report={report} /></div>}
          </details>;
        }) : <div className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">لا توجد تقارير تفصيلية لهذا المسار بعد. ستظهر هنا بعد إكمال اختبار وحفظ تقريره.</div>}
      </section>;
    })}
    {history.isFetchNextPageError && <p role="alert" className="text-sm text-destructive">تعذر تحميل النتائج الأقدم. النتائج المعروضة محفوظة، ويمكنك إعادة المحاولة.</p>}
    {history.hasNextPage && <Button variant="outline" disabled={history.isFetchingNextPage} onClick={() => history.fetchNextPage()} data-testid="button-older-results">{history.isFetchingNextPage ? 'جارٍ تحميل النتائج…' : history.isFetchNextPageError ? 'إعادة تحميل النتائج الأقدم' : 'عرض النتائج الأقدم'}</Button>}
  </section>;
}
