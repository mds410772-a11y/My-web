import { CheckCircle2, Smartphone } from 'lucide-react';
import { TRANSLATIONS, type Lang } from '../i18n/translations.ts';

interface AndroidGuideViewProps {
  lang: Lang;
}

export function AndroidGuideView({ lang }: AndroidGuideViewProps) {
  const t = TRANSLATIONS[lang];

  return (
    <div className="space-y-6">
      <section className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-800/70 flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-[#E5C158] shrink-0" />
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-100">{t.guideTitle}</h2>
            <p className="text-xs text-slate-400">
              {lang === 'bn'
                ? 'কোনো PC বা ল্যাপটপ ছাড়াই শুধু অ্যান্ড্রয়েড ফোন দিয়ে সম্পূর্ণ সেটআপ ও ফ্রি হোস্টিং'
                : 'Complete phone-only workflow using Android Chrome + GitHub + Free hosting'}
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-6 text-xs sm:text-sm text-slate-300 leading-relaxed">
          {/* Step-by-step Android Workflow */}
          <div className="space-y-3">
            <h3 className="font-display text-sm sm:text-base font-semibold text-[#E5C158]">
              {lang === 'bn' ? '১. অ্যান্ড্রয়েড ফোন দিয়ে কীভাবে চালাবেন ও এডিট করবেন' : '1. Edit & Deploy from Android Phone (No PC Needed)'}
            </h3>
            <ol className="space-y-2 list-decimal pl-5">
              <li>
                {lang === 'bn'
                  ? 'Google Chrome ব্রাউজারে GitHub.com এ ফ্রি অ্যাকাউন্ট খুলুন এবং নতুন রিপোজিটরি (Private বা Public) তৈরি করুন।'
                  : 'Create a free GitHub account in Chrome on Android and create a repository (Private recommended if storing configs).'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'ফোনে প্রজেক্টের ফাইল আপলোড বা সরাসরি এডিট করতে GitHub মোবাইল ওয়েব (github.dev) অথবা Acode / Spck Editor ব্যবহার করুন।'
                  : 'Use github.dev (in Chrome desktop mode) or free Android editors like Acode / Spck Code Editor to browse and commit changes.'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'ফ্রি ফুল-স্ট্যাক হোস্টিং হিসেবে Render.com (Free Web Service) বা Railway ব্যবহার করে GitHub রিপোজিটরি কানেক্ট করুন। Build Command: npm install && npm run build · Start Command: npx tsx server.ts'
                  : 'Deploy the full-stack server on Render.com (Free Web Service) connected to your GitHub repo. Build Command: npm install && npm run build · Start Command: npx tsx server.ts'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'GitHub Pages শুধুমাত্র স্ট্যাটিক ফ্রন্টএন্ডের জন্য ফ্রি; তবে লাইভ মার্কেট ডেটা CORS ছাড়া আনতে Render এর মতো ফ্রি ব্যাকএন্ড সার্ভার প্রয়োজন।'
                  : 'Note: GitHub Pages only hosts static files (no /api proxy), so use a free Node server host like Render so market feeds fetch cleanly without CORS blocks.'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'ডেপ্লয় হওয়ার পর Chrome মেনু (⋮) থেকে "Add to Home Screen / Install app" চাপুন — এটি ফোনে অ্যাপের মতো (PWA) চলবে।'
                  : 'Once deployed, tap Chrome menu (⋮) → "Install app" / "Add to Home screen" to run it fullscreen like a native Android app (PWA).'}
              </li>
            </ol>
          </div>

          {/* Free vs Limitations Matrix */}
          <div className="space-y-2 pt-3 border-t border-slate-800/70">
            <h3 className="font-display text-sm sm:text-base font-semibold text-[#E5C158]">
              {lang === 'bn' ? '২. ফ্রি সার্ভিস ও সীমাবদ্ধতা (সম্পূর্ণ স্বচ্ছ তথ্য)' : '2. Free Services & Honest Limitations'}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-800">
                    <th className="py-2 pr-3 text-left font-medium">Component</th>
                    <th className="py-2 pr-3 text-left font-medium">Free Provider</th>
                    <th className="py-2 text-left font-medium">Known Limitation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-100 font-medium">Spot XAU/USD Price</td>
                    <td className="py-2.5 pr-3 text-[#22C55E]">Gold-API.com (no key)</td>
                    <td className="py-2.5 text-slate-400">Spot quote only (no historical candles).</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-100 font-medium">Gold OHLC Candles</td>
                    <td className="py-2.5 pr-3 text-[#22C55E]">Yahoo Finance GC=F</td>
                    <td className="py-2.5 text-slate-400">COMEX futures proxy (slight basis vs spot), 100% free with zero API keys required. Basis difference vs live spot XAU/USD is shown explicitly.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-100 font-medium">DXY Candles</td>
                    <td className="py-2.5 pr-3 text-[#22C55E]">Yahoo Finance DX-Y.NYB</td>
                    <td className="py-2.5 text-slate-400">Genuine ICE DXY; minor public feed delay during high spikes.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-100 font-medium">USD News Calendar</td>
                    <td className="py-2.5 pr-3 text-[#22C55E]">FairEconomy Public JSON</td>
                    <td className="py-2.5 text-slate-400">Cached 10 min; rate-limited if hammered. Falls back to official BLS/Fed links.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-100 font-medium">Backend Hosting</td>
                    <td className="py-2.5 pr-3 text-[#22C55E]">Render.com Free Tier</td>
                    <td className="py-2.5 text-slate-400">Spins down after 15m idle (~30–50s cold start on first visit).</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-100 font-medium">History & Paper Trades</td>
                    <td className="py-2.5 pr-3 text-[#22C55E]">Browser localStorage</td>
                    <td className="py-2.5 text-slate-400">Stored on your phone only; use Export CSV to back up.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* API Key Safety */}
          <div className="space-y-2 pt-3 border-t border-slate-800/70">
            <h3 className="font-display text-sm sm:text-base font-semibold text-[#E5C158]">
              {lang === 'bn' ? '৩. সিকিউরিটি, টেস্টিং ও ট্রাবলশুটিং' : '3. Security, Testing & Troubleshooting'}
            </h3>
            <ul className="space-y-2">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
                <span>
                  {lang === 'bn'
                    ? 'মার্কেট ডেটার জন্য কোনো API Key প্রয়োজন নেই। কোনো গোপন Key (যেমন GEMINI_API_KEY) কখনোই GitHub বা ফ্রন্টএন্ড JavaScript এ রাখবেন না।'
                    : 'No market data API keys are required. Keep any platform key (such as GEMINI_API_KEY) strictly in server environment variables, never in frontend JS or public GitHub repos.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
                <span>
                  {lang === 'bn'
                    ? 'যদি সবসময় WAIT দেখায়: সপ্তাহান্তে মার্কেট বন্ধ আছে কিনা, হাই-ইমপ্যাক্ট USD নিউজ চলছে কিনা, বা 4H/1D ও DXY ট্রেন্ড পরস্পরবিরোধী কিনা দেখুন।'
                    : 'If signal stays WAIT: check whether markets are closed for the weekend, a high-impact USD news lockout (±30m) is active, or DXY/HTF trends conflict.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
                <span>
                  {lang === 'bn'
                    ? 'যদি ব্রাউজার অ্যালার্ট না আসে: Android Settings → Apps → Chrome → Notifications চালু করুন এবং সাইটের জন্য অ্যালার্ট Allow করুন।'
                    : 'If browser alerts do not arrive: enable Chrome notifications in Android Settings → Apps → Chrome → Notifications and tap "Alerts" in the toolbar.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
                <span>
                  {lang === 'bn'
                    ? 'এটি কোনো অটো-ট্রেডিং বট নয় এবং আপনার Exness পাসওয়ার্ড কখনো চায় না। রিস্ক ক্যালকুলেটর দিয়ে লট সাইজ বের করে MT5 এ নিজে ট্রেড দিন।'
                    : 'Testing checklist: verify /api/health returns ok:true, confirm live spot price updates, run Backtest across 15m/1h/4h, and test a Paper Trade before using real funds.'}
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
