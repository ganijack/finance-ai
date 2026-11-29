import { LandingNavbar } from "@/components/landing/navbar";
import { LandingFooter } from "@/components/landing/footer";

const techStack = [
  "Next.js",
  "TypeScript",
  "Tailwind CSS",
  "Prisma ORM",
  "Supabase",
  "Google Gemini AI",
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col selection:bg-blue-600/20">
      <LandingNavbar />

      <main className="flex-1 pt-28 pb-16 sm:pt-32 sm:pb-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <article className="space-y-8">
            <header className="border-b border-border pb-6 sm:pb-8">
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-3">
                About FinanceAI
              </h1>
              <p className="text-lg sm:text-xl md:text-2xl font-semibold text-blue-600 dark:text-blue-400">
                Smarter Personal Finance Starts Here
              </p>
            </header>

            <div className="space-y-6 text-base sm:text-lg text-muted-foreground leading-relaxed">
              <p>
                FinanceAI is a personal finance platform built to make expense tracking simple and fast. Instead of manually filling out forms or categorizing every transaction yourself, FinanceAI handles parsing and categorization automatically so you can focus on understanding your finances rather than managing spreadsheets.
              </p>

              <p>
                Our mission is to help individuals build healthier financial habits with practical tools. Whether you are a student managing a monthly allowance, a freelancer tracking income, or someone keeping up with daily expenses, FinanceAI gives you a clearer way to organize your financial life.
              </p>

              <section
                aria-labelledby="ai-first-heading"
                className="bg-card border border-border rounded-xl p-5 sm:p-6 my-8"
              >
                <h2
                  id="ai-first-heading"
                  className="text-lg sm:text-xl font-semibold text-foreground mb-3"
                >
                  The AI-First Approach
                </h2>
                <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                  What sets FinanceAI apart is its natural-language workflow. You can record transactions by typing messages such as{" "}
                  <span className="inline-block text-blue-700 dark:text-blue-300 font-medium bg-blue-600/10 px-2 py-0.5 rounded-md">
                    &quot;Bought coffee for $5&quot;
                  </span>
                  , and the system automatically extracts the amount, category, and transaction type before asking for your confirmation. You can also upload receipts so OCR extracts transaction details without manual entry.
                </p>
              </section>

              <p>
                Beyond recording expenses, FinanceAI provides interactive analytics that turn transaction history into clear insights. Visual reports help you understand spending patterns, monitor budgets, and make informed financial decisions over time.
              </p>

              <section aria-labelledby="stack-heading" className="space-y-3 pt-2">
                <h2
                  id="stack-heading"
                  className="text-lg sm:text-xl font-semibold text-foreground"
                >
                  Built for Reliability
                </h2>
                <p>
                  Every screen is engineered for responsive performance across desktop and mobile devices using a focused, maintainable stack:
                </p>
                <ul className="flex flex-wrap gap-2 pt-1" aria-label="Technology stack">
                  {techStack.map((item) => (
                    <li
                      key={item}
                      className="text-xs sm:text-sm font-medium text-foreground bg-secondary border border-border px-3 py-1.5 rounded-md"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </section>

              <p>
                FinanceAI is continuously evolving. Planned additions include subscription management and spending insights tailored to each user&apos;s financial activity.
              </p>

              <p className="border-t border-border pt-6 mt-10 text-base sm:text-lg font-medium text-foreground leading-relaxed">
                FinanceAI is more than an expense tracker: it is a clearer way to understand, manage, and improve your personal finances.
              </p>
            </div>
          </article>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
