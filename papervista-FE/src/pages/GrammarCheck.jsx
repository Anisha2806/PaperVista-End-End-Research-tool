import { useState } from 'react';
import { checkGrammar, rectifyGrammar, downloadGrammar } from '../services/api';

import {
  Upload,
  FileText,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Download,
  RefreshCw,
  Edit3,
  Type,
  BookOpen
} from 'lucide-react';

const GrammarCheck = () => {
  const [text, setText] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [results, setResults] = useState(null);
  const [uploadedFile, setUploadedFile] = useState(null);


  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      setUploadedFile(file);
      const reader = new FileReader();
      reader.onload = (e) => {
        setText(e.target.result);
      };
      reader.readAsText(file);
    }
  };

  const handleCheck = async () => {
    if (!text.trim()) return;

    setIsChecking(true);
    setResults(null);

    try {
      const data = await checkGrammar(text);

      setResults({
        overallScore: data.score ?? 100,
        totalIssues: data.issues?.length ?? 0,
        issues: data.issues || [],
        suggestions: data.suggestions || [],
        correctedText: data.corrected_preview // Using corrected_preview directly
      });
    } catch (err) {
      console.error(err);
      alert("Grammar check failed");
    } finally {
      setIsChecking(false);
    }
  };


  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'error':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'warning':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'info':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getSeverityIcon = (severity) => {
    switch (severity) {
      case 'error':
        return <XCircle className="h-4 w-4" />;
      case 'warning':
        return <AlertTriangle className="h-4 w-4" />;
      case 'info':
        return <CheckCircle className="h-4 w-4" />;
      default:
        return <Edit3 className="h-4 w-4" />;
    }
  };

  const applyCorrection = async () => {
    if (results?.correctedText) {
      setText(results.correctedText);
      // Reset results after applying to avoid confusion or prompt re-check
      setResults(null); 
    } else {
       try {
        const data = await rectifyGrammar(text);
        setText(data.corrected_text); // rectifyGrammar returns { corrected_text: "..." }
        setResults(null);
      } catch (err) {
        alert("Failed to apply corrections");
      }
    }
  };


  const downloadReport = async () => {
    try {
      const blob = await downloadGrammar(text);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "corrected_document.txt";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert("Download failed");
    }
  };


  return (
    <div className="max-w-7xl mx-auto space-y-8 px-4">
      <div className="text-center mb-4">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Grammar Checker</h1>
        <p className="text-gray-600">AI-powered grammar and styling assistant</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        
        {/* LEFT SIDE: Detailed Issues & Stats (Visible only after check) */}
        {results && (
          <div className="w-full lg:w-1/3 space-y-6 order-2 lg:order-1 animate-fade-in">
            {/* Score Cards */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 text-center">
                <div className="text-3xl font-bold text-primary-600 mb-1">{results.overallScore}%</div>
                <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Score</div>
              </div>
              <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 text-center">
                <div className={`text-3xl font-bold mb-1 ${results.totalIssues > 0 ? 'text-red-500' : 'text-green-500'}`}>
                  {results.totalIssues}
                </div>
                <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Issues</div>
              </div>
            </div>

            {/* Detailed Issues List */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
                <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wider">Detailed Issues</h3>
              </div>
              <div className="max-h-[600px] overflow-y-auto p-4 space-y-3">
                {results.issues && results.issues.length > 0 ? (
                  results.issues.map((issue) => (
                    <div key={issue.id} className="flex items-start p-3 bg-red-50 rounded-lg text-sm border border-red-100">
                      <AlertTriangle className="h-4 w-4 text-red-500 mr-2 mt-0.5 flex-shrink-0" />
                      <div>
                        <span className="font-medium text-red-700 block mb-1">
                          {issue.original} &rarr; {issue.corrected}
                        </span>
                        <span className="text-red-600 text-xs">{issue.message}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center text-gray-500 py-8">No issues found! 🎉</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* RIGHT SIDE: Editor & Actions */}
        <div className={`w-full ${results ? 'lg:w-2/3' : 'lg:w-full max-w-4xl mx-auto'} space-y-6 order-1 lg:order-2 transition-all duration-300`}>
          
          {/* Editor Card */}
          <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden flex flex-col h-[600px]">
            <div className="flex justify-between items-center px-4 py-3 bg-gray-50 border-b border-gray-200">
              <span className="text-sm font-medium text-gray-600">Editor</span>
              <label className="cursor-pointer text-sm text-primary-600 hover:text-primary-700 flex items-center font-medium transition-colors">
                <Upload className="h-4 w-4 mr-1" />
                <span className="truncate max-w-[150px]">{uploadedFile ? uploadedFile.name : 'Upload File'}</span>
                <input type="file" accept=".txt,.doc,.docx,.pdf" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
            
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type or paste your text here to check grammar..."
              className="flex-1 w-full p-6 text-gray-800 border-none focus:ring-0 resize-none text-lg leading-relaxed outline-none"
            />
            
            <div className="px-4 py-2 bg-gray-50 border-t border-gray-200 text-right">
              <span className="text-xs text-gray-500">{text.length} characters</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={handleCheck}
              disabled={!text.trim() || isChecking}
              className="btn-primary py-3 text-lg font-medium shadow-md flex justify-center items-center transition-transform hover:scale-[1.01]"
            >
              {isChecking ? (
                <>
                  <RefreshCw className="h-5 w-5 mr-2 animate-spin" />
                  Analyzing...
                </>
              ) : (
                'Analyze Text'
              )}
            </button>
            
            <button
              onClick={applyCorrection}
              disabled={false} 
              className={`py-3 text-lg font-medium shadow-md rounded-lg border transition-all flex justify-center items-center ${
                (results?.correctedText || results?.issues?.length > 0)
                  ? 'bg-green-600 text-white border-green-600 hover:bg-green-700 hover:scale-[1.01] cursor-pointer'
                  : 'bg-gray-100 border-gray-300 text-gray-400 cursor-not-allowed'
              }`}
            >
              <CheckCircle className="h-5 w-5 mr-2" />
              Apply Corrections
            </button>
          </div>
          
          {/* Download Button (Only if corrected) */}
          {results?.correctedText && (
             <button
              onClick={downloadReport}
              className="w-full py-3 bg-gray-800 text-white rounded-lg shadow-md hover:bg-gray-900 transition-all flex items-center justify-center font-medium"
            >
              <Download className="h-5 w-5 mr-2" />
              Download Corrected File
            </button>
          )}

        </div>
      </div>
    </div>
  );
};

export default GrammarCheck;

