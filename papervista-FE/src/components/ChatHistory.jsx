import React from 'react';
import { Clock } from 'lucide-react';

const ChatHistory = ({ history, onSelectChat, selectedChat, referenceSelections = [] }) => {
  return (
    <div className="card w-64">
      <div className="p-4 border-b">
        <h2 className="text-lg font-semibold">Chat History</h2>
      </div>
      <div className="p-2 space-y-2">
        {/* Selected Papers (clicks from Retrieved Links) */}
        {referenceSelections.map((ref) => (
          <a
            key={ref.id}
            href={ref.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 hover:border-gray-300 cursor-pointer transition-all"
            title={ref.title}
          >
            <Clock className="h-4 w-4 text-gray-500" />
            <span className="text-sm text-gray-800 truncate">{ref.title}</span>
          </a>
        ))}
      </div>
    </div>
  );
};

export default ChatHistory;