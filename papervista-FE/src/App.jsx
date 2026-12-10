import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { useState } from 'react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import HomePage from './pages/HomePage';
import SearchPage from './pages/SearchPage';
// Removed PaperAnalysis
import CitationGenerator from './pages/CitationGenerator';
import PlagiarismCheck from './pages/PlagiarismCheck';
import PlagiarismTemplate from './pages/PlagiarismTemplate.jsx';
import GrammarCheck from './pages/GrammarCheck';
import ManualReportGenerator from './pages/ManualReportGenerator.jsx';
import ResearchLibrary from './pages/ResearchLibrary';
import LibraryTopic from './pages/LibraryTopic';
// Removed ProjectTemplates
import ChatGPT from './pages/ChatGPT.jsx';
import LoginPage from './pages/LoginPage.jsx';
import SignupPage from './pages/SignupPage.jsx';
import LogoutPage from './pages/LogoutPage.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <Router>
      <div className="min-h-screen bg-gray-50">
          <Header onMenuClick={() => setSidebarOpen(!sidebarOpen)} />
          
          <div className="flex">
            <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
            
            <main className="flex-1 transition-all duration-300 ml-0">
              <div className="p-6">
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/signup" element={<SignupPage />} />
                  <Route path="/logout" element={<LogoutPage />} />
                  
                  <Route path="/" element={
                    <ProtectedRoute>
                      <HomePage />
                    </ProtectedRoute>
                  } />
                  <Route path="/search" element={
                    <ProtectedRoute>
                      <SearchPage />
                    </ProtectedRoute>
                  } />
                  {/* Removed PaperAnalysis routes */}
                  <Route path="/citations" element={
                    <ProtectedRoute>
                      <CitationGenerator />
                    </ProtectedRoute>
                  } />
                  <Route path="/plagiarism" element={
                    <ProtectedRoute>
                      <PlagiarismCheck />
                    </ProtectedRoute>
                  } />
                  <Route path="/plagiarism-template" element={
                    <ProtectedRoute>
                      <PlagiarismTemplate />
                    </ProtectedRoute>
                  } />
                  <Route path="/grammar" element={
                    <ProtectedRoute>
                      <GrammarCheck />
                    </ProtectedRoute>
                  } />
                  <Route path="/manual-report" element={
                    <ProtectedRoute>
                      <ManualReportGenerator />
                    </ProtectedRoute>
                  } />
                  <Route path="/library" element={
                    <ProtectedRoute>
                      <ResearchLibrary />
                    </ProtectedRoute>
                  } />
                  <Route path="/library/:topicId" element={
                    <ProtectedRoute>
                      <LibraryTopic />
                    </ProtectedRoute>
                  } />
                  {/* Removed ProjectTemplates route */}
                  <Route path="/chat" element={
                    <ProtectedRoute>
                      <ChatGPT />
                    </ProtectedRoute>
                  } />
                </Routes>
              </div>
            </main>
          </div>
        </div>
      </Router>
  );
}

export default App;
