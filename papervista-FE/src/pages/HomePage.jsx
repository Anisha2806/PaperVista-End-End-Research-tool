import { Link } from 'react-router-dom';

const HomePage = () => {
  return (
    <div className="max-w-7xl mx-auto">
      {/* Hero Section */}
      <div className="text-center py-12">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          Welcome to <span className="text-primary-600">PaperVista</span>
        </h1>
        <p className="text-xl text-gray-600 mb-8 max-w-3xl mx-auto">
          The AI-powered research assistant that helps students and researchers find, read, 
          and use research papers quickly and effectively. Simplify your research workflow 
          and accelerate your academic success.
        </p>
        
        {/* Research Project Prompts */}
        <div className="mb-8">
          <h2 className="text-2xl font-semibold text-gray-900 mb-6">Ready-to-Use Research Projects</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-w-5xl mx-auto">
            <div className="card text-left">
              <h3 className="font-semibold text-gray-900 mb-2">AI-Powered Analysis</h3>
              <p className="text-sm text-gray-600 mb-3">Find, analyze, and report on literature with AI assistance</p>
              <Link to="/search" className="text-primary-600 text-sm font-medium">Start Project →</Link>
            </div>
            <div className="card text-left">
              <h3 className="font-semibold text-gray-900 mb-2">Paper Deep Dive</h3>
              <p className="text-sm text-gray-600 mb-3">Upload and analyze complex academic papers</p>
              <Link to="/chat" className="text-primary-600 text-sm font-medium">Start Chat →</Link>
            </div>
            <div className="card text-left">
              <h3 className="font-semibold text-gray-900 mb-2">Literature Review</h3>
              <p className="text-sm text-gray-600 mb-3">Multi-tiered source management and citation</p>
              {/* Templates removed */}
            </div>
          </div>
        </div>

        <div className="flex justify-center">
          <Link to="/chat" className="btn-primary text-lg px-8 py-3">
            Get Started
          </Link>
        </div>
      </div>
    </div>
  );
};

export default HomePage;
