import { useLocation } from "react-router-dom";
import { Download } from "lucide-react";

const riskLabel = (score) => {
  if (score >= 70) return "High Risk";
  if (score >= 40) return "Medium Risk";
  return "Low Risk";
};

const Ring = ({ value }) => {
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  return (
    <svg width="120" height="120" className="mx-auto">
      <circle cx="60" cy="60" r={radius} stroke="#E5E7EB" strokeWidth="12" fill="none" />
      <circle
        cx="60"
        cy="60"
        r={radius}
        stroke="#EF4444"
        strokeWidth="12"
        fill="none"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 60 60)"
      />
      <text x="60" y="66" textAnchor="middle" fontSize="22" fontWeight="700">
        {value}%
      </text>
    </svg>
  );
};

const calculateBreakdown = (matches = []) => {
  let high = 0;
  let medium = 0;

  matches.forEach((m) => {
    if (m.level === "high") high++;
    if (m.level === "medium") medium++;
  });

  const total = matches.length || 1;

  return {
    direct: Math.round((high / total) * 100),
    paraphrase: Math.round((medium / total) * 100),
    stylometric: 0
  };
};

export default function PlagiarismTemplate() {
  const { state } = useLocation();

  if (!state) {
    return <p className="text-center mt-10">No report data found</p>;
  }

  const { score, matches, report } = state;
  const breakdown = calculateBreakdown(matches);

  return (
    <div className="max-w-7xl mx-auto py-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Report */}
        <div className="lg:col-span-2 bg-white p-6 rounded-lg border">
          <h2 className="text-xl font-semibold mb-4">Analysis Report</h2>

          <div
            className="prose max-w-none"
            dangerouslySetInnerHTML={{ __html: report.html }}
          />
        </div>

        {/* Score */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-lg border text-center">
            <h3 className="text-lg font-semibold mb-2">Plagiarism Score</h3>
            <Ring value={score} />
            <p className="mt-2">{riskLabel(score)}</p>

            <div className="grid grid-cols-3 gap-3 mt-4">
              <div>
                <p className="text-xs">Direct</p>
                <p className="font-bold">{breakdown.direct}%</p>
              </div>
              <div>
                <p className="text-xs">Paraphrase</p>
                <p className="font-bold">{breakdown.paraphrase}%</p>
              </div>
              <div>
                <p className="text-xs">Stylometric</p>
                <p className="font-bold">{breakdown.stylometric}%</p>
              </div>
            </div>
          </div>

          <button
            onClick={() => {
              const blob = new Blob([report.html], { type: "text/html" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = report.name;
              a.click();
            }}
            className="w-full flex items-center justify-center gap-2 border p-3 rounded-lg"
          >
            <Download size={18} />
            Download Report
          </button>
        </div>
      </div>
    </div>
  );
}
