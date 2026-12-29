import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import {
  ArrowRight,
  CreditCard,
  FileText,
  Lock,
  Scale,
  ShieldCheck,
  UserCheck,
  Wrench,
} from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export const Route = createFileRoute("/terms")({
  component: TermsPage,
});

const sections = [
  {
    icon: <ShieldCheck className="h-5 w-5 text-blue-500" />,
    title: "1. طبيعة عمل المنصة (إخلاء المسؤولية كوسيط)",
    titleEn: "1. Platform role (intermediary disclaimer)",
    points: [
      'يُعد تطبيق "Quickley" منصة إلكترونية تعمل كوسيط تقني لربط طالبي خدمات الصيانة والتركيبات (العملاء) بمقدمي الخدمات المستقلين (الفنيين).',
      "لا تُعد المنصة شركة مقاولات أو جهة توظيف للفنيين، ويقع على عاتق الفني مسؤولية تنفيذ الأعمال وفقاً لأصول الصناعة ومعايير السلامة المهنية.",
    ],
    pointsEn: [
      "Quickley is an online platform acting as a technology intermediary that connects customers seeking maintenance and installation services with independent service providers (technicians).",
      "The platform is not a contracting company or an employer of technicians. Technicians are responsible for performing work according to industry practices and professional safety standards.",
    ],
  },
  {
    icon: <UserCheck className="h-5 w-5 text-emerald-500" />,
    title: "2. التزامات العميل (طالب الخدمة)",
    titleEn: "2. Customer responsibilities",
    points: [
      "الالتزام بتقديم بيانات صحيحة ودقيقة حول العنوان وطبيعة العطل المطلوب إصلاحه.",
      "سداد قيمة الخدمة المتفق عليها فور الانتهاء من العمل سواء نقداً أو عبر وسائل الدفع المتاحة داخل التطبيق.",
      "توفير بيئة عمل آمنة للفني أثناء تواجده في مقر الخدمة، وعدم طلب أي خدمات مخالفة للقانون أو الآداب العامة.",
    ],
    pointsEn: [
      "Provide accurate information about the address and the issue that needs repair.",
      "Pay the agreed service price upon completion, either in cash or through payment methods available in the app.",
      "Provide a safe working environment for the technician and do not request services that violate the law or public decency.",
    ],
  },
  {
    icon: <Wrench className="h-5 w-5 text-amber-500" />,
    title: "3. التزامات الفني (مقدم الخدمة)",
    titleEn: "3. Technician responsibilities",
    points: [
      "يقر الفني بأهليته القانونية وامتلاكه الخبرة والمهارة اللازمة لتنفيذ الخدمات التي يقبلها، مع تقديم مستندات إثبات الشخصية والبيانات الصحيحة عند التسجيل.",
      "الالتزام بالمواعيد المحددة، وحسن التعامل، والحفاظ على ممتلكات العميل وخصوصية منزله أو منشأته.",
      "عدم التعامل مع عملاء المنصة خارج إطار التطبيق للتهرب من عمولة المنصة أو إجراءات التوثيق، ويحق لإدارة التطبيق إيقاف الحساب نهائياً في حال مخالفة ذلك.",
    ],
    pointsEn: [
      "The technician confirms that they are legally qualified and have the experience and skills required for accepted services, and will provide valid identity documents and accurate registration details.",
      "Keep appointments, act professionally, and protect the customer's property and the privacy of their home or premises.",
      "Do not move platform customers off-platform to avoid fees or verification. Quickley may permanently suspend accounts that violate this requirement.",
    ],
  },
  {
    icon: <CreditCard className="h-5 w-5 text-purple-500" />,
    title: "4. التسعير، الإلغاء، والضمان",
    titleEn: "4. Pricing, cancellation, and warranty",
    points: [
      "يتم الاتفاق على التكلفة التقديرية أو المعاينة بوضوح قبل بدء العمل. وفي حال استخدام قطع غيار، يلتزم الفني بتوضيح تكلفتها للعميل مسبقاً.",
      "يحق للعميل إلغاء الطلب مجاناً قبل تحرك الفني لموقع العمل.",
      "يلتزم الفني بتقديم ضمان على جودة التركيب أو الإصلاح (حسب طبيعة كل خدمة) وفقاً لأحكام قانون حماية المستهلك المصري.",
    ],
    pointsEn: [
      "Agree clearly on the estimated price or inspection fee before work begins. The technician must disclose the cost of spare parts in advance.",
      "Customers may cancel a request free of charge before the technician travels to the work location.",
      "Technicians must provide a warranty for installation or repair quality, as applicable to the service, in accordance with Egyptian Consumer Protection Law.",
    ],
  },
  {
    icon: <Lock className="h-5 w-5 text-rose-500" />,
    title: "5. حماية البيانات والخصوصية (وفقاً للقانون المصري رقم 151 لسنة 2020)",
    titleEn: "5. Data protection and privacy (Egyptian Law No. 151 of 2020)",
    points: [
      'تلتزم منصة "Quickley" بالحفاظ على سرية البيانات الشخصية للعملاء والفنيين (الاسم، رقم الهاتف، الموقع الجغرافي) وعدم مشاركتها مع أي طرف ثالث إلا لغرض تنفيذ الخدمة أو بناءً على أمر قضائي.',
    ],
    pointsEn: [
      "Quickley will protect the confidentiality of customers' and technicians' personal data (including names, phone numbers, and location) and will not share it with third parties except to provide the service or under a court order.",
    ],
  },
  {
    icon: <Scale className="h-5 w-5 text-cyan-500" />,
    title: "6. القانون الواجب التطبيق وتسوية المنازعات",
    titleEn: "6. Governing law and dispute resolution",
    points: [
      "تخضع هذه الشروط والأحكام وتُفسر وفقاً لقوانين جمهورية مصر العربية، وتختص المحاكم المصرية بنظر أي نزاع قد ينشأ عن استخدام التطبيق.",
    ],
    pointsEn: [
      "These terms are governed by and interpreted in accordance with the laws of the Arab Republic of Egypt. Egyptian courts have jurisdiction over disputes arising from use of the app.",
    ],
  },
];

function TermsPage() {
  const router = useRouter();
  const { language, t } = useLanguage();

  return (
    <div
      dir={language === "ar" ? "rtl" : "ltr"}
      className="min-h-screen bg-background pb-[calc(5rem+env(safe-area-inset-bottom))] text-foreground"
    >
      <header className="sticky top-[env(safe-area-inset-top)] z-40 border-b border-border bg-background/80 px-4 py-4 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.history.back()}
              className="rounded-full p-2 transition-colors hover:bg-secondary"
              aria-label={t("رجوع", "Back")}
            >
              <ArrowRight className={`h-5 w-5 ${language === "en" ? "rotate-180" : ""}`} />
            </button>
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-cyber" />
              <h1 className="text-lg font-bold">
                {t("الشروط والأحكام وسياسة الخصوصية", "Terms and Privacy Policy")}
              </h1>
            </div>
          </div>
          <LanguageSwitcher compact />
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-6">
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed text-foreground">
          {t(
            "مرحباً بك في تطبيق Quickley. باستخدامك للتطبيق أو تسجيلك كعميل أو فني، فإنك تقر بموافقتك الكاملة على البنود التالية المنظمة للعلاقة بين جميع الأطراف وفقاً للقوانين المعمول بها في جمهورية مصر العربية.",
            "Welcome to Quickley. By using the app or registering as a customer or technician, you agree to the following terms governing the relationship between all parties under the laws of the Arab Republic of Egypt.",
          )}
        </div>

        {sections.map((section) => (
          <section
            key={section.title}
            className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-sm"
          >
            <div className="flex items-center gap-2.5 border-b border-border pb-3">
              {section.icon}
              <h2 className="text-base font-bold text-foreground">
                {language === "ar" ? section.title : section.titleEn}
              </h2>
            </div>
            <ul className="list-inside list-disc space-y-2.5 text-sm leading-relaxed text-muted-foreground">
              {(language === "ar" ? section.points : section.pointsEn).map((point) => (
                <li key={point} className="marker:text-cyber">
                  {point}
                </li>
              ))}
            </ul>
          </section>
        ))}

        <p className="pt-4 text-center text-xs text-muted-foreground">
          {t(
            "آخر تحديث: نوفمبر 2026 • جميع الحقوق محفوظة لتطبيق Quickley",
            "Last updated: November 2026 • All rights reserved by Quickley",
          )}
        </p>
        <div className="pb-4 text-center text-sm">
          <Link to="/" className="font-semibold text-cyber hover:underline">
            {t("العودة للرئيسية", "Back to home")}
          </Link>
        </div>
      </main>
    </div>
  );
}
