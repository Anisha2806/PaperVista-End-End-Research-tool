import { Clock, X } from 'lucide-react';

const SearchHistory = ({ history, onSelectHistory, onClearHistory }) => {
  return (
    <div className="bg-gray-50 rounded-lg border border-gray-200 p-4 h-full">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-md font-semibold text-gray-800 flex items-center">
          <Clock className="h-5 w-5 mr-2 text-gray-500" />
          Search History
        </h3>
        {history.length > 0 && (
          <button
            onClick={onClearHistory}
            className="text-sm text-gray-600 hover:text-gray-800 transition-colors font-medium"
          >
            Clear all
          </button>
        )}
      </div>
      
      {history.length === 0 ? (
        <p className="text-gray-500 text-sm text-center mt-8">Your search history will appear here.</p>
      ) : (
        <div className="space-y-2">
          {history.map((item, index) => (
            <div
              key={index}
              className="flex items-center justify-between p-3 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 hover:border-gray-300 cursor-pointer transition-all duration-200 ease-in-out shadow-sm"
              onClick={() => onSelectHistory(item)}
            >
              <span className="text-sm text-gray-800 font-medium truncate flex-1">{item}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  // Future: Implement individual item removal
                }}
                className="ml-2 p-1 rounded-full hover:bg-gray-200 transition-colors"
              >
                <X className="h-4 w-4 text-gray-500" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SearchHistory;